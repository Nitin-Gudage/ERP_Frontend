import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Search, Eye, CheckCircle2, Ban, ClipboardCheck, RefreshCw } from 'lucide-react';
import { productionApi } from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatDate, formatDateTime, formatQty, currentMonthLabel, isInCurrentMonth } from '../utils/formatters';
import { removePageRow, useDebouncedValue } from '../utils/statePatch';
import { invalidateResources } from '../services/httpClient';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function QaInspectionPage() {
  const { hasAnyRole } = useAuth();
  const toast = useToast();

  // Strict Separation of Duties: ONLY QA Team can pass or fail post-production inspection
  const isQaTeam = hasAnyRole('QA');

  const [activeTab, setActiveTab] = useState('pending'); // pending | history
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const [detailOrder, setDetailOrder] = useState(null);
  const [inspectOrder, setInspectOrder] = useState(null);
  const [inspectForm, setInspectForm] = useState({ passedQuantity: '', failedQuantity: '0', remarks: '' });
  const [rejectOrder, setRejectOrder] = useState(null);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'pending') {
        const res = await productionApi.list({
          page,
          size: 15,
          status: 'QUALITY_INSPECTION',
          search: debouncedSearch.trim() || undefined,
        });
        setPageData(res);
      } else {
        const res = await productionApi.list({
          page: 0,
          size: 200,
          search: debouncedSearch.trim() || undefined,
        });
        const inspected = (res?.content || []).filter(
          (o) =>
            Boolean(o.qaStatus) &&
            o.qaStatus !== 'PENDING' &&
            isInCurrentMonth(o.qaInspectedAt || o.completedAt || o.productionDate)
        );
        setHistoryRows(inspected);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, debouncedSearch, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const onUpdate = () => loadData();
    window.addEventListener('erp:production-updated', onUpdate);
    return () => window.removeEventListener('erp:production-updated', onUpdate);
  }, [loadData]);

  const openDetails = async (id) => {
    try {
      const full = await productionApi.getById(id);
      setDetailOrder(full);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openInspectModal = async (id) => {
    try {
      const full = await productionApi.getById(id);
      setInspectOrder(full);
      setInspectForm({
        passedQuantity: String(full.producedQuantity ?? 0),
        failedQuantity: '0',
        remarks: '',
      });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleQaPass = async (e) => {
    e.preventDefault();
    if (!inspectOrder) return;
    const submitted = Number(inspectOrder.producedQuantity || 0);
    const passed = Number(inspectForm.passedQuantity || 0);
    const failed = Number(inspectForm.failedQuantity || 0);
    if (passed <= 0) {
      toast.error('QA Passed quantity must be greater than zero. Use QA Fail if the entire batch failed.');
      return;
    }
    if (Math.abs(passed + failed - submitted) > 0.0001) {
      toast.error(`QA Passed (${passed}) + QA Failed (${failed}) must equal Production Submitted Qty (${submitted})`);
      return;
    }

    setSaving(true);
    try {
      const updated = await productionApi.qaApprove(inspectOrder.id, {
        passedQuantity: passed,
        failedQuantity: failed,
        remarks: inspectForm.remarks.trim() || 'QA inspection passed',
      });
      toast.success(
        `QA Passed for ${updated.productionOrderNumber} — ${formatQty(passed)} units stored into ${updated.warehouseCode} warehouse!`
      );
      removePageRow(setPageData, inspectOrder.id);
      setInspectOrder(null);
      window.dispatchEvent(new Event('erp:production-updated'));
      window.dispatchEvent(new Event('erp:sales-updated'));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleQaFail = async (e) => {
    e.preventDefault();
    if (!rejectOrder || !rejectRemarks.trim()) {
      toast.error('Mandatory defect / QA failure remarks are required');
      return;
    }
    setSaving(true);
    try {
      await productionApi.qaReject(rejectOrder.id, { remarks: rejectRemarks.trim() });
      toast.info(`QA Failed for ${rejectOrder.productionOrderNumber} — zero stock added; returned to Production for rework`);
      removePageRow(setPageData, rejectOrder.id);
      setRejectOrder(null);
      setRejectRemarks('');
      window.dispatchEvent(new Event('erp:production-updated'));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const pendingColumns = [
    {
      key: 'productionOrderNumber',
      header: 'Production #',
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
    { key: 'warehouseCode', header: 'Target WH', render: (r) => <span className="font-mono text-xs">{r.warehouseCode}</span> },
    { key: 'plannedQuantity', header: 'Planned', align: 'right', render: (r) => `${formatQty(r.plannedQuantity)} ${r.finishedProductUnitSymbol}` },
    {
      key: 'producedQuantity',
      header: 'Submitted for QA',
      align: 'right',
      render: (r) => <span className="font-bold text-indigo-700">{formatQty(r.producedQuantity)} {r.finishedProductUnitSymbol}</span>,
    },
    { key: 'productionLine', header: 'Line', render: (r) => <span className="text-xs text-slate-600">{r.productionLine || '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button type="button" onClick={() => openDetails(r.id)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100" title="View Batch Details">
            <Eye className="w-4 h-4" />
          </button>
          {isQaTeam && (
            <>
              <button
                type="button"
                onClick={() => openInspectModal(r.id)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-xs font-semibold"
                title="Inspect & Pass to Warehouse"
              >
                <ClipboardCheck className="w-3.5 h-3.5" /> Inspect &amp; Pass
              </button>
              <button
                type="button"
                onClick={() => {
                  setRejectOrder(r);
                  setRejectRemarks('');
                }}
                className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"
                title="Fail QA (Return for Rework)"
              >
                <Ban className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const historyColumns = [
    { key: 'productionOrderNumber', header: 'Production #', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.productionOrderNumber}</span> },
    { key: 'finishedProductName', header: 'Finished Product', render: (r) => <span className="font-medium text-slate-900">{r.finishedProductName}</span> },
    { key: 'qaStatus', header: 'QA Verdict', render: (r) => <StatusBadge status={r.qaStatus} /> },
    { key: 'qaPassedQuantity', header: 'QA Passed', align: 'right', render: (r) => <span className="font-semibold text-emerald-700">{formatQty(r.qaPassedQuantity ?? 0)} {r.finishedProductUnitSymbol}</span> },
    { key: 'qaFailedQuantity', header: 'QA Failed', align: 'right', render: (r) => <span className="font-semibold text-rose-600">{formatQty(r.qaFailedQuantity ?? 0)}</span> },
    { key: 'qaInspectedByUsername', header: 'QA Inspector', render: (r) => <span className="text-xs font-medium text-slate-700">{r.qaInspectedByUsername || '—'}</span> },
    { key: 'qaInspectedAt', header: 'Inspected At', render: (r) => <span className="text-xs text-slate-500">{formatDateTime(r.qaInspectedAt)}</span> },
    { key: 'qaRemarks', header: 'QA Remarks', render: (r) => <span className="text-xs text-slate-600">{r.qaRemarks || '—'}</span> },
    {
      key: 'actions',
      header: 'View',
      align: 'right',
      render: (r) => (
        <button type="button" onClick={() => openDetails(r.id)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100" title="View Details">
          <Eye className="w-4 h-4" />
        </button>
      ),
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 mb-4 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('pending');
              setPage(0);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'pending'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Pending QA Inspection
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('history');
              setPage(0);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'history'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            QA Inspection History ({currentMonthLabel()})
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            invalidateResources(['production']);
            loadData();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {!isQaTeam && (
        <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
          <strong>Read-Only View:</strong> Only the <strong>QA Team</strong> can inspect, pass (stock to warehouse), or fail production batches.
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
            placeholder="Search production order # or product..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        {activeTab === 'history' && (
          <span className="inline-flex items-center rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700">
            Showing Current Month Only — {currentMonthLabel()}
          </span>
        )}
      </div>

      {activeTab === 'pending' ? (
        <DataTable
          columns={pendingColumns}
          data={pageData?.content || []}
          loading={loading}
          pageData={pageData}
          onPageChange={setPage}
          emptyText="No completed production batches awaiting QA inspection."
        />
      ) : (
        <DataTable
          columns={historyColumns}
          data={historyRows}
          loading={loading}
          clientPageSize={15}
          emptyText={`No completed QA inspections in ${currentMonthLabel()}.`}
        />
      )}

      {/* QA Inspect & Pass Modal (QA Team ONLY) */}
      <Modal
        open={Boolean(inspectOrder)}
        onClose={() => setInspectOrder(null)}
        title={`QA Quality Inspection — ${inspectOrder?.productionOrderNumber || ''}`}
        subtitle={
          inspectOrder
            ? `${inspectOrder.finishedProductName} • Target WH: ${inspectOrder.warehouseCode}${inspectOrder.soNumber ? ` • Linked SO: ${inspectOrder.soNumber}` : ''}`
            : ''
        }
        size="lg"
      >
        {inspectOrder && (
          <form onSubmit={handleQaPass} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3.5 text-xs">
              <div><div className="text-slate-500">Planned Qty</div><div className="font-bold mt-1">{formatQty(inspectOrder.plannedQuantity)} {inspectOrder.finishedProductUnitSymbol}</div></div>
              <div><div className="text-slate-500">Submitted for QA</div><div className="font-bold text-indigo-700 mt-1">{formatQty(inspectOrder.producedQuantity)} {inspectOrder.finishedProductUnitSymbol}</div></div>
              <div><div className="text-slate-500">Production Line</div><div className="font-semibold mt-1">{inspectOrder.productionLine || '—'}</div></div>
              <div><div className="text-slate-500">Completed Date</div><div className="font-semibold mt-1">{formatDate(inspectOrder.completedAt || inspectOrder.productionDate)}</div></div>
            </div>

            {inspectOrder.completionRemarks && (
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3 text-xs text-indigo-900">
                <strong>Production Remarks:</strong> {inspectOrder.completionRemarks}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-emerald-700 mb-1">
                  QA Passed Quantity (Stored to Warehouse) *
                </label>
                <input
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  max={inspectOrder.producedQuantity}
                  required
                  value={inspectForm.passedQuantity}
                  onChange={(e) => {
                    const passedVal = e.target.value;
                    const diff = Math.max(0, Number(inspectOrder.producedQuantity || 0) - Number(passedVal || 0));
                    setInspectForm({ ...inspectForm, passedQuantity: passedVal, failedQuantity: String(diff) });
                  }}
                  className="w-full rounded-xl border border-emerald-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-rose-600 mb-1">
                  QA Failed / Defective Quantity *
                </label>
                <input
                  type="number"
                  step="0.0001"
                  min="0"
                  max={inspectOrder.producedQuantity}
                  required
                  value={inspectForm.failedQuantity}
                  onChange={(e) => setInspectForm({ ...inspectForm, failedQuantity: e.target.value })}
                  className="w-full rounded-xl border border-rose-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 flex justify-between">
              <span>Check: QA Passed + QA Failed = Submitted Qty</span>
              <strong>
                {formatQty((Number(inspectForm.passedQuantity) || 0) + (Number(inspectForm.failedQuantity) || 0))} / {formatQty(inspectOrder.producedQuantity)}
              </strong>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">QA Inspection Checklist / Remarks</label>
              <textarea
                rows={2}
                value={inspectForm.remarks}
                onChange={(e) => setInspectForm({ ...inspectForm, remarks: e.target.value })}
                placeholder="Electrical safety, voltage test, visual inspection & packaging verified..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  const ord = inspectOrder;
                  setInspectOrder(null);
                  setRejectOrder(ord);
                  setRejectRemarks('');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 text-xs font-semibold"
              >
                <Ban className="w-3.5 h-3.5" /> Fail Entire Batch
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={() => setInspectOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60">
                  <ShieldCheck className="w-4 h-4" /> {saving ? 'Stocking...' : 'Pass QA & Store to Warehouse'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* QA Fail / Reject Modal */}
      <Modal
        open={Boolean(rejectOrder)}
        onClose={() => setRejectOrder(null)}
        title={`Fail QA Inspection — ${rejectOrder?.productionOrderNumber || ''}`}
        subtitle="Zero finished goods will be stored in warehouse. Batch returns to Production (IN_PROGRESS) for rework."
        size="sm"
      >
        <form onSubmit={handleQaFail} className="space-y-4">
          <textarea
            required
            rows={3}
            value={rejectRemarks}
            onChange={(e) => setRejectRemarks(e.target.value)}
            placeholder="Describe quality defects / reason for failing QA..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setRejectOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60">
              {saving ? 'Submitting...' : 'Fail QA & Return to Production'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Read-Only Batch Details Modal */}
      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={`Production Batch ${detailOrder?.productionOrderNumber || ''}`}
        subtitle={detailOrder ? `${detailOrder.finishedProductName} • ${detailOrder.warehouseName}` : ''}
        size="lg"
      >
        {detailOrder && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3.5 text-xs">
              <div><div className="text-slate-500">Status</div><div className="mt-1"><StatusBadge status={detailOrder.status} /></div></div>
              <div><div className="text-slate-500">Planned Qty</div><div className="font-bold mt-1">{formatQty(detailOrder.plannedQuantity)} {detailOrder.finishedProductUnitSymbol}</div></div>
              <div><div className="text-slate-500">Accepted Qty</div><div className="font-bold text-emerald-700 mt-1">{formatQty(detailOrder.producedQuantity)}</div></div>
              <div><div className="text-slate-500">Rejected Qty</div><div className="font-bold text-rose-600 mt-1">{formatQty(detailOrder.rejectedQuantity)}</div></div>
            </div>

            {detailOrder.qaStatus && (
              <div className={`rounded-xl border p-3.5 text-xs ${detailOrder.qaStatus === 'PASSED' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : detailOrder.qaStatus === 'FAILED' ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase">QA Inspection: {detailOrder.qaStatus}</span>
                  {detailOrder.qaInspectedByUsername && (
                    <span>By {detailOrder.qaInspectedByUsername} • {formatDateTime(detailOrder.qaInspectedAt)}</span>
                  )}
                </div>
                {detailOrder.qaRemarks && <div className="mt-1">Remarks: {detailOrder.qaRemarks}</div>}
              </div>
            )}

            <DataTable
              size="xs"
              columns={[
                { key: 'rawMaterialName', header: 'Raw Material', render: (m) => <span className="font-medium text-slate-900">{m.rawMaterialName} ({m.rawMaterialCode})</span> },
                { key: 'plannedQuantity', header: 'Planned', align: 'right', render: (m) => `${formatQty(m.plannedQuantity)} ${m.unitSymbol}` },
                { key: 'issuedQuantity', header: 'Issued', align: 'right', render: (m) => formatQty(m.issuedQuantity) },
                { key: 'actualConsumedQuantity', header: 'Actual Consumed', align: 'right', render: (m) => <span className="font-semibold">{formatQty(m.actualConsumedQuantity)}</span> },
              ]}
              data={detailOrder.materials || []}
              emptyText="No raw materials recorded."
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
