import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Pencil,
  Ban,
  Lock,
  Lightbulb,
  Tv,
  Fan,
  Flame,
  PlugZap,
  Cpu,
  Layers,
  Boxes,
  Loader2,
  ExternalLink,
  ShieldCheck,
  Eye,
} from 'lucide-react';
import {
  productsApi,
  categoriesApi,
  unitsApi,
  customersApi,
  suppliersApi,
  employeesApi,
  bomsApi,
  inventoryApi,
} from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { extractErrorMessage, formatCurrency, formatDate, formatQty, todayIso } from '../utils/formatters';
import { useDebouncedValue, patchPageRow, removePageRow } from '../utils/statePatch';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

const TABS = [
  { key: 'products', label: 'Products', readRoles: ['ADMIN', 'MANAGER', 'SALES', 'PRODUCTION', 'QA', 'WAREHOUSE'], writeRoles: ['ADMIN', 'MANAGER'], deactivateRoles: ['ADMIN', 'MANAGER'] },
  { key: 'categories', label: 'Categories', readRoles: ['ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE'], writeRoles: ['ADMIN', 'MANAGER'], deactivateRoles: ['ADMIN', 'MANAGER'] },
  { key: 'rawMaterials', label: 'Raw Materials', readRoles: ['ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE'], writeRoles: ['ADMIN', 'MANAGER'], deactivateRoles: ['ADMIN', 'MANAGER'] },
  { key: 'units', label: 'Units', readRoles: ['ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE'], writeRoles: ['ADMIN', 'MANAGER'], deactivateRoles: ['ADMIN', 'MANAGER'] },
  { key: 'customers', label: 'Customers', readRoles: ['ADMIN', 'MANAGER', 'SALES'], writeRoles: ['ADMIN', 'MANAGER', 'SALES'], deactivateRoles: ['ADMIN', 'MANAGER', 'SALES'] },
  { key: 'suppliers', label: 'Suppliers', readRoles: ['ADMIN', 'MANAGER', 'WAREHOUSE'], writeRoles: ['ADMIN', 'MANAGER'], deactivateRoles: ['ADMIN', 'MANAGER'] },
];

function getProductVisual(product) {
  const text = `${product?.productFamily || ''} ${product?.name || ''}`.toLowerCase();
  if (text.includes('bulb') || text.includes('light')) {
    return { Icon: Lightbulb, gradient: 'from-amber-400 to-orange-500', label: 'LED Lighting' };
  }
  if (text.includes('tv') || text.includes('display')) {
    return { Icon: Tv, gradient: 'from-indigo-500 to-violet-600', label: 'Smart Display' };
  }
  if (text.includes('fan')) {
    return { Icon: Fan, gradient: 'from-sky-500 to-cyan-600', label: 'Air & Ventilation' };
  }
  if (text.includes('induction') || text.includes('cook')) {
    return { Icon: Flame, gradient: 'from-rose-500 to-orange-600', label: 'Kitchen Electronics' };
  }
  if (text.includes('power') || text.includes('strip') || text.includes('surge') || text.includes('extension')) {
    return { Icon: PlugZap, gradient: 'from-emerald-500 to-teal-600', label: 'Power Distribution' };
  }
  return { Icon: Cpu, gradient: 'from-slate-600 to-indigo-700', label: 'Electronics' };
}

export default function MasterDataPage() {
  const { hasAnyRole, isSalesOnly } = useAuth();
  const { settings } = useSettings();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const visibleTabs = isSalesOnly
    ? TABS.filter((t) => t.key === 'products' || t.key === 'customers')
    : TABS.filter((t) => hasAnyRole(...t.readRoles));
  const resolveTabParam = (param) => (param && visibleTabs.some((t) => t.key === param) ? param : null);
  const [activeTab, setActiveTab] = useState(() => resolveTabParam(searchParams.get('tab')) || visibleTabs[0]?.key || 'products');

  useEffect(() => {
    const target = resolveTabParam(searchParams.get('tab'));
    if (target) {
      setActiveTab(target);
      setPage(0);
    }
  }, [searchParams]);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [activeFilter, setActiveFilter] = useState('');
  const [productFamilyFilter, setProductFamilyFilter] = useState('');
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(false);

  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [families, setFamilies] = useState([]);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  // Finished Product Detail Modal (Description, Visual, Stock, Required Raw Materials from Active BOM)
  const [detailProduct, setDetailProduct] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailBom, setDetailBom] = useState(null);
  const [detailStock, setDetailStock] = useState([]);

  const currentTabMeta = TABS.find((t) => t.key === activeTab);
  const canWrite = currentTabMeta ? hasAnyRole(...currentTabMeta.writeRoles) : false;
  const canDeactivate = currentTabMeta ? hasAnyRole(...(currentTabMeta.deactivateRoles || currentTabMeta.writeRoles)) : false;
  const isProductTab = activeTab === 'products' || activeTab === 'rawMaterials';

  const getApi = (tab) =>
    ({
      products: productsApi,
      rawMaterials: productsApi,
      categories: categoriesApi,
      units: unitsApi,
      customers: customersApi,
      suppliers: suppliersApi,
      employees: employeesApi,
    }[tab]);

  const loadLookups = useCallback(async () => {
    try {
      const [cats, uts, fams] = await Promise.all([
        categoriesApi.list({ page: 0, size: 100, active: true }),
        unitsApi.list({ page: 0, size: 100, active: true }),
        productsApi.families(activeTab === 'rawMaterials' ? 'RAW_MATERIAL' : 'FINISHED_GOOD'),
      ]);
      setCategories(cats?.content || []);
      setUnits(uts?.content || []);
      setFamilies(fams || []);
    } catch {
      // ignore if user lacks access
    }
  }, [activeTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const api = getApi(activeTab);
      const params = {
        page,
        size: 15,
        search: debouncedSearch.trim() || undefined,
        active: activeFilter === '' ? undefined : activeFilter === 'true',
      };
      if (activeTab === 'products') {
        params.productType = 'FINISHED_GOOD';
        if (productFamilyFilter) params.productFamily = productFamilyFilter;
      } else if (activeTab === 'rawMaterials') {
        params.productType = 'RAW_MATERIAL';
        if (productFamilyFilter) params.productFamily = productFamilyFilter;
      }
      const res = await api.list(params);
      setPageData(res);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, debouncedSearch, activeFilter, productFamilyFilter, toast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openProductDetail = async (product) => {
    setDetailProduct(product);
    setDetailBom(null);
    setDetailStock([]);
    setDetailLoading(true);
    try {
      if (isSalesOnly) {
        const stockRes = await inventoryApi.byProduct(product.id);
        setDetailStock(stockRes || []);
      } else {
        const [bomRes, stockRes] = await Promise.allSettled([
          bomsApi.activeByProduct(product.id),
          inventoryApi.byProduct(product.id),
        ]);
        if (bomRes.status === 'fulfilled') setDetailBom(bomRes.value);
        if (stockRes.status === 'fulfilled') setDetailStock(stockRes.value || []);
      }
    } catch {
      // ignore
    } finally {
      setDetailLoading(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    if (activeTab === 'products') {
      setForm({
        productCode: '',
        name: '',
        productFamily: '',
        variantName: '',
        brand: settings.fixedBrand || settings.companyName,
        specifications: '',
        warrantyMonths: '12',
        hsnCode: '',
        categoryId: categories[0]?.id || '',
        unitId: units.find((u) => ['pcs', 'piece'].includes(u.symbol?.toLowerCase()) || u.name?.toLowerCase() === 'piece')?.id || units[0]?.id || '',
        description: '',
        sellingPrice: '0.00',
        costPrice: '0.00',
        minimumStock: '10',
        productType: 'FINISHED_GOOD',
        active: true,
      });
    } else if (activeTab === 'rawMaterials') {
      setForm({
        productCode: '',
        name: '',
        productFamily: '',
        variantName: '',
        brand: '',
        specifications: '',
        warrantyMonths: '0',
        hsnCode: '',
        categoryId: categories.find((c) => c.name.toLowerCase().includes('component'))?.id || categories[0]?.id || '',
        unitId: units.find((u) => ['pcs', 'piece'].includes(u.symbol?.toLowerCase()) || u.name?.toLowerCase() === 'piece')?.id || units[0]?.id || '',
        description: '',
        sellingPrice: '0.00',
        costPrice: '0.00',
        minimumStock: '50',
        productType: 'RAW_MATERIAL',
        active: true,
      });
    } else if (activeTab === 'categories') {
      setForm({ name: '', description: '', active: true });
    } else if (activeTab === 'units') {
      setForm({ name: '', symbol: '', description: '', active: true });
    } else if (activeTab === 'customers') {
      setForm({ customerCode: '', name: '', contactPerson: '', phone: '', email: '', address: '', gstNumber: '', active: true });
    } else if (activeTab === 'suppliers') {
      setForm({ supplierCode: '', name: '', contactPerson: '', phone: '', email: '', address: '', gstNumber: '', active: true });
    } else if (activeTab === 'employees') {
      setForm({ employeeCode: '', name: '', phone: '', email: '', department: '', designation: '', joiningDate: todayIso(), active: true });
    }
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    if (isProductTab) {
      setForm({
        productCode: row.productCode,
        name: row.name,
        productFamily: row.productFamily || '',
        variantName: row.variantName || '',
        brand: activeTab === 'products' ? (settings.fixedBrand || settings.companyName) : (row.brand || ''),
        specifications: row.specifications || '',
        warrantyMonths: row.warrantyMonths ?? '',
        hsnCode: row.hsnCode || '',
        categoryId: row.categoryId,
        unitId: row.unitId,
        description: row.description || '',
        sellingPrice: row.sellingPrice,
        costPrice: row.costPrice,
        minimumStock: row.minimumStock,
        productType: activeTab === 'products' ? 'FINISHED_GOOD' : 'RAW_MATERIAL',
        active: row.active,
      });
    } else {
      setForm({
        ...row,
        email: row.email || '',
        gstNumber: row.gstNumber || '',
        description: row.description || '',
        address: row.address || '',
        contactPerson: row.contactPerson || '',
      });
    }
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const api = getApi(activeTab);
      const payload = { ...form };
      if (isProductTab) {
        payload.productType = activeTab === 'products' ? 'FINISHED_GOOD' : 'RAW_MATERIAL';
        if (activeTab === 'products') {
          payload.brand = settings.fixedBrand || settings.companyName;
        }
        payload.categoryId = Number(payload.categoryId);
        payload.unitId = Number(payload.unitId);
        payload.sellingPrice = Number(payload.sellingPrice || 0);
        payload.costPrice = Number(payload.costPrice || 0);
        payload.minimumStock = Number(payload.minimumStock || 0);
        payload.warrantyMonths =
          payload.warrantyMonths === '' || payload.warrantyMonths === null ? null : Number(payload.warrantyMonths);
      }
      if (editing) {
        const saved = await api.update(editing.id, payload);
        toast.success('Record updated successfully');
        setModalOpen(false);
        if (saved?.id) {
          patchPageRow(setPageData, saved);
        } else {
          loadData();
        }
      } else {
        await api.create(payload);
        toast.success('Record created successfully');
        setModalOpen(false);
        loadData();
      }
      if (activeTab === 'categories' || activeTab === 'units' || isProductTab) loadLookups();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (row) => {
    if (!window.confirm(`Deactivate "${row.name}"? Historical records will remain intact.`)) return;
    try {
      await getApi(activeTab).deactivate(row.id);
      toast.success(`"${row.name}" deactivated`);
      if (activeFilter === 'true') {
        removePageRow(setPageData, row.id);
      } else {
        patchPageRow(setPageData, { ...row, active: false });
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  // Generic Entity Detail Modal (Raw Material, Customer, Supplier, Employee)
  const [entityDetail, setEntityDetail] = useState(null); // { type, record, stock }

  const openEntityDetail = async (type, record) => {
    setEntityDetail({ type, record, stock: [] });
    if (type === 'rawMaterial') {
      try {
        const stock = await inventoryApi.byProduct(record.id);
        setEntityDetail({ type, record, stock: stock || [] });
      } catch {
        // ignore
      }
    }
  };

  const makeActionCol = (onSeeDetails = null, allowEdit = true) => ({
    key: '_actions',
    header: 'Actions',
    align: 'right',
    render: (row) => (
      <div className="inline-flex items-center gap-1.5">
        {onSeeDetails && (
          <button
            type="button"
            onClick={() => onSeeDetails(row)}
            className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </button>
        )}
        {allowEdit && canWrite && (
          <>
            <button
              type="button"
              onClick={() => openEdit(row)}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
              title="Edit"
            >
              <Pencil className="w-4 h-4" />
            </button>
            {row.active && canDeactivate && (
              <button
                type="button"
                onClick={() => handleDeactivate(row)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                title="Deactivate"
              >
                <Ban className="w-4 h-4" />
              </button>
            )}
          </>
        )}
        {!onSeeDetails && (!allowEdit || !canWrite) && (
          <span className="text-xs text-slate-400">Read-only</span>
        )}
      </div>
    ),
  });

  const actionCol = makeActionCol(null, true);

  const columnsByTab = {
    products: [
      { key: 'productCode', header: 'SKU', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.productCode}</span> },
      {
        key: 'name',
        header: 'Final Product',
        render: (r) => (
          <div>
            <button
              type="button"
              onClick={() => openProductDetail(r)}
              className="text-left font-semibold text-indigo-600 hover:text-indigo-800 hover:underline transition"
            >
              {r.name}
            </button>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              {r.productFamily && (
                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                  {r.productFamily}
                </span>
              )}
              {r.variantName && <span className="text-[11px] text-slate-500">{r.variantName}</span>}
            </div>
          </div>
        ),
      },
      { key: 'categoryName', header: 'Category' },
      { key: 'hsnCode', header: 'HSN / Warranty', render: (r) => <span className="text-xs text-slate-600">{r.hsnCode || '—'}{r.warrantyMonths ? ` • ${r.warrantyMonths}m` : ''}</span> },
      ...(!isSalesOnly ? [{ key: 'costPrice', header: 'Cost', align: 'right', render: (r) => formatCurrency(r.costPrice) }] : []),
      { key: 'sellingPrice', header: 'MRP / Sell', align: 'right', render: (r) => <span className="font-semibold text-slate-900">{formatCurrency(r.sellingPrice)}</span> },
      { key: 'minimumStock', header: 'Min Stock', align: 'right', render: (r) => `${formatQty(r.minimumStock)} ${r.unitSymbol}` },
      { key: 'active', header: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
      makeActionCol((r) => openProductDetail(r), !isSalesOnly),
    ],
    rawMaterials: [
      { key: 'productCode', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.productCode}</span> },
      {
        key: 'name',
        header: 'Raw Material / Component',
        render: (r) => (
          <div>
            <div className="font-medium text-slate-900">{r.name}</div>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              {r.productFamily && (
                <span className="rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">
                  {r.productFamily}
                </span>
              )}
              {r.variantName && <span className="text-[11px] text-slate-500">{r.variantName}</span>}
            </div>
          </div>
        ),
      },
      { key: 'brand', header: 'Maker / Brand', render: (r) => r.brand || '—' },
      { key: 'hsnCode', header: 'HSN', render: (r) => <span className="font-mono text-xs">{r.hsnCode || '—'}</span> },
      { key: 'costPrice', header: 'Unit Cost', align: 'right', render: (r) => <span className="font-semibold">{formatCurrency(r.costPrice)}</span> },
      { key: 'minimumStock', header: 'Min Stock', align: 'right', render: (r) => `${formatQty(r.minimumStock)} ${r.unitSymbol}` },
      { key: 'active', header: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
      makeActionCol((r) => openEntityDetail('rawMaterial', r), true),
    ],
    categories: [
      { key: 'name', header: 'Name', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
      { key: 'description', header: 'Description' },
      { key: 'active', header: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
      actionCol,
    ],
    units: [
      { key: 'symbol', header: 'Symbol', render: (r) => <span className="font-mono font-bold text-indigo-700">{r.symbol}</span> },
      { key: 'name', header: 'Name', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
      { key: 'description', header: 'Description' },
      { key: 'active', header: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
      actionCol,
    ],
    customers: [
      { key: 'customerCode', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.customerCode}</span> },
      { key: 'name', header: 'Customer Name', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
      { key: 'contactPerson', header: 'Contact' },
      { key: 'phone', header: 'Phone' },
      { key: 'active', header: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
      makeActionCol((r) => openEntityDetail('customer', r), true),
    ],
    suppliers: [
      { key: 'supplierCode', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.supplierCode}</span> },
      { key: 'name', header: 'Supplier Name', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
      { key: 'contactPerson', header: 'Contact' },
      { key: 'phone', header: 'Phone' },
      { key: 'active', header: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
      makeActionCol((r) => openEntityDetail('supplier', r), true),
    ],
    employees: [
      { key: 'employeeCode', header: 'Code', render: (r) => <span className="font-mono text-xs font-semibold">{r.employeeCode}</span> },
      { key: 'name', header: 'Name', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
      { key: 'department', header: 'Department' },
      { key: 'designation', header: 'Designation' },
      { key: 'phone', header: 'Phone' },
      { key: 'active', header: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
      makeActionCol((r) => openEntityDetail('employee', r), true),
    ],
  };

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));
  const detailVisual = detailProduct ? getProductVisual(detailProduct) : null;

  return (
    <div>
      {/* Ordered Tabs + Action button on one row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 mb-4 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {visibleTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key);
                setPage(0);
                setSearch('');
                setActiveFilter('');
                setProductFamilyFilter('');
              }}
              className={`px-3.5 py-2 rounded-xl text-sm font-medium transition ${
                activeTab === tab.key
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add {activeTab === 'products' ? 'Product' : activeTab === 'rawMaterials' ? 'Raw Material' : currentTabMeta?.label}
          </button>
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
            placeholder={`Search ${currentTabMeta?.label.toLowerCase()}...`}
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm focus:border-indigo-500 outline-none"
          />
        </div>

        {isProductTab && (
          <select
            value={productFamilyFilter}
            onChange={(e) => {
              setProductFamilyFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
          >
            <option value="">{activeTab === 'products' ? 'All Product Lines' : 'All Component Groups'}</option>
            {families.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        )}

        <select
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value);
            setPage(0);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
        >
          <option value="">All Statuses</option>
          <option value="true">Active Only</option>
          <option value="false">Inactive Only</option>
        </select>
      </div>

      <DataTable
        columns={columnsByTab[activeTab] || []}
        data={pageData?.content || []}
        loading={loading}
        pageData={pageData}
        onPageChange={setPage}
      />

      {/* Finished Product Detail Popup (Visual Card + Description + Specs + Live Stock + Required Raw Materials) */}
      <Modal
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct?.name || 'Product Details'}
        subtitle={`${detailProduct?.productCode || ''} • ${detailProduct?.brand || settings.fixedBrand}`}
        size="lg"
      >
        {detailProduct && detailVisual && (
          <div className="space-y-5">
            {/* Hero visual banner + core facts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
              <div
                className={`rounded-2xl bg-gradient-to-br ${detailVisual.gradient} p-6 text-white flex flex-col items-center justify-center text-center shadow-md`}
              >
                <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center mb-3">
                  <detailVisual.Icon className="w-9 h-9 text-white" />
                </div>
                <div className="text-xs uppercase tracking-wider font-semibold text-white/85">{detailVisual.label}</div>
                <div className="text-sm font-bold mt-1">{detailProduct.variantName || detailProduct.productFamily}</div>
                <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/20 px-2.5 py-0.5 text-[11px] font-mono">
                  {detailProduct.productCode}
                </div>
              </div>

              <div className="sm:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500">Brand & Family</div>
                    <div className="text-sm font-bold text-slate-900">
                      {detailProduct.brand || settings.fixedBrand} • {detailProduct.productFamily || detailProduct.categoryName}
                    </div>
                  </div>
                  <StatusBadge status={detailProduct.active ? 'ACTIVE' : 'INACTIVE'} />
                </div>

                <div className={`grid grid-cols-2 ${isSalesOnly ? 'sm:grid-cols-3' : 'sm:grid-cols-4'} gap-3 text-xs pt-2 border-t border-slate-200`}>
                  <div>
                    <div className="text-slate-500">Selling Price</div>
                    <div className="font-bold text-indigo-600 text-sm mt-0.5">{formatCurrency(detailProduct.sellingPrice)}</div>
                  </div>
                  {!isSalesOnly && (
                    <div>
                      <div className="text-slate-500">Unit Cost</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{formatCurrency(detailProduct.costPrice)}</div>
                    </div>
                  )}
                  <div>
                    <div className="text-slate-500">Warranty</div>
                    <div className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      {detailProduct.warrantyMonths ? `${detailProduct.warrantyMonths} Months` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">HSN Code</div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">{detailProduct.hsnCode || '—'}</div>
                  </div>
                </div>

                {detailProduct.specifications && (
                  <div className="pt-2 border-t border-slate-200 text-xs">
                    <span className="font-semibold text-slate-700">Specifications: </span>
                    <span className="text-slate-600">{detailProduct.specifications}</span>
                  </div>
                )}

                {detailProduct.description && (
                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">Description: </span>
                    {detailProduct.description}
                  </div>
                )}
              </div>
            </div>

            {detailLoading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Loading BOM raw materials & stock...
              </div>
            ) : (
              <>
                {/* Required Raw Materials (hidden from SALES-only users) */}
                {!isSalesOnly && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                        <Layers className="w-4 h-4 text-indigo-600" />
                        Raw Materials Required (per 1 {detailProduct.unitSymbol})
                      </h4>
                      {detailBom ? (
                        <span className="text-xs font-mono bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded font-semibold">
                          {detailBom.bomCode} • v{detailBom.version} ACTIVE
                        </span>
                      ) : (
                        <Link to="/bom" className="text-xs font-semibold text-indigo-600 inline-flex items-center gap-1 hover:underline">
                          Configure BOM <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>

                    {detailBom && detailBom.items?.length > 0 ? (
                      <DataTable
                        size="xs"
                        columns={[
                          {
                            key: 'rawMaterialName',
                            header: 'Component / Raw Material',
                            render: (item) => (
                              <span>
                                <span className="font-medium text-slate-900">{item.rawMaterialName}</span>
                                <span className="ml-1.5 font-mono text-[10px] text-slate-400">({item.rawMaterialCode})</span>
                              </span>
                            ),
                          },
                          {
                            key: 'requiredQuantity',
                            header: 'Required Qty / Unit',
                            align: 'right',
                            render: (item) => <span className="font-bold text-indigo-600">{formatQty(item.requiredQuantity)} {item.unitSymbol}</span>,
                          },
                        ]}
                        data={detailBom.items}
                      />
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 text-center">
                        No active Bill of Materials defined for this product yet.
                      </div>
                    )}
                  </div>
                )}

                {/* Live Warehouse Stock */}
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-2">
                    <Boxes className="w-4 h-4 text-indigo-600" />
                    Warehouse Stock Availability
                  </h4>
                  {detailStock.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {detailStock.map((s) => (
                        <div key={s.id} className="rounded-xl border border-slate-200 p-3 text-xs flex items-center justify-between">
                          <div>
                            <div className="font-semibold text-slate-900">{s.warehouseName}</div>
                            <div className="font-mono text-[10px] text-slate-400">{s.warehouseCode}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-emerald-600">{formatQty(s.availableQuantity)} {s.unitSymbol} avail</div>
                            <div className="text-[10px] text-slate-500">
                              On Hand: {formatQty(s.quantityOnHand)} • Reserved: {formatQty(s.reservedQuantity)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No stock currently recorded in any warehouse.</p>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editing ? 'Edit' : 'Create'} ${activeTab === 'products' ? 'Final Product' : activeTab === 'rawMaterials' ? 'Raw Material' : currentTabMeta?.label}`}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {isProductTab && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">SKU / Code *</label>
                <input
                  required
                  value={form.productCode || ''}
                  onChange={(e) => setField('productCode', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  placeholder={activeTab === 'products' ? 'SKU-018' : 'RM-023'}
                />
              </div>

              {/* Brand: Fixed & Locked for Final Products; editable for Raw Materials */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {activeTab === 'products' ? 'Brand (Fixed)' : 'Component Maker / Brand'}
                </label>
                {activeTab === 'products' ? (
                  <div className="relative">
                    <input
                      readOnly
                      disabled
                      value={settings.fixedBrand || settings.companyName}
                      className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 pr-9 text-sm font-semibold text-slate-700 cursor-not-allowed"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" title="Fixed brand configured in Settings" />
                  </div>
                ) : (
                  <input
                    value={form.brand || ''}
                    onChange={(e) => setField('brand', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    placeholder="ApexSemi / VisionPanel"
                  />
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {activeTab === 'products' ? 'Product Name *' : 'Raw Material Name *'}
                </label>
                <input
                  required
                  value={form.name || ''}
                  onChange={(e) => setField('name', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  placeholder={activeTab === 'products' ? 'LED Bulb 15W / Smart LED TV 65 Inch' : '15W SMD LED MCPCB Board'}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {activeTab === 'products' ? 'Product Family' : 'Component Group'}
                </label>
                <input
                  value={form.productFamily || ''}
                  onChange={(e) => setField('productFamily', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  placeholder={activeTab === 'products' ? 'LED Bulb / Smart LED TV / Ceiling Fan' : 'LED Component / TV Component'}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Variant / Rating</label>
                <input
                  value={form.variantName || ''}
                  onChange={(e) => setField('variantName', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  placeholder={activeTab === 'products' ? '9W Cool White / 55 Inch 4K / BLDC 28W' : '220V Surge Protected'}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
                <select required value={form.categoryId || ''} onChange={(e) => setField('categoryId', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Select category</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Unit *</label>
                <select required value={form.unitId || ''} onChange={(e) => setField('unitId', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Select unit</option>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Cost Price *</label>
                <input type="number" step="0.01" min="0" required value={form.costPrice ?? ''} onChange={(e) => setField('costPrice', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              {activeTab === 'products' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Selling Price (MRP) *</label>
                  <input type="number" step="0.01" min="0" required value={form.sellingPrice ?? ''} onChange={(e) => setField('sellingPrice', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">HSN Code</label>
                  <input value={form.hsnCode || ''} onChange={(e) => setField('hsnCode', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono" placeholder="8541" />
                </div>
              )}

              {activeTab === 'products' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">HSN Code</label>
                    <input value={form.hsnCode || ''} onChange={(e) => setField('hsnCode', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono" placeholder="8539" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Warranty (Months)</label>
                    <input type="number" min="0" max="240" value={form.warrantyMonths ?? ''} onChange={(e) => setField('warrantyMonths', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Minimum Stock *</label>
                <input type="number" step="0.0001" min="0" required value={form.minimumStock ?? ''} onChange={(e) => setField('minimumStock', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Technical Specifications</label>
                <input value={form.specifications || ''} onChange={(e) => setField('specifications', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="e.g. 28W BLDC Copper Motor, 350 RPM, RF Remote" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                <textarea rows={2} value={form.description || ''} onChange={(e) => setField('description', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setField('active', e.target.checked)} /> Active
              </label>
            </div>
          )}

          {activeTab === 'categories' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Category Name *</label>
                <input required value={form.name || ''} onChange={(e) => setField('name', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                <textarea rows={2} value={form.description || ''} onChange={(e) => setField('description', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setField('active', e.target.checked)} /> Active
              </label>
            </div>
          )}

          {activeTab === 'units' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Unit Name *</label>
                <input required value={form.name || ''} onChange={(e) => setField('name', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="Box" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Symbol *</label>
                <input required value={form.symbol || ''} onChange={(e) => setField('symbol', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="Kg, g, m, L, pcs" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                <input value={form.description || ''} onChange={(e) => setField('description', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setField('active', e.target.checked)} /> Active
              </label>
            </div>
          )}

          {(activeTab === 'customers' || activeTab === 'suppliers') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Code *</label>
                <input
                  required
                  value={activeTab === 'customers' ? form.customerCode || '' : form.supplierCode || ''}
                  onChange={(e) => setField(activeTab === 'customers' ? 'customerCode' : 'supplierCode', e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  placeholder={activeTab === 'customers' ? 'C-003' : 'S-006'}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Name *</label>
                <input required value={form.name || ''} onChange={(e) => setField('name', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Person</label>
                <input value={form.contactPerson || ''} onChange={(e) => setField('contactPerson', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone *</label>
                <input required value={form.phone || ''} onChange={(e) => setField('phone', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="+91-9876543210" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                <input type="email" value={form.email || ''} onChange={(e) => setField('email', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">GSTIN (Optional, 15 chars)</label>
                <input value={form.gstNumber || ''} onChange={(e) => setField('gstNumber', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono" placeholder="27ABCDE1234F1Z5" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
                <textarea rows={2} value={form.address || ''} onChange={(e) => setField('address', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setField('active', e.target.checked)} /> Active
              </label>
            </div>
          )}

          {activeTab === 'employees' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Employee Code *</label>
                <input required value={form.employeeCode || ''} onChange={(e) => setField('employeeCode', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="E-011" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
                <input required value={form.name || ''} onChange={(e) => setField('name', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone *</label>
                <input required value={form.phone || ''} onChange={(e) => setField('phone', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                <input type="email" value={form.email || ''} onChange={(e) => setField('email', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Department *</label>
                <input required value={form.department || ''} onChange={(e) => setField('department', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="SMT & PCB Assembly" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Designation *</label>
                <input required value={form.designation || ''} onChange={(e) => setField('designation', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="Assembly Engineer" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Joining Date *</label>
                <input type="date" required value={form.joiningDate || ''} onChange={(e) => setField('joiningDate', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setField('active', e.target.checked)} />
                <span className="text-sm text-slate-700">Active</span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Entity Detail Modal (Raw Material, Customer, Supplier, Employee) */}
      <Modal
        open={Boolean(entityDetail)}
        onClose={() => setEntityDetail(null)}
        title={
          entityDetail?.type === 'rawMaterial'
            ? entityDetail.record?.name || 'Raw Material Details'
            : entityDetail?.type === 'customer'
            ? entityDetail.record?.name || 'Customer Details'
            : entityDetail?.type === 'supplier'
            ? entityDetail.record?.name || 'Supplier Details'
            : entityDetail?.record?.name || 'Employee Details'
        }
        subtitle={
          entityDetail?.type === 'rawMaterial'
            ? `${entityDetail.record?.productCode || ''} • Raw Material`
            : entityDetail?.type === 'customer'
            ? `${entityDetail.record?.customerCode || ''} • Customer`
            : entityDetail?.type === 'supplier'
            ? `${entityDetail.record?.supplierCode || ''} • Supplier`
            : `${entityDetail?.record?.employeeCode || ''} • ${entityDetail?.record?.department || 'Employee'}`
        }
        size="lg"
      >
        {entityDetail?.type === 'rawMaterial' && entityDetail.record && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Code</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">{entityDetail.record.productCode}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Unit</div>
                <div className="font-semibold text-slate-900 mt-0.5">{entityDetail.record.unitName || entityDetail.record.unitSymbol} ({entityDetail.record.unitSymbol})</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Component Group</div>
                <div className="font-semibold text-slate-900 mt-0.5">{entityDetail.record.productFamily || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Variant / Spec</div>
                <div className="font-semibold text-slate-900 mt-0.5">{entityDetail.record.variantName || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Maker / Brand</div>
                <div className="font-semibold text-slate-900 mt-0.5">{entityDetail.record.brand || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">HSN Code</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">{entityDetail.record.hsnCode || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Unit Cost</div>
                <div className="font-bold text-slate-900 mt-0.5">{formatCurrency(entityDetail.record.costPrice)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Min Stock</div>
                <div className="font-semibold text-slate-900 mt-0.5">{formatQty(entityDetail.record.minimumStock)} {entityDetail.record.unitSymbol}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Status</div>
                <div className="mt-1"><StatusBadge status={entityDetail.record.active ? 'ACTIVE' : 'INACTIVE'} /></div>
              </div>
            </div>
            {entityDetail.record.specifications && (
              <div className="rounded-xl border border-slate-200 p-3 text-sm">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Technical Specifications</div>
                <p className="text-slate-700">{entityDetail.record.specifications}</p>
              </div>
            )}
            {entityDetail.record.description && (
              <div className="rounded-xl border border-slate-200 p-3 text-sm">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Description</div>
                <p className="text-slate-700">{entityDetail.record.description}</p>
              </div>
            )}
            <DataTable
              size="sm"
              title="Warehouse Stock Availability"
              columns={[
                { key: 'warehouseName', header: 'Warehouse', render: (s) => <span className="font-medium text-slate-800">{s.warehouseName} ({s.warehouseCode})</span> },
                { key: 'quantityReserved', header: 'Reserved', align: 'right', render: (s) => <span className="text-amber-700">{formatQty(s.quantityReserved)} {s.unitSymbol}</span> },
                { key: 'quantityAvailable', header: 'Available', align: 'right', render: (s) => <span className="font-bold text-emerald-700">{formatQty(s.quantityAvailable)} {s.unitSymbol}</span> },
              ]}
              data={entityDetail.stock || []}
              emptyText="No warehouse stock records yet."
            />
          </div>
        )}

        {(entityDetail?.type === 'customer' || entityDetail?.type === 'supplier') && entityDetail.record && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Code</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {entityDetail.type === 'customer' ? entityDetail.record.customerCode : entityDetail.record.supplierCode}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Status</div>
                <div className="mt-1"><StatusBadge status={entityDetail.record.active ? 'ACTIVE' : 'INACTIVE'} /></div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Contact Person</div>
                <div className="font-semibold text-slate-900 mt-0.5">{entityDetail.record.contactPerson || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Phone</div>
                <div className="font-semibold text-slate-900 mt-0.5">{entityDetail.record.phone || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Email</div>
                <div className="font-semibold text-slate-900 mt-0.5 break-all">{entityDetail.record.email || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">GSTIN</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">{entityDetail.record.gstNumber || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Address</div>
                <div className="text-slate-800 mt-0.5">{entityDetail.record.address || '—'}</div>
              </div>
            </div>
          </div>
        )}

        {entityDetail?.type === 'employee' && entityDetail.record && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Employee Code</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">{entityDetail.record.employeeCode}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Status</div>
                <div className="mt-1"><StatusBadge status={entityDetail.record.active ? 'ACTIVE' : 'INACTIVE'} /></div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Department</div>
                <div className="font-semibold text-slate-900 mt-0.5">{entityDetail.record.department || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Designation</div>
                <div className="font-semibold text-slate-900 mt-0.5">{entityDetail.record.designation || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Phone</div>
                <div className="font-semibold text-slate-900 mt-0.5">{entityDetail.record.phone || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Email</div>
                <div className="font-semibold text-slate-900 mt-0.5 break-all">{entityDetail.record.email || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Joining Date</div>
                <div className="font-semibold text-slate-900 mt-0.5">{formatDate(entityDetail.record.joiningDate)}</div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
