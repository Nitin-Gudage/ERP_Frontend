import React, { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Home,
  LogIn,
  Cpu,
  Boxes,
  Factory,
  Receipt,
  Database,
  BarChart3,
  Copy,
  Check,
  Compass,
  ArrowUpRight,
} from 'lucide-react';
import { useAuth, useSettings } from '../store/hooks';

const QUICK_ROUTES = [
  { to: '/', label: 'Dashboard', desc: 'Plant KPIs & overview', icon: Home, roles: [] },
  { to: '/sales', label: 'Sales & Delivery', desc: 'Customer orders & dispatch', icon: Receipt, roles: ['ADMIN', 'MANAGER', 'SALES', 'WAREHOUSE'] },
  { to: '/production', label: 'Production', desc: 'Batches & shop floor', icon: Factory, roles: ['ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE'] },
  { to: '/inventory', label: 'Inventory', desc: 'Warehouse stock & alerts', icon: Boxes, roles: ['ADMIN', 'MANAGER', 'SALES', 'PRODUCTION', 'QA', 'WAREHOUSE'] },
  { to: '/master-data', label: 'Master Data', desc: 'Products, SKUs & partners', icon: Database, roles: ['ADMIN', 'MANAGER', 'SALES', 'PRODUCTION', 'QA', 'WAREHOUSE'] },
  { to: '/reports', label: 'Reports', desc: 'Analytics & audit logs', icon: BarChart3, roles: ['ADMIN', 'MANAGER', 'SALES', 'PRODUCTION', 'QA', 'WAREHOUSE'] },
];

export default function NotFoundPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, isSalesOnly, hasAnyRole } = useAuth();
  const { settings } = useSettings();
  const [copied, setCopied] = useState(false);

  const visibleQuickLinks = useMemo(() => {
    if (!isAuthenticated) return [];
    return QUICK_ROUTES.filter((item) => {
      if (isSalesOnly) {
        return ['/', '/sales', '/inventory', '/master-data', '/reports'].includes(item.to);
      }
      return item.roles.length === 0 || hasAnyRole(...item.roles);
    }).slice(0, 6);
  }, [isAuthenticated, isSalesOnly, hasAnyRole]);

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(location.pathname + location.search);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col items-center justify-center bg-[#f6f5fc] dark:bg-[#09080f] px-4 py-10 sm:px-6">
      {/* Architectural blueprint dot grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.45] dark:opacity-[0.22]"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(103, 61, 230, 0.24) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />

      {/* Ambient electric-purple radial aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[680px] h-[360px] rounded-full blur-3xl opacity-35 dark:opacity-40"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(103, 61, 230, 0.45) 0%, rgba(124, 92, 255, 0.16) 45%, transparent 72%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 right-1/4 w-[460px] h-[300px] rounded-full blur-3xl opacity-25 dark:opacity-30"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(59, 130, 246, 0.35) 0%, transparent 70%)',
        }}
      />

      {/* Brand pill above main card */}
      <div className="relative z-10 mb-5 inline-flex items-center gap-2.5 rounded-full bg-white/90 dark:bg-[#131120]/90 backdrop-blur-md border border-slate-200/80 dark:border-white/10 px-4 py-1.5 shadow-xs">
        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#7c5cff] to-[#5025d1] flex items-center justify-center shadow-sm shadow-[#673de6]/30">
          <Cpu className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="text-xs font-extrabold tracking-tight text-slate-900">
          {settings?.companyName || 'VoltCraft'}{' '}
          <span className="text-indigo-600">ERP</span>
        </span>
        <span className="h-3.5 w-px bg-slate-200 dark:bg-white/15" />
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-600">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
          Error 404
        </span>
      </div>

      {/* Main Hero Card */}
      <div className="relative z-10 w-full max-w-2xl rounded-3xl bg-white/95 dark:bg-[#131120]/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-[0_24px_70px_-20px_rgba(17,16,29,0.16)] dark:shadow-[0_24px_70px_-20px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* Top electric gradient accent bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#673de6] via-[#8c85ff] to-[#3b82f6]" />

        <div className="px-6 py-8 sm:px-10 sm:py-10 text-center">
          {/* Sculptural 404 Display + Disconnected Circuit Emblem */}
          <div className="relative mx-auto mb-5 flex items-center justify-center select-none">
            <div className="flex items-center justify-center gap-2 sm:gap-4">
              <span className="text-7xl sm:text-[96px] font-black tracking-tighter leading-none bg-gradient-to-b from-[#673de6] via-[#7c5cff] to-[#4f46e5] bg-clip-text text-transparent drop-shadow-xs">
                4
              </span>

              {/* Custom SVG Circuit-Compass "0" Emblem */}
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center">
                <svg
                  viewBox="0 0 120 120"
                  className="w-full h-full overflow-visible"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="nfRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#673de6" />
                      <stop offset="55%" stopColor="#8c85ff" />
                      <stop offset="100%" stopColor="#3b82f6" />
                    </linearGradient>
                  </defs>
                  {/* Outer dashed technical ring */}
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="url(#nfRingGrad)"
                    strokeWidth="2"
                    strokeDasharray="6 6"
                    opacity="0.45"
                  />
                  {/* Main thick broken zero arc */}
                  <circle
                    cx="60"
                    cy="60"
                    r="38"
                    fill="none"
                    stroke="url(#nfRingGrad)"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray="175 64"
                    transform="rotate(-35 60 60)"
                  />
                  {/* Circuit terminal nodes */}
                  <circle cx="91" cy="36" r="5" fill="#fc5185" />
                  <circle cx="29" cy="84" r="4" fill="#673de6" />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 flex items-center justify-center shadow-xs">
                    <Compass className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                </div>
              </div>

              <span className="text-7xl sm:text-[96px] font-black tracking-tighter leading-none bg-gradient-to-b from-[#673de6] via-[#7c5cff] to-[#3b82f6] bg-clip-text text-transparent drop-shadow-xs">
                4
              </span>
            </div>
          </div>

          {/* Headline & Copy */}
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Page Not Found
          </h1>
          <p className="mt-2.5 max-w-md mx-auto text-sm text-slate-500 leading-relaxed">
            We couldn&apos;t locate the route you requested. The link may be mistyped, moved, or no longer available in this workspace.
          </p>

          {/* Terminal-style Requested URL Pill */}
          <div className="mt-5 inline-flex max-w-full items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 pl-3 pr-2 py-1.5 shadow-2xs">
            <span className="rounded-md bg-rose-100/85 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700 shrink-0">
              404
            </span>
            <code className="text-xs font-mono text-slate-700 truncate max-w-[230px] sm:max-w-[360px]">
              {location.pathname}
              {location.search}
            </code>
            <button
              type="button"
              onClick={handleCopyPath}
              title="Copy requested path"
              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition shrink-0"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Primary Action Buttons */}
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to={isAuthenticated ? '/' : '/login'}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#673de6] to-[#5025d1] hover:from-[#7c5cff] hover:to-[#673de6] text-white px-6 py-2.5 text-sm font-semibold shadow-md shadow-[#673de6]/25 hover:shadow-lg hover:shadow-[#673de6]/35 transition-all"
            >
              {isAuthenticated ? (
                <>
                  <Home className="w-4 h-4" />
                  Back to Dashboard
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  Go to Sign In
                </>
              )}
            </Link>

            <button
              type="button"
              onClick={() => navigate(-1)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Go Back
            </button>
          </div>
        </div>

        {/* Role-aware Quick Jump Modules Footer (shown when authenticated) */}
        {visibleQuickLinks.length > 0 && (
          <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-5 sm:px-10">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                Quick Navigation
              </span>
              <span className="text-[11px] text-slate-400">
                Jump directly to a module
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {visibleQuickLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="group flex items-center gap-3 rounded-xl bg-white border border-slate-200/80 px-3 py-2.5 text-left hover:border-indigo-300 hover:shadow-xs transition-all"
                  >
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 group-hover:bg-indigo-100 transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-slate-800 group-hover:text-indigo-700 truncate">
                          {item.label}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </div>
                      <p className="text-[10.5px] text-slate-500 truncate mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Subtle footer helper */}
      <p className="relative z-10 mt-6 text-xs text-slate-400 text-center">
        Need help? Double-check the URL or use the navigation shortcuts above.
      </p>
    </div>
  );
}
