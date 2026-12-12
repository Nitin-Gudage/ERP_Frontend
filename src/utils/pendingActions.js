import {
  dispatchesApi,
  productionApi,
  purchasesApi,
  requisitionsApi,
  salesApi,
} from '../api/erpApi';

/**
 * Fetches live role-scoped pending action counts grouped by sidebar route.
 *
 * Returns an object like:
 *   { '/sales': 2, '/purchases': 1, '/production': 0, '/qa': 0 }
 *
 * Because httpClient caches GET responses and deduplicates in-flight requests,
 * calling this in Layout adds virtually zero extra network overhead.
 */
export async function fetchPendingCountsByRoute({ isSalesOnly, hasAnyRole }) {
  const counts = {
    '/sales': 0,
    '/production': 0,
    '/qa': 0,
    '/purchases': 0,
  };

  const isApprover = !isSalesOnly && hasAnyRole('ADMIN', 'MANAGER');
  const isProductionRole = !isSalesOnly && hasAnyRole('PRODUCTION');
  const isQaRole = !isSalesOnly && hasAnyRole('QA');
  const isWarehouseRole = !isSalesOnly && hasAnyRole('WAREHOUSE');

  const safeList = (promise) => promise.catch(() => ({ content: [] }));

  // Sales-only users only need their own sales orders
  if (isSalesOnly) {
    const mySoRes = await safeList(salesApi.list({ page: 0, size: 100 }));
    for (const so of mySoRes?.content || []) {
      const closed = ['COMPLETED', 'DELIVERED', 'DELETED', 'CANCELLED'].includes(so.status);
      if (so.status === 'DRAFT' || (so.editRequestStatus === 'APPROVED' && !closed)) {
        counts['/sales'] += 1;
      }
    }
    return counts;
  }

  // Fetch only the operational lists relevant to the current user's roles
  const [soRes, prRes, poRes, prodRes, dispRes] = await Promise.all([
    isApprover ? safeList(salesApi.list({ page: 0, size: 100 })) : Promise.resolve({ content: [] }),
    isApprover ? safeList(requisitionsApi.list({ page: 0, size: 100 })) : Promise.resolve({ content: [] }),
    isApprover || isWarehouseRole ? safeList(purchasesApi.list({ page: 0, size: 100 })) : Promise.resolve({ content: [] }),
    isProductionRole || isQaRole ? safeList(productionApi.list({ page: 0, size: 100 })) : Promise.resolve({ content: [] }),
    isWarehouseRole ? safeList(dispatchesApi.list({ page: 0, size: 100 })) : Promise.resolve({ content: [] }),
  ]);

  if (isApprover) {
    for (const so of soRes?.content || []) {
      const closed = ['COMPLETED', 'DELIVERED', 'DELETED', 'CANCELLED'].includes(so.status);
      if (so.status === 'PENDING_APPROVAL' || so.status === 'PENDING_REVIEW') counts['/sales'] += 1;
      if ((so.status === 'READY_FOR_DISPATCH_APPROVAL' || so.status === 'PRODUCTION_COMPLETED') && !so.dispatchApproved) {
        counts['/sales'] += 1;
      }
      if (so.editRequestStatus === 'PENDING' && !closed) counts['/sales'] += 1;
      if (so.deleteRequestStatus === 'PENDING' && !closed) counts['/sales'] += 1;
    }

    for (const pr of prRes?.content || []) {
      if (['PENDING_APPROVAL', 'MODIFICATION_REQUESTED', 'APPROVED', 'PARTIALLY_ORDERED'].includes(pr.status)) {
        counts['/purchases'] += 1;
      }
    }

    for (const po of poRes?.content || []) {
      if (po.status === 'DRAFT' || po.status === 'PENDING') {
        counts['/purchases'] += 1;
      }
    }
  }

  if (isProductionRole) {
    for (const p of prodRes?.content || []) {
      const needsMaterialAction =
        ['APPROVED', 'MATERIAL_CHECK_PENDING', 'MATERIAL_SHORTAGE', 'WAITING_PURCHASE'].includes(p.status) &&
        !p.materialsIssued;
      if (needsMaterialAction || p.status === 'MATERIALS_RESERVED' || p.status === 'IN_PROGRESS') {
        counts['/production'] += 1;
      }
    }
  }

  if (isQaRole) {
    for (const p of prodRes?.content || []) {
      if (p.status === 'QUALITY_INSPECTION') {
        counts['/qa'] += 1;
      }
    }
  }

  if (isWarehouseRole) {
    for (const po of poRes?.content || []) {
      if (po.status === 'APPROVED' || po.status === 'PARTIALLY_RECEIVED') {
        counts['/purchases'] += 1;
      }
    }
    for (const d of dispRes?.content || []) {
      const closed = ['COMPLETED', 'DELIVERED', 'CANCELLED'].includes(d.salesOrderStatus);
      if (!closed && (d.status === 'AUTHORIZED' || d.status === 'READY_TO_DISPATCH')) {
        counts['/purchases'] += 1;
      }
    }
  }

  return counts;
}
