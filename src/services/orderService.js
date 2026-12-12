import httpClient, { unwrap, withAscDefault } from './httpClient';

export const requisitionsApi = {
  list: (params) => unwrap(httpClient.get('/requisitions', { params: withAscDefault(params) })),
  getById: (id) => unwrap(httpClient.get(`/requisitions/${id}`)),
  createForProduction: (productionOrderId, payload) =>
    unwrap(httpClient.post(`/requisitions/production/${productionOrderId}`, payload || {})),
  approve: (id, payload) => unwrap(httpClient.post(`/requisitions/${id}/approve`, payload || {})),
  reject: (id, payload) => unwrap(httpClient.post(`/requisitions/${id}/reject`, payload)),
  requestModification: (id, payload) => unwrap(httpClient.post(`/requisitions/${id}/request-modification`, payload)),
  convertToPo: (id, payload) => unwrap(httpClient.post(`/requisitions/${id}/convert-to-po`, payload)),
};

export const dispatchesApi = {
  list: (params) => unwrap(httpClient.get('/dispatches', { params: withAscDefault(params) })),
  getById: (id) => unwrap(httpClient.get(`/dispatches/${id}`)),
  pack: (id, payload) => unwrap(httpClient.post(`/dispatches/${id}/pack`, payload)),
  confirm: (id, payload) => unwrap(httpClient.post(`/dispatches/${id}/confirm`, payload || {})),
};

export const purchasesApi = {
  list: (params) => unwrap(httpClient.get('/purchases', { params: withAscDefault(params) })),
  getById: (id) => unwrap(httpClient.get(`/purchases/${id}`)),
  create: (payload) => unwrap(httpClient.post('/purchases', payload)),
  update: (id, payload) => unwrap(httpClient.put(`/purchases/${id}`, payload)),
  submit: (id) => unwrap(httpClient.post(`/purchases/${id}/submit`)),
  approve: (id) => unwrap(httpClient.post(`/purchases/${id}/approve`)),
  receive: (id, payload) => unwrap(httpClient.post(`/purchases/${id}/receive`, payload)),
  cancel: (id) => unwrap(httpClient.post(`/purchases/${id}/cancel`)),
  receipts: (id) => unwrap(httpClient.get(`/purchases/${id}/receipts`)),
};

export const salesApi = {
  list: (params) => unwrap(httpClient.get('/sales', { params: withAscDefault(params) })),
  getById: (id) => unwrap(httpClient.get(`/sales/${id}`)),
  create: (payload) => unwrap(httpClient.post('/sales', payload)),
  update: (id, payload) => unwrap(httpClient.put(`/sales/${id}`, payload)),
  confirm: (id) => unwrap(httpClient.post(`/sales/${id}/confirm`)),
  review: (id) => unwrap(httpClient.get(`/sales/${id}/review`)),
  approve: (id) => unwrap(httpClient.post(`/sales/${id}/approve`)),
  approveForDispatch: (id) => unwrap(httpClient.post(`/sales/${id}/approve-for-dispatch`)),
  approveForProduction: (id) => unwrap(httpClient.post(`/sales/${id}/approve-for-production`)),
  requestModification: (id, payload) => unwrap(httpClient.post(`/sales/${id}/request-modification`, payload)),
  reject: (id, payload) => unwrap(httpClient.post(`/sales/${id}/reject`, payload)),
  dispatchReview: (id) => unwrap(httpClient.get(`/sales/${id}/dispatch-review`)),
  approveDispatch: (id) => unwrap(httpClient.post(`/sales/${id}/approve-dispatch`)),
  rejectDispatch: (id, payload) => unwrap(httpClient.post(`/sales/${id}/reject-dispatch`, payload)),
  deliver: (id, payload) => unwrap(httpClient.post(`/sales/${id}/deliver`, payload)),
  cancel: (id) => unwrap(httpClient.post(`/sales/${id}/cancel`)),
  requestEdit: (id, payload) => unwrap(httpClient.post(`/sales/${id}/request-edit`, payload)),
  approveEdit: (id) => unwrap(httpClient.post(`/sales/${id}/approve-edit`)),
  rejectEdit: (id, payload) => unwrap(httpClient.post(`/sales/${id}/reject-edit`, payload || {})),
  requestDelete: (id, payload) => unwrap(httpClient.post(`/sales/${id}/request-delete`, payload)),
  approveDelete: (id) => httpClient.post(`/sales/${id}/approve-delete`),
  rejectDelete: (id, payload) => unwrap(httpClient.post(`/sales/${id}/reject-delete`, payload || {})),
  deleteOrder: (id) => httpClient.delete(`/sales/${id}`),
  deliveries: (id) => unwrap(httpClient.get(`/sales/${id}/deliveries`)),
};

export const productionApi = {
  list: (params) => unwrap(httpClient.get('/production', { params: withAscDefault(params) })),
  getById: (id) => unwrap(httpClient.get(`/production/${id}`)),
  create: (payload) => unwrap(httpClient.post('/production', payload)),
  plan: (id) => unwrap(httpClient.post(`/production/${id}/plan`)),
  approve: (id) => unwrap(httpClient.post(`/production/${id}/approve`)),
  reject: (id, payload) => unwrap(httpClient.post(`/production/${id}/reject`, payload)),
  materialCheck: (id) => unwrap(httpClient.get(`/production/${id}/material-check`)),
  reserveMaterials: (id) => unwrap(httpClient.post(`/production/${id}/reserve-materials`)),
  orderShortMaterials: (id) => unwrap(httpClient.post(`/production/${id}/order-short-materials`)),
  issueMaterials: (id) => unwrap(httpClient.post(`/production/${id}/issue-materials`)),
  start: (id) => unwrap(httpClient.post(`/production/${id}/start`)),
  recordConsumption: (id, payload) => unwrap(httpClient.post(`/production/${id}/consumption`, payload)),
  complete: (id, payload) => unwrap(httpClient.post(`/production/${id}/complete`, payload)),
  qaApprove: (id, payload) => unwrap(httpClient.post(`/production/${id}/qa-approve`, payload || {})),
  qaReject: (id, payload) => unwrap(httpClient.post(`/production/${id}/qa-reject`, payload)),
  approveCompletion: (id) => unwrap(httpClient.post(`/production/${id}/approve-completion`)),
  rejectCompletion: (id, payload) => unwrap(httpClient.post(`/production/${id}/reject-completion`, payload)),
  cancel: (id) => unwrap(httpClient.post(`/production/${id}/cancel`)),
};

export const invoicesApi = {
  list: (params) => unwrap(httpClient.get('/invoices', { params: withAscDefault(params) })),
  getById: (id) => unwrap(httpClient.get(`/invoices/${id}`)),
  bySalesOrder: (salesOrderId) => unwrap(httpClient.get(`/invoices/sales-order/${salesOrderId}`)),
  updatePaymentStatus: (id, paymentStatus) =>
    unwrap(httpClient.patch(`/invoices/${id}/payment-status`, { paymentStatus })),
};
