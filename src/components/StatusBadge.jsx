import React, { memo } from 'react';

/**
 * Clean, soft-tinted rounded rectangle status badges matching minimal SaaS tables
 * (e.g., soft mint for positive/active, soft rose for critical/failed, soft amber for pending/warning).
 */
const STATUS_STYLES = {
  ACTIVE: 'bg-emerald-100/80 text-emerald-700',
  APPROVED: 'bg-emerald-100/80 text-emerald-700',
  CONFIRMED: 'bg-teal-100/80 text-teal-800',
  COMPLETED: 'bg-emerald-100/80 text-emerald-700',
  RECEIVED: 'bg-emerald-100/80 text-emerald-700',
  DELIVERED: 'bg-emerald-100/80 text-emerald-700',
  PASSED: 'bg-emerald-100/80 text-emerald-700',
  PAID: 'bg-emerald-100/80 text-emerald-700',
  ISSUED: 'bg-emerald-100/80 text-emerald-700',
  DISPATCHED: 'bg-emerald-100/80 text-emerald-700',
  ACCEPTED: 'bg-emerald-100/80 text-emerald-700',
  LOGIN: 'bg-emerald-100/80 text-emerald-700',
  FINISHED_GOOD: 'bg-emerald-100/80 text-emerald-800',
  PURCHASE_IN: 'bg-emerald-100/80 text-emerald-700',
  PRODUCTION_IN: 'bg-emerald-100/80 text-emerald-700',

  READY_FOR_DISPATCH: 'bg-teal-100/80 text-teal-800',
  DISPATCH_APPROVED: 'bg-teal-100/80 text-teal-800',
  READY_TO_DISPATCH: 'bg-teal-100/80 text-teal-800',
  CONVERTED_TO_PO: 'bg-teal-100/80 text-teal-800',
  STOCK_TRANSFER_IN: 'bg-teal-100/80 text-teal-800',

  IN_PROGRESS: 'bg-sky-100/80 text-sky-700',
  IN_PRODUCTION: 'bg-cyan-100/80 text-cyan-800',
  DISPATCH_IN_PROGRESS: 'bg-sky-100/80 text-sky-700',
  AUTHORIZED: 'bg-sky-100/80 text-sky-700',
  PICKING: 'bg-sky-100/80 text-sky-700',
  PACKING: 'bg-sky-100/80 text-sky-700',
  PARTIALLY_PAID: 'bg-sky-100/80 text-sky-700',
  MATERIALS_RESERVED: 'bg-cyan-100/80 text-cyan-800',
  PLANNED: 'bg-cyan-100/80 text-cyan-800',
  STOCK_ADJUSTMENT: 'bg-sky-100/80 text-sky-700',

  QUALITY_INSPECTION: 'bg-violet-100/80 text-violet-700',

  READY_FOR_DISPATCH_APPROVAL: 'bg-amber-100/85 text-amber-800',
  MATERIAL_CHECK_PENDING: 'bg-amber-100/85 text-amber-800',
  PARTIALLY_ACCEPTED: 'bg-amber-100/85 text-amber-800',
  UNPAID: 'bg-amber-100/85 text-amber-800',
  PENDING_REVIEW: 'bg-amber-100/85 text-amber-800',
  PENDING_APPROVAL: 'bg-amber-100/85 text-amber-800',
  PENDING: 'bg-amber-100/85 text-amber-800',
  PARTIALLY_RECEIVED: 'bg-amber-100/85 text-amber-800',
  PARTIALLY_DELIVERED: 'bg-amber-100/85 text-amber-800',
  STOCK_TRANSFER_OUT: 'bg-amber-100/85 text-amber-800',
  LOGOUT: 'bg-amber-100/85 text-amber-800',

  WAITING_PURCHASE: 'bg-orange-100/85 text-orange-800',
  RAW_MATERIAL: 'bg-orange-100/85 text-orange-800',
  PRODUCTION_OUT: 'bg-orange-100/85 text-orange-800',

  DRAFT: 'bg-slate-100 text-slate-600',
  INACTIVE: 'bg-slate-100 text-slate-500',

  MATERIAL_SHORTAGE: 'bg-rose-100/85 text-rose-700',
  OVERDUE: 'bg-rose-100/85 text-rose-700',
  FAILED: 'bg-rose-100/85 text-rose-700',
  CANCELLED: 'bg-rose-100/85 text-rose-700',
  REJECTED: 'bg-rose-100/85 text-rose-700',
  DELETED: 'bg-rose-100/85 text-rose-700',
  SALES_OUT: 'bg-rose-100/85 text-rose-700',
  LOGIN_FAILED: 'bg-rose-100/85 text-rose-700',
};

function StatusBadge({ status, label }) {
  const key = String(status || '').toUpperCase();
  const pillClass = STATUS_STYLES[key] || 'bg-slate-100 text-slate-600';
  const rawText = label || key.replace(/_/g, ' ');
  const formattedText =
    label ||
    rawText
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium leading-none whitespace-nowrap ${pillClass}`}>
      {formattedText}
    </span>
  );
}

export default memo(StatusBadge);
