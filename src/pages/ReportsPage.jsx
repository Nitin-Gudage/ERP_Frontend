import React, { useCallback, useEffect, useState } from 'react';
import { Download, Search, RefreshCw } from 'lucide-react';
import { reportsApi, auditApi } from '../api/erpApi';
import { invalidateResources } from '../services/httpClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDebouncedValue } from '../utils/statePatch';
import {
  exportToCsv,
  extractErrorMessage,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatQty,
} from '../utils/formatters';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';

const REPORT_TABS = [
  { key: 'currentStock', label: 'Current Stock', roles: ['ADMIN', 'MANAGER', 'WAREHOUSE', 'PRODUCTION', 'QA'], paginated: true, dateFilter: false },
  { key: 'lowStock', label: 'Low Stock', roles: ['ADMIN', 'MANAGER', 'WAREHOUSE', 'PRODUCTION'], paginated: false, dateFilter: false },
  { key: 'warehouseInventory', label: 'Warehouse Valuation', roles: ['ADMIN', 'MANAGER', 'WAREHOUSE'], paginated: false, dateFilter: false },
  { key: 'productStock', label: 'Product-Wise Stock', roles: ['ADMIN', 'MANAGER', 'WAREHOUSE', 'PRODUCTION'], paginated: false, dateFilter: false },
  { key: 'purchases', label: 'Purchases', roles: ['ADMIN', 'MANAGER'], paginated: true, dateFilter: true },
  { key: 'sales', label: 'Sales', roles: ['ADMIN', 'MANAGER', 'SALES'], paginated: true, dateFilter: true },
  { key: 'production', label: 'Production', roles: ['ADMIN', 'MANAGER', 'PRODUCTION', 'QA'], paginated: true, dateFilter: true },
  { key: 'rawMaterialConsumption', label: 'Material Consumption', roles: ['ADMIN', 'MANAGER', 'PRODUCTION'], paginated: true, dateFilter: true },
  { key: 'stockTransactions', label: 'Stock Transactions', roles: ['ADMIN', 'MANAGER', 'WAREHOUSE'], paginated: true, dateFilter: true, timestampFilter: true },
  { key: 'approvalHistory', label: 'Approval History', roles: ['ADMIN', 'MANAGER'], paginated: true, dateFilter: true, timestampFilter: true },
  { key: 'auditLogs', label: 'Audit Logs', roles: ['ADMIN', 'MANAGER'], paginated: true, dateFilter: true, timestampFilter: true },
  { key: 'authHistory', label: 'Login / Logout History', roles: ['ADMIN'], paginated: true, dateFilter: true, timestampFilter: true },
];

export default function ReportsPage() {
  const { hasAnyRole, isSalesOnly } = useAuth();
  const toast = useToast();

  const visibleTabs = REPORT_TABS.filter((t) => hasAnyRole(...t.roles));
  const [activeKey, setActiveKey] = useState(visibleTabs[0]?.key || 'currentStock');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [auditModuleFilter, setAuditModuleFilter] = useState('');
  const [authActionFilter, setAuthActionFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState([]);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(false);

  const activeMeta = REPORT_TABS.find((t) => t.key === activeKey);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        search: debouncedSearch.trim() || undefined,
      };
      if (activeMeta?.paginated) {
        params.page = page;
        params.size = 20;
      }
      if (activeMeta?.dateFilter) {
        if (activeMeta?.timestampFilter) {
          if (fromDate) params.fromDate = `${fromDate}T00:00:00`;
          if (toDate) params.toDate = `${toDate}T23:59:59`;
        } else {
          if (fromDate) params.fromDate = fromDate;
          if (toDate) params.toDate = toDate;
        }
      }

      const res =
        activeKey === 'authHistory'
          ? await auditApi.authHistory({ ...params, action: authActionFilter || undefined })
          : activeKey === 'auditLogs'
          ? await auditApi.logs({ ...params, module: auditModuleFilter || undefined })
          : activeKey === 'approvalHistory'
          ? await auditApi.approvals(params)
          : await reportsApi[activeKey](params);
      if (activeMeta?.paginated) {
        setPageData(res);
        setRows(res?.content || []);
      } else {
        setPageData(null);
        setRows(res || []);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeKey, activeMeta, page, debouncedSearch, fromDate, toDate, auditModuleFilter, authActionFilter, toast]);

  const handleManualRefresh = () => {
    invalidateResources(['reports', 'audit', 'inventory', 'sales', 'purchases', 'production']);
    loadReport();
  };

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const columnsMap = {
    currentStock: [
      { key: 'productCode', header: 'Code' },
      { key: 'productName', header: 'Product' },
      { key: 'warehouseName', header: 'Warehouse' },
      { key: 'quantityOnHand', header: 'On Hand', align: 'right', render: (r) => `${formatQty(r.quantityOnHand)} ${r.unitSymbol}` },
      { key: 'reservedQuantity', header: 'Reserved', align: 'right', render: (r) => formatQty(r.reservedQuantity) },
      { key: 'availableQuantity', header: 'Available', align: 'right', render: (r) => formatQty(r.availableQuantity) },
      { key: 'stockValue', header: 'Value', align: 'right', render: (r) => formatCurrency(r.stockValue) },
    ],
    lowStock: [
      { key: 'productCode', header: 'Code' },
      { key: 'productName', header: 'Product' },
      { key: 'productType', header: 'Type', render: (r) => <StatusBadge status={r.productType} /> },
      { key: 'totalAvailableQuantity', header: 'Available', align: 'right', render: (r) => `${formatQty(r.totalAvailableQuantity)} ${r.unitSymbol}` },
      { key: 'minimumStock', header: 'Min Stock', align: 'right', render: (r) => formatQty(r.minimumStock) },
      { key: 'shortageQuantity', header: 'Shortage', align: 'right', render: (r) => <span className="font-semibold text-rose-600">{formatQty(r.shortageQuantity)}</span> },
    ],
    warehouseInventory: [
      { key: 'warehouseCode', header: 'Code' },
      { key: 'warehouseName', header: 'Warehouse' },
      { key: 'location', header: 'Location' },
      { key: 'distinctProductsCount', header: 'SKUs', align: 'right' },
      { key: 'totalQuantityOnHand', header: 'Total On Hand', align: 'right', render: (r) => formatQty(r.totalQuantityOnHand) },
      { key: 'totalReservedQuantity', header: 'Reserved', align: 'right', render: (r) => formatQty(r.totalReservedQuantity) },
      { key: 'totalInventoryValue', header: 'Valuation', align: 'right', render: (r) => <span className="font-bold text-indigo-700">{formatCurrency(r.totalInventoryValue)}</span> },
    ],
    productStock: [
      { key: 'productCode', header: 'Code' },
      { key: 'productName', header: 'Product' },
      { key: 'productType', header: 'Type', render: (r) => <StatusBadge status={r.productType} /> },
      { key: 'categoryName', header: 'Category' },
      { key: 'totalQuantityOnHand', header: 'On Hand', align: 'right', render: (r) => `${formatQty(r.totalQuantityOnHand)} ${r.unitSymbol}` },
      { key: 'totalAvailableQuantity', header: 'Available', align: 'right', render: (r) => formatQty(r.totalAvailableQuantity) },
      { key: 'totalStockValue', header: 'Stock Value', align: 'right', render: (r) => formatCurrency(r.totalStockValue) },
      { key: 'lowStock', header: 'Alert', render: (r) => (r.lowStock ? <StatusBadge status="CANCELLED" label="LOW STOCK" /> : <StatusBadge status="ACTIVE" label="OK" />) },
    ],
    purchases: [
      { key: 'poNumber', header: 'PO #' },
      { key: 'supplierName', header: 'Supplier' },
      { key: 'orderDate', header: 'Order Date', render: (r) => formatDate(r.orderDate) },
      { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
      { key: 'subtotal', header: 'Subtotal', align: 'right', render: (r) => formatCurrency(r.subtotal) },
      { key: 'taxAmount', header: 'Tax', align: 'right', render: (r) => formatCurrency(r.taxAmount) },
      { key: 'grandTotal', header: 'Grand Total', align: 'right', render: (r) => <span className="font-semibold">{formatCurrency(r.grandTotal)}</span> },
    ],
    sales: [
      { key: 'soNumber', header: 'SO #' },
      { key: 'customerName', header: 'Customer' },
      ...(!isSalesOnly ? [{ key: 'createdByUsername', header: 'Sales User' }] : []),
      { key: 'warehouseName', header: 'Warehouse' },
      { key: 'orderDate', header: 'Order Date', render: (r) => formatDate(r.orderDate) },
      { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
      {
        key: 'deleteReviewedByUsername',
        header: 'Deletion Audit',
        render: (r) =>
          r.status === 'DELETED'
            ? `Approved by ${r.deleteReviewedByUsername || 'Manager'}${r.deleteReason ? ` (${r.deleteReason})` : ''}`
            : r.deleteRequestStatus === 'PENDING'
            ? 'Approval Pending'
            : '—',
      },
      { key: 'grandTotal', header: 'Grand Total', align: 'right', render: (r) => <span className="font-semibold">{formatCurrency(r.grandTotal)}</span> },
    ],
    production: [
      { key: 'productionOrderNumber', header: 'Order #' },
      { key: 'finishedProductName', header: 'Finished Product' },
      { key: 'bomCode', header: 'BOM' },
      { key: 'productionDate', header: 'Date', render: (r) => formatDate(r.productionDate) },
      { key: 'plannedQuantity', header: 'Planned', align: 'right', render: (r) => formatQty(r.plannedQuantity) },
      { key: 'producedQuantity', header: 'Accepted', align: 'right', render: (r) => <span className="text-emerald-700 font-semibold">{formatQty(r.producedQuantity)}</span> },
      { key: 'rejectedQuantity', header: 'Rejected', align: 'right', render: (r) => <span className="text-rose-600">{formatQty(r.rejectedQuantity)}</span> },
      { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    ],
    rawMaterialConsumption: [
      { key: 'productionOrderNumber', header: 'Prod Order #' },
      { key: 'productionDate', header: 'Date', render: (r) => formatDate(r.productionDate) },
      { key: 'finishedProductName', header: 'Finished Product' },
      { key: 'rawMaterialName', header: 'Raw Material' },
      { key: 'plannedQuantity', header: 'Planned', align: 'right', render: (r) => `${formatQty(r.plannedQuantity)} ${r.unitSymbol}` },
      { key: 'issuedQuantity', header: 'Issued', align: 'right', render: (r) => formatQty(r.issuedQuantity) },
      { key: 'actualConsumedQuantity', header: 'Actual', align: 'right', render: (r) => <span className="font-semibold">{formatQty(r.actualConsumedQuantity)}</span> },
      { key: 'varianceQuantity', header: 'Variance', align: 'right', render: (r) => formatQty(r.varianceQuantity) },
    ],
    stockTransactions: [
      { key: 'createdAt', header: 'Timestamp', render: (r) => formatDateTime(r.createdAt) },
      { key: 'transactionNumber', header: 'Tx #' },
      { key: 'transactionType', header: 'Type', render: (r) => <StatusBadge status={r.transactionType} /> },
      { key: 'productName', header: 'Product' },
      { key: 'warehouseName', header: 'Warehouse' },
      { key: 'quantity', header: 'Qty Delta', align: 'right', render: (r) => `${formatQty(r.quantity)} ${r.unitSymbol}` },
      { key: 'updatedStock', header: 'Updated Stock', align: 'right', render: (r) => formatQty(r.updatedStock) },
      { key: 'createdByUsername', header: 'By' },
    ],
    approvalHistory: [
      { key: 'actedAt', header: 'Timestamp', render: (r) => formatDateTime(r.actedAt) },
      { key: 'entityType', header: 'Entity', render: (r) => <span className="font-mono text-xs font-semibold text-slate-700">{r.entityType}</span> },
      { key: 'documentNumber', header: 'Document #', render: (r) => <span className="font-mono text-xs font-semibold text-indigo-700">{r.documentNumber}</span> },
      { key: 'action', header: 'Action', render: (r) => <StatusBadge status={r.action} /> },
      {
        key: 'transition',
        header: 'Status Transition',
        render: (r) => (
          <span className="text-xs text-slate-600">
            <span className="font-mono">{r.fromStatus || '—'}</span> → <span className="font-mono font-semibold text-slate-900">{r.toStatus || '—'}</span>
          </span>
        ),
      },
      { key: 'actedByUsername', header: 'Reviewed By', render: (r) => <span className="font-medium text-slate-800">{r.actedByUsername}</span> },
      { key: 'remarks', header: 'Remarks', render: (r) => <span className="text-xs text-slate-600">{r.remarks || '—'}</span> },
    ],
    auditLogs: [
      { key: 'performedAt', header: 'Timestamp', render: (r) => formatDateTime(r.performedAt) },
      { key: 'module', header: 'Module', render: (r) => <span className="font-mono text-xs font-semibold text-slate-700">{r.module}</span> },
      { key: 'action', header: 'Action', render: (r) => <StatusBadge status={r.action} /> },
      { key: 'documentNumber', header: 'Document #', render: (r) => <span className="font-mono text-xs font-semibold text-indigo-700">{r.documentNumber || '—'}</span> },
      { key: 'performedByUsername', header: 'User', render: (r) => <span className="font-medium text-slate-800">{r.performedByUsername}</span> },
      { key: 'details', header: 'Details', render: (r) => <span className="text-xs text-slate-600">{r.details || '—'}</span> },
    ],
    authHistory: [
      { key: 'performedAt', header: 'Timestamp', render: (r) => formatDateTime(r.performedAt) },
      { key: 'documentNumber', header: 'Emp Code', render: (r) => <span className="font-mono text-xs font-semibold text-indigo-700">{r.documentNumber || '—'}</span> },
      { key: 'performedByUsername', header: 'Username', render: (r) => <span className="font-semibold text-slate-800">{r.performedByUsername}</span> },
      { key: 'action', header: 'Event', render: (r) => <StatusBadge status={r.action} /> },
      { key: 'details', header: 'Session Details', render: (r) => <span className="text-xs text-slate-600">{r.details || '—'}</span> },
    ],
  };

  const handleExport = () => {
    const cols = (columnsMap[activeKey] || []).map((c) => ({ label: c.header, accessor: c.key }));
    exportToCsv(`erp-report-${activeKey}.csv`, rows, cols);
    toast.success(`Exported ${rows.length} rows to CSV`);
  };

  return (
    <div>
      <PageHeader
        title="Analytical Reports"
        subtitle="Query operational, valuation, consumption, and audit reports with date filters and CSV export"
        actions={
          <>
            <button
              type="button"
              onClick={handleManualRefresh}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleExport}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </>
        }
      />

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 mb-5 pb-3">
        {visibleTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setActiveKey(t.key);
              setPage(0);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeKey === t.key
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        {activeKey !== 'warehouseInventory' && (
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder={
                activeKey === 'authHistory'
                  ? 'Search username, emp code, IP...'
                  : 'Filter report...'
              }
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
        )}
        {activeKey === 'authHistory' && (
          <select
            value={authActionFilter}
            onChange={(e) => {
              setAuthActionFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="">All Auth Events</option>
            <option value="LOGIN">Login</option>
            <option value="LOGOUT">Logout</option>
            <option value="LOGIN_FAILED">Failed Login</option>
          </select>
        )}
        {activeKey === 'auditLogs' && (
          <select
            value={auditModuleFilter}
            onChange={(e) => {
              setAuditModuleFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="">All Modules</option>
            <option value="AUTH">Auth (Login / Logout)</option>
            <option value="SALES_ORDER">Sales Order</option>
            <option value="PRODUCTION_ORDER">Production Order</option>
            <option value="PURCHASE_REQUISITION">Purchase Requisition</option>
            <option value="PURCHASE_ORDER">Purchase Order</option>
            <option value="DISPATCH">Dispatch</option>
          </select>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <span>Start Date</span>
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(0);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-700"
              title="Start Date"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <span>End Date</span>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(0);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-700"
              title="End Date"
            />
          </label>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
                setPage(0);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <DataTable
        columns={columnsMap[activeKey] || []}
        data={rows}
        loading={loading}
        pageData={pageData}
        onPageChange={activeMeta?.paginated ? setPage : undefined}
        rowKey={activeKey === 'warehouseInventory' ? 'warehouseId' : activeKey === 'lowStock' || activeKey === 'productStock' ? 'productId' : 'id'}
      />
    </div>
  );
}
