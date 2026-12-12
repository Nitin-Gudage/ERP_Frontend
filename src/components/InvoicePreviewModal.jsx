import React from 'react';
import { Printer } from 'lucide-react';
import { invoicesApi } from '../api/erpApi';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatCurrency, formatDate, formatQty } from '../utils/formatters';
import Modal from './Modal';
import DataTable from './DataTable';
import StatusBadge from './StatusBadge';

/**
 * Reusable Printable Tax Invoice Modal.
 *
 * Used by both SalesPage and PurchasesPage so invoice layout, GST breakdown,
 * payment status updates, and print support stay consistent in one place.
 */
export default function InvoicePreviewModal({
  invoice,
  onClose,
  onInvoiceUpdated,
  canUpdatePaymentStatus = false,
  showHsnColumn = true,
  showGstSplit = true,
}) {
  const { settings } = useSettings();
  const toast = useToast();

  // Build table columns cleanly based on whether HSN details should be shown
  const itemColumns = [
    {
      key: 'productName',
      header: 'Product',
      render: (item) => (
        <span className="font-medium text-slate-900">
          {item.productName}
          {item.productCode && <span className="text-xs text-slate-400"> ({item.productCode})</span>}
        </span>
      ),
    },
    ...(showHsnColumn
      ? [{ key: 'hsnCode', header: 'HSN', render: (item) => <span className="font-mono text-xs text-slate-600">{item.hsnCode || '—'}</span> }]
      : []),
    { key: 'quantity', header: 'Qty', align: 'right', render: (item) => `${formatQty(item.quantity)} ${item.unitSymbol}` },
    { key: 'unitPrice', header: 'Unit Price', align: 'right', render: (item) => formatCurrency(item.unitPrice) },
    { key: 'taxPercentage', header: 'Tax %', align: 'right', render: (item) => `${item.taxPercentage}%` },
    { key: 'lineTotal', header: 'Line Total', align: 'right', render: (item) => <span className="font-semibold">{formatCurrency(item.lineTotal)}</span> },
  ];

  const handlePaymentStatusChange = async (newStatus) => {
    try {
      const updated = await invoicesApi.updatePaymentStatus(invoice.id, newStatus);
      if (onInvoiceUpdated) onInvoiceUpdated(updated);
      toast.success(`Invoice payment status updated to ${updated.paymentStatus}`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title={`Tax Invoice — ${invoice?.invoiceNumber || ''}`}
      subtitle={`Linked SO: ${invoice?.soNumber || ''} • Dispatch: ${invoice?.deliveryNumber || ''}`}
      size="lg"
    >
      {invoice && (
        <div className="space-y-4">
          {/* Seller & Invoice Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="text-lg font-bold text-slate-900">{settings.companyName}</div>
              <div className="text-xs text-slate-500">{settings.companyTagline}</div>
              <div className="text-xs text-slate-500 mt-1">
                Dispatched From: {invoice.warehouseName} ({invoice.warehouseCode})
              </div>
            </div>
            <div className="text-right text-xs space-y-0.5">
              <div className="font-mono text-sm font-bold text-indigo-700">{invoice.invoiceNumber}</div>
              <div>Date: <strong>{formatDate(invoice.invoiceDate)}</strong></div>
              <div>Sales Order: <strong className="font-mono">{invoice.soNumber}</strong></div>
              <div>Dispatch Ref: <strong className="font-mono">{invoice.deliveryNumber}</strong></div>
            </div>
          </div>

          {/* Customer Billing Details */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
            <div className="text-slate-500 uppercase font-semibold text-[10px]">Bill To Customer</div>
            <div className="font-bold text-slate-900 text-sm mt-0.5">
              {invoice.customerName} ({invoice.customerCode})
            </div>
            {invoice.customerAddress && <div className="text-slate-600">{invoice.customerAddress}</div>}
            {invoice.customerTaxNumber && (
              <div className="text-slate-600">
                GST / Tax ID: <span className="font-mono">{invoice.customerTaxNumber}</span>
              </div>
            )}
          </div>

          {/* Invoice Line Items Table */}
          <DataTable size="sm" columns={itemColumns} data={invoice.items || []} emptyText="No invoice items." />

          {/* Payment Status + Tax Totals */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">Payment Status:</span>
              <StatusBadge status={invoice.paymentStatus || 'UNPAID'} />
              {invoice.paymentTerms && (
                <span className="text-slate-500">• Terms: <strong>{invoice.paymentTerms}</strong></span>
              )}
              {canUpdatePaymentStatus && (
                <select
                  value={invoice.paymentStatus || 'UNPAID'}
                  onChange={(e) => handlePaymentStatusChange(e.target.value)}
                  className="ml-2 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="UNPAID">UNPAID</option>
                  <option value="PARTIALLY_PAID">PARTIALLY PAID</option>
                  <option value="PAID">PAID</option>
                  <option value="OVERDUE">OVERDUE</option>
                </select>
              )}
            </div>

            <div className="w-64 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <strong>{formatCurrency(invoice.subtotal)}</strong>
              </div>
              {showGstSplit && (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>CGST</span>
                    <span>{formatCurrency(invoice.cgstAmount ?? Number(invoice.taxAmount || 0) / 2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>SGST</span>
                    <span>{formatCurrency(invoice.sgstAmount ?? Number(invoice.taxAmount || 0) / 2)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between">
                <span>Total GST</span>
                <strong>{formatCurrency(invoice.taxAmount)}</strong>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-indigo-700">
                <span>Grand Total</span>
                <span>{formatCurrency(invoice.grandTotal)}</span>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              <Printer className="w-4 h-4" /> Print / Download PDF
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
