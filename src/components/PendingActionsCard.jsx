import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ClipboardList } from 'lucide-react';
import StatusBadge from './StatusBadge';

/**
 * Displays live workflow items waiting for the logged-in user's role.
 * Shown on both the Sales Dashboard and the Executive / Plant Dashboard.
 */
function PendingActionsCard({ actions = [], loading = false }) {
  const count = actions.length;

  return (
    <div className="mb-8 rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 via-white to-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-600/10 text-indigo-700 flex items-center justify-center shrink-0 ring-1 ring-indigo-600/15">
            <ClipboardList className="w-4.5 h-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Pending Actions Required</h2>
            <p className="text-[11px] text-slate-500">Live workflow items waiting for your role&apos;s action</p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${
            count > 0
              ? 'bg-[#fff0f5] text-[#c81e56] ring-[#fc5185]/30'
              : 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${count > 0 ? 'bg-[#fc5185]' : 'bg-emerald-500'}`} />
          {count} Pending
        </span>
      </div>

      {loading ? (
        <div className="px-5 py-6 text-xs text-slate-400">Loading pending actions...</div>
      ) : count === 0 ? (
        <div className="px-5 py-5 text-xs text-emerald-700 flex items-center gap-2.5 bg-emerald-50/20">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>All caught up — no pending workflow actions require your attention right now.</span>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
          {actions.map((item) => (
            <div
              key={item.id}
              className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-indigo-50/40 transition"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200/80">
                    {item.docNumber}
                  </span>
                  <StatusBadge status={item.status} />
                  <span className="text-xs font-semibold text-slate-900">{item.actionLabel}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1 truncate">{item.detail}</div>
              </div>
              <Link
                to={item.to}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 text-xs font-semibold shadow-xs transition shrink-0"
              >
                Open <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default memo(PendingActionsCard);
