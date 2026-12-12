import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, ArrowLeftRight, Plus, Search, Pencil, Ban, Eye } from 'lucide-react';
import { inventoryApi, productsApi, warehousesApi } from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatCurrency, formatDateTime, formatQty } from '../utils/formatters';
import { useDebouncedValue, patchPageRow, patchArrayRow } from '../utils/statePatch';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

const TX_TYPES = [
  'PURCHASE_IN',
  'SALES_OUT',
  'PRODUCTION_IN',
  'PRODUCTION_OUT',
  'STOCK_ADJUSTMENT',
  'STOCK_TRANSFER_IN',
  'STOCK_TRANSFER_OUT',
];

export default function InventoryPage() {
  const { hasAnyRole, isSalesOnly } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const canMutateStock = hasAnyRole('WAREHOUSE');
  const canViewLowStock = hasAnyRole('ADMIN', 'MANAGER', 'WAREHOUSE', 'PRODUCTION');
  const canViewLedger = hasAnyRole('ADMIN', 'MANAGER', 'WAREHOUSE', 'PRODUCTION');

  const resolveInitialTab = () => {
    const requested = searchParams.get('tab');
    const allowed = ['stock', 'outOfStock', 'warehouses'];
    if (canViewLowStock) allowed.push('low');
    if (canViewLedger) allowed.push('transactions');
    return requested && allowed.includes(requested) ? requested : 'stock';
  };

  const [activeTab, setActiveTab] = useState(resolveInitialTab); // stock | outOfStock | low | transactions | warehouses

  useEffect(() => {
    const requested = searchParams.get('tab');
    const allowed = ['stock', 'outOfStock', 'warehouses'];
    if (canViewLowStock) allowed.push('low');
    if (canViewLedger) allowed.push('transactions');
    if (requested && allowed.includes(requested)) {
      setActiveTab(requested);
      setPage(0);
    }
  }, [searchParams, canViewLowStock, canViewLedger]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [productTypeFilter, setProductTypeFilter] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('');
  const [page, setPage] = useState(0);

  const [pageData, setPageData] = useState(null);
  const [lowStockRows, setLowStockRows] = useState([]);
  const [outOfStockRows, setOutOfStockRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);

  // Modals (with itemType: FINISHED_GOOD | RAW_MATERIAL selector)
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    itemType: 'FINISHED_GOOD',
    productId: '',
    warehouseId: '',
    quantity: '',
    remarks: '',
  });

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    itemType: 'FINISHED_GOOD',
    productId: '',
    sourceWarehouseId: '',
    destinationWarehouseId: '',
    quantity: '',
    remarks: '',
  });

  const [whModalOpen, setWhModalOpen] = useState(false);
  const [editingWh, setEditingWh] = useState(null);
  const [whForm, setWhForm] = useState({ warehouseCode: '', name: '', location: '', description: '', active: true });
  const [detailWh, setDetailWh] = useState(null);
  const [detailWhStock, setDetailWhStock] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const openWarehouseDetails = async (wh) => {
    setDetailWh(wh);
    setDetailWhStock([]);
    try {
      const res = await inventoryApi.list({ warehouseId: wh.id, page: 0, size: 50 });
      setDetailWhStock(res?.content || []);
    } catch {
      // ignore
    }
  };

  const loadLookups = useCallback(async () => {
    try {
      const [whRes, prodRes] = await Promise.all([
        warehousesApi.list({ page: 0, size: 100, active: true }),
        productsApi.list({ page: 0, size: 300, active: true }),
      ]);
      setWarehouses(whRes?.content || []);
      setProducts(prodRes?.content || []);
    } catch {
      // ignore lookup failures
    }
  }, []);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    const trimmedSearch = debouncedSearch.trim() || undefined;
    try {
      if (activeTab === 'stock') {
        const res = await inventoryApi.list({
          page,
          size: 15,
          warehouseId: warehouseFilter || undefined,
          productType: isSalesOnly ? 'FINISHED_GOOD' : productTypeFilter || undefined,
          search: trimmedSearch,
        });
        setPageData(res);
      } else if (activeTab === 'outOfStock') {
        const effectiveType = isSalesOnly ? 'FINISHED_GOOD' : productTypeFilter || undefined;
        const [prodRes, invRes] = await Promise.all([
          productsApi.list({
            page: 0,
            size: 300,
            active: true,
            productType: effectiveType,
            search: trimmedSearch,
          }),
          inventoryApi.list({
            page: 0,
            size: 500,
            productType: effectiveType,
          }),
        ]);
        const availByProduct = new Map();
        (invRes?.content || []).forEach((row) => {
          const prev = availByProduct.get(row.productId) || 0;
          availByProduct.set(row.productId, prev + Number(row.availableQuantity || 0));
        });
        const zeroStock = (prodRes?.content || []).filter(
          (p) => (availByProduct.get(p.id) || 0) <= 0
        );
        setOutOfStockRows(zeroStock);
      } else if (activeTab === 'low') {
        const res = await inventoryApi.lowStock({
          productType: productTypeFilter || undefined,
          search: trimmedSearch,
        });
        setLowStockRows(res || []);
      } else if (activeTab === 'transactions') {
        const res = await inventoryApi.transactions({
          page,
          size: 20,
          warehouseId: warehouseFilter || undefined,
          transactionType: txTypeFilter || undefined,
          search: trimmedSearch,
        });
        setPageData(res);
      } else if (activeTab === 'warehouses') {
        const res = await warehousesApi.list({
          page,
          size: 15,
          search: trimmedSearch,
        });
        setPageData(res);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, warehouseFilter, productTypeFilter, txTypeFilter, debouncedSearch, isSalesOnly, toast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const adjustCandidates = products.filter((p) => p.productType === adjustForm.itemType);
  const transferCandidates = products.filter((p) => p.productType === transferForm.itemType);

  const handleAdjust = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await inventoryApi.adjust({
        productId: Number(adjustForm.productId),
        warehouseId: Number(adjustForm.warehouseId),
        quantity: Number(adjustForm.quantity),
        remarks: adjustForm.remarks,
      });
      toast.success('Stock adjusted and ledger updated');
      setAdjustOpen(false);
      setAdjustForm({ itemType: 'FINISHED_GOOD', productId: '', warehouseId: '', quantity: '', remarks: '' });
      loadTabData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await inventoryApi.transfer({
        productId: Number(transferForm.productId),
        sourceWarehouseId: Number(transferForm.sourceWarehouseId),
        destinationWarehouseId: Number(transferForm.destinationWarehouseId),
        quantity: Number(transferForm.quantity),
        remarks: transferForm.remarks,
      });
      toast.success('Warehouse transfer completed atomically');
      setTransferOpen(false);
      setTransferForm({
        itemType: 'FINISHED_GOOD',
        productId: '',
        sourceWarehouseId: '',
        destinationWarehouseId: '',
        quantity: '',
        remarks: '',
      });
      loadTabData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveWarehouse = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingWh) {
        const updatedWh = await warehousesApi.update(editingWh.id, whForm);
        toast.success('Warehouse updated');
        setWhModalOpen(false);
        if (updatedWh?.id) {
          patchPageRow(setPageData, updatedWh);
          patchArrayRow(setWarehouses, updatedWh);
        } else {
          loadTabData();
          loadLookups();
        }
      } else {
        await warehousesApi.create(whForm);
        toast.success('Warehouse created');
        setWhModalOpen(false);
        loadTabData();
        loadLookups();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivateWh = async (wh) => {
    if (!window.confirm(`Deactivate warehouse "${wh.name}"?`)) return;
    try {
      await warehousesApi.deactivate(wh.id);
      toast.success('Warehouse deactivated');
      loadTabData();
      loadLookups();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const stockColumns = [
    { key: 'productCode', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.productCode}</span> },
    { key: 'productName', header: 'Product', render: (r) => <span className="font-medium text-slate-900">{r.productName}</span> },
    { key: 'productType', header: 'Type', render: (r) => <StatusBadge status={r.productType} /> },
    { key: 'warehouseName', header: 'Warehouse', render: (r) => <span>{r.warehouseName} <span className="text-xs text-slate-400">({r.warehouseCode})</span></span> },
    { key: 'reservedQuantity', header: 'Reserved', align: 'right', render: (r) => <span className="text-amber-700">{formatQty(r.reservedQuantity)}</span> },
    { key: 'availableQuantity', header: 'Available', align: 'right', render: (r) => <span className="font-bold text-emerald-700">{formatQty(r.availableQuantity)} {r.unitSymbol}</span> },
    { key: 'stockValue', header: 'Stock Value', align: 'right', render: (r) => formatCurrency(r.stockValue) },
  ];

  const outOfStockColumns = [
    { key: 'productCode', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.productCode}</span> },
    {
      key: 'name',
      header: 'Product',
      render: (r) => (
        <div>
          <span className="font-medium text-slate-900">{r.name}</span>
          {(r.productFamily || r.variantName) && (
            <div className="text-[11px] text-slate-500">
              {r.productFamily}{r.variantName ? ` • ${r.variantName}` : ''}
            </div>
          )}
        </div>
      ),
    },
    ...(!isSalesOnly ? [{ key: 'productType', header: 'Type', render: (r) => <StatusBadge status={r.productType} /> }] : []),
    { key: 'categoryName', header: 'Category' },
    { key: 'sellingPrice', header: 'MRP / Sell', align: 'right', render: (r) => <span className="font-semibold text-slate-900">{formatCurrency(r.sellingPrice)}</span> },
    { key: 'minimumStock', header: 'Min Stock', align: 'right', render: (r) => `${formatQty(r.minimumStock)} ${r.unitSymbol}` },
    {
      key: 'availableQuantity',
      header: 'Available Stock',
      align: 'right',
      render: (r) => (
        <span className="inline-flex items-center rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ring-rose-600/25">
          0 {r.unitSymbol} • OUT OF STOCK
        </span>
      ),
    },
  ];

  const lowStockColumns = [
    { key: 'productCode', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.productCode}</span> },
    { key: 'productName', header: 'Product', render: (r) => <span className="font-medium text-slate-900">{r.productName}</span> },
    { key: 'productType', header: 'Type', render: (r) => <StatusBadge status={r.productType} /> },
    { key: 'totalAvailableQuantity', header: 'Available', align: 'right', render: (r) => `${formatQty(r.totalAvailableQuantity)} ${r.unitSymbol}` },
    { key: 'minimumStock', header: 'Minimum', align: 'right', render: (r) => `${formatQty(r.minimumStock)} ${r.unitSymbol}` },
    { key: 'shortageQuantity', header: 'Shortage', align: 'right', render: (r) => <span className="font-semibold text-rose-600">-{formatQty(r.shortageQuantity)} {r.unitSymbol}</span> },
  ];

  const txColumns = [
    { key: 'transactionNumber', header: 'Tx #', render: (r) => <span className="font-mono text-xs">{r.transactionNumber}</span> },
    { key: 'transactionType', header: 'Movement', render: (r) => <StatusBadge status={r.transactionType} /> },
    { key: 'productName', header: 'Product', render: (r) => <span className="font-medium text-slate-900">{r.productName}</span> },
    { key: 'warehouseName', header: 'Warehouse' },
    {
      key: 'quantity',
      header: 'Qty Delta',
      align: 'right',
      render: (r) => (
        <span className={`font-semibold ${Number(r.quantity) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
          {Number(r.quantity) >= 0 ? '+' : ''}
          {formatQty(r.quantity)} {r.unitSymbol}
        </span>
      ),
    },
    { key: 'previousStock', header: 'Prev', align: 'right', render: (r) => formatQty(r.previousStock) },
    { key: 'updatedStock', header: 'Updated', align: 'right', render: (r) => <span className="font-semibold">{formatQty(r.updatedStock)}</span> },
    { key: 'remarks', header: 'Remarks', render: (r) => <span className="max-w-xs truncate block" title={r.remarks}>{r.remarks || '—'}</span> },
    { key: 'createdByUsername', header: 'By' },
    { key: 'createdAt', header: 'Timestamp', render: (r) => formatDateTime(r.createdAt) },
  ];

  const warehouseColumns = [
    { key: 'warehouseCode', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.warehouseCode}</span> },
    { key: 'name', header: 'Warehouse Name', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
    { key: 'location', header: 'Location' },
    { key: 'active', header: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openWarehouseDetails(r)}
            className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </button>
          {canMutateStock && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingWh(r);
                  setWhForm({ warehouseCode: r.warehouseCode, name: r.name, location: r.location, description: r.description || '', active: r.active });
                  setWhModalOpen(true);
                }}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
                title="Edit"
              >
                <Pencil className="w-4 h-4" />
              </button>
              {r.active && (
                <button type="button" onClick={() => handleDeactivateWh(r)} className="p-1.5 rounded-lg text-slate-600 hover:bg-rose-50 hover:text-rose-600" title="Deactivate">
                  <Ban className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      {/* Tabs + Actions on one row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 mb-4 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'stock', label: 'Current Stock', show: true },
            { key: 'outOfStock', label: 'Out of Stock', show: true },
            { key: 'low', label: 'Low Stock Alerts', show: canViewLowStock },
            { key: 'transactions', label: 'Stock Transactions Ledger', show: canViewLedger },
            { key: 'warehouses', label: 'Warehouse', show: true },
          ]
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setActiveTab(t.key);
                  setPage(0);
                }}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium transition ${
                  activeTab === t.key
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>

        {canMutateStock && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAdjustForm({
                  itemType: 'FINISHED_GOOD',
                  productId: '',
                  warehouseId: warehouses[0]?.id ? String(warehouses[0].id) : '',
                  quantity: '',
                  remarks: '',
                });
                setAdjustOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold shadow-xs"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Adjust Stock
            </button>
            {warehouses.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setTransferForm({
                    itemType: 'FINISHED_GOOD',
                    productId: '',
                    sourceWarehouseId: '',
                    destinationWarehouseId: '',
                    quantity: '',
                    remarks: '',
                  });
                  setTransferOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-3.5 py-2 text-sm font-medium shadow-xs"
              >
                <ArrowLeftRight className="w-4 h-4 text-indigo-600" />
                Transfer Stock
              </button>
            )}
          </div>
        )}
      </div>

      {/* Filters */}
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
            placeholder="Search product or code..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        {warehouses.length > 1 && (activeTab === 'stock' || activeTab === 'transactions') && (
          <select
            value={warehouseFilter}
            onChange={(e) => {
              setWarehouseFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
          >
            <option value="">All Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>{w.name} ({w.warehouseCode})</option>
            ))}
          </select>
        )}

        {!isSalesOnly && (activeTab === 'stock' || activeTab === 'outOfStock' || activeTab === 'low') && (
          <select
            value={productTypeFilter}
            onChange={(e) => {
              setProductTypeFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
          >
            <option value="">All Item Types</option>
            <option value="FINISHED_GOOD">Products (Finished Goods)</option>
            <option value="RAW_MATERIAL">Raw Materials</option>
          </select>
        )}

        {activeTab === 'transactions' && (
          <select
            value={txTypeFilter}
            onChange={(e) => {
              setTxTypeFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
          >
            <option value="">All Movement Types</option>
            {TX_TYPES.map((t) => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
        )}
      </div>

      {activeTab === 'outOfStock' ? (
        <DataTable
          columns={outOfStockColumns}
          data={outOfStockRows}
          loading={loading}
          rowKey="id"
          emptyText="Great news — no products are currently at 0 stock!"
        />
      ) : activeTab === 'low' ? (
        <DataTable columns={lowStockColumns} data={lowStockRows} loading={loading} rowKey="productId" emptyText="No products below minimum stock." />
      ) : (
        <DataTable
          columns={activeTab === 'stock' ? stockColumns : activeTab === 'transactions' ? txColumns : warehouseColumns}
          data={
            activeTab === 'stock'
              ? (pageData?.content || []).filter((r) => Number(r.quantityOnHand) > 0 || Number(r.reservedQuantity) > 0)
              : pageData?.content || []
          }
          loading={loading}
          pageData={pageData}
          onPageChange={setPage}
        />
      )}

      {/* Stock Adjustment Modal with Product / Raw Material Selector */}
      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Stock Adjustment"
        subtitle="Select Product or Raw Material, then choose the item and quantity delta (+ to add, - to deduct)"
        size="md"
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Item Category *</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjustForm({ ...adjustForm, itemType: 'FINISHED_GOOD', productId: '' })}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                  adjustForm.itemType === 'FINISHED_GOOD'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Product (Finished Good)
              </button>
              <button
                type="button"
                onClick={() => setAdjustForm({ ...adjustForm, itemType: 'RAW_MATERIAL', productId: '' })}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                  adjustForm.itemType === 'RAW_MATERIAL'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Raw Material
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {adjustForm.itemType === 'FINISHED_GOOD' ? 'Select Product *' : 'Select Raw Material *'}
            </label>
            <select
              required
              value={adjustForm.productId}
              onChange={(e) => setAdjustForm({ ...adjustForm, productId: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">
                {adjustForm.itemType === 'FINISHED_GOOD' ? 'Choose a finished product...' : 'Choose a raw material...'}
              </option>
              {adjustCandidates.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.productCode} — {p.name}{p.variantName ? ` (${p.variantName})` : ''} [{p.unitSymbol}]
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Warehouse *</label>
            <select required value={adjustForm.warehouseId} onChange={(e) => setAdjustForm({ ...adjustForm, warehouseId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select warehouse</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseCode} — {w.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity Delta (+ / -) *</label>
            <input type="number" step="0.0001" required value={adjustForm.quantity} onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="e.g. 10 or -2" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reason / Remarks *</label>
            <textarea required rows={2} value={adjustForm.remarks} onChange={(e) => setAdjustForm({ ...adjustForm, remarks: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="Audit reconciliation / damaged item removal" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setAdjustOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {submitting ? 'Applying...' : 'Apply Adjustment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Warehouse Transfer Modal with Product / Raw Material Selector */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Warehouse Stock Transfer"
        subtitle="Select Product or Raw Material, then transfer available stock atomically between warehouses"
        size="md"
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Item Category *</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTransferForm({ ...transferForm, itemType: 'FINISHED_GOOD', productId: '' })}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                  transferForm.itemType === 'FINISHED_GOOD'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Product (Finished Good)
              </button>
              <button
                type="button"
                onClick={() => setTransferForm({ ...transferForm, itemType: 'RAW_MATERIAL', productId: '' })}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                  transferForm.itemType === 'RAW_MATERIAL'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Raw Material
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {transferForm.itemType === 'FINISHED_GOOD' ? 'Select Product *' : 'Select Raw Material *'}
            </label>
            <select
              required
              value={transferForm.productId}
              onChange={(e) => setTransferForm({ ...transferForm, productId: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">
                {transferForm.itemType === 'FINISHED_GOOD' ? 'Choose a finished product...' : 'Choose a raw material...'}
              </option>
              {transferCandidates.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.productCode} — {p.name}{p.variantName ? ` (${p.variantName})` : ''} [{p.unitSymbol}]
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Source Warehouse *</label>
              <select required value={transferForm.sourceWarehouseId} onChange={(e) => setTransferForm({ ...transferForm, sourceWarehouseId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select source</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseCode} — {w.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Destination Warehouse *</label>
              <select required value={transferForm.destinationWarehouseId} onChange={(e) => setTransferForm({ ...transferForm, destinationWarehouseId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select destination</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseCode} — {w.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Transfer Quantity *</label>
            <input type="number" step="0.0001" min="0.0001" required value={transferForm.quantity} onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
            <input value={transferForm.remarks} onChange={(e) => setTransferForm({ ...transferForm, remarks: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="Optional transfer note" />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setTransferOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {submitting ? 'Transferring...' : 'Execute Transfer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Warehouse Details Modal */}
      <Modal
        open={Boolean(detailWh)}
        onClose={() => setDetailWh(null)}
        title={detailWh?.name || 'Warehouse Details'}
        subtitle={`${detailWh?.warehouseCode || ''} • ${detailWh?.location || ''}`}
        size="md"
      >
        {detailWh && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3.5 text-xs">
              <div><div className="text-slate-500">Code</div><div className="font-mono font-bold text-slate-900 mt-0.5">{detailWh.warehouseCode}</div></div>
              <div><div className="text-slate-500">Status</div><div className="mt-0.5"><StatusBadge status={detailWh.active ? 'ACTIVE' : 'INACTIVE'} /></div></div>
              <div className="col-span-2"><div className="text-slate-500">Location</div><div className="font-semibold text-slate-900 mt-0.5">{detailWh.location}</div></div>
              <div className="col-span-2"><div className="text-slate-500">Description</div><div className="text-slate-700 mt-0.5">{detailWh.description || 'No description provided.'}</div></div>
            </div>

            <DataTable
              size="xs"
              stickyHeader
              maxHeight="max-h-56"
              title={`Stock Items in ${detailWh.name} (${detailWhStock.length})`}
              columns={[
                { key: 'productName', header: 'Item', render: (s) => <span className="font-medium text-slate-900">{s.productName}</span> },
                { key: 'reservedQuantity', header: 'Reserved', align: 'right', render: (s) => <span className="text-amber-700">{formatQty(s.reservedQuantity)}</span> },
                {
                  key: 'availableQuantity',
                  header: 'Available',
                  align: 'right',
                  render: (s) => <span className="font-semibold text-emerald-700">{formatQty(s.availableQuantity)} {s.unitSymbol}</span>,
                },
              ]}
              data={detailWhStock}
              emptyText="No stock records in this warehouse."
            />
          </div>
        )}
      </Modal>

      {/* Warehouse CRUD Modal */}
      <Modal open={whModalOpen} onClose={() => setWhModalOpen(false)} title={editingWh ? 'Edit Warehouse' : 'Create Warehouse'} size="sm">
        <form onSubmit={handleSaveWarehouse} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Warehouse Code *</label>
            <input required value={whForm.warehouseCode} onChange={(e) => setWhForm({ ...whForm, warehouseCode: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="WH-03" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Warehouse Name *</label>
            <input required value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Location *</label>
            <input required value={whForm.location} onChange={(e) => setWhForm({ ...whForm, location: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <textarea rows={2} value={whForm.description} onChange={(e) => setWhForm({ ...whForm, description: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={Boolean(whForm.active)} onChange={(e) => setWhForm({ ...whForm, active: e.target.checked })} /> Active
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setWhModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
