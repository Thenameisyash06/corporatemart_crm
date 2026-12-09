import React from 'react';
import { Loader2, Building2 } from 'lucide-react';

export default function PortalLoader({
  title = 'Loading Portal...',
  subtitle = 'Please wait while we fetch the latest records from the database.',
}) {
  return (
    <div className="min-h-[460px] w-full bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col items-center justify-center p-8 text-center">
      <div className="relative flex items-center justify-center mb-5">
        <div className="w-16 h-16 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-md">
          <Building2 className="w-7 h-7" />
        </div>
        <div className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center">
          <Loader2 className="w-4 h-4 text-indigo-600 animate-spin" />
        </div>
      </div>

      <h3 className="text-base font-bold text-slate-900 tracking-tight">{title}</h3>
      <p className="text-xs text-slate-500 mt-1.5 max-w-sm leading-relaxed">{subtitle}</p>

      <div className="mt-5 flex items-center gap-1.5">
        <span className="w-2 h-2 rounded-full bg-slate-900 animate-bounce [animation-delay:-0.3s]" />
        <span className="w-2 h-2 rounded-full bg-slate-600 animate-bounce [animation-delay:-0.15s]" />
        <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
      </div>
    </div>
  );
}
