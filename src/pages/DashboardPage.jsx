import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Factory,
  ShoppingCart,
  IndianRupee,
  Boxes,
  Package,
  Calendar,
  RefreshCw,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Receipt,
  Clock,
  CheckCircle2,
  FileEdit,
  Plus,
} from 'lucide-react';
import { dashboardApi } from '../api/erpApi';
import { invalidateResources } from '../services/httpClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatCurrency, formatDate, formatQty } from '../utils/formatters';
import { ProductionVsSalesBarChart, DonutBreakdownChart } from '../components/DashboardCharts';
import StatusBadge from '../components/StatusBadge';

const PRODUCT_DONUT_COLORS = ['#2563eb', '#16a34a', '#facc15', '#8b5cf6', '#f97316', '#94a3b8'];

const ORDER_STATUS_COLORS = {
  PENDING: '#f97316',
  IN_PRODUCTION: '#2563eb',
  READY_TO_DISPATCH: '#14b8a6',
  DISPATCHED: '#8b5cf6',
  DELIVERED: '#16a34a',
};

const ACTIVITY_DOT_STYLES = {
  blue: 'bg-blue-500',
  green: 'bg-emerald-500',
  red: 'bg-rose-500',
  amber: 'bg-amber-500',
};

function formatInrWhole(value) {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return '₹ 0';
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(num));
  return `₹ ${formatted}`;
}

function formatTodayHeaderDate() {
  const now = new Date();
  const weekday = now.toLocaleDateString('en-GB', { weekday: 'short' });
  const day = now.toLocaleDateString('en-GB', { day: '2-digit' });
  const month = now.toLocaleDateString('en-GB', { month: 'short' });
  const year = now.getFullYear();
  return `${weekday}, ${day} ${month} ${year}`;
}

function formatActivityTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (isToday) {
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) +
    ', ' +
    d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function getSalesStatusBadgeClass(statusLabel = '') {
  const key = statusLabel.toLowerCase();
  if (key.includes('confirm') || key.includes('deliver')) {
    return 'bg-emerald-100/80 text-emerald-700';
  }
  if (key.includes('production')) {
    return 'bg-sky-100/80 text-sky-700';
  }
  if (key.includes('ready') || key.includes('dispatch')) {
    return 'bg-violet-100/80 text-violet-700';
  }
  if (key.includes('reject') || key.includes('cancel') || key.includes('delete')) {
    return 'bg-rose-100/85 text-rose-700';
  }
  return 'bg-amber-100/85 text-amber-800';
}

function getScheduleStatusBadgeClass(displayStatus = '') {
  const key = displayStatus.toLowerCase();
  if (key === 'completed') {
    return 'bg-emerald-100/80 text-emerald-700';
  }
  if (key === 'in progress') {
    return 'bg-amber-100/85 text-amber-800';
  }
  return 'bg-rose-100/85 text-rose-700';
}

function TrendLine({ percent, periodLabel, showPlusSign = false }) {
  const val = Number(percent ?? 0);
  const isNegative = val < 0;
  const absVal = Math.abs(val);
  const formattedPct = Number.isInteger(absVal) ? `${absVal}%` : `${absVal.toFixed(1)}%`;

  return (
    <div className="mt-1.5 flex items-center gap-1 text-[10.5px] leading-none whitespace-nowrap">
      <span
        className={`inline-flex items-center gap-0.5 font-semibold shrink-0 ${
          isNegative ? 'text-rose-600' : 'text-emerald-600'
        }`}
      >
        {isNegative ? (
          <ArrowDown className="w-3 h-3 stroke-[2.5]" />
        ) : (
          <ArrowUp className="w-3 h-3 stroke-[2.5]" />
        )}
        {showPlusSign && !isNegative ? `+${formattedPct}` : formattedPct}
      </span>
      <span className="text-slate-500 truncate">{periodLabel}</span>
    </div>
  );
}

export default function DashboardPage() {
  const { user, isSalesOnly, hasAnyRole } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [summary, setSummary] = useState(null);
  const [salesSummary, setSalesSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const firstName = useMemo(() => {
    const raw = user?.firstName || user?.fullName || user?.username || 'there';
    return String(raw).trim().split(/\s+/)[0];
  }, [user]);

  const todayFormatted = useMemo(() => formatTodayHeaderDate(), []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      if (isSalesOnly) {
        const salesData = await dashboardApi.salesSummary();
        setSalesSummary(salesData);
      } else {
        const sumData = await dashboardApi.summary();
        setSummary(sumData);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load dashboard'));
    } finally {
      setLoading(false);
    }
  }, [isSalesOnly, toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleManualRefresh = () => {
    invalidateResources(['dashboard', 'sales', 'production', 'inventory', 'audit']);
    loadDashboard();
  };

  // =========================================================================
  // Sales-Only Dashboard (styled harmoniously with the new dashboard design)
  // =========================================================================
  if (isSalesOnly) {
    const salesCards = [
      {
        label: 'My Sales Orders',
        value: formatQty(salesSummary?.totalMyOrders ?? 0, 0),
        icon: Receipt,
        cardBg: 'bg-sky-50 border-sky-200/70',
        iconBg: 'bg-sky-100/80 text-blue-600',
        titleColor: 'text-blue-700',
        sub: salesSummary?.deletedOrders
          ? `${salesSummary.deletedOrders} deleted after approval`
          : 'Total tracked orders',
        to: '/sales',
      },
      {
        label: 'Confirmed / Active',
        value: formatQty(
          (salesSummary?.confirmedOrders ?? 0) + (salesSummary?.partiallyDeliveredOrders ?? 0),
          0
        ),
        icon: Clock,
        cardBg: 'bg-violet-50 border-violet-200/70',
        iconBg: 'bg-violet-100/80 text-violet-600',
        titleColor: 'text-violet-700',
        sub: `${salesSummary?.confirmedOrders ?? 0} Confirmed • ${salesSummary?.partiallyDeliveredOrders ?? 0} Partial`,
        to: '/sales?status=CONFIRMED',
      },
      {
        label: 'Delivered Orders',
        value: formatQty(salesSummary?.deliveredOrders ?? 0, 0),
        icon: CheckCircle2,
        cardBg: 'bg-emerald-50/80 border-emerald-200/70',
        iconBg: 'bg-emerald-100/80 text-emerald-600',
        titleColor: 'text-emerald-700',
        sub: 'Completed deliveries',
        to: '/sales?status=COMPLETED',
      },
      {
        label: 'Draft Orders',
        value: formatQty(salesSummary?.draftOrders ?? 0, 0),
        icon: FileEdit,
        cardBg: 'bg-amber-50/80 border-amber-200/70',
        iconBg: 'bg-amber-100/85 text-amber-600',
        titleColor: 'text-amber-700',
        sub: 'Pending confirmation',
        to: '/sales?status=DRAFT',
      },
    ];

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 leading-tight">
              Dashboard
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Welcome back, {firstName}! Here&apos;s what&apos;s happening with your sales orders today.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{todayFormatted}</span>
            </div>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={loading}
              title="Refresh Dashboard"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200/80 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-indigo-600 shadow-xs transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <Link
              to="/sales"
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 text-xs font-semibold shadow-xs transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Manage Orders
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {salesCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.label}
                to={card.to}
                className={`group flex items-center gap-3.5 rounded-2xl border p-4 shadow-xs hover:shadow-md transition-all ${card.cardBg}`}
              >
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-semibold truncate ${card.titleColor}`}>{card.label}</p>
                  <p className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums leading-none">
                    {loading && !salesSummary ? '...' : card.value}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-500 truncate">{card.sub}</p>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100">
            <h2 className="text-[15px] font-bold text-slate-900">Recent Sales Orders</h2>
            <Link
              to="/sales"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-5">#</th>
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-4">Warehouse</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Order Date</th>
                  <th className="py-2.5 px-5 text-right">Order Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading && !salesSummary ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Loading recent sales orders...
                    </td>
                  </tr>
                ) : (salesSummary?.recentOrders || []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      You have not created any sales orders yet.
                    </td>
                  </tr>
                ) : (
                  (salesSummary?.recentOrders || []).map((so) => (
                    <tr
                      key={so.id}
                      onClick={() => navigate(`/sales?search=${encodeURIComponent(so.soNumber || '')}`)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-5 font-semibold text-blue-600 whitespace-nowrap">
                        {so.soNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">{so.customerName}</td>
                      <td className="py-3 px-4 text-slate-600">{so.warehouseName || '—'}</td>
                      <td className="py-3 px-4">
                        <StatusBadge status={so.status} />
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {formatDate(so.orderDate)}
                      </td>
                      <td className="py-3 px-5 text-right font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(so.grandTotal)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // Main Plant / Executive Dashboard (ADMIN, MANAGER, PRODUCTION, QA, WAREHOUSE)
  // =========================================================================
  const canOpenSales = hasAnyRole('ADMIN', 'MANAGER', 'SALES', 'WAREHOUSE');
  const canOpenProduction = hasAnyRole('ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE');
  const canOpenLowStock = hasAnyRole('ADMIN', 'MANAGER', 'WAREHOUSE', 'PRODUCTION');
  const canOpenReports = hasAnyRole('ADMIN', 'MANAGER', 'SALES', 'PRODUCTION', 'QA', 'WAREHOUSE');

  const salesRoute = hasAnyRole('ADMIN', 'MANAGER', 'SALES')
    ? '/sales'
    : hasAnyRole('WAREHOUSE')
    ? '/purchases?tab=sales'
    : null;
  const lowStockRoute = canOpenLowStock ? '/inventory?tab=low' : '/inventory?tab=stock';

  const kpiCards = [
    {
      label: 'Total Production',
      value: formatQty(summary?.totalProductionUnits ?? 0, 0),
      icon: Factory,
      cardBg: 'bg-emerald-50/80 border-emerald-200/70',
      iconBg: 'bg-emerald-100/80 text-emerald-600',
      titleColor: 'text-slate-700',
      trend: { percent: summary?.productionGrowthPercent ?? 0, periodLabel: 'from last week' },
      to: canOpenProduction ? '/production' : null,
    },
    {
      label: 'Sales Orders',
      value: formatQty(summary?.totalSalesOrders ?? 0, 0),
      icon: ShoppingCart,
      cardBg: 'bg-sky-50 border-sky-200/70',
      iconBg: 'bg-sky-100/80 text-blue-600',
      titleColor: 'text-blue-700',
      trend: { percent: summary?.salesOrdersGrowthPercent ?? 0, periodLabel: 'from last week' },
      to: salesRoute,
    },
    {
      label: 'Total Revenue',
      value: formatInrWhole(summary?.totalRevenue ?? 0),
      icon: IndianRupee,
      cardBg: 'bg-amber-50/80 border-amber-200/70',
      iconBg: 'bg-amber-100/85 text-amber-600',
      titleColor: 'text-slate-700',
      trend: {
        percent: summary?.revenueGrowthPercent ?? 0,
        periodLabel: 'from last month',
        showPlusSign: true,
      },
      to: canOpenReports ? '/reports' : null,
    },
    {
      label: 'Raw Material Stock',
      value: formatQty(summary?.totalRawMaterialStock ?? 0, 0),
      icon: Boxes,
      cardBg: 'bg-violet-50 border-violet-200/70',
      iconBg: 'bg-violet-100/80 text-indigo-600',
      titleColor: 'text-slate-700',
      trend: { percent: summary?.rawMaterialStockChangePercent ?? 0, periodLabel: 'from last week' },
      to: '/inventory?tab=stock',
    },
    {
      label: 'Products',
      value: formatQty(summary?.totalFinishedGoods ?? summary?.totalProducts ?? 0, 0),
      icon: Package,
      cardBg: 'bg-rose-50/80 border-rose-200/70',
      iconBg: 'bg-rose-100/85 text-rose-600',
      titleColor: 'text-slate-700',
      subText: 'Active Products',
      to: '/master-data?tab=products',
    },
  ];

  const productDonutItems = useMemo(
    () =>
      (summary?.productWiseProduction || []).map((item, idx) => ({
        key: item.productId ?? `prod-${idx}`,
        label: item.productName,
        value: item.quantity,
        percentage: item.percentage,
        color: PRODUCT_DONUT_COLORS[idx % PRODUCT_DONUT_COLORS.length],
      })),
    [summary?.productWiseProduction]
  );

  const orderStatusDonutItems = useMemo(
    () =>
      (summary?.orderStatusBreakdown || []).map((item) => ({
        key: item.key,
        label: item.label,
        value: item.count,
        percentage: item.percentage,
        color: ORDER_STATUS_COLORS[item.key] || '#94a3b8',
      })),
    [summary?.orderStatusBreakdown]
  );

  const recentSalesOrders = summary?.recentSalesOrders || [];
  const stockAlerts = summary?.stockAlerts || [];
  const productionSchedule = summary?.productionSchedule || [];
  const recentActivities = summary?.recentActivities || [];

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 leading-tight">
            Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Welcome back, {firstName}! Here&apos;s what&apos;s happening in your factory today.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 shadow-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <span>{todayFormatted}</span>
          </div>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={loading}
            title="Refresh dashboard data"
            aria-label="Refresh dashboard data"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200/80 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-indigo-600 shadow-xs transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Row 1: 5 Soft-Tinted KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const content = (
            <>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className={`text-[11.5px] font-semibold truncate ${card.titleColor}`}>{card.label}</p>
                <p className="mt-1 text-[21px] font-extrabold tracking-tight text-slate-900 tabular-nums leading-tight truncate">
                  {loading && !summary ? '...' : card.value}
                </p>
                {card.trend ? (
                  <TrendLine
                    percent={card.trend.percent}
                    periodLabel={card.trend.periodLabel}
                    showPlusSign={card.trend.showPlusSign}
                  />
                ) : (
                  <p className="mt-1.5 text-[10.5px] font-medium text-slate-500 truncate leading-none">
                    {card.subText}
                  </p>
                )}
              </div>
            </>
          );

          if (card.to) {
            return (
              <Link
                key={card.label}
                to={card.to}
                className={`group flex items-center gap-2.5 rounded-2xl border px-3.5 py-3.5 shadow-xs hover:shadow-md transition-all ${card.cardBg}`}
              >
                {content}
              </Link>
            );
          }

          return (
            <div
              key={card.label}
              className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3.5 shadow-xs ${card.cardBg}`}
            >
              {content}
            </div>
          );
        })}
      </div>

      {/* Row 2: 3 Analytics Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr_1fr] gap-4">
        {/* Chart 1: Production vs Sales (Last 6 Months) */}
        <section className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-[14px] font-bold text-slate-900 truncate">
              Production vs Sales (Last 6 Months)
            </h2>
            <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-600" />
                Production
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Sales
              </span>
            </div>
          </div>
          <ProductionVsSalesBarChart
            data={summary?.monthlyProductionVsSales || []}
            loading={loading && !summary}
          />
        </section>

        {/* Chart 2: Product Wise Production */}
        <section className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between">
          <h2 className="text-[15px] font-bold text-slate-900 mb-2">Product Wise Production</h2>
          <DonutBreakdownChart
            items={productDonutItems}
            totalValue={summary?.productWiseTotalUnits ?? summary?.totalProductionUnits ?? 0}
            centerLabel="Units"
            colors={PRODUCT_DONUT_COLORS}
            emptyText="No production batches recorded yet"
            loading={loading && !summary}
          />
        </section>

        {/* Chart 3: Order Status */}
        <section className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-xs flex flex-col justify-between">
          <h2 className="text-[15px] font-bold text-slate-900 mb-2">Order Status</h2>
          <DonutBreakdownChart
            items={orderStatusDonutItems}
            totalValue={summary?.orderStatusTotalCount ?? summary?.totalSalesOrders ?? 0}
            centerLabel="Orders"
            emptyText="No active sales orders yet"
            loading={loading && !summary}
          />
        </section>
      </div>

      {/* Row 3: Recent Sales Orders + Low Stock Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-4">
        {/* Recent Sales Orders */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-4 flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">Recent Sales Orders</h2>
            {salesRoute && (
              <Link
                to={salesRoute}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                View All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-y border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">#</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3 text-right">Quantity</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Order Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading && !summary ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Loading recent sales orders...
                    </td>
                  </tr>
                ) : recentSalesOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No sales orders recorded yet.
                    </td>
                  </tr>
                ) : (
                  recentSalesOrders.map((so) => (
                    <tr
                      key={so.id}
                      onClick={() => {
                        if (canOpenSales && salesRoute) {
                          navigate(
                            salesRoute === '/sales'
                              ? `/sales?search=${encodeURIComponent(so.soNumber || '')}`
                              : salesRoute
                          );
                        }
                      }}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        canOpenSales && salesRoute ? 'cursor-pointer' : ''
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3 font-semibold text-blue-600 whitespace-nowrap">
                        {so.soNumber}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-800 max-w-[160px] truncate">
                        {so.customerName}
                      </td>
                      <td className="py-3 px-3 text-slate-600 max-w-[175px] truncate">
                        <span>{so.primaryProductName}</span>
                        {so.itemCount > 1 && (
                          <span className="ml-1 text-[10px] font-semibold text-slate-400">
                            +{so.itemCount - 1}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-slate-700 tabular-nums whitespace-nowrap">
                        {formatQty(so.totalQuantity, 0)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-semibold leading-none ${getSalesStatusBadgeClass(
                            so.statusLabel || so.status
                          )}`}
                        >
                          {so.statusLabel || so.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right text-slate-600 whitespace-nowrap">
                        {formatDate(so.orderDate)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Low Stock Alerts */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-4 flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">Low Stock Alerts</h2>
            <Link
              to={lowStockRoute}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-y border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Material</th>
                  <th className="py-2.5 px-3 text-right">Current Stock</th>
                  <th className="py-2.5 px-3 text-right">Reorder Level</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading && !summary ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      Loading stock alerts...
                    </td>
                  </tr>
                ) : stockAlerts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      All active stock thresholds are healthy.
                    </td>
                  </tr>
                ) : (
                  stockAlerts.map((item) => {
                    const isLow = item.status === 'LOW';
                    return (
                      <tr
                        key={item.productId}
                        onClick={() => navigate(lowStockRoute)}
                        className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                      >
                        <td
                          className="py-3 pl-5 pr-3 font-medium text-slate-800 max-w-[180px] truncate"
                          title={item.materialName}
                        >
                          {item.materialName}
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-slate-700 tabular-nums whitespace-nowrap">
                          {formatQty(item.currentStock, 0)}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-600 tabular-nums whitespace-nowrap">
                          {formatQty(item.reorderLevel, 0)}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-center min-w-[44px] rounded-md px-2.5 py-1 text-[11px] font-semibold leading-none ${
                              isLow
                                ? 'bg-rose-100/85 text-rose-700'
                                : 'bg-emerald-100/80 text-emerald-700'
                            }`}
                          >
                            {isLow ? 'Low' : 'Ok'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Row 4: Production Schedule (This Week) + Recent Activities */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-4">
        {/* Production Schedule (This Week) */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-4 flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">Production Schedule (This Week)</h2>
            {canOpenProduction && (
              <Link
                to="/production"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                View All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-y border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">#</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3 text-right">Planned Qty</th>
                  <th className="py-2.5 px-3 text-right">Completed</th>
                  <th className="py-2.5 px-3 min-w-[140px]">Progress</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading && !summary ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Loading production schedule...
                    </td>
                  </tr>
                ) : productionSchedule.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No production orders scheduled yet.
                    </td>
                  </tr>
                ) : (
                  productionSchedule.map((item) => {
                    const pct = Math.max(0, Math.min(100, Number(item.progressPercent ?? 0)));
                    const isComplete = pct >= 100 || item.displayStatus === 'Completed';
                    return (
                      <tr
                        key={item.id}
                        onClick={() => canOpenProduction && navigate('/production')}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          canOpenProduction ? 'cursor-pointer' : ''
                        }`}
                      >
                        <td className="py-3 pl-5 pr-3 font-semibold text-blue-600 whitespace-nowrap">
                          {item.productionOrderNumber}
                        </td>
                        <td
                          className="py-3 px-3 font-medium text-slate-800 max-w-[170px] truncate"
                          title={item.productName}
                        >
                          {item.productName}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-700 tabular-nums whitespace-nowrap">
                          {formatQty(item.plannedQuantity, 0)}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-700 tabular-nums whitespace-nowrap">
                          {formatQty(item.completedQuantity, 0)}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex-1 h-2 rounded-full bg-slate-200/70 overflow-hidden min-w-[76px]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  isComplete ? 'bg-emerald-500' : 'bg-blue-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-8 text-right text-[11px] font-semibold text-slate-600 tabular-nums">
                              {pct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-semibold leading-none ${getScheduleStatusBadgeClass(
                              item.displayStatus
                            )}`}
                          >
                            {item.displayStatus}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent Activities */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="px-5 py-4 flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-slate-900">Recent Activities</h2>
            {canOpenReports && (
              <Link
                to="/reports"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                View All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-y border-slate-100 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pl-5 pr-3 w-[110px]">Time</th>
                  <th className="py-2.5 pl-2 pr-5">Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading && !summary ? (
                  <tr>
                    <td colSpan={2} className="py-8 text-center text-slate-400">
                      Loading recent activities...
                    </td>
                  </tr>
                ) : recentActivities.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-8 text-center text-slate-400">
                      No recent plant activity recorded yet.
                    </td>
                  </tr>
                ) : (
                  recentActivities.map((act, idx) => (
                    <tr key={`${act.id ?? 'act'}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 pl-5 pr-3 text-slate-500 whitespace-nowrap align-top">
                        {formatActivityTime(act.timestamp)}
                      </td>
                      <td className="py-3 pl-2 pr-5 text-slate-700 align-top">
                        <div className="flex items-start gap-2">
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                              ACTIVITY_DOT_STYLES[act.tone] || ACTIVITY_DOT_STYLES.blue
                            }`}
                          />
                          <span className="leading-snug">{act.description}</span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
