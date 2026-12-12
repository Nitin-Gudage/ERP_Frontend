import httpClient, { unwrap, withAscDefault } from './httpClient';

export const inventoryApi = {
  list: (params) => unwrap(httpClient.get('/inventory', { params: withAscDefault(params) })),
  byProduct: (productId) => unwrap(httpClient.get(`/inventory/product/${productId}`)),
  lowStock: (params) => unwrap(httpClient.get('/inventory/low-stock', { params: withAscDefault(params) })),
  adjust: (payload) => unwrap(httpClient.post('/inventory/adjustments', payload)),
  transfer: (payload) => unwrap(httpClient.post('/inventory/transfers', payload)),
  transactions: (params) => unwrap(httpClient.get('/inventory/transactions', { params: withAscDefault(params) })),
};

export const bomsApi = {
  list: (params) => unwrap(httpClient.get('/boms', { params: withAscDefault(params) })),
  getById: (id) => unwrap(httpClient.get(`/boms/${id}`)),
  activeByProduct: (productId) => unwrap(httpClient.get(`/boms/product/${productId}/active`)),
  create: (payload) => unwrap(httpClient.post('/boms', payload)),
  update: (id, payload) => unwrap(httpClient.put(`/boms/${id}`, payload)),
  activate: (id) => unwrap(httpClient.post(`/boms/${id}/activate`)),
  deactivate: (id) => unwrap(httpClient.post(`/boms/${id}/deactivate`)),
  calculate: (id, quantity) =>
    unwrap(httpClient.get(`/boms/${id}/calculate-requirements`, { params: { quantity } })),
};
