import { useEffect, useRef, useState, useCallback } from 'react';
import api from '../lib/api';
import { toast } from '../context/ToastContext';

const POLL_INTERVAL_MS = 15000;
const PUSH_ELIGIBLE_ROLES = ['ACCOUNTS', 'LEGAL', 'OPERATIONS'];

function isOpsManagerUser(user) {
  if (!user || user.role !== 'OPERATIONS') return false;
  const email = (user.email || '').toLowerCase().trim();
  const name = (user.fullName || '').toLowerCase().trim();
  return email === 'ops@corporatemart.com' || name === 'operation manager';
}

function showBrowserNotification(title, body, tag) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    const notif = new Notification(title, {
      body,
      tag,
      renotify: true,
    });
    notif.onclick = () => {
      try {
        window.focus();
        window.dispatchEvent(new CustomEvent('app_refresh_all'));
      } catch {}
      notif.close();
    };
  } catch (err) {
    console.warn('[PushNotification] Failed to show OS notification:', err?.message || err);
  }
}

export function useRolePushNotifications(currentUser) {
  const isEligible = Boolean(currentUser && PUSH_ELIGIBLE_ROLES.includes(currentUser.role));

  const [permission, setPermission] = useState(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const seenKeysRef = useRef(new Set());
  const initializedRef = useRef(false);
  const inFlightRef = useRef(false);

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        toast.success('Desktop/Browser push alerts enabled for your queue.', 'Push Notifications Active');
      } else if (result === 'denied') {
        toast.warning('Browser blocked notifications. Allow notifications in site settings to receive OS alerts.', 'Permission Blocked');
      }
      return result;
    } catch {
      return permission;
    }
  }, [permission]);

  useEffect(() => {
    seenKeysRef.current = new Set();
    initializedRef.current = false;

    if (!isEligible) return;

    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }

    const checkQueueUpdates = async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      try {
        const nextItems = [];
        const role = currentUser.role;

        if (role === 'ACCOUNTS') {
          const [accRes, opsRes] = await Promise.all([
            api.get('/deals', { params: { roleFilter: 'ACCOUNTS', limit: 'all' } }),
            api.get('/deals', { params: { roleFilter: 'OPERATIONS', limit: 'all' } }).catch(() => ({ data: { deals: [] } })),
          ]);

          const accDeals = accRes.data?.deals || [];
          accDeals.forEach((d) => {
            if (d.stage === 'STAGE_04_ACCOUNTS_VERIFICATION') {
              nextItems.push({
                key: `acc-deal:${d.id}`,
                title: 'New Deal for Accounts Verification',
                body: `${d.dealCode} — ${d.client?.companyName || 'Client'} (₹${Number(d.amountReceived || 0).toLocaleString('en-IN')})`,
              });
            }
            (d.payments || []).forEach((p) => {
              if (p.status === 'PENDING_VERIFICATION' && p.trancheNumber > 1) {
                nextItems.push({
                  key: `acc-pay:${p.id}`,
                  title: 'Balance Payment Awaiting Verification',
                  body: `${d.dealCode} — Tranche #${p.trancheNumber} (₹${Number(p.amount || 0).toLocaleString('en-IN')})`,
                });
              }
            });
          });

          // Accounts user (e.g. Akash Prajapati) may also have assigned Operations services
          const opsDeals = opsRes.data?.deals || [];
          opsDeals.forEach((d) => {
            (d.services || []).forEach((s) => {
              if (s.assignedOpsUserId === currentUser.id && s.status !== 'COMPLETED') {
                nextItems.push({
                  key: `ops-svc:${s.id}`,
                  title: 'New Service Assigned to You',
                  body: `${d.dealCode} — ${s.serviceName} (${d.client?.companyName || 'Client'})`,
                });
              }
            });
          });
        } else if (role === 'LEGAL') {
          const legalRes = await api.get('/deals', { params: { roleFilter: 'LEGAL', limit: 'all' } });
          const legalDeals = legalRes.data?.deals || [];
          legalDeals.forEach((d) => {
            if (d.stage === 'STAGE_05_LEGAL_VERIFICATION') {
              nextItems.push({
                key: `legal-deal:${d.id}`,
                title: 'New Deal for Legal Scrutiny',
                body: `${d.dealCode} — ${d.client?.companyName || 'Client'}`,
              });
            }
          });
        } else if (role === 'OPERATIONS') {
          const opsRes = await api.get('/deals', { params: { roleFilter: 'OPERATIONS', limit: 'all' } });
          const opsDeals = opsRes.data?.deals || [];
          const isManager = isOpsManagerUser(currentUser);

          opsDeals.forEach((d) => {
            if (isManager && d.stage === 'STAGE_06_OPERATIONS_PROCESSING') {
              nextItems.push({
                key: `ops-mgr-deal:${d.id}`,
                title: 'New Deal Forwarded to Operations',
                body: `${d.dealCode} — ${d.client?.companyName || 'Client'} (${d.services?.length || 0} service(s))`,
              });
            }

            (d.services || []).forEach((s) => {
              if (s.assignedOpsUserId === currentUser.id && s.status !== 'COMPLETED') {
                nextItems.push({
                  key: `ops-svc:${s.id}`,
                  title: 'New Service Assigned to You',
                  body: `${d.dealCode} — ${s.serviceName} (${d.client?.companyName || 'Client'})`,
                });
              }
            });
          });
        }

        const currentKeys = new Set(nextItems.map((item) => item.key));

        if (!initializedRef.current) {
          seenKeysRef.current = currentKeys;
          initializedRef.current = true;
          return;
        }

        const newItems = nextItems.filter((item) => !seenKeysRef.current.has(item.key));
        seenKeysRef.current = currentKeys;

        if (newItems.length > 0) {
          newItems.forEach((item) => {
            showBrowserNotification(item.title, item.body, item.key);
            toast.info(item.body, item.title);
          });
          window.dispatchEvent(new CustomEvent('app_refresh_all'));
        }
      } catch (err) {
        // Silent background poll failure
      } finally {
        inFlightRef.current = false;
      }
    };

    checkQueueUpdates();
    const intervalId = setInterval(checkQueueUpdates, POLL_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [isEligible, currentUser?.id, currentUser?.role, currentUser?.email, currentUser?.fullName]);

  return {
    isEligible,
    permission,
    requestPermission,
  };
}
