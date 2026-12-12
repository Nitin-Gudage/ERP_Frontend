import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Eye,
  CheckCircle2,
  PackageCheck,
  Send,
  XCircle,
  Trash2,
  Truck,
  Ban,
  FileText,
  Printer,
  ShoppingCart,
  Receipt,
  Layers,
  ClipboardList,
  Box,
  ArrowRightCircle,
} from 'lucide-react';
import {
  requisitionsApi,
  dispatchesApi,
  purchasesApi,
  salesApi,
  productionApi,
  invoicesApi,
  suppliersApi,
  productsApi,
  warehousesApi,
} from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatCurrency, formatDate, formatQty, todayIso } from '../utils/formatters';
import { useDebouncedValue, patchPageRow, removePageRow, patchArrayRow } from '../utils/statePatch';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import InvoicePreviewModal from '../components/InvoicePreviewModal';

const ORDER_TABS = [
  { key: 'requisitions', label: 'Purchase Requisitions', icon: ClipboardList, roles: ['ADMIN', 'MANAGER', 'PRODUCTION', 'WAREHOUSE'] },
  { key: 'purchase', label: 'Purchase Orders', icon: ShoppingCart, roles: ['ADMIN', 'MANAGER', 'WAREHOUSE'] },
  { key: 'dispatch', label: 'Dispatch Orders', icon: Truck, roles: ['ADMIN', 'MANAGER', 'WAREHOUSE'] },
  { key: 'sales', label: 'Sales Orders', icon: Receipt, roles: ['ADMIN', 'MANAGER', 'WAREHOUSE'] },
  { key: 'all', label: 'All Orders', icon: Layers, roles: ['ADMIN', 'MANAGER', 'WAREHOUSE'] },
];

const TYPE_BADGE_STYLES = {
  PURCHASE: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  SALES: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  DISPATCH: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PRODUCTION: 'bg-cyan-50 text-cyan-800 ring-cyan-600/20',
};

export default function PurchasesPage() {
  const { hasAnyRole } = useAuth();
  const { settings } = useSettings();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const canCreate = hasAnyRole('ADMIN', 'MANAGER');
  const canConvertPr = hasAnyRole('ADMIN', 'MANAGER');
  const canReceive = hasAnyRole('WAREHOUSE');
  const canApprove = hasAnyRole('ADMIN', 'MANAGER');
  const canDispatch = hasAnyRole('WAREHOUSE');
  const canReadSuppliers = hasAnyRole('ADMIN', 'MANAGER', 'WAREHOUSE');

  const visibleOrderTabs = ORDER_TABS.filter((t) => hasAnyRole(...t.roles));
  const defaultTab = hasAnyRole('ADMIN', 'MANAGER', 'WAREHOUSE') ? 'purchase' : (visibleOrderTabs[0]?.key || 'requisitions');
  const resolveTabParam = (param) => {
    if (!param) return null;
    const normalized = param === 'dispatches' ? 'dispatch' : param;
    return visibleOrderTabs.some((t) => t.key === normalized) ? normalized : null;
  };
  const [activeTab, setActiveTab] = useState(() => resolveTabParam(searchParams.get('tab')) || defaultTab);

  useEffect(() => {
    const target = resolveTabParam(searchParams.get('tab'));
    if (target) {
      setActiveTab(target);
      setPage(0);
    }
  }, [searchParams]);

  // Shared search & status filter (reset on tab switch)
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState('');
  const [allTypeFilter, setAllTypeFilter] = useState('ALL');
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(false);

  // Dispatch tab state (authorized/packed dispatch orders + completed invoices)
  const [dispatchOrders, setDispatchOrders] = useState([]);
  const [dispatchQueue, setDispatchQueue] = useState([]);
  const [dispatchedInvoices, setDispatchedInvoices] = useState([]);
  const [packDispatch, setPackDispatch] = useState(null);
  const [packForm, setPackForm] = useState({ packageCount: '1', transporterName: '', trackingNumber: '', packingRemarks: '' });

  // Purchase Requisition (PR) modals (Stage 3 Step 1 & 2)
  const [reviewPr, setReviewPr] = useState(null);
  const [prReviewRemarks, setPrReviewRemarks] = useState('');
  const [rejectPr, setRejectPr] = useState(null);
  const [rejectPrReason, setRejectPrReason] = useState('');
  const [convertPr, setConvertPr] = useState(null);
  const [convertForm, setConvertForm] = useState({
    supplierId: '',
    orderDate: todayIso(),
    expectedDeliveryDate: '',
    remarks: '',
    submitImmediately: false,
    items: [],
  });

  // All Orders unified rows
  const [allOrdersRows, setAllOrdersRows] = useState([]);

  // Lookups for PO creation & GRN
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  // PO Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    supplierId: '',
    orderDate: todayIso(),
    expectedDeliveryDate: '',
    submitForApproval: false,
    remarks: '',
    items: [{ productId: '', orderedQuantity: '1', unitPrice: '0', taxPercentage: '18' }],
  });
  const [detailPo, setDetailPo] = useState(null);
  const [receipts, setReceipts] = useState([]);
  const [receivePo, setReceivePo] = useState(null);
  const [receiveForm, setReceiveForm] = useState({
    warehouseId: '',
    receiptDate: todayIso(),
    supplierInvoiceRef: '',
    qualityRemarks: '',
    remarks: '',
    items: [],
  });

  // Sales & Dispatch Modals
  const [detailSo, setDetailSo] = useState(null);
  const [soDeliveries, setSoDeliveries] = useState([]);
  const [soInvoices, setSoInvoices] = useState([]);
  const [deliverSo, setDeliverSo] = useState(null);
  const [deliverForm, setDeliverForm] = useState({ deliveryDate: todayIso(), remarks: '', items: [] });
  const [rejectSo, setRejectSo] = useState(null);
  const [rejectSoReason, setRejectSoReason] = useState('');
  const [activeInvoice, setActiveInvoice] = useState(null);
  const [confirmDispatchTarget, setConfirmDispatchTarget] = useState(null);
  const [paymentConfirmForm, setPaymentConfirmForm] = useState({
    paymentStatus: 'PAID',
    remarks: '',
    paymentConfirmed: false,
  });

  const loadLookups = useCallback(async () => {
    try {
      const [supRes, prodRes, whRes] = await Promise.all([
        canReadSuppliers ? suppliersApi.list({ page: 0, size: 200, active: true }) : Promise.resolve({ content: [] }),
        productsApi.list({ page: 0, size: 200, active: true }),
        warehousesApi.list({ page: 0, size: 100, active: true }),
      ]);
      setSuppliers(supRes?.content || []);
      setProducts(prodRes?.content || []);
      setWarehouses(whRes?.content || []);
    } catch {
      // ignore
    }
  }, [canReadSuppliers]);

  const loadTabData = useCallback(async () => {
    setLoading(true);
    const trimmedSearch = debouncedSearch.trim() || undefined;
    try {
      if (activeTab === 'requisitions') {
        const res = await requisitionsApi.list({
          page,
          size: 15,
          status: statusFilter || undefined,
          search: trimmedSearch,
        });
        setPageData(res);
      } else if (activeTab === 'purchase') {
        const res = await purchasesApi.list({
          page,
          size: 15,
          status: statusFilter || undefined,
          search: trimmedSearch,
        });
        setPageData(res);
      } else if (activeTab === 'sales') {
        const res = await salesApi.list({
          page,
          size: 15,
          status: statusFilter || undefined,
          search: trimmedSearch,
        });
        setPageData(res);
      } else if (activeTab === 'dispatch') {
        const [dispRes, invRes] = await Promise.all([
          dispatchesApi.list({ page: 0, size: 100, search: trimmedSearch }).catch(() => ({ content: [] })),
          invoicesApi.list({ page: 0, size: 100, search: trimmedSearch }).catch(() => ({ content: [] })),
        ]);
        const activeDispatches = (dispRes?.content || []).filter(
          (d) =>
            d.status !== 'DISPATCHED' &&
            d.status !== 'CANCELLED' &&
            d.salesOrderStatus !== 'COMPLETED' &&
            d.salesOrderStatus !== 'DELIVERED'
        );
        setDispatchOrders(activeDispatches);
        setDispatchQueue([]);
        setDispatchedInvoices(invRes?.content || []);
      } else if (activeTab === 'all') {
        const [poRes, soRes, prodRes, invRes] = await Promise.all([
          purchasesApi.list({ page: 0, size: 50, search: trimmedSearch }).catch(() => ({ content: [] })),
          salesApi.list({ page: 0, size: 50, search: trimmedSearch }).catch(() => ({ content: [] })),
          productionApi.list({ page: 0, size: 50, search: trimmedSearch }).catch(() => ({ content: [] })),
          invoicesApi.list({ page: 0, size: 50, search: trimmedSearch }).catch(() => ({ content: [] })),
        ]);

        const merged = [
          ...(poRes?.content || []).map((r) => ({
            uid: `PO-${r.id}`,
            rawId: r.id,
            orderType: 'PURCHASE',
            orderNumber: r.poNumber,
            linkedSo: r.soNumber || null,
            linkedProd: r.productionOrderNumber || null,
            partyOrItem: r.supplierName,
            warehouse: r.targetWarehouseCode || '—',
            date: r.orderDate,
            status: r.status,
            amountOrQty: formatCurrency(r.grandTotal),
            sortTs: r.createdAt || r.orderDate || '',
          })),
          ...(soRes?.content || []).map((r) => ({
            uid: `SO-${r.id}`,
            rawId: r.id,
            orderType: 'SALES',
            orderNumber: r.soNumber,
            linkedSo: r.soNumber,
            linkedProd: null,
            partyOrItem: r.customerName,
            warehouse: r.warehouseCode,
            date: r.orderDate,
            status: r.status,
            amountOrQty: formatCurrency(r.grandTotal),
            sortTs: r.createdAt || r.orderDate || '',
          })),
          ...(invRes?.content || []).map((r) => ({
            uid: `DEL-${r.id}`,
            rawId: r.id,
            salesOrderId: r.salesOrderId,
            orderType: 'DISPATCH',
            orderNumber: r.deliveryNumber,
            linkedSo: r.soNumber,
            linkedProd: r.invoiceNumber,
            partyOrItem: r.customerName,
            warehouse: r.warehouseCode,
            date: r.invoiceDate,
            status: r.status || 'DISPATCHED',
            amountOrQty: formatCurrency(r.grandTotal),
            sortTs: r.createdAt || r.invoiceDate || '',
          })),
          ...(prodRes?.content || []).map((r) => ({
            uid: `PROD-${r.id}`,
            rawId: r.id,
            orderType: 'PRODUCTION',
            orderNumber: r.productionOrderNumber,
            linkedSo: r.soNumber || null,
            linkedProd: r.bomCode,
            partyOrItem: r.finishedProductName,
            warehouse: r.warehouseCode,
            date: r.productionDate,
            status: r.status,
            amountOrQty: `${formatQty(r.plannedQuantity)} ${r.finishedProductUnitSymbol}`,
            sortTs: r.createdAt || r.productionDate || '',
          })),
        ];

        merged.sort((a, b) => String(b.sortTs).localeCompare(String(a.sortTs)));
        setAllOrdersRows(merged);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, statusFilter, debouncedSearch, toast]);

  const applyPagedRowDelta = useCallback(
    (updated) => {
      if (!updated?.id || !['requisitions', 'purchase', 'sales'].includes(activeTab)) {
        loadTabData();
        return;
      }
      if (statusFilter && updated.status !== statusFilter) {
        removePageRow(setPageData, updated.id);
      } else {
        patchPageRow(setPageData, updated);
      }
    },
    [activeTab, statusFilter, loadTabData]
  );

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  useEffect(() => {
    const onExternalUpdate = () => loadTabData();
    window.addEventListener('erp:sales-updated', onExternalUpdate);
    window.addEventListener('erp:production-updated', onExternalUpdate);
    return () => {
      window.removeEventListener('erp:sales-updated', onExternalUpdate);
      window.removeEventListener('erp:production-updated', onExternalUpdate);
    };
  }, [loadTabData]);

  const switchTab = (key) => {
    setActiveTab(key);
    setSearch('');
    setStatusFilter('');
    setAllTypeFilter('ALL');
    setPage(0);
  };

  // --- Purchase Requisition (PR) Actions ---
  const openPrReview = async (id) => {
    try {
      const pr = await requisitionsApi.getById(id);
      setReviewPr(pr);
      setPrReviewRemarks('');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handlePrAction = async (mode) => {
    if (!reviewPr) return;
    if ((mode === 'reject' || mode === 'modify') && !prReviewRemarks.trim()) {
      toast.error(mode === 'reject' ? 'Rejection reason is required' : 'Modification remarks are required');
      return;
    }
    setSaving(true);
    try {
      let updated;
      if (mode === 'approve') {
        updated = await requisitionsApi.approve(reviewPr.id, { remarks: prReviewRemarks.trim() || undefined });
        toast.success(`${reviewPr.prNumber} approved — you can now click Create PO to issue a Supplier Purchase Order`);
      } else if (mode === 'reject') {
        updated = await requisitionsApi.reject(reviewPr.id, { remarks: prReviewRemarks.trim() });
        toast.info(`${reviewPr.prNumber} rejected`);
      } else {
        updated = await requisitionsApi.requestModification(reviewPr.id, { remarks: prReviewRemarks.trim() });
        toast.info(`Modification requested for ${reviewPr.prNumber}`);
      }
      setReviewPr(null);
      applyPagedRowDelta(updated);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRejectPrSubmit = async (e) => {
    e.preventDefault();
    if (!rejectPr || !rejectPrReason.trim()) return;
    setSaving(true);
    try {
      const updated = await requisitionsApi.reject(rejectPr.id, { remarks: rejectPrReason.trim() });
      toast.info(`Purchase requisition ${rejectPr.prNumber} rejected`);
      setRejectPr(null);
      setRejectPrReason('');
      applyPagedRowDelta(updated);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openConvertPrModal = async (id) => {
    try {
      const pr = await requisitionsApi.getById(id);
      const remainingItems = (pr.items || []).filter((i) => Number(i.remainingQuantity) > 0);
      if (remainingItems.length === 0) {
        toast.info(`${pr.prNumber} has no remaining quantity to order`);
        return;
      }
      setConvertPr(pr);
      setConvertForm({
        supplierId: String(remainingItems[0]?.suggestedSupplierId || suppliers[0]?.id || ''),
        orderDate: todayIso(),
        expectedDeliveryDate: pr.requiredByDate || '',
        remarks: `Created from ${pr.prNumber}`,
        submitImmediately: false,
        items: remainingItems.map((i) => ({
          requisitionItemId: i.id,
          rawMaterialCode: i.rawMaterialCode,
          rawMaterialName: i.rawMaterialName,
          unitSymbol: i.unitSymbol,
          remainingQuantity: i.remainingQuantity,
          orderedQuantity: String(i.remainingQuantity),
          unitPrice: String(i.estimatedUnitPrice ?? 0),
          taxPercentage: '18',
        })),
      });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleConvertPrToPo = async (e) => {
    e.preventDefault();
    if (!convertPr) return;
    const lines = convertForm.items
      .filter((i) => Number(i.orderedQuantity) > 0)
      .map((i) => ({
        requisitionItemId: i.requisitionItemId,
        orderedQuantity: Number(i.orderedQuantity),
        unitPrice: Number(i.unitPrice || 0),
        taxPercentage: Number(i.taxPercentage || 0),
      }));
    if (lines.length === 0) {
      toast.error('Enter a positive order quantity for at least one raw material');
      return;
    }
    setSaving(true);
    try {
      const po = await requisitionsApi.convertToPo(convertPr.id, {
        supplierId: Number(convertForm.supplierId),
        orderDate: convertForm.orderDate,
        expectedDeliveryDate: convertForm.expectedDeliveryDate || null,
        remarks: convertForm.remarks,
        submitImmediately: convertForm.submitImmediately,
        items: lines,
      });
      toast.success(`Purchase Order ${po.poNumber} generated from ${convertPr.prNumber}`);
      setConvertPr(null);
      loadTabData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // --- Warehouse Dispatch Order Actions (Stage 5) ---
  // Step 1 (Pick & Pack): Ask for payment confirmation before marking READY_TO_DISPATCH
  const openPackModal = (dispatch) => {
    setPackDispatch(dispatch);
    setPaymentConfirmForm({
      paymentStatus: 'PAID',
      remarks: '',
      paymentConfirmed: false,
    });
  };

  const handlePackDispatch = async (e) => {
    e.preventDefault();
    if (!packDispatch) return;
    if (!paymentConfirmForm.paymentConfirmed) {
      toast.error('Please confirm payment verification before proceeding');
      return;
    }
    setSaving(true);
    try {
      const updated = await dispatchesApi.pack(packDispatch.id, {
        paymentConfirmed: true,
        paymentStatus: paymentConfirmForm.paymentStatus,
        paymentRemarks: paymentConfirmForm.remarks.trim() || undefined,
      });
      toast.success(`Payment confirmed for ${packDispatch.deliveryNumber} — marked READY_TO_DISPATCH`);
      setPackDispatch(null);
      if (updated?.id) {
        patchArrayRow(setDispatchOrders, updated);
      } else {
        loadTabData();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // Step 2 (Confirm Dispatch): Ask for Package Count, Transporter, AWB/Tracking, Packing Notes
  const handleConfirmCompleteDispatch = (dispatch) => {
    setConfirmDispatchTarget(dispatch);
    setPackForm({
      packageCount: String(dispatch.packageCount || 1),
      transporterName: dispatch.transporterName || '',
      trackingNumber: dispatch.trackingNumber || '',
      packingRemarks: dispatch.packingRemarks || '',
    });
  };

  const handleSubmitPaymentAndDispatch = async (e) => {
    e.preventDefault();
    if (!confirmDispatchTarget) return;
    setSaving(true);
    try {
      const confirmed = await dispatchesApi.confirm(confirmDispatchTarget.id, {
        deliveryDate: todayIso(),
        packageCount: Number(packForm.packageCount),
        transporterName: packForm.transporterName.trim() || undefined,
        trackingNumber: packForm.trackingNumber.trim() || undefined,
        packingRemarks: packForm.packingRemarks.trim() || undefined,
      });
      toast.success(
        confirmed?.invoiceNumber
          ? `Dispatched ${confirmed.deliveryNumber} — Tax Invoice ${confirmed.invoiceNumber} generated!`
          : `Dispatched ${confirmed.deliveryNumber}`
      );
      const completedId = confirmDispatchTarget.id;
      setConfirmDispatchTarget(null);
      setDispatchOrders((prev) => prev.filter((d) => d.id !== completedId));
      invoicesApi.list({ page: 0, size: 100 }).then((res) => setDispatchedInvoices(res?.content || [])).catch(() => {});
      if (confirmed?.invoiceId) {
        openInvoiceById(confirmed.invoiceId);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // --- Purchase Order Actions ---
  const openPoDetails = async (id) => {
    try {
      const [po, grns] = await Promise.all([
        purchasesApi.getById(id),
        purchasesApi.receipts(id).catch(() => []),
      ]);
      setDetailPo(po);
      setReceipts(grns || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openReceive = async (id) => {
    try {
      const po = await purchasesApi.getById(id);
      setReceivePo(po);
      setReceiveForm({
        warehouseId: po.targetWarehouseId ? String(po.targetWarehouseId) : (warehouses[0]?.id || ''),
        receiptDate: todayIso(),
        supplierInvoiceRef: '',
        qualityRemarks: '',
        remarks: '',
        items: (po.items || [])
          .filter((i) => Number(i.pendingQuantity) > 0)
          .map((i) => ({
            purchaseOrderItemId: i.id,
            productName: i.productName,
            unitSymbol: i.unitSymbol,
            pendingQuantity: i.pendingQuantity,
            receivedQuantity: String(i.pendingQuantity),
            acceptedQuantity: String(i.pendingQuantity),
            rejectedQuantity: '0',
            damagedQuantity: '0',
            batchNumber: '',
          })),
      });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleCreatePo = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await purchasesApi.create({
        supplierId: Number(form.supplierId),
        orderDate: form.orderDate,
        expectedDeliveryDate: form.expectedDeliveryDate || null,
        submitForApproval: form.submitForApproval,
        remarks: form.remarks,
        items: form.items.map((i) => ({
          productId: Number(i.productId),
          orderedQuantity: Number(i.orderedQuantity),
          unitPrice: Number(i.unitPrice),
          taxPercentage: Number(i.taxPercentage || 0),
        })),
      });
      toast.success('Purchase order created');
      setCreateOpen(false);
      loadTabData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReceive = async (e) => {
    e.preventDefault();
    const activeItems = receiveForm.items.filter((i) => Number(i.receivedQuantity) > 0);
    if (activeItems.length === 0) {
      toast.error('Enter a positive received quantity for at least one item');
      return;
    }
    for (const item of activeItems) {
      const rec = Number(item.receivedQuantity || 0);
      const acc = Number(item.acceptedQuantity || 0);
      const rej = Number(item.rejectedQuantity || 0);
      const dmg = Number(item.damagedQuantity || 0);
      if (Math.abs(rec - (acc + rej + dmg)) > 0.0001) {
        toast.error(`QC mismatch for ${item.productName}: Received (${rec}) must equal Accepted (${acc}) + Rejected (${rej}) + Damaged (${dmg})`);
        return;
      }
    }
    const lines = activeItems.map((i) => ({
      purchaseOrderItemId: i.purchaseOrderItemId,
      receivedQuantity: Number(i.receivedQuantity),
      acceptedQuantity: Number(i.acceptedQuantity || 0),
      rejectedQuantity: Number(i.rejectedQuantity || 0),
      damagedQuantity: Number(i.damagedQuantity || 0),
      batchNumber: i.batchNumber?.trim() || undefined,
    }));

    setSaving(true);
    try {
      await purchasesApi.receive(receivePo.id, {
        warehouseId: Number(receiveForm.warehouseId),
        receiptDate: receiveForm.receiptDate,
        supplierInvoiceRef: receiveForm.supplierInvoiceRef.trim() || undefined,
        qualityRemarks: receiveForm.qualityRemarks.trim() || undefined,
        idempotencyKey: `grn-${receivePo.id}-${Date.now()}`,
        remarks: receiveForm.remarks,
        items: lines,
      });
      toast.success('GRN confirmed — accepted quantities added to inventory & Production notified!');
      setReceivePo(null);
      loadTabData();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // --- Sales & Dispatch Actions ---
  const openSoDetails = async (id) => {
    try {
      const [so, dels, invs] = await Promise.all([
        salesApi.getById(id),
        salesApi.deliveries(id),
        invoicesApi.bySalesOrder(id).catch(() => []),
      ]);
      setDetailSo(so);
      setSoDeliveries(dels || []);
      setSoInvoices(invs || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openDeliver = async (id) => {
    try {
      const so = await salesApi.getById(id);
      setDeliverSo(so);
      setDeliverForm({
        deliveryDate: todayIso(),
        remarks: '',
        items: (so.items || [])
          .filter((i) => Number(i.pendingQuantity) > 0)
          .map((i) => ({
            salesOrderItemId: i.id,
            productName: i.productName,
            unitSymbol: i.unitSymbol,
            pendingQuantity: i.pendingQuantity,
            deliveredQuantity: String(i.pendingQuantity),
          })),
      });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleDeliver = async (e) => {
    e.preventDefault();
    const lines = deliverForm.items
      .filter((i) => Number(i.deliveredQuantity) > 0)
      .map((i) => ({
        salesOrderItemId: i.salesOrderItemId,
        deliveredQuantity: Number(i.deliveredQuantity),
      }));

    if (lines.length === 0) {
      toast.error('Enter a positive dispatch quantity for at least one item');
      return;
    }

    setSaving(true);
    try {
      const del = await salesApi.deliver(deliverSo.id, {
        deliveryDate: deliverForm.deliveryDate,
        idempotencyKey: `del-${deliverSo.id}-${Date.now()}`,
        remarks: deliverForm.remarks,
        items: lines,
      });
      toast.success(
        del?.invoiceNumber
          ? `Dispatched (${del.deliveryNumber}) & Invoice ${del.invoiceNumber} generated!`
          : 'Order dispatched and inventory updated'
      );
      setDeliverSo(null);
      loadTabData();
      if (del?.invoiceId) {
        openInvoiceById(del.invoiceId);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openInvoiceById = async (invoiceId) => {
    try {
      const inv = await invoicesApi.getById(invoiceId);
      setActiveInvoice(inv);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleRejectSoSubmit = async (e) => {
    e.preventDefault();
    if (!rejectSo || !rejectSoReason.trim()) return;
    setSaving(true);
    try {
      const updated = await salesApi.reject(rejectSo.id, { reason: rejectSoReason.trim() });
      toast.info(`Sales order ${rejectSo.soNumber} rejected`);
      setRejectSo(null);
      setRejectSoReason('');
      applyPagedRowDelta(updated);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (fn, successMsg) => {
    try {
      const updated = await fn();
      toast.success(successMsg);
      applyPagedRowDelta(updated);
      if (detailPo) openPoDetails(detailPo.id);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const updateItemLine = (idx, key, val) => {
    setForm((prev) => {
      const copy = [...prev.items];
      copy[idx] = { ...copy[idx], [key]: val };
      if (key === 'productId') {
        const prod = products.find((p) => String(p.id) === String(val));
        if (prod) copy[idx].unitPrice = String(prod.costPrice ?? 0);
      }
      return { ...prev, items: copy };
    });
  };

  const previewTotals = form.items.reduce(
    (acc, item) => {
      const base = (Number(item.orderedQuantity) || 0) * (Number(item.unitPrice) || 0);
      const tax = (base * (Number(item.taxPercentage) || 0)) / 100;
      return { sub: acc.sub + base, tax: acc.tax + tax, grand: acc.grand + base + tax };
    },
    { sub: 0, tax: 0, grand: 0 }
  );

  // --- Columns per Tab ---
  const prColumns = [
    {
      key: 'prNumber',
      header: 'PR Number',
      render: (r) => (
        <div>
          <span className="font-mono text-xs font-semibold text-slate-900">{r.prNumber}</span>
          {(r.productionOrderNumber || r.salesOrderNumber) && (
            <div className="mt-0.5 flex flex-wrap gap-1">
              {r.productionOrderNumber && (
                <span className="inline-flex items-center rounded-md bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800 ring-1 ring-inset ring-cyan-600/20">
                  PROD: {r.productionOrderNumber}
                </span>
              )}
              {r.salesOrderNumber && (
                <span className="inline-flex items-center rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                  SO: {r.salesOrderNumber}
                </span>
              )}
            </div>
          )}
        </div>
      ),
    },
    { key: 'requestedByUsername', header: 'Requested By', render: (r) => <span className="text-xs font-medium text-slate-700">{r.requestedByUsername || '—'}</span> },
    { key: 'requiredByDate', header: 'Required By', render: (r) => formatDate(r.requiredByDate) },
    { key: 'items', header: 'Shortage Items', render: (r) => <span className="text-xs text-slate-600">{(r.items || []).length} material(s)</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'estimatedTotal', header: 'Est. Value', align: 'right', render: (r) => <span className="font-semibold text-slate-900">{formatCurrency(r.estimatedTotal)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button type="button" onClick={() => openPrReview(r.id)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100" title="View PR Details">
            <Eye className="w-4 h-4" />
          </button>
          {(r.status === 'PENDING_APPROVAL' || r.status === 'MODIFICATION_REQUESTED') && canApprove && (
            <>
              <button
                type="button"
                onClick={() => openPrReview(r.id)}
                className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                title="Open Review Popup to Accept or Reject PR"
              >
                <CheckCircle2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setRejectPr(r);
                  setRejectPrReason('');
                }}
                className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"
                title="Reject Purchase Requisition"
              >
                <Ban className="w-4 h-4" />
              </button>
            </>
          )}
          {(r.status === 'APPROVED' || r.status === 'PARTIALLY_ORDERED') && canConvertPr && (
            <button
              type="button"
              onClick={() => openConvertPrModal(r.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1 text-xs font-semibold"
              title="Generate Purchase Order from Approved PR"
            >
              <ArrowRightCircle className="w-3.5 h-3.5" /> Create PO
            </button>
          )}
        </div>
      ),
    },
  ];

  const dispatchOrdersColumns = [
    { key: 'deliveryNumber', header: 'Dispatch #', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.deliveryNumber}</span> },
    { key: 'soNumber', header: 'Sales Order', render: (r) => <span className="font-mono text-xs font-semibold text-indigo-700">{r.soNumber}</span> },
    { key: 'customerName', header: 'Customer', render: (r) => <span className="font-medium text-slate-900">{r.customerName}</span> },
    { key: 'warehouseCode', header: 'Warehouse', render: (r) => <span className="font-mono text-xs">{r.warehouseCode}</span> },
    { key: 'status', header: 'Dispatch Stage', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'packaging',
      header: 'Packing / Carrier',
      render: (r) =>
        r.packageCount ? (
          <span className="text-xs text-slate-700">
            {r.packageCount} pkg{r.transporterName ? ` • ${r.transporterName}` : ''}{r.trackingNumber ? ` (${r.trackingNumber})` : ''}
          </span>
        ) : r.status === 'READY_TO_DISPATCH' ? (
          <span className="text-xs font-medium text-emerald-700">Payment Verified • Ready to Dispatch</span>
        ) : (
          <span className="text-xs text-slate-400">Awaiting Payment Check</span>
        ),
    },
    {
      key: 'actions',
      header: 'Warehouse Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          {canDispatch && r.status === 'AUTHORIZED' && (
            <button
              type="button"
              onClick={() => openPackModal(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-xs font-semibold"
            >
              <Box className="w-3.5 h-3.5" /> Check Payment
            </button>
          )}
          {canDispatch && r.status === 'READY_TO_DISPATCH' && (
            <button
              type="button"
              onClick={() => handleConfirmCompleteDispatch(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-xs font-semibold"
            >
              <Truck className="w-3.5 h-3.5" /> Confirm Dispatch
            </button>
          )}
        </div>
      ),
    },
  ];

  const poColumns = [
    {
      key: 'poNumber',
      header: 'PO Number',
      render: (r) => (
        <div>
          <span className="font-mono text-xs font-semibold text-slate-900">{r.poNumber}</span>
          {(r.soNumber || r.productionOrderNumber) && (
            <div className="mt-0.5 flex flex-wrap gap-1">
              {r.soNumber && (
                <span className="inline-flex items-center rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                  SO: {r.soNumber}
                </span>
              )}
              {r.productionOrderNumber && (
                <span className="inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                  PROD: {r.productionOrderNumber}
                </span>
              )}
              {r.targetWarehouseCode && (
                <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                  → {r.targetWarehouseCode}
                </span>
              )}
            </div>
          )}
        </div>
      ),
    },
    { key: 'supplierName', header: 'Supplier', render: (r) => <span className="font-medium text-slate-900">{r.supplierName}</span> },
    { key: 'orderDate', header: 'Order Date', render: (r) => formatDate(r.orderDate) },
    { key: 'expectedDeliveryDate', header: 'Expected', render: (r) => formatDate(r.expectedDeliveryDate) },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'grandTotal', header: 'Grand Total', align: 'right', render: (r) => <span className="font-semibold text-slate-900">{formatCurrency(r.grandTotal)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button type="button" onClick={() => openPoDetails(r.id)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100" title="View details & GRN history">
            <Eye className="w-4 h-4" />
          </button>
          {r.status === 'DRAFT' && canCreate && (
            <button type="button" onClick={() => runAction(() => purchasesApi.submit(r.id), 'Submitted for approval')} className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50" title="Submit for Approval">
              <Send className="w-4 h-4" />
            </button>
          )}
          {(r.status === 'DRAFT' || r.status === 'PENDING') && canApprove && (
            <button type="button" onClick={() => runAction(() => purchasesApi.approve(r.id), 'Purchase order approved')} className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50" title="Approve PO">
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
          {(r.status === 'APPROVED' || r.status === 'PARTIALLY_RECEIVED') && canReceive && (
            <button type="button" onClick={() => openReceive(r.id)} className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50" title="Receive Goods (Quality-Inspected GRN)">
              <PackageCheck className="w-4 h-4" />
            </button>
          )}
          {(r.status === 'DRAFT' || r.status === 'PENDING' || r.status === 'APPROVED') && canApprove && (
            <button
              type="button"
              onClick={() => window.confirm(`Cancel ${r.poNumber}?`) && runAction(() => purchasesApi.cancel(r.id), 'Purchase order cancelled')}
              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
              title="Cancel PO"
            >
              <XCircle className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const soColumns = [
    { key: 'soNumber', header: 'SO Number', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.soNumber}</span> },
    { key: 'customerName', header: 'Customer', render: (r) => <span className="font-medium text-slate-900">{r.customerName}</span> },
    { key: 'warehouseName', header: 'Warehouse' },
    { key: 'orderDate', header: 'Order Date', render: (r) => formatDate(r.orderDate) },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'grandTotal', header: 'Grand Total', align: 'right', render: (r) => <span className="font-semibold text-slate-900">{formatCurrency(r.grandTotal)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => {
        const isWarehouseOnly = hasAnyRole('WAREHOUSE') && !hasAnyRole('ADMIN', 'MANAGER');
        const canApproveDispatchNow =
          !isWarehouseOnly &&
          canApprove &&
          !r.dispatchApproved &&
          ['READY_FOR_DISPATCH_APPROVAL', 'PRODUCTION_COMPLETED', 'CONFIRMED'].includes(r.status);
        return (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => openSoDetails(r.id)}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
              title="View Details"
            >
              <Eye className="w-4 h-4" />
            </button>
            {canApproveDispatchNow && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const check = await salesApi.dispatchReview(r.id);
                    if (!check?.eligibleForDispatch) {
                      toast.error((check?.blockingReasons || ['Order is not eligible for dispatch yet']).join(' • '));
                      return;
                    }
                    if (window.confirm(`All production & stock checks passed for ${r.soNumber}. Authorize Warehouse Dispatch Order now?`)) {
                      await runAction(() => salesApi.approveDispatch(r.id), `${r.soNumber} authorized for Warehouse Dispatch`);
                    }
                  } catch (err) {
                    toast.error(extractErrorMessage(err));
                  }
                }}
                className="p-1.5 rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-100"
                title="Verify Production & Stock and Authorize Warehouse Dispatch"
              >
                <CheckCircle2 className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const dispatchQueueColumns = [
    { key: 'soNumber', header: 'SO Number', render: (r) => <span className="font-mono text-xs font-semibold text-indigo-700">{r.soNumber}</span> },
    { key: 'customerName', header: 'Customer', render: (r) => <span className="font-medium text-slate-900">{r.customerName}</span> },
    { key: 'warehouseName', header: 'Dispatch Warehouse' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'dispatchApprovedByUsername', header: 'Approved By', render: (r) => <span className="font-mono text-xs">{r.dispatchApprovedByUsername || r.approvedByUsername || '—'}</span> },
    { key: 'grandTotal', header: 'Total', align: 'right', render: (r) => <span className="font-semibold">{formatCurrency(r.grandTotal)}</span> },
    {
      key: 'actions',
      header: 'Dispatch',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <button type="button" onClick={() => openSoDetails(r.id)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100" title="View Order">
            <Eye className="w-4 h-4" />
          </button>
          {canDispatch && (
            <button
              type="button"
              onClick={() => openDeliver(r.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-xs font-semibold"
            >
              <Truck className="w-3.5 h-3.5" /> Dispatch
            </button>
          )}
        </div>
      ),
    },
  ];

  const dispatchedInvoiceColumns = [
    { key: 'deliveryNumber', header: 'Dispatch / Delivery #', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.deliveryNumber}</span> },
    { key: 'soNumber', header: 'Sales Order #', render: (r) => <span className="font-mono text-xs font-semibold text-indigo-700">{r.soNumber}</span> },
    { key: 'invoiceNumber', header: 'Invoice #', render: (r) => <span className="font-mono text-xs font-semibold text-emerald-700">{r.invoiceNumber}</span> },
    { key: 'customerName', header: 'Customer' },
    { key: 'warehouseCode', header: 'Warehouse', render: (r) => <span className="font-mono text-xs">{r.warehouseCode}</span> },
    { key: 'invoiceDate', header: 'Dispatch Date', render: (r) => formatDate(r.invoiceDate) },
    { key: 'grandTotal', header: 'Invoice Total', align: 'right', render: (r) => <span className="font-semibold">{formatCurrency(r.grandTotal)}</span> },
    {
      key: 'actions',
      header: 'Invoice',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={() => openInvoiceById(r.id)}
          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2.5 py-1 text-xs font-semibold"
        >
          <FileText className="w-3.5 h-3.5" /> View / Print
        </button>
      ),
    },
  ];

  const filteredAllOrders = allOrdersRows.filter((row) => {
    if (allTypeFilter !== 'ALL' && row.orderType !== allTypeFilter) return false;
    if (statusFilter && row.status !== statusFilter) return false;
    return true;
  });

  const allOrdersColumns = [
    {
      key: 'orderType',
      header: 'Type',
      render: (r) => (
        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${TYPE_BADGE_STYLES[r.orderType] || ''}`}>
          {r.orderType}
        </span>
      ),
    },
    { key: 'orderNumber', header: 'Order #', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.orderNumber}</span> },
    {
      key: 'linkedSo',
      header: 'Linked Reference',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {r.linkedSo && (
            <span className="inline-flex items-center rounded-md bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700">
              SO: {r.linkedSo}
            </span>
          )}
          {r.linkedProd && (
            <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
              {r.orderType === 'DISPATCH' ? `INV: ${r.linkedProd}` : r.linkedProd}
            </span>
          )}
          {!r.linkedSo && !r.linkedProd && <span className="text-xs text-slate-400">—</span>}
        </div>
      ),
    },
    { key: 'partyOrItem', header: 'Supplier / Customer / Product', render: (r) => <span className="font-medium text-slate-900">{r.partyOrItem}</span> },
    { key: 'warehouse', header: 'Warehouse', render: (r) => <span className="font-mono text-xs text-slate-600">{r.warehouse}</span> },
    { key: 'date', header: 'Date', render: (r) => formatDate(r.date) },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'amountOrQty', header: 'Total / Qty', align: 'right', render: (r) => <span className="font-semibold text-slate-900">{r.amountOrQty}</span> },
    {
      key: 'actions',
      header: 'View',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={() => {
            if (r.orderType === 'PURCHASE') openPoDetails(r.rawId);
            else if (r.orderType === 'SALES') openSoDetails(r.rawId);
            else if (r.orderType === 'DISPATCH') openInvoiceById(r.rawId);
            else toast.info(`Open Production page to manage ${r.orderNumber}`);
          }}
          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
          title="View Order Details"
        >
          <Eye className="w-4 h-4" />
        </button>
      ),
    },
  ];

  return (
    <div>
      {/* Order Category Tabs + Action button on one row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {visibleOrderTabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => switchTab(t.key)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'purchase' && canCreate && (
          <button
            type="button"
            onClick={() => {
              setForm({
                supplierId: suppliers[0]?.id || '',
                orderDate: todayIso(),
                expectedDeliveryDate: '',
                submitForApproval: false,
                remarks: '',
                items: [{ productId: '', orderedQuantity: '1', unitPrice: '0', taxPercentage: '18' }],
              });
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Purchase Order
          </button>
        )}
      </div>

      {/* Search & Filter Bar */}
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
            placeholder={
              activeTab === 'requisitions'
                ? 'Search PR #, PROD #, or SO #...'
                : activeTab === 'purchase'
                ? 'Search PO number, SO number, or supplier...'
                : activeTab === 'sales'
                ? 'Search SO number or customer...'
                : activeTab === 'dispatch'
                ? 'Search SO #, Delivery #, Invoice #, or customer...'
                : 'Search any PO #, SO #, PROD #, Delivery #, or party...'
            }
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        {activeTab === 'requisitions' && (
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
          >
            <option value="">All PR Statuses</option>
            {['PENDING_APPROVAL', 'MODIFICATION_REQUESTED', 'APPROVED', 'PARTIALLY_ORDERED', 'ORDERED', 'REJECTED'].map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
        )}

        {activeTab === 'purchase' && (
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
          >
            <option value="">All PO Statuses</option>
            {['DRAFT', 'PENDING', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'].map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
        )}

        {activeTab === 'sales' && (
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
          >
            <option value="">All Sales Statuses</option>
            {['DRAFT', 'PENDING_APPROVAL', 'IN_PRODUCTION', 'READY_FOR_DISPATCH', 'CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'DELETED'].map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
        )}

        {activeTab === 'all' && (
          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'PURCHASE', 'SALES', 'DISPATCH', 'PRODUCTION'].map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setAllTypeFilter(tp)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  allTypeFilter === tp
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tp === 'ALL' ? 'All Types' : tp}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'requisitions' && (
        <DataTable columns={prColumns} data={pageData?.content || []} loading={loading} pageData={pageData} onPageChange={setPage} />
      )}

      {activeTab === 'purchase' && (
        <DataTable columns={poColumns} data={pageData?.content || []} loading={loading} pageData={pageData} onPageChange={setPage} />
      )}

      {activeTab === 'sales' && (
        <DataTable columns={soColumns} data={pageData?.content || []} loading={loading} pageData={pageData} onPageChange={setPage} />
      )}

      {activeTab === 'dispatch' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-bold text-slate-800 mb-2 flex items-center gap-2">
              <Box className="w-4 h-4 text-amber-600" />
              Authorized Warehouse Dispatch Orders ({dispatchOrders.length})
            </h3>
            <DataTable columns={dispatchOrdersColumns} data={dispatchOrders} loading={loading} />
          </div>

          {dispatchQueue.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-slate-800 mb-2 flex items-center gap-2">
                <Truck className="w-4 h-4 text-teal-600" />
                Legacy Ready-to-Dispatch Queue ({dispatchQueue.length})
              </h3>
              <DataTable columns={dispatchQueueColumns} data={dispatchQueue} loading={loading} />
            </div>
          )}

          <div>
            <h3 className="text-sm font-bold text-slate-800 mb-2 flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-600" />
              Completed Dispatches &amp; Generated Invoices ({dispatchedInvoices.length})
            </h3>
            <DataTable columns={dispatchedInvoiceColumns} data={dispatchedInvoices} loading={loading} />
          </div>
        </div>
      )}

      {activeTab === 'all' && (
        <DataTable columns={allOrdersColumns} data={filteredAllOrders} loading={loading} />
      )}

      {/* Create PO Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Purchase Order" size="lg">
        <form onSubmit={handleCreatePo} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Supplier *</label>
              <select required value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select supplier</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.supplierCode} — {s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Order Date *</label>
              <input type="date" required value={form.orderDate} onChange={(e) => setForm({ ...form, orderDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Expected Delivery</label>
              <input type="date" value={form.expectedDeliveryDate} onChange={(e) => setForm({ ...form, expectedDeliveryDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-slate-800">Order Line Items</h4>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, items: [...prev.items, { productId: '', orderedQuantity: '1', unitPrice: '0', taxPercentage: '18' }] }))}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </div>
            <div className="space-y-2">
              {form.items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <div className="col-span-5">
                    <select required value={item.productId} onChange={(e) => updateItemLine(idx, 'productId', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                      <option value="">Select product</option>
                      {products.map((p) => <option key={p.id} value={p.id}>{p.productCode} — {p.name}{p.variantName ? ` (${p.variantName})` : ''} ({p.unitSymbol})</option>)}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <input type="number" step="0.0001" min="0.0001" required value={item.orderedQuantity} onChange={(e) => updateItemLine(idx, 'orderedQuantity', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs" placeholder="Qty" />
                  </div>
                  <div className="col-span-2">
                    <input type="number" step="0.01" min="0" required value={item.unitPrice} onChange={(e) => updateItemLine(idx, 'unitPrice', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs" placeholder="Unit Price" />
                  </div>
                  <div className="col-span-2">
                    <input type="number" step="0.01" min="0" max="100" value={item.taxPercentage} onChange={(e) => updateItemLine(idx, 'taxPercentage', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs" placeholder="Tax %" />
                  </div>
                  <div className="col-span-1 text-right">
                    {form.items.length > 1 && (
                      <button type="button" onClick={() => setForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))} className="p-1 text-rose-500">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-end gap-6 text-xs text-slate-600 bg-slate-50 px-4 py-2.5 rounded-xl">
              <span>Subtotal: <strong>{formatCurrency(previewTotals.sub)}</strong></span>
              <span>Tax: <strong>{formatCurrency(previewTotals.tax)}</strong></span>
              <span className="text-sm text-indigo-700">Grand Total: <strong>{formatCurrency(previewTotals.grand)}</strong></span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Remarks (optional)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.submitForApproval} onChange={(e) => setForm({ ...form, submitForApproval: e.target.checked })} /> Submit immediately for approval (PENDING)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Creating...' : 'Create PO'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quality-Inspected Receive Goods (GRN) Modal (Stage 3 Step 3 & 4) */}
      <Modal
        open={Boolean(receivePo)}
        onClose={() => setReceivePo(null)}
        title={`Quality-Inspected GRN — ${receivePo?.poNumber || ''}`}
        subtitle="Only Accepted quantities enter inventory. Enforce Received = Accepted + Rejected + Damaged."
        size="xl"
      >
        {receivePo && (
          <form onSubmit={handleReceive} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Receiving Warehouse *</label>
                <select required value={receiveForm.warehouseId} onChange={(e) => setReceiveForm({ ...receiveForm, warehouseId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Select warehouse</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseCode} — {w.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Receipt Date *</label>
                <input type="date" required value={receiveForm.receiptDate} onChange={(e) => setReceiveForm({ ...receiveForm, receiptDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Supplier Invoice / Challan Ref</label>
                <input
                  value={receiveForm.supplierInvoiceRef}
                  onChange={(e) => setReceiveForm({ ...receiveForm, supplierInvoiceRef: e.target.value })}
                  placeholder="e.g. CHLN-2026-884"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <DataTable
              size="xs"
              rowKey="purchaseOrderItemId"
              rowClassName={(item) => {
                const rec = Number(item.receivedQuantity || 0);
                const acc = Number(item.acceptedQuantity || 0);
                const rej = Number(item.rejectedQuantity || 0);
                const dmg = Number(item.damagedQuantity || 0);
                return rec > 0 && Math.abs(rec - (acc + rej + dmg)) > 0.0001 ? 'bg-rose-50/70' : '';
              }}
              columns={[
                {
                  key: 'productName',
                  header: 'Material',
                  render: (item) => {
                    const rec = Number(item.receivedQuantity || 0);
                    const acc = Number(item.acceptedQuantity || 0);
                    const rej = Number(item.rejectedQuantity || 0);
                    const dmg = Number(item.damagedQuantity || 0);
                    const mismatch = rec > 0 && Math.abs(rec - (acc + rej + dmg)) > 0.0001;
                    return (
                      <div className="font-medium text-slate-900">
                        {item.productName}
                        {mismatch && <div className="text-[10px] font-semibold text-rose-600">Sum must equal Received ({rec})</div>}
                      </div>
                    );
                  },
                },
                {
                  key: 'pendingQuantity',
                  header: 'Pending',
                  align: 'right',
                  render: (item) => <span className="text-amber-700 font-semibold">{formatQty(item.pendingQuantity)} {item.unitSymbol}</span>,
                },
                {
                  key: 'receivedQuantity',
                  header: 'Received',
                  align: 'right',
                  render: (item, idx) => (
                    <input
                      type="number"
                      step="0.0001"
                      min="0"
                      max={item.pendingQuantity}
                      value={item.receivedQuantity}
                      onChange={(e) => {
                        const copy = [...receiveForm.items];
                        const val = e.target.value;
                        copy[idx] = { ...copy[idx], receivedQuantity: val, acceptedQuantity: val, rejectedQuantity: '0', damagedQuantity: '0' };
                        setReceiveForm({ ...receiveForm, items: copy });
                      }}
                      className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-right"
                    />
                  ),
                },
                {
                  key: 'acceptedQuantity',
                  header: 'Accepted',
                  align: 'right',
                  headerClassName: 'text-emerald-700',
                  render: (item, idx) => (
                    <input
                      type="number"
                      step="0.0001"
                      min="0"
                      value={item.acceptedQuantity}
                      onChange={(e) => {
                        const copy = [...receiveForm.items];
                        copy[idx] = { ...copy[idx], acceptedQuantity: e.target.value };
                        setReceiveForm({ ...receiveForm, items: copy });
                      }}
                      className="w-24 rounded-lg border border-emerald-300 px-2 py-1 text-right"
                    />
                  ),
                },
                {
                  key: 'rejectedQuantity',
                  header: 'Rejected',
                  align: 'right',
                  headerClassName: 'text-rose-600',
                  render: (item, idx) => (
                    <input
                      type="number"
                      step="0.0001"
                      min="0"
                      value={item.rejectedQuantity}
                      onChange={(e) => {
                        const copy = [...receiveForm.items];
                        copy[idx] = { ...copy[idx], rejectedQuantity: e.target.value };
                        setReceiveForm({ ...receiveForm, items: copy });
                      }}
                      className="w-20 rounded-lg border border-rose-300 px-2 py-1 text-right"
                    />
                  ),
                },
                {
                  key: 'damagedQuantity',
                  header: 'Damaged',
                  align: 'right',
                  headerClassName: 'text-amber-700',
                  render: (item, idx) => (
                    <input
                      type="number"
                      step="0.0001"
                      min="0"
                      value={item.damagedQuantity}
                      onChange={(e) => {
                        const copy = [...receiveForm.items];
                        copy[idx] = { ...copy[idx], damagedQuantity: e.target.value };
                        setReceiveForm({ ...receiveForm, items: copy });
                      }}
                      className="w-20 rounded-lg border border-amber-300 px-2 py-1 text-right"
                    />
                  ),
                },
                {
                  key: 'batchNumber',
                  header: 'Batch #',
                  render: (item, idx) => (
                    <input
                      value={item.batchNumber}
                      onChange={(e) => {
                        const copy = [...receiveForm.items];
                        copy[idx] = { ...copy[idx], batchNumber: e.target.value };
                        setReceiveForm({ ...receiveForm, items: copy });
                      }}
                      placeholder="Optional"
                      className="w-24 rounded-lg border border-slate-300 px-2 py-1"
                    />
                  ),
                },
              ]}
              data={receiveForm.items}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input value={receiveForm.qualityRemarks} onChange={(e) => setReceiveForm({ ...receiveForm, qualityRemarks: e.target.value })} placeholder="Quality inspection notes (optional)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input value={receiveForm.remarks} onChange={(e) => setReceiveForm({ ...receiveForm, remarks: e.target.value })} placeholder="Warehouse receipt remarks (optional)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setReceivePo(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60">
                {saving ? 'Confirming GRN...' : 'Confirm Quality-Inspected GRN'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* PO Details & GRN History Modal */}
      <Modal open={Boolean(detailPo)} onClose={() => setDetailPo(null)} title={`Purchase Order ${detailPo?.poNumber || ''}`} subtitle={detailPo?.supplierName} size="lg">
        {detailPo && (
          <div className="space-y-5">
            {(detailPo.soNumber || detailPo.productionOrderNumber) && (
              <div className="flex flex-wrap gap-2 text-xs">
                {detailPo.soNumber && (
                  <span className="rounded-lg bg-indigo-50 border border-indigo-200 px-2.5 py-1 font-semibold text-indigo-800">
                    Linked Sales Order: <span className="font-mono">{detailPo.soNumber}</span>
                  </span>
                )}
                {detailPo.productionOrderNumber && (
                  <span className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 font-semibold text-amber-800">
                    Linked Production: <span className="font-mono">{detailPo.productionOrderNumber}</span>
                  </span>
                )}
                {detailPo.targetWarehouseName && (
                  <span className="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 font-semibold text-slate-700">
                    Target WH: {detailPo.targetWarehouseName} ({detailPo.targetWarehouseCode})
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3.5 text-xs">
              <div><div className="text-slate-500">Status</div><div className="mt-1"><StatusBadge status={detailPo.status} /></div></div>
              <div><div className="text-slate-500">Order Date</div><div className="font-semibold text-slate-900 mt-1">{formatDate(detailPo.orderDate)}</div></div>
              <div><div className="text-slate-500">Grand Total</div><div className="font-bold text-indigo-700 mt-1">{formatCurrency(detailPo.grandTotal)}</div></div>
              <div><div className="text-slate-500">Approved By</div><div className="font-semibold text-slate-900 mt-1">{detailPo.approvedByUsername || '—'}</div></div>
            </div>

            <DataTable
              size="sm"
              columns={[
                { key: 'productName', header: 'Product', render: (i) => <span className="font-medium text-slate-900">{i.productName}</span> },
                { key: 'orderedQuantity', header: 'Ordered', align: 'right', render: (i) => `${formatQty(i.orderedQuantity)} ${i.unitSymbol}` },
                { key: 'receivedQuantity', header: 'Received', align: 'right', render: (i) => <span className="text-emerald-700 font-semibold">{formatQty(i.receivedQuantity)}</span> },
                { key: 'pendingQuantity', header: 'Pending', align: 'right', render: (i) => <span className="text-amber-700">{formatQty(i.pendingQuantity)}</span> },
                { key: 'lineTotal', header: 'Line Total', align: 'right', render: (i) => <span className="font-semibold">{formatCurrency(i.lineTotal)}</span> },
              ]}
              data={detailPo.items || []}
            />

            <div>
              <h4 className="text-sm font-semibold text-slate-800 mb-2">Goods Receipt History ({receipts.length})</h4>
              {receipts.length === 0 ? (
                <p className="text-xs text-slate-400">No goods receipts recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {receipts.map((gr) => (
                    <div key={gr.id} className="rounded-xl border border-slate-200 p-3 text-xs bg-white">
                      <div className="flex justify-between font-semibold text-slate-900">
                        <span className="font-mono">{gr.receiptNumber}</span>
                        <span>{gr.warehouseName} • {formatDate(gr.receiptDate)}</span>
                      </div>
                      <div className="mt-1 text-slate-600">
                        {(gr.items || []).map((gi) => `${gi.productName}: +${formatQty(gi.receivedQuantity)} ${gi.unitSymbol}`).join(' | ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Sales Order Details Modal (used from Sales Orders, Dispatch & All Orders tabs) */}
      <Modal open={Boolean(detailSo)} onClose={() => setDetailSo(null)} title={`Sales Order ${detailSo?.soNumber || ''}`} subtitle={`${detailSo?.customerName} • ${detailSo?.warehouseName}`} size="lg">
        {detailSo && (
          <div className="space-y-4">
            {detailSo.status === 'REJECTED' && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                <strong>Rejected{detailSo.rejectedByUsername ? ` by ${detailSo.rejectedByUsername}` : ''}:</strong> {detailSo.rejectionReason}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3.5 text-xs">
              <div><div className="text-slate-500">Status</div><div className="mt-1"><StatusBadge status={detailSo.status} /></div></div>
              <div><div className="text-slate-500">Order Date</div><div className="font-semibold mt-1">{formatDate(detailSo.orderDate)}</div></div>
              <div><div className="text-slate-500">Grand Total</div><div className="font-bold text-indigo-700 mt-1">{formatCurrency(detailSo.grandTotal)}</div></div>
              <div><div className="text-slate-500">Approved By</div><div className="font-semibold mt-1">{detailSo.approvedByUsername || '—'}</div></div>
            </div>

            {((detailSo.linkedProductionOrderNumbers?.length > 0) || (detailSo.linkedPurchaseOrderNumbers?.length > 0) || (soInvoices.length > 0)) && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                {detailSo.linkedProductionOrderNumbers?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="font-bold text-cyan-900">Production:</span>
                    {detailSo.linkedProductionOrderNumbers.map((pn) => (
                      <span key={pn} className="font-mono rounded-md bg-cyan-50 border border-cyan-200 px-2 py-0.5 font-semibold text-cyan-800">{pn}</span>
                    ))}
                  </div>
                )}
                {detailSo.linkedPurchaseOrderNumbers?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="font-bold text-amber-900">Raw Material POs:</span>
                    {detailSo.linkedPurchaseOrderNumbers.map((poNum) => (
                      <span key={poNum} className="font-mono rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-800">{poNum}</span>
                    ))}
                  </div>
                )}
                {soInvoices.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="font-bold text-emerald-900">Invoices:</span>
                    {soInvoices.map((inv) => (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => setActiveInvoice(inv)}
                        className="inline-flex items-center gap-1 font-mono rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-800"
                      >
                        <FileText className="w-3 h-3" /> {inv.invoiceNumber}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <DataTable
              size="sm"
              columns={[
                { key: 'productName', header: 'Product', render: (i) => <span className="font-medium text-slate-900">{i.productName}</span> },
                { key: 'orderedQuantity', header: 'Ordered', align: 'right', render: (i) => `${formatQty(i.orderedQuantity)} ${i.unitSymbol}` },
                { key: 'reservedQuantity', header: 'Reserved', align: 'right', render: (i) => <span className="text-indigo-700">{formatQty(i.reservedQuantity)}</span> },
                { key: 'deliveredQuantity', header: 'Delivered', align: 'right', render: (i) => <span className="text-emerald-700 font-semibold">{formatQty(i.deliveredQuantity)}</span> },
                { key: 'pendingQuantity', header: 'Pending', align: 'right', render: (i) => <span className="text-amber-700">{formatQty(i.pendingQuantity)}</span> },
              ]}
              data={detailSo.items || []}
            />

            <div>
              <h4 className="text-sm font-semibold text-slate-800 mb-2">Dispatch History ({soDeliveries.length})</h4>
              {soDeliveries.length === 0 ? (
                <p className="text-xs text-slate-400">No dispatches yet.</p>
              ) : (
                <div className="space-y-2">
                  {soDeliveries.map((d) => (
                    <div key={d.id} className="rounded-xl border border-slate-200 p-3 text-xs bg-white flex justify-between items-center">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">{d.deliveryNumber}</span>
                        <span className="text-slate-500 ml-2">{formatDate(d.deliveryDate)} • {d.deliveredByUsername}</span>
                      </div>
                      {d.invoiceNumber && (
                        <button
                          type="button"
                          onClick={() => openInvoiceById(d.invoiceId)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 font-mono"
                        >
                          <FileText className="w-3 h-3" /> {d.invoiceNumber}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Dispatch Modal */}
      <Modal open={Boolean(deliverSo)} onClose={() => setDeliverSo(null)} title={`Dispatch Order — ${deliverSo?.soNumber || ''}`} subtitle={`Dispatch from ${deliverSo?.warehouseName} & auto-generate Tax Invoice`} size="lg">
        {deliverSo && (
          <form onSubmit={handleDeliver} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Dispatch Date *</label>
              <input type="date" required value={deliverForm.deliveryDate} onChange={(e) => setDeliverForm({ ...deliverForm, deliveryDate: e.target.value })} className="w-full sm:w-56 rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <DataTable
              size="sm"
              rowKey="salesOrderItemId"
              columns={[
                { key: 'productName', header: 'Product', render: (item) => <span className="font-medium text-slate-900">{item.productName}</span> },
                { key: 'pendingQuantity', header: 'Pending', align: 'right', render: (item) => <span className="text-amber-700 font-semibold">{formatQty(item.pendingQuantity)} {item.unitSymbol}</span> },
                {
                  key: 'deliveredQuantity',
                  header: 'Dispatch Now',
                  align: 'right',
                  width: 'w-40',
                  render: (item, idx) => (
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max={item.pendingQuantity}
                      value={item.deliveredQuantity}
                      onChange={(e) => {
                        const copy = [...deliverForm.items];
                        copy[idx] = { ...copy[idx], deliveredQuantity: e.target.value };
                        setDeliverForm({ ...deliverForm, items: copy });
                      }}
                      className="w-32 rounded-lg border border-slate-300 px-2.5 py-1 text-right text-sm"
                    />
                  ),
                },
              ]}
              data={deliverForm.items}
            />
            <input value={deliverForm.remarks} onChange={(e) => setDeliverForm({ ...deliverForm, remarks: e.target.value })} placeholder="Dispatch / courier remarks" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setDeliverSo(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60">
                {saving ? 'Dispatching...' : 'Confirm Dispatch & Generate Invoice'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reject Sales Order Modal */}
      <Modal open={Boolean(rejectSo)} onClose={() => setRejectSo(null)} title={`Reject Sales Order — ${rejectSo?.soNumber || ''}`} subtitle="Rejection message is mandatory and sent to the Sales user." size="sm">
        <form onSubmit={handleRejectSoSubmit} className="space-y-4">
          <textarea
            required
            rows={3}
            value={rejectSoReason}
            onChange={(e) => setRejectSoReason(e.target.value)}
            placeholder="Enter rejection message..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setRejectSo(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60">
              {saving ? 'Rejecting...' : 'Reject Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Purchase Requisition Modal */}
      <Modal
        open={Boolean(rejectPr)}
        onClose={() => setRejectPr(null)}
        title={`Reject Purchase Requisition — ${rejectPr?.prNumber || ''}`}
        subtitle="Rejection reason is mandatory and recorded in Approval History."
        size="sm"
      >
        <form onSubmit={handleRejectPrSubmit} className="space-y-4">
          <textarea
            required
            rows={3}
            value={rejectPrReason}
            onChange={(e) => setRejectPrReason(e.target.value)}
            placeholder="Enter mandatory rejection reason..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setRejectPr(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60">
              {saving ? 'Rejecting...' : 'Reject Requisition'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Tax Invoice Modal */}
      <InvoicePreviewModal
        invoice={activeInvoice}
        onClose={() => setActiveInvoice(null)}
        onInvoiceUpdated={setActiveInvoice}
        canUpdatePaymentStatus={canApprove}
      />

      {/* Stage 3 Step 1: Purchase Requisition Review Popup */}
      <Modal
        open={Boolean(reviewPr)}
        onClose={() => setReviewPr(null)}
        title={`Purchase Requisition — ${reviewPr?.prNumber || ''}`}
        subtitle={reviewPr ? `Linked PROD: ${reviewPr.productionOrderNumber || '—'}${reviewPr.salesOrderNumber ? ` • SO: ${reviewPr.salesOrderNumber}` : ''}` : ''}
        size="xl"
      >
        {reviewPr && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3 text-xs">
              <div><div className="text-slate-500">Status</div><div className="mt-1"><StatusBadge status={reviewPr.status} /></div></div>
              <div><div className="text-slate-500">Requested By</div><div className="font-semibold mt-1">{reviewPr.requestedByUsername || '—'}</div></div>
              <div><div className="text-slate-500">Required By</div><div className="font-semibold mt-1">{formatDate(reviewPr.requiredByDate)}</div></div>
              <div><div className="text-slate-500">Est. Purchase Value</div><div className="font-bold text-indigo-700 mt-1">{formatCurrency(reviewPr.estimatedTotal)}</div></div>
            </div>

            {reviewPr.linkedPurchaseOrderNumbers?.length > 0 && (
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-2.5 text-xs text-indigo-900">
                <strong>Linked Purchase Orders:</strong> {reviewPr.linkedPurchaseOrderNumbers.join(', ')}
              </div>
            )}

            <DataTable
              size="xs"
              columns={[
                {
                  key: 'rawMaterialName',
                  header: 'Raw Material',
                  render: (item) => (
                    <span className="font-medium text-slate-900">
                      {item.rawMaterialName} <span className="font-mono text-slate-400">({item.rawMaterialCode})</span>
                    </span>
                  ),
                },
                { key: 'requiredQuantity', header: 'Required', align: 'right', render: (item) => `${formatQty(item.requiredQuantity)} ${item.unitSymbol}` },
                { key: 'availableQuantity', header: 'Available', align: 'right', render: (item) => <span className="text-emerald-700">{formatQty(item.availableQuantity)}</span> },
                { key: 'shortageQuantity', header: 'Shortage', align: 'right', render: (item) => <span className="font-bold text-rose-600">{formatQty(item.shortageQuantity)} {item.unitSymbol}</span> },
                { key: 'orderedQuantity', header: 'Ordered', align: 'right', render: (item) => <span className="text-indigo-700">{formatQty(item.orderedQuantity)}</span> },
                { key: 'estimatedUnitPrice', header: 'Est. Price', align: 'right', render: (item) => formatCurrency(item.estimatedUnitPrice) },
                { key: 'estimatedLineTotal', header: 'Est. Total', align: 'right', render: (item) => <span className="font-semibold">{formatCurrency(item.estimatedLineTotal)}</span> },
              ]}
              data={reviewPr.items || []}
            />

            {(reviewPr.status === 'PENDING_APPROVAL' || reviewPr.status === 'MODIFICATION_REQUESTED') && canApprove && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="rounded-xl bg-sky-50 border border-sky-200 px-3 py-2 text-xs text-sky-900">
                  <strong>Next Step After Approval:</strong> Manager/Admin can immediately click <strong>Create PO</strong> to select a supplier and issue a Purchase Order; Warehouse will record Quality-Inspected GRN upon delivery.
                </div>
                <textarea
                  rows={2}
                  value={prReviewRemarks}
                  onChange={(e) => setPrReviewRemarks(e.target.value)}
                  placeholder="Approval notes (optional) or mandatory rejection / modification reason..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" disabled={saving} onClick={() => handlePrAction('reject')} className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">
                    Reject PR
                  </button>
                  <button type="button" disabled={saving} onClick={() => handlePrAction('modify')} className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold">
                    Request Modification
                  </button>
                  <button type="button" disabled={saving} onClick={() => handlePrAction('approve')} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">
                    Approve Purchase Requisition
                  </button>
                </div>
              </div>
            )}

            {(reviewPr.status === 'APPROVED' || reviewPr.status === 'PARTIALLY_ORDERED') && canConvertPr && (
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const id = reviewPr.id;
                    setReviewPr(null);
                    openConvertPrModal(id);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                >
                  <ArrowRightCircle className="w-4 h-4" /> Convert Approved PR to Purchase Order
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Stage 3 Step 2: Convert Approved PR to PO Modal */}
      <Modal
        open={Boolean(convertPr)}
        onClose={() => setConvertPr(null)}
        title={`Generate PO from ${convertPr?.prNumber || ''}`}
        subtitle="Order quantities cannot exceed approved Purchase Requisition quantities."
        size="xl"
      >
        {convertPr && (
          <form onSubmit={handleConvertPrToPo} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Supplier *</label>
                <select required value={convertForm.supplierId} onChange={(e) => setConvertForm({ ...convertForm, supplierId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Select supplier</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.supplierCode} — {s.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Order Date *</label>
                <input type="date" required value={convertForm.orderDate} onChange={(e) => setConvertForm({ ...convertForm, orderDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Expected Delivery</label>
                <input type="date" value={convertForm.expectedDeliveryDate} onChange={(e) => setConvertForm({ ...convertForm, expectedDeliveryDate: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>

            <DataTable
              size="xs"
              rowKey="requisitionItemId"
              columns={[
                {
                  key: 'rawMaterialName',
                  header: 'Raw Material',
                  render: (item) => (
                    <span className="font-medium text-slate-900">
                      {item.rawMaterialName} <span className="font-mono text-slate-400">({item.rawMaterialCode})</span>
                    </span>
                  ),
                },
                {
                  key: 'remainingQuantity',
                  header: 'Approved Remaining',
                  align: 'right',
                  render: (item) => <span className="font-semibold text-amber-700">{formatQty(item.remainingQuantity)} {item.unitSymbol}</span>,
                },
                {
                  key: 'orderedQuantity',
                  header: 'Order Qty',
                  align: 'right',
                  render: (item, idx) => (
                    <input
                      type="number"
                      step="0.0001"
                      min="0"
                      max={item.remainingQuantity}
                      value={item.orderedQuantity}
                      onChange={(e) => {
                        const copy = [...convertForm.items];
                        copy[idx] = { ...copy[idx], orderedQuantity: e.target.value };
                        setConvertForm({ ...convertForm, items: copy });
                      }}
                      className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-right"
                    />
                  ),
                },
                {
                  key: 'unitPrice',
                  header: 'Unit Price',
                  align: 'right',
                  render: (item, idx) => (
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={item.unitPrice}
                      onChange={(e) => {
                        const copy = [...convertForm.items];
                        copy[idx] = { ...copy[idx], unitPrice: e.target.value };
                        setConvertForm({ ...convertForm, items: copy });
                      }}
                      className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-right"
                    />
                  ),
                },
                {
                  key: 'taxPercentage',
                  header: 'GST %',
                  align: 'right',
                  render: (item, idx) => (
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={item.taxPercentage}
                      onChange={(e) => {
                        const copy = [...convertForm.items];
                        copy[idx] = { ...copy[idx], taxPercentage: e.target.value };
                        setConvertForm({ ...convertForm, items: copy });
                      }}
                      className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right"
                    />
                  ),
                },
              ]}
              data={convertForm.items}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <input value={convertForm.remarks} onChange={(e) => setConvertForm({ ...convertForm, remarks: e.target.value })} placeholder="PO remarks" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={convertForm.submitImmediately} onChange={(e) => setConvertForm({ ...convertForm, submitImmediately: e.target.checked })} />
                Approve &amp; issue PO immediately (ready for supplier delivery)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setConvertPr(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-60">
                {saving ? 'Generating PO...' : 'Create Purchase Order'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Stage 5 Step 3: Warehouse Pick & Pack Modal */}
      {/* Check Payment Modal -> Ask for Payment Confirmation */}
      <Modal
        open={Boolean(packDispatch)}
        onClose={() => setPackDispatch(null)}
        title={`Check Payment — ${packDispatch?.deliveryNumber || ''}`}
        subtitle={
          packDispatch
            ? `Sales Order: ${packDispatch.soNumber} • Customer: ${packDispatch.customerName}`
            : ''
        }
        size="md"
      >
        {packDispatch && (
          <form onSubmit={handlePackDispatch} className="space-y-4">
            <div className="rounded-xl bg-indigo-50 dark:bg-[#1e1938] border border-indigo-200 dark:border-[#3d3370] p-3.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-indigo-900 dark:text-[#e9e4ff]">
                  {packDispatch.deliveryNumber} ({packDispatch.soNumber})
                </span>
                <span className="font-mono font-medium text-indigo-700 dark:text-[#c4b5fd]">
                  {packDispatch.warehouseCode || 'WH'}
                </span>
              </div>
              <p className="text-slate-700 dark:text-[#cfc9e8]">
                Verify customer payment status before proceeding to final dispatch.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Payment Status *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { value: 'PAID', label: 'Paid (Received)', desc: 'Full payment confirmed' },
                  { value: 'PARTIALLY_PAID', label: 'Partially Paid', desc: 'Advance received' },
                  { value: 'UNPAID', label: 'Pay Later (Credit)', desc: 'Net 30 credit terms' },
                ].map((opt) => {
                  const selected = paymentConfirmForm.paymentStatus === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPaymentConfirmForm((prev) => ({ ...prev, paymentStatus: opt.value }))}
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-600/25 dark:border-[#8c85ff] dark:bg-[#2a2154] dark:text-white'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-[#2e284d] dark:bg-[#171429] dark:text-[#ebe8fa] dark:hover:bg-[#211c3a]'
                      }`}
                    >
                      <div className={`text-xs font-semibold ${selected ? 'text-indigo-900 dark:text-white' : 'text-slate-900 dark:text-[#f4f2ff]'}`}>
                        {opt.label}
                      </div>
                      <div className={`text-[11px] mt-0.5 ${selected ? 'text-indigo-700 dark:text-[#d4ccff]' : 'text-slate-500 dark:text-[#a69ec7]'}`}>
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Payment Remarks
              </label>
              <input
                value={paymentConfirmForm.remarks}
                onChange={(e) => setPaymentConfirmForm({ ...paymentConfirmForm, remarks: e.target.value })}
                placeholder="Optional payment confirmation notes..."
                className="w-full rounded-xl border border-slate-300 bg-white text-slate-900 px-3 py-2 text-sm dark:border-[#322c54] dark:bg-[#0e0c18] dark:text-[#f8f7ff]"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-700/60 dark:bg-emerald-950/60 p-3 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={paymentConfirmForm.paymentConfirmed}
                onChange={(e) => setPaymentConfirmForm({ ...paymentConfirmForm, paymentConfirmed: e.target.checked })}
                className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs font-medium text-emerald-900 dark:text-emerald-200">
                I confirm that payment details have been verified and this order is cleared for final dispatch.
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#282344]">
              <button
                type="button"
                onClick={() => setPackDispatch(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#322c54] dark:bg-[#19162b] dark:text-[#e2def5] dark:hover:bg-[#231e3b]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !paymentConfirmForm.paymentConfirmed}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Confirm Payment & Mark Ready'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Confirm Dispatch Modal -> Package / Box Count, Transporter, AWB / Tracking, Packing Notes */}
      <Modal
        open={Boolean(confirmDispatchTarget)}
        onClose={() => setConfirmDispatchTarget(null)}
        title={`Confirm Dispatch — ${confirmDispatchTarget?.deliveryNumber || ''}`}
        subtitle={
          confirmDispatchTarget
            ? `Sales Order: ${confirmDispatchTarget.soNumber} • Customer: ${confirmDispatchTarget.customerName}`
            : ''
        }
        size="md"
      >
        {confirmDispatchTarget && (
          <form onSubmit={handleSubmitPaymentAndDispatch} className="space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              All items on this Sales Order must be picked and packed completely — partial dispatch is strictly disabled.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Package / Box Count *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={packForm.packageCount}
                  onChange={(e) => setPackForm({ ...packForm, packageCount: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Transporter / Carrier</label>
                <input
                  value={packForm.transporterName}
                  onChange={(e) => setPackForm({ ...packForm, transporterName: e.target.value })}
                  placeholder="e.g. BlueDart Surface"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">AWB / Tracking Number</label>
              <input
                value={packForm.trackingNumber}
                onChange={(e) => setPackForm({ ...packForm, trackingNumber: e.target.value })}
                placeholder="e.g. BD-99812044"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Packing Notes</label>
              <textarea
                rows={2}
                value={packForm.packingRemarks}
                onChange={(e) => setPackForm({ ...packForm, packingRemarks: e.target.value })}
                placeholder="QC verified, sealed boxes..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmDispatchTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#322c54] dark:bg-[#19162b] dark:text-[#e2def5] dark:hover:bg-[#231e3b]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                <Truck className="w-4 h-4" />
                {saving ? 'Dispatching...' : 'Confirm Dispatch & Generate Invoice'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
