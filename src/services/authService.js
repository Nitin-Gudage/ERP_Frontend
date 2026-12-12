import httpClient, { unwrap, withAscDefault } from './httpClient';

export const authApi = {
  login: (payload) => unwrap(httpClient.post('/auth/login', payload)),
  register: (payload) => unwrap(httpClient.post('/auth/register', payload)),
  logout: () => httpClient.post('/auth/logout'),
  me: () => unwrap(httpClient.get('/auth/me')),
  changePassword: (payload) => httpClient.post('/auth/change-password', payload),
  forgotPassword: (payload) => unwrap(httpClient.post('/auth/forgot-password', payload)),
  resetPassword: (payload) => httpClient.post('/auth/reset-password', payload),
};

export const usersApi = {
  list: (params) => unwrap(httpClient.get('/users', { params: withAscDefault(params) })),
  nextCode: () => unwrap(httpClient.get('/users/next-code')),
  getById: (id) => unwrap(httpClient.get(`/users/${id}`)),
  update: (id, payload) => unwrap(httpClient.put(`/users/${id}`, payload)),
  deactivate: (id, leavingDate) =>
    unwrap(httpClient.delete(`/users/${id}`, { params: leavingDate ? { leavingDate } : undefined })),
  listRoles: () => unwrap(httpClient.get('/roles')),
};
