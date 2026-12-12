import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Eye, CheckCircle2, Ban, Calculator, Trash2, Pencil } from 'lucide-react';
import { bomsApi, productsApi, unitsApi } from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatDate, formatQty } from '../utils/formatters';
import { useDebouncedValue } from '../utils/statePatch';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

export default function BomPage() {
  const { hasAnyRole } = useAuth();
  const toast = useToast();

  const canCreate = hasAnyRole('PRODUCTION');
  const canActivate = hasAnyRole('ADMIN', 'MANAGER');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState('');
  const [productFamilyFilter, setProductFamilyFilter] = useState('');
  const [productFamilies, setProductFamilies] = useState([]);
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(false);

  const [finishedProducts, setFinishedProducts] = useState([]);
  const [rawMaterials, setRawMaterials] = useState([]);
  const [units, setUnits] = useState([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingBom, setEditingBom] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    finishedProductId: '',
    bomCode: '',
    description: '',
    items: [{ rawMaterialId: '', requiredQuantity: '1', unitId: '' }],
  });

  const [detailBom, setDetailBom] = useState(null);
  const [calcBom, setCalcBom] = useState(null);
  const [calcQty, setCalcQty] = useState('10');
  const [calcResult, setCalcResult] = useState(null);

  const loadLookups = useCallback(async () => {
    try {
      const [fgRes, rmRes, uRes, famRes] = await Promise.all([
        productsApi.list({ page: 0, size: 200, productType: 'FINISHED_GOOD', active: true }),
        productsApi.list({ page: 0, size: 200, productType: 'RAW_MATERIAL', active: true }),
        unitsApi.list({ page: 0, size: 100, active: true }),
        productsApi.families('FINISHED_GOOD').catch(() => []),
      ]);
      setFinishedProducts(fgRes?.content || []);
      setRawMaterials(rmRes?.content || []);
      setUnits(uRes?.content || []);
      setProductFamilies(famRes || []);
    } catch {
      // ignore
    }
  }, []);

  const loadBoms = useCallback(async () => {
    setLoading(true);
    try {
      const res = await bomsApi.list({
        page,
        size: 15,
        productFamily: productFamilyFilter || undefined,
        status: statusFilter || undefined,
        search: debouncedSearch.trim() || undefined,
      });
      setPageData(res);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, productFamilyFilter, statusFilter, debouncedSearch, toast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadBoms();
  }, [loadBoms]);

  const openCreate = () => {
    setEditingBom(null);
    setForm({
      finishedProductId: finishedProducts[0]?.id || '',
      bomCode: '',
      description: '',
      items: [{ rawMaterialId: rawMaterials[0]?.id || '', requiredQuantity: '1', unitId: rawMaterials[0]?.unitId || units[0]?.id || '' }],
    });
    setFormOpen(true);
  };

  const openEdit = async (row) => {
    try {
      const full = await bomsApi.getById(row.id);
      setEditingBom(full);
      setForm({
        finishedProductId: full.finishedProductId,
        bomCode: full.bomCode,
        description: full.description || '',
        items: (full.items || []).map((i) => ({
          rawMaterialId: i.rawMaterialId,
          requiredQuantity: i.requiredQuantity,
          unitId: i.unitId,
        })),
      });
      setFormOpen(true);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openDetails = async (id) => {
    try {
      const full = await bomsApi.getById(id);
      setDetailBom(full);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        finishedProductId: Number(form.finishedProductId),
        bomCode: form.bomCode.trim() || undefined,
        description: form.description,
        items: form.items.map((i) => ({
          rawMaterialId: Number(i.rawMaterialId),
          requiredQuantity: Number(i.requiredQuantity),
          unitId: Number(i.unitId),
        })),
      };
      if (editingBom) {
        await bomsApi.update(editingBom.id, payload);
        toast.success('BOM updated successfully');
      } else {
        await bomsApi.create(payload);
        toast.success('BOM version created in DRAFT status');
      }
      setFormOpen(false);
      loadBoms();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = async (bom) => {
    try {
      await bomsApi.activate(bom.id);
      toast.success(`BOM ${bom.bomCode} is now ACTIVE`);
      loadBoms();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleDeactivate = async (bom) => {
    try {
      await bomsApi.deactivate(bom.id);
      toast.success(`BOM ${bom.bomCode} deactivated`);
      loadBoms();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const runCalculation = async (e) => {
    e.preventDefault();
    if (!calcBom) return;
    try {
      const res = await bomsApi.calculate(calcBom.id, Number(calcQty));
      setCalcResult(res);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const updateLine = (idx, key, val) => {
    setForm((prev) => {
      const copy = [...prev.items];
      copy[idx] = { ...copy[idx], [key]: val };
      if (key === 'rawMaterialId') {
        const rm = rawMaterials.find((p) => String(p.id) === String(val));
        if (rm) copy[idx].unitId = rm.unitId;
      }
      return { ...prev, items: copy };
    });
  };

  const columns = [
    { key: 'bomCode', header: 'BOM Code', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.bomCode}</span> },
    { key: 'finishedProductName', header: 'Finished Product', render: (r) => <span className="font-medium text-slate-900">{r.finishedProductName} <span className="text-xs text-slate-400">({r.finishedProductCode})</span></span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'updatedAt', header: 'Updated', render: (r) => formatDate(r.updatedAt) },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => openDetails(r.id)}
            className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCalcBom(r);
              setCalcQty('10');
              setCalcResult(null);
            }}
            className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"
            title="Calculate material requirements"
          >
            <Calculator className="w-4 h-4" />
          </button>
          {canCreate && r.status !== 'INACTIVE' && (
            <button type="button" onClick={() => openEdit(r)} className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600" title="Edit BOM">
              <Pencil className="w-4 h-4" />
            </button>
          )}
          {canActivate && r.status !== 'ACTIVE' && (
            <button type="button" onClick={() => handleActivate(r)} className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50" title="Activate BOM">
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
          {canActivate && r.status === 'ACTIVE' && (
            <button type="button" onClick={() => handleDeactivate(r)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50" title="Deactivate BOM">
              <Ban className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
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
            placeholder="Search BOM code or finished product..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={productFamilyFilter}
          onChange={(e) => {
            setProductFamilyFilter(e.target.value);
            setPage(0);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
        >
          <option value="">All Final Products</option>
          {productFamilies.map((fam) => (
            <option key={fam} value={fam}>{fam}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(0);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">DRAFT</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="INACTIVE">INACTIVE</option>
        </select>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="ml-auto inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Create BOM
          </button>
        )}
      </div>

      <DataTable columns={columns} data={pageData?.content || []} loading={loading} pageData={pageData} onPageChange={setPage} />

      {/* Create / Edit Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editingBom ? `Edit BOM ${editingBom.bomCode}` : 'Create Bill of Materials'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Finished Product *</label>
              <select
                required
                disabled={Boolean(editingBom)}
                value={form.finishedProductId}
                onChange={(e) => setForm({ ...form, finishedProductId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              >
                <option value="">Select finished good</option>
                {finishedProducts.map((p) => (
                  <option key={p.id} value={p.id}>{p.productCode} — {p.name}{p.variantName ? ` (${p.variantName})` : ''}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">BOM Code (optional, auto-generated)</label>
              <input value={form.bomCode} onChange={(e) => setForm({ ...form, bomCode: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="Auto: BOM-018" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-slate-800">Raw Material Components (per 1 finished unit)</h4>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    items: [...prev.items, { rawMaterialId: '', requiredQuantity: '1', unitId: units[0]?.id || '' }],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <Plus className="w-3.5 h-3.5" /> Add Material
              </button>
            </div>

            <div className="space-y-2.5">
              {form.items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <div className="col-span-6">
                    <select required value={item.rawMaterialId} onChange={(e) => updateLine(idx, 'rawMaterialId', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                      <option value="">Raw Material</option>
                      {rawMaterials.map((rm) => <option key={rm.id} value={rm.id}>{rm.productCode} — {rm.name}</option>)}
                    </select>
                  </div>
                  <div className="col-span-3">
                    <input type="number" step="0.0001" min="0.0001" required value={item.requiredQuantity} onChange={(e) => updateLine(idx, 'requiredQuantity', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" placeholder="Qty" />
                  </div>
                  <div className="col-span-2">
                    <select required value={item.unitId} onChange={(e) => updateLine(idx, 'unitId', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs">
                      {units.map((u) => <option key={u.id} value={u.id}>{u.symbol}</option>)}
                    </select>
                  </div>
                  <div className="col-span-1 text-right">
                    {form.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }))}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : editingBom ? 'Update BOM' : 'Create BOM'}
            </button>
          </div>
        </form>
      </Modal>

      {/* BOM Detail Modal */}
      <Modal open={Boolean(detailBom)} onClose={() => setDetailBom(null)} title={`BOM ${detailBom?.bomCode || ''}`} subtitle={`${detailBom?.finishedProductName} • Version ${detailBom?.version}`} size="md">
        {detailBom && (
          <div className="space-y-4">
            <div className="flex items-center justify-between bg-slate-50 rounded-xl p-3.5 text-sm">
              <div>
                <div className="text-xs text-slate-500">Finished Product • Version v{detailBom.version}</div>
                <div className="font-semibold text-slate-900">{detailBom.finishedProductName} ({detailBom.finishedProductCode})</div>
                {detailBom.description && <div className="text-xs text-slate-600 mt-1">{detailBom.description}</div>}
              </div>
              <StatusBadge status={detailBom.status} />
            </div>
            <DataTable
              size="sm"
              columns={[
                {
                  key: 'rawMaterialName',
                  header: 'Raw Material',
                  render: (i) => (
                    <span className="font-medium text-slate-900">
                      {i.rawMaterialName} <span className="text-xs text-slate-400">({i.rawMaterialCode})</span>
                    </span>
                  ),
                },
                {
                  key: 'requiredQuantity',
                  header: 'Required Qty / Unit',
                  align: 'right',
                  render: (i) => <span className="font-semibold text-indigo-700">{formatQty(i.requiredQuantity)} {i.unitSymbol}</span>,
                },
              ]}
              data={detailBom.items || []}
              emptyText="No raw materials defined."
            />
          </div>
        )}
      </Modal>

      {/* Material Requirement Calculator Modal */}
      <Modal open={Boolean(calcBom)} onClose={() => setCalcBom(null)} title="Material Requirement Calculator" subtitle={`BOM ${calcBom?.bomCode} (${calcBom?.finishedProductName})`} size="md">
        <form onSubmit={runCalculation} className="flex items-end gap-3 mb-4">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Planned Production Quantity</label>
            <input type="number" step="0.0001" min="0.0001" required value={calcQty} onChange={(e) => setCalcQty(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
            Calculate
          </button>
        </form>

        {calcResult && (
          <DataTable
            size="sm"
            rowKey="rawMaterialId"
            columns={[
              { key: 'rawMaterialName', header: 'Material', render: (req) => <span className="font-medium text-slate-900">{req.rawMaterialName}</span> },
              { key: 'requiredPerUnit', header: 'Qty / Unit', align: 'right', render: (req) => `${formatQty(req.requiredPerUnit)} ${req.unitSymbol}` },
              {
                key: 'totalRequiredQuantity',
                header: 'Total Required',
                align: 'right',
                render: (req) => <span className="font-bold text-indigo-700">{formatQty(req.totalRequiredQuantity)} {req.unitSymbol}</span>,
              },
            ]}
            data={calcResult.requirements || []}
            emptyText="No material requirements calculated."
          />
        )}
      </Modal>
    </div>
  );
}
