import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Eye, CheckCircle2, Play, PackageMinus, Flag, XCircle, ClipboardCheck, Ban, ShoppingCart, Layers } from 'lucide-react';
import { productionApi, productsApi, warehousesApi, requisitionsApi } from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatDate, formatDateTime, formatQty, todayIso, currentMonthLabel, isInCurrentMonth } from '../utils/formatters';
import { useDebouncedValue, patchPageRow, removePageRow } from '../utils/statePatch';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function ProductionPage() {
  const { hasAnyRole } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const canManage = hasAnyRole('PRODUCTION');
  const canApprove = hasAnyRole('ADMIN', 'MANAGER');
  const canIssue = hasAnyRole('PRODUCTION');

  const initialTab = searchParams.get('tab') === 'history' ? 'history' : 'pending';
  const [activeTab, setActiveTab] = useState(initialTab); // 'pending' | 'history'

  useEffect(() => {
    const requested = searchParams.get('tab');
    if (requested === 'pending' || requested === 'history') {
      setActiveTab(requested);
      setPage(0);
    }
  }, [searchParams]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [tabRows, setTabRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const [finishedGoods, setFinishedGoods] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    finishedProductId: '',
    warehouseId: '',
    plannedQuantity: '10',
    productionDate: todayIso(),
    expectedCompletionDate: '',
    planImmediately: true,
    remarks: '',
  });

  const [detailOrder, setDetailOrder] = useState(null);
  const [materialCheckData, setMaterialCheckData] = useState(null);
  const [completeOrder, setCompleteOrder] = useState(null);
  const [completeForm, setCompleteForm] = useState({ producedQuantity: '', rejectedQuantity: '0', productionLine: '', remarks: '' });

  const [consumptionOrder, setConsumptionOrder] = useState(null);
  const [consumptionItems, setConsumptionItems] = useState([]);

  const [rejectOrder, setRejectOrder] = useState(null);
  const [rejectMode, setRejectMode] = useState('ORDER'); // 'ORDER' or 'COMPLETION'
  const [rejectReason, setRejectReason] = useState('');

  const loadLookups = useCallback(async () => {
    try {
      const [fgRes, whRes] = await Promise.all([
        productsApi.list({ page: 0, size: 200, productType: 'FINISHED_GOOD', active: true }),
        warehousesApi.list({ page: 0, size: 100, active: true }),
      ]);
      setFinishedGoods(fgRes?.content || []);
      setWarehouses(whRes?.content || []);
    } catch {
      // ignore
    }
  }, []);

  const CLOSED_STATUSES = ['COMPLETED', 'CANCELLED', 'REJECTED'];

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'history') {
        const res = await productionApi.list({
          page: 0,
          size: 200,
          status: 'COMPLETED',
          search: debouncedSearch.trim() || undefined,
        });
        const thisMonthCompleted = (res?.content || []).filter((o) =>
          isInCurrentMonth(o.completedAt || o.completionApprovedAt || o.qaInspectedAt || o.productionDate)
        );
        setTabRows(thisMonthCompleted);
        setPageData(null);
      } else {
        const res = await productionApi.list({
          page: 0,
          size: 200,
          status: statusFilter || undefined,
          search: debouncedSearch.trim() || undefined,
        });
        const pendingOnly = (res?.content || []).filter((o) => !CLOSED_STATUSES.includes(o.status));
        setTabRows(pendingOnly);
        setPageData(null);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeTab, statusFilter, debouncedSearch, toast]);

  const applyRowDelta = useCallback(
    (updated) => {
      if (!updated?.id) {
        loadOrders();
        return;
      }
      if (activeTab === 'pending') {
        if (CLOSED_STATUSES.includes(updated.status) || (statusFilter && updated.status !== statusFilter)) {
          setTabRows((prev) => prev.filter((r) => r.id !== updated.id));
        } else {
          setTabRows((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
        }
      } else {
        loadOrders();
      }
    },
    [activeTab, statusFilter, loadOrders]
  );

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    const onExternalUpdate = () => loadOrders();
    window.addEventListener('erp:production-updated', onExternalUpdate);
    return () => window.removeEventListener('erp:production-updated', onExternalUpdate);
  }, [loadOrders]);

  const openDetail = async (id) => {
    try {
      const res = await productionApi.getById(id);
      setDetailOrder(res);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await productionApi.create({
        finishedProductId: Number(form.finishedProductId),
        warehouseId: Number(form.warehouseId),
        plannedQuantity: Number(form.plannedQuantity),
        productionDate: form.productionDate,
        expectedCompletionDate: form.expectedCompletionDate || null,
        planImmediately: form.planImmediately,
        remarks: form.remarks,
      });
      toast.success(`Production order ${created.productionOrderNumber} created using BOM ${created.bomCode}`);
      setCreateOpen(false);
      loadOrders();
      setDetailOrder(created);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (fn, msg, orderId) => {
    try {
      const updated = await fn();
      toast.success(msg);
      applyRowDelta(updated);
      if (detailOrder && detailOrder.id === orderId) {
        setDetailOrder(updated);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openCompleteModal = async (order) => {
    setCompleteOrder(order);
    setCompleteForm({
      producedQuantity: String(order.remainingQuantity ?? order.plannedQuantity),
      rejectedQuantity: '0',
      productionLine: order.productionLine || '',
      remarks: '',
    });
  };

  const handleComplete = async (e) => {
    e.preventDefault();
    const accepted = Number(completeForm.producedQuantity || 0);
    const rejected = Number(completeForm.rejectedQuantity || 0);
    const totalProduced = accepted + rejected;
    if (totalProduced <= 0) {
      toast.error('Enter a positive accepted or rejected quantity');
      return;
    }
    setSaving(true);
    try {
      const updated = await productionApi.complete(completeOrder.id, {
        acceptedQuantity: accepted,
        rejectedQuantity: rejected,
        producedQuantity: totalProduced,
        productionLine: completeForm.productionLine?.trim() || undefined,
        remarks: completeForm.remarks,
      });
      toast.success(
        `Completion submitted (${formatQty(updated.producedQuantity)} units). Sent to QA Team for quality inspection before storing to warehouse!`
      );
      setCompleteOrder(null);
      applyRowDelta(updated);
      if (detailOrder?.id === updated.id) setDetailOrder(updated);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openConsumptionModal = async (id) => {
    try {
      const full = await productionApi.getById(id);
      setConsumptionOrder(full);
      setConsumptionItems(
        (full.materials || []).map((m) => ({
          rawMaterialId: m.rawMaterialId,
          rawMaterialName: m.rawMaterialName,
          unitSymbol: m.unitSymbol,
          plannedQuantity: m.plannedQuantity,
          issuedQuantity: m.issuedQuantity,
          actualConsumedQuantity: String(m.actualConsumedQuantity),
        }))
      );
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleRecordConsumption = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await productionApi.recordConsumption(consumptionOrder.id, {
        items: consumptionItems.map((i) => ({
          rawMaterialId: i.rawMaterialId,
          actualConsumedQuantity: Number(i.actualConsumedQuantity),
        })),
      });
      toast.success('Actual raw material consumption updated');
      setConsumptionOrder(null);
      if (detailOrder?.id === updated.id) setDetailOrder(updated);
      applyRowDelta(updated);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectOrder || !rejectReason.trim()) return;
    setSaving(true);
    try {
      const updated = rejectMode === 'COMPLETION'
        ? await productionApi.rejectCompletion(rejectOrder.id, { reason: rejectReason.trim() })
        : await productionApi.reject(rejectOrder.id, { reason: rejectReason.trim() });
      toast.info(
        rejectMode === 'COMPLETION'
          ? `Completion rejected — ${rejectOrder.productionOrderNumber} returned to IN_PROGRESS`
          : `Production order ${rejectOrder.productionOrderNumber} rejected`
      );
      setRejectOrder(null);
      setRejectReason('');
      applyRowDelta(updated);
      if (detailOrder?.id === updated.id) setDetailOrder(updated);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openMaterialCheck = async (id) => {
    try {
      const data = await productionApi.materialCheck(id);
      setMaterialCheckData(data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'productionOrderNumber',
      header: 'Order #',
      render: (r) => (
        <div>
          <span className="font-mono text-xs font-semibold text-slate-900">{r.productionOrderNumber}</span>
          {r.soNumber && (
            <div className="mt-0.5">
              <span className="inline-flex items-center rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                SO: {r.soNumber}
              </span>
            </div>
          )}
        </div>
      ),
    },
    { key: 'finishedProductName', header: 'Finished Product', render: (r) => <span className="font-medium text-slate-900">{r.finishedProductName}</span> },
    { key: 'bomCode', header: 'BOM', render: (r) => <span className="font-mono text-xs">{r.bomCode} (v{r.bomVersion})</span> },
    { key: 'plannedQuantity', header: 'Planned', align: 'right', render: (r) => `${formatQty(r.plannedQuantity)} ${r.finishedProductUnitSymbol}` },
    { key: 'producedQuantity', header: 'Accepted', align: 'right', render: (r) => <span className="font-semibold text-emerald-700">{formatQty(r.producedQuantity)}</span> },
    { key: 'rejectedQuantity', header: 'Rejected', align: 'right', render: (r) => <span className="text-rose-600">{formatQty(r.rejectedQuantity)}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button type="button" onClick={() => openDetail(r.id)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100" title="View Details">
            <Eye className="w-4 h-4" />
          </button>
          {/* Show Check Raw Materials ONLY before materials are reserved */}
          {['APPROVED', 'MATERIAL_CHECK_PENDING', 'MATERIAL_SHORTAGE', 'WAITING_PURCHASE'].includes(r.status) &&
            !r.materialsReserved &&
            !r.materialsIssued &&
            canIssue && (
              <button
                type="button"
                onClick={() => openMaterialCheck(r.id)}
                className="p-1.5 rounded-lg bg-cyan-50 text-cyan-700 hover:bg-cyan-100"
                title="Check Raw Materials / Reserve / Raise PR"
              >
                <Layers className="w-4 h-4" />
              </button>
            )}
          {/* Show Start Production ONLY after raw materials are reserved (MATERIALS_RESERVED) */}
          {r.status === 'MATERIALS_RESERVED' && canManage && (
            <button type="button" onClick={() => runAction(() => productionApi.start(r.id), 'Production started', r.id)} className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50" title="Start Production">
              <Play className="w-4 h-4" />
            </button>
          )}
          {r.status === 'IN_PROGRESS' && canManage && (
            <>
              <button type="button" onClick={() => openConsumptionModal(r.id)} className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50" title="Record Actual Consumption">
                <ClipboardCheck className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => openCompleteModal(r)} className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50" title="Complete Production">
                <Flag className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      {/* Production Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 mb-5 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('pending');
              setStatusFilter('');
              setPage(0);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'pending'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Play className="w-4 h-4" />
            Pending Production
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('history');
              setStatusFilter('');
              setPage(0);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'history'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Production History ({currentMonthLabel()})
          </button>
        </div>
      </div>

      {!canManage && (
        <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
          <strong>Read-Only View:</strong> Only the <strong>Production Team</strong> can create orders, reserve raw materials, raise purchase requisitions, start manufacturing, or complete production batches.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Search order number or finished product..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        {activeTab === 'pending' ? (
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
          >
            <option value="">All Pending Statuses</option>
            {['DRAFT', 'PLANNED', 'APPROVED', 'MATERIAL_SHORTAGE', 'WAITING_PURCHASE', 'MATERIALS_RESERVED', 'IN_PROGRESS', 'QUALITY_INSPECTION', 'PENDING_APPROVAL'].map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
        ) : (
          <span className="inline-flex items-center rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700">
            Showing Completed Production — {currentMonthLabel()} Only
          </span>
        )}
        {canManage && activeTab === 'pending' && (
          <button
            type="button"
            onClick={() => {
              setForm({
                finishedProductId: finishedGoods[0]?.id || '',
                warehouseId: warehouses[0]?.id || '',
                plannedQuantity: '10',
                productionDate: todayIso(),
                expectedCompletionDate: '',
                planImmediately: true,
                remarks: '',
              });
              setCreateOpen(true);
            }}
            className="ml-auto inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Production Order
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={tabRows}
        loading={loading}
        clientPageSize={15}
        emptyText={
          activeTab === 'history'
            ? `No completed production orders in ${currentMonthLabel()}.`
            : 'No pending production orders right now.'
        }
      />

      {/* Create Production Order Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Production Order" subtitle="Automatically loads the finished product's ACTIVE Bill of Materials and calculates raw material needs" size="md">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Finished Product (must have an ACTIVE BOM) *</label>
            <select required value={form.finishedProductId} onChange={(e) => setForm({ ...form, finishedProductId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select finished product</option>
              {finishedGoods.map((p) => <option key={p.id} value={p.id}>{p.productCode} — {p.name}{p.variantName ? ` (${p.variantName})` : ''}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Production Warehouse *</label>
              <select required value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select warehouse</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseCode} — {w.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Planned Quantity *</label>
              <input type="number" step="0.0001" min="0.0001" required value={form.plannedQuantity} onChange={(e) => setForm({ ...form, plannedQuantity: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Production Date *</label>
              <input type="date" required value={form.productionDate} onChange={(e) => setForm({ ...form, productionDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Expected Completion</label>
              <input type="date" value={form.expectedCompletionDate} onChange={(e) => setForm({ ...form, expectedCompletionDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Batch remarks (optional)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.planImmediately} onChange={(e) => setForm({ ...form, planImmediately: e.target.checked })} /> Start directly in PLANNED status
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Creating...' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Production Workspace Detail Modal */}
      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={`Production Order ${detailOrder?.productionOrderNumber || ''}`}
        subtitle={`${detailOrder?.finishedProductName} • BOM ${detailOrder?.bomCode} (v${detailOrder?.bomVersion}) • ${detailOrder?.warehouseName}`}
        size="xl"
      >
        {detailOrder && (
          <div className="space-y-5">
            {detailOrder.status === 'REJECTED' && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
                <div className="font-bold">
                  Production Order Rejected{detailOrder.rejectedByUsername ? ` by ${detailOrder.rejectedByUsername}` : ''}
                </div>
                {detailOrder.rejectionReason && <div className="mt-1 text-rose-800">Reason: {detailOrder.rejectionReason}</div>}
              </div>
            )}

            {(detailOrder.soNumber || (detailOrder.linkedPurchaseOrderNumbers && detailOrder.linkedPurchaseOrderNumbers.length > 0)) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {detailOrder.soNumber && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 font-semibold text-indigo-800">
                    Linked Sales Order: <span className="font-mono">{detailOrder.soNumber}</span>
                  </span>
                )}
                {(detailOrder.linkedPurchaseOrderNumbers || []).map((poNum) => (
                  <span key={poNum} className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 font-semibold text-amber-800">
                    Raw Material PO: <span className="font-mono">{poNum}</span>
                  </span>
                ))}
              </div>
            )}

            {!detailOrder.materialsIssued &&
              detailOrder.allMaterialsAvailable === false &&
              (detailOrder.status === 'DRAFT' || detailOrder.status === 'PLANNED') &&
              canIssue && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-amber-900">
                    <div className="font-bold">Raw Material Shortage Detected</div>
                    <div className="mt-0.5 text-amber-800">
                      Approve & receive the auto-generated Draft PO in <strong>Purchases &amp; GRN</strong> (into {detailOrder.warehouseCode}), or generate a new Draft PO for current shortages.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => runAction(() => productionApi.orderShortMaterials(detailOrder.id), 'Draft Purchase Order generated for short raw materials', detailOrder.id)}
                    className="inline-flex items-center gap-1.5 shrink-0 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 font-semibold"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" /> Order Short Materials
                  </button>
                </div>
              )}

            {detailOrder.qaStatus && (
              <div
                className={`rounded-xl border p-3.5 text-xs ${
                  detailOrder.qaStatus === 'PASSED'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : detailOrder.qaStatus === 'FAILED'
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-violet-50 border-violet-200 text-violet-900'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold uppercase">QA Inspection Status: {detailOrder.qaStatus}</span>
                  {detailOrder.qaInspectedByUsername && (
                    <span>
                      Inspector: <strong>{detailOrder.qaInspectedByUsername}</strong> • {formatDateTime(detailOrder.qaInspectedAt)}
                    </span>
                  )}
                </div>
                {(detailOrder.qaPassedQuantity != null || detailOrder.qaFailedQuantity != null) && (
                  <div className="mt-1 flex gap-4">
                    <span>QA Passed: <strong>{formatQty(detailOrder.qaPassedQuantity ?? 0)}</strong></span>
                    <span>QA Failed: <strong>{formatQty(detailOrder.qaFailedQuantity ?? 0)}</strong></span>
                  </div>
                )}
                {detailOrder.qaRemarks && <div className="mt-1">Remarks: {detailOrder.qaRemarks}</div>}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 rounded-xl p-4 text-xs">
              <div><div className="text-slate-500">Status</div><div className="mt-1"><StatusBadge status={detailOrder.status} /></div></div>
              <div><div className="text-slate-500">Planned</div><div className="font-bold text-slate-900 mt-1">{formatQty(detailOrder.plannedQuantity)} {detailOrder.finishedProductUnitSymbol}</div></div>
              <div><div className="text-slate-500">Accepted</div><div className="font-bold text-emerald-700 mt-1">{formatQty(detailOrder.producedQuantity)}</div></div>
              <div><div className="text-slate-500">Rejected</div><div className="font-bold text-rose-600 mt-1">{formatQty(detailOrder.rejectedQuantity)}</div></div>
              <div>
                <div className="text-slate-500">Materials Status</div>
                <div className="mt-1 font-semibold">
                  {detailOrder.materialsIssued ? (
                    <span className="text-emerald-700">Issued</span>
                  ) : detailOrder.allMaterialsAvailable ? (
                    <span className="text-blue-700">Stock Ready</span>
                  ) : (
                    <span className="text-rose-600">Shortage Detected</span>
                  )}
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-800 mb-2">Required &amp; Consumed Raw Materials</h4>
              <DataTable
                size="sm"
                columns={[
                  {
                    key: 'rawMaterialName',
                    header: 'Material',
                    render: (m) => (
                      <span className="font-medium text-slate-900">
                        {m.rawMaterialName} <span className="text-xs text-slate-400">({m.rawMaterialCode})</span>
                      </span>
                    ),
                  },
                  { key: 'plannedQuantity', header: 'Planned Qty', align: 'right', render: (m) => `${formatQty(m.plannedQuantity)} ${m.unitSymbol}` },
                  { key: 'reservedQuantity', header: 'Reserved', align: 'right', render: (m) => <span className="text-amber-700 font-medium">{formatQty(m.reservedQuantity)}</span> },
                  { key: 'issuedQuantity', header: 'Issued', align: 'right', render: (m) => <span className="text-indigo-700 font-medium">{formatQty(m.issuedQuantity)}</span> },
                  { key: 'actualConsumedQuantity', header: 'Actual Consumed', align: 'right', render: (m) => <span className="font-semibold">{formatQty(m.actualConsumedQuantity)}</span> },
                  { key: 'availableInWarehouse', header: 'Available in WH', align: 'right', render: (m) => `${formatQty(m.availableInWarehouse)} ${m.unitSymbol}` },
                  {
                    key: 'shortageQuantity',
                    header: 'Shortage',
                    align: 'right',
                    render: (m) =>
                      Number(m.shortageQuantity) > 0 ? (
                        <span className="font-bold text-rose-600">-{formatQty(m.shortageQuantity)}</span>
                      ) : (
                        <span className="text-emerald-600">OK</span>
                      ),
                  },
                ]}
                data={detailOrder.materials || []}
                emptyText="No raw material lines."
              />
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-800 mb-2">Production Status History</h4>
              <div className="space-y-1.5">
                {(detailOrder.statusHistory || []).map((h) => (
                  <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      {h.fromStatus && <><StatusBadge status={h.fromStatus} /><span className="text-slate-400">→</span></>}
                      <StatusBadge status={h.toStatus} />
                      <span className="text-slate-700">{h.remarks}</span>
                    </div>
                    <span className="text-slate-500">{h.changedByUsername} • {formatDateTime(h.changedAt)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Manager / Admin Governance Approvals (inside Details Review Modal only) */}
            {canApprove && (detailOrder.status === 'PENDING_APPROVAL' || detailOrder.status === 'DRAFT' || detailOrder.status === 'PLANNED') && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200">
                {detailOrder.status === 'PENDING_APPROVAL' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectMode('COMPLETION');
                        setRejectOrder(detailOrder);
                        setRejectReason('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-xs font-semibold"
                    >
                      <Ban className="w-3.5 h-3.5" /> Reject for Rework
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () => productionApi.approveCompletion(detailOrder.id),
                          'Completion approved — finished goods stored in inventory. Review & authorize Warehouse Dispatch when ready.',
                          detailOrder.id
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve Completion &amp; Store in Inventory
                    </button>
                  </>
                )}
                {(detailOrder.status === 'DRAFT' || detailOrder.status === 'PLANNED') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectMode('ORDER');
                        setRejectOrder(detailOrder);
                        setRejectReason('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-xs font-semibold"
                    >
                      <Ban className="w-3.5 h-3.5" /> Reject Order
                    </button>
                    <button
                      type="button"
                      onClick={() => runAction(() => productionApi.approve(detailOrder.id), 'Production order approved', detailOrder.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve Production Order
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Record Actual Consumption Modal */}
      <Modal open={Boolean(consumptionOrder)} onClose={() => setConsumptionOrder(null)} title={`Actual Material Consumption — ${consumptionOrder?.productionOrderNumber || ''}`} subtitle="If actual exceeds issued quantity, additional stock is deducted atomically from the warehouse" size="md">
        <form onSubmit={handleRecordConsumption} className="space-y-4">
          <DataTable
            size="sm"
            rowKey="rawMaterialId"
            columns={[
              { key: 'rawMaterialName', header: 'Material', render: (item) => <span className="font-medium text-slate-900">{item.rawMaterialName}</span> },
              { key: 'issuedQuantity', header: 'Issued', align: 'right', render: (item) => `${formatQty(item.issuedQuantity)} ${item.unitSymbol}` },
              {
                key: 'actualConsumedQuantity',
                header: 'Actual Consumed',
                align: 'right',
                render: (item, idx) => (
                  <input
                    type="number"
                    step="0.0001"
                    min="0"
                    required
                    value={item.actualConsumedQuantity}
                    onChange={(e) => {
                      const copy = [...consumptionItems];
                      copy[idx] = { ...copy[idx], actualConsumedQuantity: e.target.value };
                      setConsumptionItems(copy);
                    }}
                    className="w-32 rounded-lg border border-slate-300 px-2.5 py-1 text-right text-sm"
                  />
                ),
              },
            ]}
            data={consumptionItems}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setConsumptionOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Updating...' : 'Save Consumption'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Production / Completion Modal (Manager / Admin) */}
      <Modal
        open={Boolean(rejectOrder)}
        onClose={() => setRejectOrder(null)}
        title={`${rejectMode === 'COMPLETION' ? 'Reject Completion (Rework)' : 'Reject Production Order'} — ${rejectOrder?.productionOrderNumber || ''}`}
        subtitle={
          rejectMode === 'COMPLETION'
            ? 'Goods will NOT be added to inventory and order will return to IN_PROGRESS.'
            : 'A rejection reason is mandatory and will be stored in production audit history.'
        }
        size="sm"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Rejection Reason *</label>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Revised batch size required / insufficient line capacity"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setRejectOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60">
              {saving ? 'Rejecting...' : 'Reject Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Complete Production Modal */}
      <Modal open={Boolean(completeOrder)} onClose={() => setCompleteOrder(null)} title={`Complete Production — ${completeOrder?.productionOrderNumber || ''}`} subtitle={`Planned: ${formatQty(completeOrder?.plannedQuantity)} ${completeOrder?.finishedProductUnitSymbol}. Only accepted units are added to finished goods inventory.`} size="sm">
        <form onSubmit={handleComplete} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Accepted (Produced) Quantity *</label>
            <input type="number" step="0.0001" min="0" required value={completeForm.producedQuantity} onChange={(e) => setCompleteForm({ ...completeForm, producedQuantity: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Rejected Quantity (excluded from inventory)</label>
            <input type="number" step="0.0001" min="0" value={completeForm.rejectedQuantity} onChange={(e) => setCompleteForm({ ...completeForm, rejectedQuantity: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Production Line / Team (Optional)</label>
            <input value={completeForm.productionLine || ''} onChange={(e) => setCompleteForm({ ...completeForm, productionLine: e.target.value })} placeholder="e.g. Assembly Line A" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 flex justify-between">
            <span>Total Produced (Accepted + Rejected):</span>
            <strong>{formatQty((Number(completeForm.producedQuantity) || 0) + (Number(completeForm.rejectedQuantity) || 0))} / {formatQty(completeOrder?.plannedQuantity)}</strong>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Completion / QC Remarks</label>
            <textarea rows={2} value={completeForm.remarks} onChange={(e) => setCompleteForm({ ...completeForm, remarks: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCompleteOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60">
              {saving ? 'Submitting...' : 'Submit Completion Report'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stage 2 & 4: Raw Material Availability Popup */}
      <Modal
        open={Boolean(materialCheckData)}
        onClose={() => setMaterialCheckData(null)}
        title={`Raw Material Availability — ${materialCheckData?.productionOrderNumber || ''}`}
        subtitle={
          materialCheckData
            ? `${materialCheckData.finishedProductName} (Qty: ${formatQty(materialCheckData.plannedQuantity)} ${materialCheckData.finishedProductUnit})${materialCheckData.salesOrderNumber ? ` • Linked SO: ${materialCheckData.salesOrderNumber}` : ''}`
            : ''
        }
        size="xl"
      >
        {materialCheckData && (
          <div className="space-y-4">
            <div
              className={`rounded-xl border p-3.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                materialCheckData.allMaterialsAvailable
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div>
                <div className="font-bold uppercase">
                  {materialCheckData.allMaterialsAvailable ? 'ALL RAW MATERIALS AVAILABLE' : 'RAW MATERIAL SHORTAGE — PRODUCTION BLOCKED'}
                </div>
                <div className="mt-0.5">
                  {materialCheckData.allMaterialsAvailable
                    ? materialCheckData.materialsReserved
                      ? 'All required raw materials are already reserved. You may start production now.'
                      : 'Reserve all raw materials now (physical stock will remain unchanged until production starts).'
                    : materialCheckData.hasPendingRequisition
                    ? `Active Purchase Requisition ${materialCheckData.activeRequisitionNumber} is already raised for this shortage.`
                    : 'Generate a Purchase Requisition (PR) for Manager/Admin approval and purchase order creation.'}
                </div>
              </div>
              <StatusBadge status={materialCheckData.status} />
            </div>

            <DataTable
              size="xs"
              rowKey="rawMaterialId"
              columns={[
                {
                  key: 'rawMaterialName',
                  header: 'Raw Material',
                  render: (m) => (
                    <span className="font-medium text-slate-900">
                      {m.rawMaterialName} <span className="font-mono text-slate-400">({m.rawMaterialCode})</span>
                    </span>
                  ),
                },
                { key: 'bomQuantityPerUnit', header: 'BOM / Unit', align: 'right', render: (m) => `${formatQty(m.bomQuantityPerUnit)} ${m.unitSymbol}` },
                { key: 'totalRequiredQuantity', header: 'Total Req.', align: 'right', render: (m) => <span className="font-semibold">{formatQty(m.totalRequiredQuantity)} {m.unitSymbol}</span> },
                { key: 'alreadyReservedQuantity', header: 'Order Reserved', align: 'right', render: (m) => <span className="font-semibold text-indigo-700">{formatQty(m.alreadyReservedQuantity)}</span> },
                { key: 'physicalStock', header: 'WH Physical', align: 'right', render: (m) => formatQty(m.physicalStock) },
                { key: 'reservedStock', header: 'WH Reserved', align: 'right', render: (m) => <span className="text-amber-700">{formatQty(m.reservedStock)}</span> },
                { key: 'availableStock', header: 'WH Available', align: 'right', render: (m) => <span className="font-semibold text-emerald-700">{formatQty(m.availableStock)}</span> },
                {
                  key: 'shortageQuantity',
                  header: 'PR Shortage',
                  align: 'right',
                  render: (m) => (
                    <span className={`font-bold ${Number(m.shortageQuantity) > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {formatQty(m.shortageQuantity)} {m.unitSymbol}
                    </span>
                  ),
                },
              ]}
              data={materialCheckData.materials || []}
              emptyText="No raw materials required."
            />

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setMaterialCheckData(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs">
                Close
              </button>
              {!materialCheckData.allMaterialsAvailable && !materialCheckData.hasPendingRequisition && canManage && (
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      const pr = await requisitionsApi.createForProduction(materialCheckData.productionOrderId, {});
                      toast.info(`Purchase Requisition ${pr.prNumber} submitted for Manager/Admin approval`);
                      setMaterialCheckData(null);
                    }, 'Purchase Requisition submitted')
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                >
                  <ShoppingCart className="w-3.5 h-3.5" /> Generate Purchase Requisition (PR)
                </button>
              )}
              {materialCheckData.allMaterialsAvailable && !materialCheckData.materialsReserved && !materialCheckData.materialsIssued && canManage && (
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      await productionApi.reserveMaterials(materialCheckData.productionOrderId);
                      setMaterialCheckData(null);
                    }, 'All raw materials reserved (MATERIALS_RESERVED) — ready to start production')
                  }
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold"
                >
                  Reserve Raw Materials
                </button>
              )}
              {materialCheckData.allMaterialsAvailable && materialCheckData.materialsReserved && !materialCheckData.materialsIssued && canManage && (
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      await productionApi.start(materialCheckData.productionOrderId);
                      setMaterialCheckData(null);
                    }, 'Production started (IN_PROGRESS)')
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                >
                  <Play className="w-3.5 h-3.5" /> Start Production Now
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
