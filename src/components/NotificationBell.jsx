import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, XCircle } from 'lucide-react';
import { productionApi, requisitionsApi, salesApi } from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../store/hooks';
import { extractErrorMessage, formatDateTime } from '../utils/formatters';

/**
 * Header Notification Bell + Quick-Approval Dropdown.
 *
 * Responsibilities:
 * 1. Polls backend notifications on a timer (automatically pauses when browser tab is hidden).
 * 2. Lets Managers/Admins approve or reject pending workflow requests right from the bell.
 * 3. Navigates any user directly to the relevant page (Sales, Production, QA, Purchases).
 */
export default function NotificationBell() {
  const { hasAnyRole } = useAuth();
  const { settings } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();

  const {
    items: notifications,
    unreadCount,
    pendingApprovalCount,
    fetchNotifications,
    markAllRead,
  } = useNotifications();

  const [open, setOpen] = useState(false);
  const [actingId, setActingId] = useState(null);
  const containerRef = useRef(null);

  const canApprove = hasAnyRole('ADMIN', 'MANAGER');

  // Step 1: Poll notifications while the browser tab is visible
  useEffect(() => {
    fetchNotifications();
    const pollMs = Math.max(15, Number(settings.notificationPollSeconds) || 20) * 1000;

    const timer = setInterval(() => {
      if (!document.hidden) fetchNotifications();
    }, pollMs);

    const onVisibilityChange = () => {
      if (!document.hidden) fetchNotifications();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [fetchNotifications, settings.notificationPollSeconds]);

  // Step 2: Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  /**
   * Shared helper that runs any approval/rejection API call from a notification,
   * shows a toast, refreshes notifications, and notifies open pages to update.
   */
  const runAction = async (notifId, apiCall, successMessage, eventsToDispatch = [], toastType = 'success') => {
    setActingId(notifId);
    try {
      await apiCall();
      if (toastType === 'info') toast.info(successMessage);
      else toast.success(successMessage);

      await fetchNotifications();
      eventsToDispatch.forEach((eventName) => window.dispatchEvent(new Event(eventName)));
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setActingId(null);
    }
  };

  /** Prompts user for a mandatory reason; returns trimmed string or null if cancelled/empty. */
  const promptMandatoryReason = (promptText, errorText) => {
    const input = window.prompt(promptText, '');
    if (input === null) return null;
    if (!input.trim()) {
      toast.error(errorText);
      return null;
    }
    return input.trim();
  };

  /** Navigates to the exact linked ERP screen & tab for a notification item. */
  const openNotificationTarget = (notif) => {
    setOpen(false);
    const qaTypes = ['QA_INSPECTION_REQUIRED', 'QA_INSPECTION_PENDING', 'QA_PASSED', 'QA_FAILED'];
    const dispatchTypes = ['DISPATCH_AUTHORIZED', 'WAREHOUSE_DISPATCH_READY'];

    if (qaTypes.includes(notif.notificationType)) {
      if (hasAnyRole('QA') && !hasAnyRole('ADMIN', 'MANAGER')) {
        navigate('/qa');
      } else if (notif.notificationType === 'QA_FAILED' && hasAnyRole('PRODUCTION')) {
        navigate('/production?tab=pending');
      } else if (notif.notificationType === 'QA_PASSED' && hasAnyRole('WAREHOUSE')) {
        navigate('/inventory?tab=stock');
      } else if (hasAnyRole('ADMIN', 'MANAGER', 'QA', 'PRODUCTION', 'WAREHOUSE')) {
        navigate('/qa');
      }
      return;
    }
    if (dispatchTypes.includes(notif.notificationType)) {
      if (hasAnyRole('WAREHOUSE', 'ADMIN', 'MANAGER')) navigate('/purchases?tab=dispatch');
      return;
    }
    if (notif.referenceType === 'PURCHASE_REQUISITION') {
      if (hasAnyRole('ADMIN', 'MANAGER', 'PRODUCTION', 'WAREHOUSE')) navigate('/purchases?tab=requisitions');
      return;
    }
    if (notif.referenceType === 'PURCHASE_ORDER') {
      if (hasAnyRole('ADMIN', 'MANAGER', 'WAREHOUSE')) navigate('/purchases?tab=purchase');
      else if (hasAnyRole('PRODUCTION')) navigate('/purchases?tab=requisitions');
      return;
    }
    if (notif.referenceType === 'PRODUCTION_ORDER') {
      if (hasAnyRole('QA') && !hasAnyRole('ADMIN', 'MANAGER', 'PRODUCTION')) navigate('/qa');
      else if (hasAnyRole('ADMIN', 'MANAGER', 'PRODUCTION', 'WAREHOUSE')) {
        const historyTypes = ['PRODUCTION_COMPLETION_APPROVED', 'QA_PASSED'];
        navigate(historyTypes.includes(notif.notificationType) ? '/production?tab=history' : '/production?tab=pending');
      }
      return;
    }
    if (notif.referenceType === 'SALES_ORDER') {
      if (hasAnyRole('ADMIN', 'MANAGER', 'SALES')) navigate('/sales');
      else if (hasAnyRole('WAREHOUSE')) navigate('/purchases?tab=dispatch');
      else if (hasAnyRole('PRODUCTION')) navigate('/production?tab=pending');
    }
  };

  /** Renders Approve/Reject quick buttons for Manager/Admin pending notifications. */
  const renderQuickActions = (n) => {
    if (!canApprove || n.actionStatus !== 'PENDING') return null;
    const busy = actingId === n.id;

    switch (n.notificationType) {
      case 'SALES_DELETE_REQUEST':
        return (
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!window.confirm('Approve deletion of this sales order and release any reserved stock?')) return;
                runAction(n.id, () => salesApi.approveDelete(n.referenceId), 'Sales order deletion approved', ['erp:sales-updated']);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <Check className="w-3 h-3" /> Approve Delete
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const remarks = window.prompt('Optional remarks for rejecting deletion request:', '');
                if (remarks !== null) {
                  runAction(n.id, () => salesApi.rejectDelete(n.referenceId, { remarks }), 'Sales order deletion request rejected', ['erp:sales-updated'], 'info');
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <XCircle className="w-3 h-3" /> Reject
            </button>
          </div>
        );

      case 'SALES_EDIT_REQUEST':
        return (
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(n.id, () => salesApi.approveEdit(n.referenceId), 'Sales order editing approved & unlocked', ['erp:sales-updated'])
              }
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <Check className="w-3 h-3" /> Approve Edit
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const remarks = window.prompt('Optional remarks for rejecting edit request:', '');
                if (remarks !== null) {
                  runAction(n.id, () => salesApi.rejectEdit(n.referenceId, { remarks }), 'Sales order edit request rejected', ['erp:sales-updated'], 'info');
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <XCircle className="w-3 h-3" /> Reject
            </button>
          </div>
        );

      case 'SALES_ORDER_APPROVAL_REQUIRED':
        return (
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => openNotificationTarget(n)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <Check className="w-3 h-3" /> Review Stock &amp; Approve
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const reason = promptMandatoryReason('Enter mandatory rejection message for this sales order:', 'Rejection message is mandatory');
                if (reason) {
                  runAction(n.id, () => salesApi.reject(n.referenceId, { reason }), 'Sales order rejected', ['erp:sales-updated'], 'info');
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <XCircle className="w-3 h-3" /> Reject
            </button>
          </div>
        );

      case 'PRODUCTION_COMPLETION_APPROVAL_REQUIRED':
        return (
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  n.id,
                  () => productionApi.approveCompletion(n.referenceId),
                  'Production completion approved — finished goods stored in inventory.',
                  ['erp:production-updated', 'erp:sales-updated']
                )
              }
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <Check className="w-3 h-3" /> Approve &amp; Store
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const reason = promptMandatoryReason('Enter mandatory reason for rejecting completion (returns to rework):', 'Rejection reason is mandatory');
                if (reason) {
                  runAction(n.id, () => productionApi.rejectCompletion(n.referenceId, { reason }), 'Production completion rejected — returned to IN_PROGRESS', ['erp:production-updated'], 'info');
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <XCircle className="w-3 h-3" /> Reject Rework
            </button>
          </div>
        );

      case 'PRODUCTION_APPROVAL_REQUIRED':
        return (
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(n.id, () => productionApi.approve(n.referenceId), 'Production order approved', ['erp:production-updated'])
              }
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <Check className="w-3 h-3" /> Approve Production
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const reason = promptMandatoryReason('Enter mandatory reason for rejecting this production order:', 'Rejection reason is mandatory');
                if (reason) {
                  runAction(n.id, () => productionApi.reject(n.referenceId, { reason }), 'Production order rejected', ['erp:production-updated'], 'info');
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <XCircle className="w-3 h-3" /> Reject
            </button>
          </div>
        );

      case 'PURCHASE_REQUISITION_APPROVAL_REQUIRED':
        return (
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  n.id,
                  () => requisitionsApi.approve(n.referenceId, {}),
                  'Purchase requisition approved — Manager/Admin can now create Purchase Order',
                  ['erp:purchases-updated']
                )
              }
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <Check className="w-3 h-3" /> Approve PR
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const reason = promptMandatoryReason('Enter mandatory reason for rejecting this purchase requisition:', 'Rejection reason is mandatory');
                if (reason) {
                  runAction(n.id, () => requisitionsApi.reject(n.referenceId, { remarks: reason }), 'Purchase requisition rejected', ['erp:purchases-updated'], 'info');
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <XCircle className="w-3 h-3" /> Reject
            </button>
          </div>
        );

      case 'DISPATCH_APPROVAL_REQUIRED':
        return (
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  n.id,
                  () => salesApi.approveDispatch(n.referenceId),
                  'Dispatch approved — Warehouse Dispatch Order authorized',
                  ['erp:sales-updated', 'erp:purchases-updated']
                )
              }
              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
            >
              <Check className="w-3 h-3" /> Authorize Dispatch
            </button>
          </div>
        );

      default:
        return null;
    }
  };

  const getReferenceLinkLabel = (notif) => {
    const qaTypes = ['QA_INSPECTION_REQUIRED', 'QA_INSPECTION_PENDING', 'QA_PASSED', 'QA_FAILED'];
    const dispatchTypes = ['DISPATCH_AUTHORIZED', 'WAREHOUSE_DISPATCH_READY'];
    if (qaTypes.includes(notif.notificationType)) {
      if (notif.notificationType === 'QA_FAILED' && hasAnyRole('PRODUCTION')) return 'Production';
      if (notif.notificationType === 'QA_PASSED' && hasAnyRole('WAREHOUSE')) return 'Inventory';
      return 'QA Inspection';
    }
    if (dispatchTypes.includes(notif.notificationType)) return 'Dispatch Orders';
    if (notif.referenceType === 'PURCHASE_REQUISITION') return 'Purchase Requisitions';
    if (notif.referenceType === 'PURCHASE_ORDER') return 'Purchase Orders';
    if (notif.referenceType === 'PRODUCTION_ORDER') return hasAnyRole('QA') && !hasAnyRole('ADMIN', 'MANAGER', 'PRODUCTION') ? 'QA Inspection' : 'Production';
    if (notif.referenceType === 'SALES_ORDER') {
      if (hasAnyRole('WAREHOUSE') && !hasAnyRole('ADMIN', 'MANAGER', 'SALES')) return 'Dispatch Orders';
      return 'Sales & Delivery';
    }
    return 'Module';
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          fetchNotifications();
        }}
        className="relative p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
        title="Notifications & Approvals"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-slate-200 shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/70">
            <div>
              <div className="text-sm font-semibold text-slate-900">Notifications</div>
              {pendingApprovalCount > 0 && (
                <div className="text-[11px] font-semibold text-amber-600">
                  {pendingApprovalCount} pending approval{pendingApprovalCount > 1 ? 's' : ''}
                </div>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead().catch(() => {})}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {(notifications || []).length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-400">No notifications yet.</div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className={`px-4 py-3 text-xs ${!n.isRead ? 'bg-indigo-50/40' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-slate-900">{n.title}</span>
                    {n.actionStatus === 'PENDING' && (
                      <span className="shrink-0 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold">PENDING</span>
                    )}
                    {n.actionStatus === 'APPROVED' && (
                      <span className="shrink-0 rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 text-[10px] font-bold">APPROVED</span>
                    )}
                    {n.actionStatus === 'REJECTED' && (
                      <span className="shrink-0 rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[10px] font-bold">REJECTED</span>
                    )}
                  </div>

                  <p className="text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                  <div className="text-[10px] text-slate-400 mt-1">{formatDateTime(n.createdAt)}</div>

                  {renderQuickActions(n)}

                  {['PURCHASE_ORDER', 'PURCHASE_REQUISITION', 'PRODUCTION_ORDER', 'SALES_ORDER'].includes(n.referenceType) && (
                    <button
                      type="button"
                      onClick={() => openNotificationTarget(n)}
                      className="mt-2 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700"
                    >
                      Open {getReferenceLinkLabel(n)} →
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
