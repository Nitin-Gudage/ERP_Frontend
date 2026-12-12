import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Database,
  Boxes,
  Layers,
  ShoppingCart,
  Receipt,
  Factory,
  BarChart3,
  Users,
  UserCircle,
  Settings,
  LogOut,
  Menu,
  X,
  Cpu,
  Sun,
  Moon,
  ShieldCheck,
} from 'lucide-react';
import { useAuth, useSettings } from '../store/hooks';
import { fetchPendingCountsByRoute } from '../utils/pendingActions';
import NotificationBell from './NotificationBell';

/** Page title & subtitle shown in the sticky topbar for each route. */
const PAGE_META = {
  '/': {
    title: 'Dashboard',
    description: 'Real-time operational KPIs, stock health & live activity overview',
    salesDescription: 'Your personal sales orders summary & fulfillment status',
  },
  '/master-data': {
    title: 'Master Data',
    description: 'Manage final products, categories, raw materials, units, customers & suppliers',
  },
  '/inventory': {
    title: 'Inventory & Warehouses',
    description: 'Multi-warehouse stock levels, low-stock alerts, adjustments & transfers',
  },
  '/bom': {
    title: 'Bill of Materials',
    description: 'Product recipes & raw material requirements',
  },
  '/purchases': {
    title: 'Orders, Purchases & GRN',
    description: 'Purchase requisitions, purchase orders, dispatch orders & quality-inspected GRN',
  },
  '/production': {
    title: 'Production Management',
    description: 'Manufacturing batches, raw material reservations, execution & completion reports',
  },
  '/qa': {
    title: 'Quality Assurance (QA)',
    description: 'Post-production quality inspection gate before storing finished goods into warehouse',
  },
  '/sales': {
    title: 'Sales & Delivery',
    description: 'Customer orders, Manager approvals, dispatch & auto-generated tax invoices',
  },
  '/reports': {
    title: 'Reports & Analytics',
    description: 'Inventory, purchasing, production & sales audit reports',
  },
  '/users': {
    title: 'Employees & Users',
    description: 'Unified employee directory, department profiles & role-based ERP access',
  },
  '/settings': {
    title: 'System Settings',
    description: 'Theme preferences, company identity & fixed product brand',
  },
  '/profile': {
    title: 'My Profile',
    description: 'Account details, assigned roles & password security',
  },
};

/** Sidebar navigation grouped cleanly by operational area. */
const NAV_GROUPS = [
  {
    heading: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: [] },
      { to: '/reports', label: 'Reports & Audit', icon: BarChart3, roles: ['ADMIN', 'MANAGER', 'SALES', 'PRODUCTION', 'QA', 'WAREHOUSE'] },
    ],
  },
  {
    heading: 'Operations',
    items: [
      { to: '/sales', label: 'Sales & Delivery', icon: Receipt, roles: ['ADMIN', 'MANAGER', 'SALES', 'WAREHOUSE'] },
      { to: '/production', label: 'Production', icon: Factory, roles: ['ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE'] },
      { to: '/qa', label: 'Quality Assurance', icon: ShieldCheck, roles: ['ADMIN', 'MANAGER', 'QA', 'PRODUCTION', 'WAREHOUSE'] },
      { to: '/purchases', label: 'Orders, Purchases & GRN', icon: ShoppingCart, roles: ['ADMIN', 'MANAGER', 'PRODUCTION', 'WAREHOUSE'] },
    ],
  },
  {
    heading: 'Catalog & Stock',
    items: [
      { to: '/inventory', label: 'Inventory & Warehouse', icon: Boxes, roles: ['ADMIN', 'MANAGER', 'SALES', 'PRODUCTION', 'QA', 'WAREHOUSE'] },
      { to: '/bom', label: 'Bill of Materials', icon: Layers, roles: ['ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE'] },
      { to: '/master-data', label: 'Master Data', icon: Database, roles: ['ADMIN', 'MANAGER', 'SALES', 'PRODUCTION', 'QA', 'WAREHOUSE'] },
    ],
  },
  {
    heading: 'Administration',
    items: [
      { to: '/users', label: 'Employees & Users', icon: Users, roles: ['ADMIN', 'MANAGER'] },
      { to: '/settings', label: 'Settings', icon: Settings, roles: ['ADMIN', 'MANAGER'] },
    ],
  },
];

/**
 * Main Application Shell (Hostinger Jet-Obsidian & Electric Purple Sidebar + Glass Topbar + Outlet).
 */
export default function Layout() {
  const { user, logout, hasAnyRole, isSalesOnly } = useAuth();
  const { settings, toggleTheme } = useSettings();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingCounts, setPendingCounts] = useState({});

  // Load live pending action counts per sidebar route (reuses httpClient cache)
  const refreshPendingDots = useCallback(async () => {
    if (!user) return;
    try {
      const counts = await fetchPendingCountsByRoute({ isSalesOnly, hasAnyRole });
      setPendingCounts(counts);
    } catch {
      // ignore transient network errors
    }
  }, [user, isSalesOnly, hasAnyRole]);

  useEffect(() => {
    refreshPendingDots();
  }, [refreshPendingDots, location.pathname]);

  useEffect(() => {
    const onMutated = () => refreshPendingDots();
    const onVisible = () => {
      if (!document.hidden) refreshPendingDots();
    };
    window.addEventListener('erp:data-mutated', onMutated);
    window.addEventListener('erp:sales-updated', onMutated);
    window.addEventListener('erp:production-updated', onMutated);
    window.addEventListener('erp:purchases-updated', onMutated);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('erp:data-mutated', onMutated);
      window.removeEventListener('erp:sales-updated', onMutated);
      window.removeEventListener('erp:production-updated', onMutated);
      window.removeEventListener('erp:purchases-updated', onMutated);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshPendingDots]);

  const activeMeta = PAGE_META[location.pathname] || {
    title: `${settings.companyName} ERP`,
    description: settings.companyTagline,
  };
  const activeDescription =
    location.pathname === '/' && isSalesOnly && activeMeta.salesDescription
      ? activeMeta.salesDescription
      : activeMeta.description;

  const userDisplayName = user?.fullName || user?.username || 'User';
  const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(userDisplayName)}&background=673de6&color=ffffff&bold=true&size=64`;

  // Filter grouped navigation items based on the logged-in user's roles
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (isSalesOnly) {
        return ['/', '/master-data', '/inventory', '/sales', '/reports'].includes(item.to);
      }
      return item.roles.length === 0 || hasAnyRole(...item.roles);
    }),
  })).filter((group) => group.items.length > 0);

  const renderNavLinks = (onItemClick) => (
    <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
      {visibleGroups.map((group) => (
        <div key={group.heading}>
          <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8c85ff]/55">
            {group.heading}
          </div>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const pendingCount = pendingCounts[item.to] || 0;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={onItemClick}
                  className={({ isActive }) =>
                    `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all ${
                      isActive
                        ? 'bg-[#673de6]/22 text-white font-semibold ring-1 ring-inset ring-[#8c85ff]/40 shadow-[0_0_20px_rgba(103,61,230,0.22)]'
                        : 'text-slate-300/80 hover:bg-white/[0.06] hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-[#8c85ff] to-[#673de6]" />
                      )}
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          isActive ? 'text-[#a89eff]' : 'text-slate-400 group-hover:text-[#a89eff]'
                        }`}
                      />
                      <span className="truncate flex-1">{item.label}</span>
                      {pendingCount > 0 && (
                        <span
                          className="relative flex h-2.5 w-2.5 shrink-0"
                          title={`${pendingCount} pending action${pendingCount === 1 ? '' : 's'}`}
                          aria-label={`${pendingCount} pending actions`}
                        >
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#fc5185] opacity-75" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#fc5185] shadow-[0_0_9px_rgba(252,81,133,0.95)]" />
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#f5f4fa]">
      {/* Desktop Jet-Obsidian Sidebar with Purple Aura */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:sticky lg:top-0 lg:h-screen bg-[#0b0a10] text-white shrink-0 border-r border-white/[0.08] shadow-2xl overflow-hidden">
        {/* Top Purple Ambient Brand Header */}
        <div className="relative flex items-center gap-3 px-5 h-16 border-b border-white/[0.08] bg-gradient-to-r from-[#673de6]/30 via-[#2f147d]/20 to-transparent">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7c5cff] to-[#5025d1] flex items-center justify-center shadow-lg shadow-[#673de6]/40 shrink-0 ring-1 ring-[#b8a6ff]/35">
            <Cpu className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold tracking-tight text-[15px] leading-none truncate text-white">
              {settings.companyName} <span className="text-[#8c85ff]">ERP</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1 truncate">{settings.companyTagline}</div>
          </div>
        </div>

        {renderNavLinks(undefined)}

        {/* Sidebar Footer Account Card */}
        <div className="p-3 border-t border-white/[0.08] bg-white/[0.02] space-y-1.5">
          <NavLink
            to="/profile"
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                isActive ? 'bg-[#673de6]/20 text-white' : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`
            }
          >
            <div className="relative shrink-0">
              <UserCircle className="w-5 h-5 text-[#8c85ff]" />
              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#8c85ff] ring-2 ring-[#0b0a10]" />
            </div>
            <div className="truncate">
              <div className="text-xs font-semibold text-white truncate">{userDisplayName}</div>
              <div className="text-[10px] font-semibold text-[#8c85ff] truncate">
                {(user?.roles || []).join(', ')}
              </div>
            </div>
          </NavLink>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-[#ff7ca3] hover:bg-[#fc5185]/15 hover:text-[#ffa5bf] transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-[#09080f]/75 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 w-64 h-screen bg-[#0b0a10] text-white flex flex-col shadow-2xl border-r border-white/10">
            <div className="flex items-center justify-between px-5 h-16 border-b border-white/[0.08] bg-gradient-to-r from-[#673de6]/30 to-transparent">
              <div className="flex items-center gap-2.5 truncate">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#7c5cff] to-[#5025d1] flex items-center justify-center shrink-0">
                  <Cpu className="w-4 h-4 text-white" />
                </div>
                <span className="font-extrabold text-sm truncate">
                  {settings.companyName} <span className="text-[#8c85ff]">ERP</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks(() => setSidebarOpen(false))}
            <div className="p-3 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-[#ff7ca3] hover:bg-[#fc5185]/15"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Crisp Frosted-Glass Topbar */}
        <header className="h-16 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight leading-tight truncate">
                  {activeMeta.title}
                </h1>
                <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                  Live Plant
                </span>
              </div>
              <div className="text-[11px] sm:text-xs text-slate-500 truncate hidden sm:block mt-0.5">
                {activeDescription}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell />

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200/80 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700 hover:bg-indigo-50/50 transition"
              title={`Switch to ${settings.theme === 'dark' ? 'Light' : 'Dark'} Mode`}
              aria-label="Toggle theme"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            <NavLink
              to="/profile"
              className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white pl-1.5 pr-3 py-1 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 transition"
              title="Open Profile"
            >
              <img
                src={avatarUrl}
                alt={userDisplayName}
                className="w-7 h-7 rounded-lg object-cover ring-2 ring-indigo-500/25 shrink-0"
              />
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-semibold text-slate-800 max-w-[130px] truncate">{userDisplayName}</div>
                <div className="text-[10px] font-bold text-indigo-600 truncate">
                  {(user?.roles || [])[0] || user?.username}
                </div>
              </div>
            </NavLink>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 pt-5 pb-8 max-w-[1600px] w-full mx-auto">
          <Suspense
            fallback={
              <div className="flex items-center justify-center min-h-[45vh]">
                <div className="flex items-center gap-2.5 rounded-2xl bg-white border border-slate-200 px-5 py-3 shadow-xs text-xs font-semibold text-slate-600">
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
                  Loading module...
                </div>
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
