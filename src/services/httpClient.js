import axios from 'axios';
import { ENV } from '../config/env';

export const TOKEN_KEY = 'erp_access_token';
export const USER_KEY = 'erp_user';

let injectedStore = null;

/**
 * Inject Redux store once at bootstrap (main.jsx) to avoid circular imports
 * while allowing Axios interceptors to read tokens and dispatch global actions.
 */
export function attachStore(store) {
  injectedStore = store;
}

// =============================================================================
// Smart Delta-Invalidated GET Cache + In-Flight Request Deduplication
//   - Master data lookups stay warm (60s TTL) across page switches
//   - Operational lists stay warm (15s TTL) and ONLY changed domains invalidate
//     automatically whenever a POST/PUT/PATCH/DELETE succeeds
// =============================================================================
const responseCache = new Map(); // cacheKey -> { data, expiresAt, resource }
const inFlightRequests = new Map(); // cacheKey -> Promise

const MASTER_RESOURCES = new Set([
  'products',
  'categories',
  'units',
  'warehouses',
  'customers',
  'suppliers',
  'employees',
  'boms',
  'roles',
]);

// Dependency graph: mutating key resource ONLY invalidates affected resources
const INVALIDATION_GRAPH = {
  sales: ['sales', 'dispatches', 'inventory', 'invoices', 'dashboard', 'reports', 'audit', 'notifications'],
  dispatches: ['dispatches', 'sales', 'inventory', 'invoices', 'dashboard', 'reports', 'audit', 'notifications'],
  production: ['production', 'requisitions', 'sales', 'inventory', 'dashboard', 'reports', 'audit', 'notifications'],
  requisitions: ['requisitions', 'purchases', 'production', 'dashboard', 'audit', 'notifications'],
  purchases: ['purchases', 'requisitions', 'production', 'inventory', 'dashboard', 'reports', 'audit', 'notifications'],
  inventory: ['inventory', 'dashboard', 'reports'],
  invoices: ['invoices', 'sales', 'dashboard', 'audit'],
  products: ['products', 'inventory', 'dashboard', 'reports'],
  categories: ['categories', 'products'],
  units: ['units', 'products'],
  warehouses: ['warehouses', 'inventory', 'dashboard'],
  customers: ['customers', 'dashboard'],
  suppliers: ['suppliers', 'dashboard'],
  employees: ['employees', 'dashboard'],
  boms: ['boms', 'products'],
  users: ['users', 'employees', 'dashboard', 'audit'],
  auth: ['users', 'employees', 'dashboard', 'audit'],
  notifications: ['notifications'],
};

function extractResource(url = '') {
  const clean = String(url).replace(/^\/+/, '').split('?')[0];
  return clean.split('/')[0] || '';
}

function buildCacheKey(url = '', params = {}) {
  const sortedEntries = Object.entries(params || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  return `${url}?${JSON.stringify(sortedEntries)}`;
}

export function clearApiCache() {
  responseCache.clear();
  inFlightRequests.clear();
}

export function invalidateResources(resources = []) {
  if (!resources || resources.length === 0) return;
  const set = new Set(resources);
  for (const [key, entry] of responseCache.entries()) {
    if (set.has(entry.resource)) {
      responseCache.delete(key);
    }
  }
}

export function invalidateForMutation(url = '') {
  const res = extractResource(url);
  if (!res) return;
  const targets = INVALIDATION_GRAPH[res] || [res, 'dashboard'];
  invalidateResources(targets);
  if (res !== 'notifications' && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('erp:data-mutated'));
  }
}

export const httpClient = axios.create({
  baseURL: ENV.API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  timeout: ENV.API_TIMEOUT_MS,
});

// Wrap httpClient.get with smart caching + in-flight deduplication
const rawGet = httpClient.get.bind(httpClient);
httpClient.get = function cachedGet(url, config = {}) {
  const resource = extractResource(url);
  const skipCache =
    config.noCache === true ||
    config.forceRefresh === true ||
    resource === 'notifications' ||
    resource === 'auth';

  if (skipCache) {
    return rawGet(url, config);
  }

  const key = buildCacheKey(url, config.params);
  const now = Date.now();
  const cached = responseCache.get(key);
  if (cached && cached.expiresAt > now) {
    return Promise.resolve(cached.response);
  }

  const pending = inFlightRequests.get(key);
  if (pending) {
    return pending;
  }

  const ttlMs = config.cacheTtlMs ?? (MASTER_RESOURCES.has(resource) ? 60000 : 15000);
  const reqPromise = rawGet(url, config)
    .then((res) => {
      responseCache.set(key, { response: res, expiresAt: Date.now() + ttlMs, resource });
      return res;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, reqPromise);
  return reqPromise;
};

httpClient.interceptors.request.use(
  (config) => {
    const stateToken = injectedStore?.getState?.()?.auth?.token;
    const token = stateToken || localStorage.getItem(TOKEN_KEY);

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    if (!config.silent && injectedStore) {
      injectedStore.dispatch({ type: 'ui/requestStarted' });
    }
    return config;
  },
  (error) => Promise.reject(error)
);

httpClient.interceptors.response.use(
  (response) => {
    if (!response.config?.silent && injectedStore) {
      injectedStore.dispatch({ type: 'ui/requestFinished' });
    }

    const method = String(response.config?.method || 'get').toLowerCase();
    const url = response.config?.url || '';
    if (method !== 'get') {
      if (url.includes('/auth/login') || url.includes('/auth/logout')) {
        clearApiCache();
      } else {
        invalidateForMutation(url);
      }
    }

    return response;
  },
  (error) => {
    if (!error.config?.silent && injectedStore) {
      injectedStore.dispatch({ type: 'ui/requestFinished' });
    }

    const status = error.response?.status;
    const url = error.config?.url || '';

    if (status === 401 && !url.includes('/auth/login')) {
      clearApiCache();
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      if (injectedStore) {
        injectedStore.dispatch({ type: 'auth/clearSession' });
      }
      window.dispatchEvent(new Event('erp:unauthorized'));
    }

    return Promise.reject(error);
  }
);

export const unwrap = (promise) => promise.then((res) => res.data?.data);

export const cleanParams = (params = {}) => {
  const out = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      out[key] = val;
    }
  });
  return out;
};

export const withAscDefault = (params = {}) => cleanParams({ sortDir: 'asc', ...params });

export const createCrudService = (resource) => ({
  list: (params) => unwrap(httpClient.get(`/${resource}`, { params: withAscDefault(params) })),
  getById: (id) => unwrap(httpClient.get(`/${resource}/${id}`)),
  create: (payload) => unwrap(httpClient.post(`/${resource}`, payload)),
  update: (id, payload) => unwrap(httpClient.put(`/${resource}/${id}`, payload)),
  deactivate: (id) => httpClient.delete(`/${resource}/${id}`),
});

export default httpClient;
