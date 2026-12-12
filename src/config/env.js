export const ENV = {
  API_BASE_URL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1',
  API_TIMEOUT_MS: Number(import.meta.env.VITE_API_TIMEOUT_MS) || 20000,
  APP_NAME: import.meta.env.VITE_APP_NAME || 'VoltCraft ERP',
  IS_DEV: Boolean(import.meta.env.DEV),
  IS_PROD: Boolean(import.meta.env.PROD),
};
