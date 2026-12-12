import { createSlice } from '@reduxjs/toolkit';

export const SETTINGS_KEY = 'erp_app_settings';

export const DEFAULT_SETTINGS = {
  // Appearance & Display
  theme: 'light',
  tableDensity: 'comfortable',
  fontSize: 'default',
  defaultPageSize: 15,

  // Company & Brand
  companyName: 'VoltCraft',
  companyTagline: 'Electronics Manufacturing',
  fixedBrand: 'VoltCraft',
  companyGstin: '27AABCV1234F1Z5',
  companyPhone: '+91-20-66401100',
  companyEmail: 'support@voltcraft.in',
  companyWebsite: 'https://voltcraft.in',
  companyAddress: 'Chakan MIDC Phase II, Pune, Maharashtra',
  currency: 'INR',
  dateFormat: 'DD MMM YYYY',
  fiscalYearStart: 'April',

  // Inventory, MRP & Workflow
  defaultWarehouseCode: 'WH-01',
  lowStockBufferPercent: 20,
  autoCreateProductionOnShortage: true,
  autoCreatePoOnRawShortage: true,
  requireSalesApproval: true,
  requireProductionApproval: true,

  // Invoicing & Tax
  defaultTaxRate: 18,
  paymentTerms: 'Net 30',
  autoGenerateInvoiceOnDispatch: true,
  invoiceFooterNote: 'Thank you for your business. Subject to Pune jurisdiction. Goods once sold will not be taken back.',

  // Notifications
  notificationPollSeconds: 15,
  notifySalesApprovals: true,
  notifyProductionCompletions: true,
  notifyLowStock: true,
  notifyPurchaseGrn: true,
  showToastAlerts: true,
};

export function applySettingsToDom(settings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (settings.theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  if (settings.tableDensity === 'compact') {
    root.classList.add('density-compact');
  } else {
    root.classList.remove('density-compact');
  }

  root.style.fontSize =
    settings.fontSize === 'small'
      ? '14.5px'
      : settings.fontSize === 'large'
      ? '17px'
      : '16px';

  document.title = `${settings.companyName} ERP — ${settings.companyTagline}`;
}

const loadInitialSettings = () => {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    const merged = saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : { ...DEFAULT_SETTINGS };
    applySettingsToDom(merged);
    return merged;
  } catch {
    applySettingsToDom(DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS };
  }
};

const settingsSlice = createSlice({
  name: 'settings',
  initialState: loadInitialSettings,
  reducers: {
    updateSettings(state, action) {
      Object.assign(state, action.payload);
    },
    toggleTheme(state) {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
    },
    resetSettings() {
      return { ...DEFAULT_SETTINGS };
    },
  },
});

export const { updateSettings, toggleTheme, resetSettings } = settingsSlice.actions;
export const selectSettings = (state) => state.settings;

export default settingsSlice.reducer;
