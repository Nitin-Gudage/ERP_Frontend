import httpClient, { cleanParams, unwrap, withAscDefault } from './httpClient';

export const notificationsApi = {
  list: () => unwrap(httpClient.get('/notifications', { silent: true })),
  markRead: (id) => httpClient.post(`/notifications/${id}/read`, null, { silent: true }),
  markAllRead: () => httpClient.post('/notifications/read-all', null, { silent: true }),
};

export const dashboardApi = {
  summary: () => unwrap(httpClient.get('/dashboard/summary')),
  salesSummary: () => unwrap(httpClient.get('/dashboard/sales-summary')),
};

export const auditApi = {
  logs: (params) => unwrap(httpClient.get('/audit/logs', { params: cleanParams({ sortDir: 'desc', ...params }) })),
  authHistory: (params) =>
    unwrap(httpClient.get('/audit/auth-history', { params: cleanParams({ sortDir: 'desc', ...params }) })),
  approvals: (params) =>
    unwrap(httpClient.get('/audit/approvals', { params: cleanParams({ sortDir: 'desc', ...params }) })),
  entityApprovals: (entityType, entityId) => unwrap(httpClient.get(`/audit/approvals/${entityType}/${entityId}`)),
};

export const reportsApi = {
  currentStock: (params) => unwrap(httpClient.get('/reports/current-stock', { params: withAscDefault(params) })),
  lowStock: (params) => unwrap(httpClient.get('/reports/low-stock', { params: withAscDefault(params) })),
  purchases: (params) => unwrap(httpClient.get('/reports/purchases', { params: withAscDefault(params) })),
  sales: (params) => unwrap(httpClient.get('/reports/sales', { params: withAscDefault(params) })),
  production: (params) => unwrap(httpClient.get('/reports/production', { params: withAscDefault(params) })),
  stockTransactions: (params) => unwrap(httpClient.get('/reports/stock-transactions', { params: withAscDefault(params) })),
  rawMaterialConsumption: (params) =>
    unwrap(httpClient.get('/reports/raw-material-consumption', { params: withAscDefault(params) })),
  warehouseInventory: (params) =>
    unwrap(httpClient.get('/reports/warehouse-inventory', { params: withAscDefault(params) })),
  productStock: (params) => unwrap(httpClient.get('/reports/product-stock', { params: withAscDefault(params) })),
};
