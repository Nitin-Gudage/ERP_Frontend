import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Eye,
  CheckCircle2,
  Truck,
  XCircle,
  Trash2,
  Lock,
  ShieldAlert,
  Check,
  Ban,
  FileText,
  Printer,
  Send,
  Pencil,
} from 'lucide-react';
import { salesApi, invoicesApi, customersApi, productsApi, warehousesApi } from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatCurrency, formatDate, formatQty, todayIso } from '../utils/formatters';
import { patchPageRow, removePageRow, useDebouncedValue } from '../utils/statePatch';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import InvoicePreviewModal from '../components/InvoicePreviewModal';

export default function SalesPage() {
  const { hasAnyRole, isSalesOnly } = useAuth();
  const { settings } = useSettings();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const canCreate = hasAnyRole('SALES');
  const canDeliver = hasAnyRole('WAREHOUSE');
  const canApproveDelete = hasAnyRole('ADMIN', 'MANAGER');

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || '');

  useEffect(() => {
    const statusParam = searchParams.get('status');
    const searchParam = searchParams.get('search');
    if (statusParam !== null) {
      setStatusFilter(statusParam);
      setPage(0);
    }
    if (searchParam !== null) {
      setSearch(searchParam);
      setPage(0);
    }
  }, [searchParams]);
  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(false);

  const [customers, setCustomers] = useState([]);
  const [finishedGoods, setFinishedGoods] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingSo, setEditingSo] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    customerId: '',
    warehouseId: '',
    orderDate: todayIso(),
    expectedDeliveryDate: '',
    remarks: '',
    items: [{ productFamily: '', productId: '', orderedQuantity: '1', unitPrice: '0', taxPercentage: '18' }],
  });

  const [detailSo, setDetailSo] = useState(null);
  const [deliveries, setDeliveries] = useState([]);
  const [soInvoices, setSoInvoices] = useState([]);
  const [activeInvoice, setActiveInvoice] = useState(null);

  const [rejectSo, setRejectSo] = useState(null);
  const [rejectSoReason, setRejectSoReason] = useState('');

  // Stage 1: Manager/Admin Stock Review Popup
  const [reviewData, setReviewData] = useState(null);
  // Stage 5: Manager/Admin Dispatch Approval Popup
  const [dispatchReviewData, setDispatchReviewData] = useState(null);

  const [deliverSo, setDeliverSo] = useState(null);
  const [deliverForm, setDeliverForm] = useState({ deliveryDate: todayIso(), remarks: '', items: [] });

  // Request Deletion Approval Modal (for Sales user)
  const [deleteReqOrder, setDeleteReqOrder] = useState(null);
  const [deleteReason, setDeleteReason] = useState('');

  // Request Edit Approval Modal (for Approved / Non-Draft orders)
  const [editReqOrder, setEditReqOrder] = useState(null);
  const [editReason, setEditReason] = useState('');

  const loadLookups = useCallback(async () => {
    try {
      const [custRes, fgRes, whRes] = await Promise.all([
        canCreate ? customersApi.list({ page: 0, size: 200, active: true }) : Promise.resolve({ content: [] }),
        productsApi.list({ page: 0, size: 200, productType: 'FINISHED_GOOD', active: true }),
        warehousesApi.list({ page: 0, size: 100, active: true }),
      ]);
      setCustomers(custRes?.content || []);
      setFinishedGoods(fgRes?.content || []);
      setWarehouses(whRes?.content || []);
    } catch {
      // ignore
    }
  }, [canCreate]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await salesApi.list({
        page,
        size: 15,
        status: statusFilter || undefined,
        search: debouncedSearch.trim() || undefined,
        sortBy,
        sortDir,
      });
      setPageData(res);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, debouncedSearch, sortBy, sortDir, toast]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    const onExternalUpdate = () => loadOrders();
    window.addEventListener('erp:sales-updated', onExternalUpdate);
    return () => window.removeEventListener('erp:sales-updated', onExternalUpdate);
  }, [loadOrders]);

  const openDetails = async (id) => {
    try {
      const [so, dels, invs] = await Promise.all([
        salesApi.getById(id),
        salesApi.deliveries(id),
        invoicesApi.bySalesOrder(id).catch(() => []),
      ]);
      setDetailSo(so);
      setDeliveries(dels || []);
      setSoInvoices(invs || []);
    } catch (err) {
      toast.error(extractErrorMessage(err));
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

  const openStockReviewPopup = async (id) => {
    try {
      const data = await salesApi.review(id);
      setReviewData(data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const openDispatchReviewPopup = async (id) => {
    try {
      const data = await salesApi.dispatchReview(id);
      setDispatchReviewData(data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleRejectSoSubmit = async (e) => {
    e.preventDefault();
    if (!rejectSo || !rejectSoReason.trim()) return;
    setSaving(true);
    try {
      await salesApi.reject(rejectSo.id, { reason: rejectSoReason.trim() });
      toast.info(`Sales order ${rejectSo.soNumber} rejected`);
      setRejectSo(null);
      setRejectSoReason('');
      loadOrders();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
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

  const openEditOrder = async (id) => {
    try {
      const so = await salesApi.getById(id);
      setEditingSo(so);
      setForm({
        customerId: String(so.customerId || ''),
        warehouseId: String(so.warehouseId || ''),
        orderDate: so.orderDate || todayIso(),
        expectedDeliveryDate: so.expectedDeliveryDate || '',
        remarks: so.remarks || '',
        items: (so.items || []).map((i) => {
          const prod = finishedGoods.find((p) => String(p.id) === String(i.productId));
          return {
            productFamily: prod?.productFamily || prod?.categoryName || '',
            productId: String(i.productId || ''),
            orderedQuantity: String(Number(i.orderedQuantity ?? 1)),
            unitPrice: String(Number(i.unitPrice ?? 0)),
            taxPercentage: String(Number(i.taxPercentage ?? 18)),
          };
        }),
      });
      setCreateOpen(true);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const handleSubmitEditRequest = async (e) => {
    e.preventDefault();
    if (!editReqOrder || !editReason.trim()) return;
    setSaving(true);
    try {
      await salesApi.requestEdit(editReqOrder.id, { reason: editReason.trim() });
      toast.success(`Edit approval request sent for ${editReqOrder.soNumber}`);
      setEditReqOrder(null);
      setEditReason('');
      loadOrders();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const today = todayIso();
    if (form.expectedDeliveryDate && form.expectedDeliveryDate < today) {
      toast.error('Expected delivery date cannot be a previous date');
      return;
    }
    setSaving(true);
    const payload = {
      customerId: Number(form.customerId),
      warehouseId: Number(form.warehouseId),
      orderDate: editingSo ? form.orderDate : today,
      expectedDeliveryDate: form.expectedDeliveryDate || null,
      remarks: form.remarks,
      items: form.items.map((i) => ({
        productId: Number(i.productId),
        orderedQuantity: Number(i.orderedQuantity),
        unitPrice: Number(i.unitPrice),
        taxPercentage: Number(i.taxPercentage || 0),
      })),
    };
    try {
      if (editingSo) {
        await salesApi.update(editingSo.id, payload);
        toast.success(`Sales order ${editingSo.soNumber} updated successfully`);
      } else {
        await salesApi.create(payload);
        toast.success('Sales order created in DRAFT status');
      }
      setCreateOpen(false);
      setEditingSo(null);
      loadOrders();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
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
      toast.error('Enter a positive delivery quantity for at least one item');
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
          ? `Order dispatched (${del.deliveryNumber}) & Invoice ${del.invoiceNumber} generated!`
          : 'Products delivered and inventory updated'
      );
      setDeliverSo(null);
      loadOrders();
      if (del?.invoiceId) {
        openInvoiceById(del.invoiceId);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitDeleteRequest = async (e) => {
    e.preventDefault();
    if (!deleteReqOrder) return;
    setSaving(true);
    try {
      await salesApi.requestDelete(deleteReqOrder.id, { reason: deleteReason.trim() });
      toast.success(`Deletion approval request sent to Manager/Admin for ${deleteReqOrder.soNumber}`);
      setDeleteReqOrder(null);
      setDeleteReason('');
      loadOrders();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (fn, msg, closeDetail = false) => {
    try {
      const result = await fn();
      toast.success(msg);
      if (closeDetail) setDetailSo(null);
      if (result && typeof result === 'object' && result.id !== undefined) {
        patchPageRow(setPageData, result);
        if (!closeDetail && detailSo?.id === result.id) setDetailSo(result);
      } else {
        loadOrders();
        if (!closeDetail && detailSo) openDetails(detailSo.id);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const productFamilies = Array.from(
    new Set(finishedGoods.map((p) => p.productFamily || p.categoryName || 'Other'))
  ).sort();

  const defaultGst = String(settings.defaultTaxRate ?? 18);

  const updateItemLine = (idx, key, val) => {
    if (key === 'unitPrice' || key === 'taxPercentage') return;
    setForm((prev) => {
      const copy = [...prev.items];
      copy[idx] = { ...copy[idx], [key]: val };
      if (key === 'productFamily') {
        copy[idx].productId = '';
        copy[idx].unitPrice = '0';
        copy[idx].taxPercentage = defaultGst;
      }
      if (key === 'productId') {
        const prod = finishedGoods.find((p) => String(p.id) === String(val));
        if (prod) {
          copy[idx].unitPrice = String(prod.sellingPrice ?? 0);
          copy[idx].taxPercentage = defaultGst;
          copy[idx].productFamily = prod.productFamily || prod.categoryName || 'Other';
        }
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

  const columns = [
    { key: 'soNumber', header: 'SO Number', render: (r) => <span className="font-mono text-xs font-semibold text-slate-900">{r.soNumber}</span> },
    { key: 'customerName', header: 'Customer', render: (r) => <span className="font-medium text-slate-900">{r.customerName}</span> },
    ...(!isSalesOnly ? [{ key: 'createdByUsername', header: 'Sales User', render: (r) => <span className="font-mono text-xs text-slate-600">{r.createdByUsername}</span> }] : []),
    { key: 'warehouseName', header: 'Warehouse' },
    { key: 'orderDate', header: 'Order Date', render: (r) => formatDate(r.orderDate) },
    { key: 'expectedDeliveryDate', header: 'Expected Delivery', render: (r) => formatDate(r.expectedDeliveryDate) },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={r.status} />
          {r.editRequestStatus === 'PENDING' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">
              <Pencil className="w-3 h-3" /> Edit Pending
            </span>
          )}
          {r.editRequestStatus === 'APPROVED' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
              <Pencil className="w-3 h-3" /> Edit Unlocked
            </span>
          )}
          {r.deleteRequestStatus === 'PENDING' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">
              <ShieldAlert className="w-3 h-3" /> Delete Pending
            </span>
          )}
        </div>
      ),
    },
    { key: 'grandTotal', header: 'Grand Total', align: 'right', render: (r) => <span className="font-semibold text-slate-900">{formatCurrency(r.grandTotal)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => {
        const isDraft = r.status === 'DRAFT';
        const isPendingApproval = r.status === 'PENDING_APPROVAL';
        const isDeleted = r.status === 'DELETED';
        const isRejected = r.status === 'REJECTED';
        const isDispatched = ['PARTIALLY_DELIVERED', 'DELIVERED', 'COMPLETED', 'DISPATCH_IN_PROGRESS'].includes(r.status);
        const undelivered = !isDeleted && !isRejected && !isDispatched;
        const canEditNonDraft = undelivered && !isDraft && r.status !== 'CANCELLED';
        const salesLockedAfterConfirm = isSalesOnly && !isDraft && !isDeleted && !isRejected;
        const canDispatchNow =
          canDeliver &&
          Boolean(r.dispatchApproved) &&
          (r.status === 'READY_FOR_DISPATCH' || r.status === 'DISPATCH_APPROVED' || r.status === 'CONFIRMED');
        return (
          <div className="inline-flex items-center gap-1">
            <button type="button" onClick={() => openDetails(r.id)} className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100" title="View order, linked production & invoices">
              <Eye className="w-4 h-4" />
            </button>

            {/* DRAFT: Direct Edit enabled with no approval needed */}
            {isDraft && canCreate && (
              <button
                type="button"
                onClick={() => openEditOrder(r.id)}
                className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50"
                title="Edit Draft Order"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {/* Approved / Non-Draft Order: Edit unlocked after Manager/Admin approval */}
            {canEditNonDraft && canCreate && r.editRequestStatus === 'APPROVED' && (
              <button
                type="button"
                onClick={() => openEditOrder(r.id)}
                className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                title="Edit Approved Order (Unlocked)"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {/* Approved / Non-Draft Order: Request Edit Approval (when not pending/unlocked) */}
            {canEditNonDraft && canCreate && r.editRequestStatus !== 'PENDING' && r.editRequestStatus !== 'APPROVED' && (
              <button
                type="button"
                onClick={() => {
                  setEditReqOrder(r);
                  setEditReason('');
                }}
                className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
                title="Request Approval to Edit Order"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {/* Manager/Admin Approve or Reject Pending Edit Request */}
            {canEditNonDraft && canApproveDelete && r.editRequestStatus === 'PENDING' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    window.confirm(`Approve editing for ${r.soNumber}? Reason: ${r.editReason || 'N/A'}`) &&
                    runAction(() => salesApi.approveEdit(r.id), `Editing unlocked for ${r.soNumber}`)
                  }
                  className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  title="Approve Edit Request"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const remarks = window.prompt('Optional remarks for rejecting edit request:', '');
                    if (remarks !== null) {
                      runAction(() => salesApi.rejectEdit(r.id, { remarks }), 'Edit request rejected');
                    }
                  }}
                  className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"
                  title="Reject Edit Request"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </>
            )}

            {/* Submit for Manager Approval while DRAFT */}
            {isDraft && canCreate && (
              <button
                type="button"
                onClick={() => runAction(() => salesApi.confirm(r.id), 'Sales order submitted for Manager/Admin approval')}
                className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50"
                title="Submit Order for Manager Approval"
              >
                <Send className="w-4 h-4" />
              </button>
            )}

            {/* Manager/Admin Stage 1 Stock Review Popup */}
            {(isPendingApproval || r.status === 'PENDING_REVIEW') && canApproveDelete && (
              <>
                <button
                  type="button"
                  onClick={() => openStockReviewPopup(r.id)}
                  className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  title="Review Stock & Approve (Dispatch / Production)"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRejectSo(r);
                    setRejectSoReason('');
                  }}
                  className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"
                  title="Reject Order with Message"
                >
                  <Ban className="w-4 h-4" />
                </button>
              </>
            )}

            {/* Manager/Admin Stage 5 Dispatch Approval Popup — ONLY when production is complete & stock is ready */}
            {(r.status === 'READY_FOR_DISPATCH_APPROVAL' ||
              r.status === 'PRODUCTION_COMPLETED' ||
              r.status === 'CONFIRMED') &&
              !r.dispatchApproved &&
              canApproveDelete && (
                <button
                  type="button"
                  onClick={() => openDispatchReviewPopup(r.id)}
                  className="p-1.5 rounded-lg bg-teal-50 text-teal-700 hover:bg-teal-100"
                  title="Review Production & Stock and Authorize Warehouse Dispatch"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              )}

            {/* Deliver: ADMIN, MANAGER, WAREHOUSE only AFTER Manager/Admin approves dispatch */}
            {canDispatchNow && (
              <button type="button" onClick={() => openDeliver(r.id)} className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50" title="Dispatch Order & Generate Invoice">
                <Truck className="w-4 h-4" />
              </button>
            )}

            {/* Cancel: ADMIN/MANAGER on CONFIRMED only (DRAFT can be deleted directly) */}
            {r.status === 'CONFIRMED' && canApproveDelete && (
              <button
                type="button"
                onClick={() =>
                  window.confirm(`Cancel ${r.soNumber} and release any reserved stock?`) &&
                  runAction(() => salesApi.cancel(r.id), 'Sales order cancelled & stock released')
                }
                className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50"
                title="Cancel Order"
              >
                <XCircle className="w-4 h-4" />
              </button>
            )}

            {/* Visual lock indicator for SALES on confirmed orders */}
            {salesLockedAfterConfirm && (
              <span
                className="p-1.5 text-slate-400"
                title="Status locked for Sales after confirmation. Only Manager/Admin/Warehouse can change status."
              >
                <Lock className="w-3.5 h-3.5" />
              </span>
            )}

            {/* DRAFT: Direct delete with NO approval required (excluded from tracking & reports) */}
            {isDraft && canCreate && (
              <button
                type="button"
                onClick={() =>
                  window.confirm(`Delete DRAFT order ${r.soNumber}? Draft orders are removed immediately without approval and excluded from reports.`) &&
                  runAction(async () => {
                    await salesApi.deleteOrder(r.id);
                    removePageRow(setPageData, r.id);
                    return { id: -1 };
                  }, `Draft order ${r.soNumber} deleted`, true)
                }
                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                title="Delete Draft Order (No approval needed)"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            {/* Delete Approval Flow for CONFIRMED undelivered orders ONLY (dispatched orders cannot be deleted) */}
            {canApproveDelete && r.deleteRequestStatus === 'PENDING' && undelivered && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    window.confirm(`Approve deletion of ${r.soNumber}? Order will remain tracked as DELETED. Reason: ${r.deleteReason || 'N/A'}`) &&
                    runAction(() => salesApi.approveDelete(r.id), `${r.soNumber} marked DELETED upon approval`)
                  }
                  className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  title="Approve Delete Request"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const remarks = window.prompt('Optional remarks for rejecting delete request:', '');
                    if (remarks !== null) {
                      runAction(() => salesApi.rejectDelete(r.id, { remarks }), 'Deletion request rejected');
                    }
                  }}
                  className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"
                  title="Reject Delete Request"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              </>
            )}

            {/* Sales requests delete approval for CONFIRMED/CANCELLED orders */}
            {isSalesOnly && !isDraft && undelivered && r.deleteRequestStatus !== 'PENDING' && (
              <button
                type="button"
                onClick={() => {
                  setDeleteReqOrder(r);
                  setDeleteReason('');
                }}
                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                title="Request Manager/Admin Approval to Delete Confirmed Order"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            {/* Admin/Manager direct delete for CONFIRMED orders (marks DELETED for audit tracking) */}
            {canApproveDelete && !isDraft && undelivered && r.deleteRequestStatus !== 'PENDING' && (
              <button
                type="button"
                onClick={() =>
                  window.confirm(`Delete confirmed order ${r.soNumber}? Reserved stock will be released and the order will remain tracked as DELETED.`) &&
                  runAction(() => salesApi.deleteOrder(r.id), `${r.soNumber} marked DELETED`)
                }
                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                title="Delete Confirmed Order (Tracked as DELETED)"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      },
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
            placeholder="Search SO number or customer..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(0);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
        >
          <option value="">All Statuses</option>
          {['DRAFT', 'PENDING_REVIEW', 'PENDING_APPROVAL', 'IN_PRODUCTION', 'READY_FOR_DISPATCH_APPROVAL', 'DISPATCH_APPROVED', 'DISPATCH_IN_PROGRESS', 'COMPLETED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'DELETED'].map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value);
            setPage(0);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none"
          title="Sort orders by"
        >
          <option value="id">Sort: Order # (Default)</option>
          <option value="expectedDeliveryDate">Sort: Expected Date</option>
          <option value="grandTotal">Sort: Grand Total</option>
        </select>
        <button
          type="button"
          onClick={() => {
            setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
            setPage(0);
          }}
          className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700"
          title="Toggle sort direction"
        >
          {sortDir === 'asc' ? '↑ Ascending' : '↓ Descending'}
        </button>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setEditingSo(null);
              setForm({
                customerId: customers[0]?.id || '',
                warehouseId: warehouses[0]?.id || '',
                orderDate: todayIso(),
                expectedDeliveryDate: '',
                remarks: '',
                items: [{ productFamily: '', productId: '', orderedQuantity: '1', unitPrice: '0', taxPercentage: defaultGst }],
              });
              setCreateOpen(true);
            }}
            className="ml-auto inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Sales Order
          </button>
        )}
      </div>

      <DataTable columns={columns} data={pageData?.content || []} loading={loading} pageData={pageData} onPageChange={setPage} />

      {/* Create / Edit SO Modal */}
      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditingSo(null);
        }}
        title={editingSo ? `Edit Sales Order — ${editingSo.soNumber}` : 'Create Sales Order'}
        subtitle={
          editingSo && editingSo.status !== 'DRAFT'
            ? 'Approved order editing unlocked — saving will update items and re-verify stock reservations.'
            : undefined
        }
        size="xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Customer *</label>
              <select required value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select customer</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.customerCode} — {c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fulfillment Warehouse *</label>
              <select required value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select warehouse</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.warehouseCode} — {w.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Order Date * <span className="text-[11px] font-normal text-slate-400">(Today only)</span>
              </label>
              <input
                type="date"
                required
                readOnly
                disabled
                min={todayIso()}
                max={todayIso()}
                value={editingSo ? form.orderDate : todayIso()}
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600 cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Expected Delivery <span className="text-[11px] font-normal text-slate-400">(Today or later)</span>
              </label>
              <input
                type="date"
                min={todayIso()}
                value={form.expectedDeliveryDate}
                onChange={(e) => setForm({ ...form, expectedDeliveryDate: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-slate-800">Finished Goods Line Items</h4>
              <span className="text-xs font-medium text-slate-400">
                {form.items.length} {form.items.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            <div className="hidden sm:grid grid-cols-12 gap-2 px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <div className="col-span-3">Product *</div>
              <div className="col-span-4">Type / Variant *</div>
              <div className="col-span-1">Qty</div>
              <div className="col-span-2">Price</div>
              <div className="col-span-1">Tax %</div>
              <div className="col-span-1" />
            </div>

            <div className="space-y-2">
              {form.items.map((item, idx) => {
                const selectedInOtherRows = new Set(
                  form.items
                    .filter((_, otherIdx) => otherIdx !== idx)
                    .map((other) => String(other.productId || ''))
                    .filter(Boolean)
                );
                const availableFamilies = productFamilies.filter(
                  (fam) =>
                    fam === item.productFamily ||
                    finishedGoods.some(
                      (p) =>
                        (p.productFamily || p.categoryName || 'Other') === fam &&
                        !selectedInOtherRows.has(String(p.id))
                    )
                );
                const familyProducts = item.productFamily
                  ? finishedGoods.filter(
                      (p) =>
                        (p.productFamily || p.categoryName || 'Other') === item.productFamily &&
                        !selectedInOtherRows.has(String(p.id))
                    )
                  : [];
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <div className="col-span-12 sm:col-span-3">
                      <select
                        required
                        value={item.productFamily || ''}
                        onChange={(e) => updateItemLine(idx, 'productFamily', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
                      >
                        <option value="">Select product</option>
                        {availableFamilies.map((fam) => (
                          <option key={fam} value={fam}>{fam}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-12 sm:col-span-4">
                      <select
                        required
                        disabled={!item.productFamily}
                        value={item.productId}
                        onChange={(e) => updateItemLine(idx, 'productId', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <option value="">
                          {item.productFamily
                            ? familyProducts.length > 0
                              ? `Select ${item.productFamily} type`
                              : `All ${item.productFamily} types already added`
                            : 'Select product first'}
                        </option>
                        {familyProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.variantName || p.name} ({p.productCode}) — {formatCurrency(p.sellingPrice)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-4 sm:col-span-1">
                      <input type="number" step="1" min="1" required value={item.orderedQuantity} onChange={(e) => updateItemLine(idx, 'orderedQuantity', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs" placeholder="Qty" />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        disabled
                        readOnly
                        value={item.unitPrice}
                        title="Locked to Product Master selling price"
                        className="w-full rounded-lg border border-slate-200 bg-slate-100 text-slate-600 px-2.5 py-1.5 text-xs cursor-not-allowed"
                        placeholder="Price"
                      />
                    </div>
                    <div className="col-span-3 sm:col-span-1">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        disabled
                        readOnly
                        value={item.taxPercentage}
                        title="Locked to configured GST rate"
                        className="w-full rounded-lg border border-slate-200 bg-slate-100 text-slate-600 px-2 py-1.5 text-xs cursor-not-allowed"
                        placeholder="GST %"
                      />
                    </div>
                    <div className="col-span-1 text-right">
                      {form.items.length > 1 && (
                        <button type="button" onClick={() => setForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))} className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  items: [
                    ...prev.items,
                    { productFamily: '', productId: '', orderedQuantity: '1', unitPrice: '0', taxPercentage: defaultGst },
                  ],
                }))
              }
              className="mt-2.5 w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50 hover:border-indigo-400 text-indigo-700 px-4 py-2.5 text-xs font-semibold transition"
            >
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white">
                <Plus className="w-3.5 h-3.5" />
              </span>
              Add Another Item
            </button>
            <div className="mt-3 flex justify-end gap-6 text-xs text-slate-600 bg-slate-50 px-4 py-2.5 rounded-xl">
              <span>Subtotal: <strong>{formatCurrency(previewTotals.sub)}</strong></span>
              <span>Tax: <strong>{formatCurrency(previewTotals.tax)}</strong></span>
              <span className="text-sm text-indigo-700">Grand Total: <strong>{formatCurrency(previewTotals.grand)}</strong></span>
            </div>
          </div>

          <input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Remarks (optional)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                setEditingSo(null);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Saving...' : editingSo ? 'Save Changes' : 'Create Sales Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Request Edit Approval Modal (Approved / Submitted Orders) */}
      <Modal
        open={Boolean(editReqOrder)}
        onClose={() => setEditReqOrder(null)}
        title={`Request Edit Approval — ${editReqOrder?.soNumber || ''}`}
        subtitle="Approved orders require Manager or Admin approval before editing is unlocked."
        size="sm"
      >
        <form onSubmit={handleSubmitEditRequest} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reason for Editing *</label>
            <textarea
              required
              rows={3}
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="e.g. Customer revised quantity / updated expected delivery date"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setEditReqOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">
              Cancel
            </button>
            {canApproveDelete && editReqOrder && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  const target = editReqOrder;
                  setSaving(true);
                  try {
                    await salesApi.approveEdit(target.id);
                    toast.success(`Editing unlocked for ${target.soNumber}`);
                    setEditReqOrder(null);
                    setEditReason('');
                    await loadOrders();
                    openEditOrder(target.id);
                  } catch (err) {
                    toast.error(extractErrorMessage(err));
                  } finally {
                    setSaving(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
              >
                Approve &amp; Edit Now
              </button>
            )}
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 disabled:opacity-60">
              {saving ? 'Sending...' : 'Request Edit Approval'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Request Deletion Approval Modal (Sales User) */}
      <Modal
        open={Boolean(deleteReqOrder)}
        onClose={() => setDeleteReqOrder(null)}
        title={`Request Deletion Approval — ${deleteReqOrder?.soNumber || ''}`}
        subtitle="A Manager or Admin will receive a notification and must approve before this order is deleted."
        size="sm"
      >
        <form onSubmit={handleSubmitDeleteRequest} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reason for Deletion *</label>
            <textarea
              required
              rows={3}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="e.g. Customer cancelled purchase order / duplicate entry"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setDeleteReqOrder(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60">
              {saving ? 'Sending...' : 'Send for Approval'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Deliver Modal */}
      <Modal open={Boolean(deliverSo)} onClose={() => setDeliverSo(null)} title={`Deliver Products — ${deliverSo?.soNumber || ''}`} subtitle={`Dispatch from ${deliverSo?.warehouseName}`} size="lg">
        {deliverSo && (
          <form onSubmit={handleDeliver} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Delivery Date *</label>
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
                  header: 'Deliver Now',
                  align: 'right',
                  width: 'w-40',
                  render: (item, idx) => (
                    <input
                      type="number"
                      step="0.0001"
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
                {saving ? 'Delivering...' : 'Confirm Delivery'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* SO Details & Deliveries Modal */}
      <Modal open={Boolean(detailSo)} onClose={() => setDetailSo(null)} title={`Sales Order ${detailSo?.soNumber || ''}`} subtitle={`${detailSo?.customerName} • ${detailSo?.warehouseName}`} size="lg">
        {detailSo && (
          <div className="space-y-5">
            {detailSo.status === 'REJECTED' && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
                <div className="font-bold">
                  Order Rejected{detailSo.rejectedByUsername ? ` by ${detailSo.rejectedByUsername}` : ''}
                </div>
                {detailSo.rejectionReason && <div className="mt-1 text-rose-800">Message: {detailSo.rejectionReason}</div>}
              </div>
            )}

            {detailSo.status === 'DELETED' && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
                <div className="font-bold">
                  Order Marked DELETED After Approval
                  {detailSo.deleteReviewedByUsername ? ` (Approved by ${detailSo.deleteReviewedByUsername})` : ''}
                </div>
                {detailSo.deleteReason && <div className="mt-0.5 text-rose-800">Reason: {detailSo.deleteReason}</div>}
              </div>
            )}

            {detailSo.deleteRequestStatus === 'PENDING' && detailSo.status !== 'DELETED' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-amber-900 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                    Deletion Approval Pending (requested by {detailSo.deleteRequestedByUsername})
                  </div>
                  <div className="text-amber-800 mt-0.5">Reason: {detailSo.deleteReason}</div>
                </div>
                {canApproveDelete && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => runAction(() => salesApi.approveDelete(detailSo.id), `${detailSo.soNumber} deleted upon approval`, true)}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 font-semibold"
                    >
                      Approve Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const remarks = window.prompt('Optional rejection remarks:', '');
                        if (remarks !== null) runAction(() => salesApi.rejectDelete(detailSo.id, { remarks }), 'Deletion request rejected');
                      }}
                      className="rounded-lg border border-rose-200 bg-white text-rose-700 px-3 py-1.5 font-semibold hover:bg-rose-50"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-3.5 text-xs">
              <div><div className="text-slate-500">Status</div><div className="mt-1"><StatusBadge status={detailSo.status} /></div></div>
              <div><div className="text-slate-500">Order Date</div><div className="font-semibold mt-1">{formatDate(detailSo.orderDate)}</div></div>
              <div><div className="text-slate-500">Grand Total</div><div className="font-bold text-indigo-700 mt-1">{formatCurrency(detailSo.grandTotal)}</div></div>
              <div><div className="text-slate-500">Confirmed By</div><div className="font-semibold mt-1">{detailSo.confirmedByUsername || '—'}</div></div>
            </div>

            {((detailSo.linkedProductionOrderNumbers?.length > 0) || (detailSo.linkedPurchaseOrderNumbers?.length > 0) || (soInvoices.length > 0)) && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                {detailSo.linkedProductionOrderNumbers?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-cyan-900">Linked Production Orders:</span>
                    {detailSo.linkedProductionOrderNumbers.map((pn) => (
                      <span key={pn} className="font-mono rounded-md bg-cyan-50 border border-cyan-200 px-2 py-0.5 font-semibold text-cyan-800">{pn}</span>
                    ))}
                  </div>
                )}
                {detailSo.linkedPurchaseOrderNumbers?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-amber-900">Linked Raw Material POs:</span>
                    {detailSo.linkedPurchaseOrderNumbers.map((poNum) => (
                      <span key={poNum} className="font-mono rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-800">{poNum}</span>
                    ))}
                  </div>
                )}
                {soInvoices.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-emerald-900">Generated Invoices:</span>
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
                { key: 'lineTotal', header: 'Total', align: 'right', render: (i) => <span className="font-semibold">{formatCurrency(i.lineTotal)}</span> },
              ]}
              data={detailSo.items || []}
              emptyText="No line items."
            />

            <div>
              <h4 className="text-sm font-semibold text-slate-800 mb-2">Delivery History ({deliveries.length})</h4>
              {deliveries.length === 0 ? (
                <p className="text-xs text-slate-400">No deliveries dispatched yet.</p>
              ) : (
                <div className="space-y-2">
                  {deliveries.map((d) => (
                    <div key={d.id} className="rounded-xl border border-slate-200 p-3 text-xs bg-white">
                      <div className="flex justify-between items-center font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span className="font-mono">{d.deliveryNumber}</span>
                          {d.invoiceNumber && (
                            <button
                              type="button"
                              onClick={() => openInvoiceById(d.invoiceId)}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-2 py-0.5 font-mono text-[11px]"
                            >
                              <FileText className="w-3 h-3" /> {d.invoiceNumber}
                            </button>
                          )}
                        </div>
                        <span>{formatDate(d.deliveryDate)} • by {d.deliveredByUsername}</span>
                      </div>
                      <div className="mt-1 text-slate-600">
                        {(d.items || []).map((di) => `${di.productName}: -${formatQty(di.deliveredQuantity)} ${di.unitSymbol}`).join(' | ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
      {/* Reject Sales Order Modal (Manager / Admin) */}
      <Modal
        open={Boolean(rejectSo)}
        onClose={() => setRejectSo(null)}
        title={`Reject Sales Order — ${rejectSo?.soNumber || ''}`}
        subtitle="Enter a clear rejection message. The Sales user will be notified immediately."
        size="sm"
      >
        <form onSubmit={handleRejectSoSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Rejection Message *</label>
            <textarea
              required
              rows={3}
              value={rejectSoReason}
              onChange={(e) => setRejectSoReason(e.target.value)}
              placeholder="e.g. Credit limit exceeded / pricing approval needed"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setRejectSo(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60">
              {saving ? 'Rejecting...' : 'Reject Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Tax Invoice Modal */}
      <InvoicePreviewModal
        invoice={activeInvoice}
        onClose={() => setActiveInvoice(null)}
        onInvoiceUpdated={setActiveInvoice}
        canUpdatePaymentStatus={canApproveDelete}
      />

      {/* Stage 1: Manager/Admin Stock Review Popup */}
      <Modal
        open={Boolean(reviewData)}
        onClose={() => setReviewData(null)}
        title={`Manager Stock Review — ${reviewData?.soNumber || ''}`}
        subtitle={reviewData ? `${reviewData.customerName} (${reviewData.customerCode}) • Salesperson: ${reviewData.salespersonUsername} • WH: ${reviewData.warehouseName}` : ''}
        size="xl"
      >
        {reviewData && (
          <div className="space-y-4">
            <div
              className={`rounded-xl border p-3.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                reviewData.stockCondition === 'ALL_STOCK_AVAILABLE'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : reviewData.stockCondition === 'PARTIAL_STOCK_AVAILABLE'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <div>
                <div className="font-bold uppercase tracking-wider">{reviewData.stockCondition.replace(/_/g, ' ')}</div>
                <div className="mt-0.5">
                  {reviewData.stockCondition === 'ALL_STOCK_AVAILABLE'
                    ? 'All ordered finished goods are available. Approve directly for Warehouse Dispatch.'
                    : `Shortage of ${formatQty(reviewData.totalProductionRequired)} unit(s) detected. Approve Production for the shortage quantities.`}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] opacity-75">Order Value</div>
                <div className="text-base font-bold">{formatCurrency(reviewData.grandTotal)}</div>
              </div>
            </div>

            <DataTable
              size="xs"
              rowKey="salesOrderItemId"
              columns={[
                {
                  key: 'productName',
                  header: 'Product',
                  render: (i) => (
                    <span className="font-medium text-slate-900">
                      {i.productName} <span className="font-mono text-slate-400">({i.productCode})</span>
                    </span>
                  ),
                },
                { key: 'orderedQuantity', header: 'Ordered', align: 'right', render: (i) => <span className="font-semibold">{formatQty(i.orderedQuantity)} {i.unitSymbol}</span> },
                { key: 'physicalStock', header: 'Physical', align: 'right', render: (i) => formatQty(i.physicalStock) },
                { key: 'reservedStock', header: 'Reserved', align: 'right', render: (i) => <span className="text-amber-700">{formatQty(i.reservedStock)}</span> },
                { key: 'availableStock', header: 'Available', align: 'right', render: (i) => <span className="font-semibold text-emerald-700">{formatQty(i.availableStock)}</span> },
                {
                  key: 'productionRequired',
                  header: 'Production Req.',
                  align: 'right',
                  render: (i) => (
                    <span className={`font-bold ${Number(i.productionRequired) > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {formatQty(i.productionRequired)} {i.unitSymbol}
                    </span>
                  ),
                },
              ]}
              data={reviewData.items || []}
            />

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  const remarks = window.prompt('Enter modification remarks for Sales:', '');
                  if (remarks && remarks.trim()) {
                    runAction(async () => {
                      await salesApi.requestModification(reviewData.salesOrderId, { remarks: remarks.trim() });
                      setReviewData(null);
                    }, 'Sales order returned to DRAFT for modification');
                  }
                }}
                className="px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100"
              >
                Request Modification
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = { id: reviewData.salesOrderId, soNumber: reviewData.soNumber };
                  setReviewData(null);
                  setRejectSo(target);
                  setRejectSoReason('');
                }}
                className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
              >
                Reject Sales Order
              </button>
              {reviewData.requiresProduction && (
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      await salesApi.approveForProduction(reviewData.salesOrderId);
                      setReviewData(null);
                    }, `${reviewData.soNumber} approved for Production on shortage quantities`)
                  }
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                >
                  Approve for Production
                </button>
              )}
              {reviewData.canApproveDispatch && (
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      await salesApi.approveForDispatch(reviewData.salesOrderId);
                      setReviewData(null);
                    }, `${reviewData.soNumber} approved & authorized for Warehouse Dispatch`)
                  }
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  Approve for Dispatch
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Stage 5: Manager/Admin Dispatch Approval Popup */}
      <Modal
        open={Boolean(dispatchReviewData)}
        onClose={() => setDispatchReviewData(null)}
        title={`Dispatch Approval Review — ${dispatchReviewData?.soNumber || ''}`}
        subtitle={dispatchReviewData ? `${dispatchReviewData.customerName} • Warehouse: ${dispatchReviewData.warehouseName}` : ''}
        size="xl"
      >
        {dispatchReviewData && (
          <div className="space-y-4">
            {!dispatchReviewData.eligibleForDispatch ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1">
                <div className="font-bold uppercase">Dispatch Approval Blocked</div>
                {(dispatchReviewData.blockingReasons || []).map((b, i) => (
                  <div key={i}>• {b}</div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
                <strong>Ready for Complete Dispatch:</strong> All ordered quantities are available &amp; quality-approved. Approving will create an Authorized Dispatch Order for Warehouse picking &amp; packing.
              </div>
            )}

            {(dispatchReviewData.linkedProductions || []).length > 0 && (
              <div className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                <div className="font-bold text-slate-700">Linked Production Status</div>
                {dispatchReviewData.linkedProductions.map((p) => (
                  <div key={p.id} className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{p.productionOrderNumber} — {p.productName}</span>
                    <div className="flex items-center gap-2">
                      <span>Accepted: <strong>{formatQty(p.acceptedQuantity)}</strong> / {formatQty(p.plannedQuantity)}</span>
                      <StatusBadge status={p.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <DataTable
              size="xs"
              rowKey="salesOrderItemId"
              columns={[
                { key: 'productName', header: 'Product', render: (i) => <span className="font-medium text-slate-900">{i.productName} ({i.productCode})</span> },
                { key: 'orderedQuantity', header: 'Ordered', align: 'right', render: (i) => <span className="font-semibold">{formatQty(i.orderedQuantity)} {i.unitSymbol}</span> },
                { key: 'reservedQuantity', header: 'Reserved', align: 'right', render: (i) => <span className="text-indigo-700 font-semibold">{formatQty(i.reservedQuantity)}</span> },
                { key: 'availableStock', header: 'Available', align: 'right', render: (i) => <span className="text-emerald-700">{formatQty(i.availableStock)}</span> },
                {
                  key: 'ready',
                  header: 'Ready',
                  align: 'center',
                  render: (i) => <StatusBadge status={i.ready ? 'ACTIVE' : 'REJECTED'} label={i.ready ? 'READY' : 'SHORT'} />,
                },
              ]}
              data={dispatchReviewData.items || []}
            />

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setDispatchReviewData(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs">
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const reason = window.prompt('Enter reason for rejecting dispatch approval:', '');
                  if (reason && reason.trim()) {
                    runAction(async () => {
                      await salesApi.rejectDispatch(dispatchReviewData.salesOrderId, { reason: reason.trim() });
                      setDispatchReviewData(null);
                    }, 'Dispatch approval rejected');
                  }
                }}
                className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
              >
                Reject Dispatch
              </button>
              <button
                type="button"
                disabled={!dispatchReviewData.eligibleForDispatch}
                onClick={() =>
                  runAction(async () => {
                    await salesApi.approveDispatch(dispatchReviewData.salesOrderId);
                    setDispatchReviewData(null);
                  }, `${dispatchReviewData.soNumber} authorized for Warehouse Dispatch`)
                }
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                Approve &amp; Authorize Dispatch
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
