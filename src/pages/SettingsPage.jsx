import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  RotateCcw,
  Save,
  Shield,
  Receipt,
  Bell,
  Download,
  Upload,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import { DEFAULT_SETTINGS, useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const SETTINGS_TABS = [
  { key: 'general', label: 'Company & General', icon: Building2 },
  { key: 'invoicing', label: 'Invoicing & Codes', icon: Receipt },
  { key: 'notifications', label: 'Notifications & Backup', icon: Bell },
];

const DOC_CODES_REF = [
  { label: 'Final Products (SKU)', pattern: 'SKU-001' },
  { label: 'Raw Materials', pattern: 'RM-001' },
  { label: 'Bill of Materials', pattern: 'BOM-001' },
  { label: 'Warehouses', pattern: 'WH-01' },
  { label: 'Customers / Suppliers', pattern: 'C-001 / S-001' },
  { label: 'Employees', pattern: 'E-001' },
  { label: 'Sales Orders', pattern: 'SO-0001' },
  { label: 'Purchase Requisitions', pattern: 'PR-0001' },
  { label: 'Purchase Orders', pattern: 'PO-0001' },
  { label: 'Goods Receipts (GRN)', pattern: 'GRN-0001' },
  { label: 'Production Orders', pattern: 'PROD-0001' },
  { label: 'Dispatch / Delivery', pattern: 'DEL-0001' },
  { label: 'Tax Invoices', pattern: 'INV-0001' },
];

function ToggleRow({ title, description, checked, onChange, disabled = false, badge = null }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 border-b border-slate-100 last:border-b-0">
      <div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-900">{title}</span>
          {badge}
        </div>
        {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${
          checked ? 'bg-indigo-600' : 'bg-slate-200'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        role="switch"
        aria-checked={checked}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const { settings, updateSettings, resetSettings } = useSettings();
  const { hasAnyRole } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef(null);

  // Strict RBAC: ONLY ADMIN can modify Company Identity & Contact details
  const isAdmin = hasAnyRole('ADMIN');

  const [activeTab, setActiveTab] = useState('general');
  const [form, setForm] = useState({ ...settings });

  useEffect(() => {
    setForm({ ...settings });
  }, [settings]);

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const handleSave = (e) => {
    e?.preventDefault?.();

    const payload = {
      ...form,
      defaultTaxRate: Number(form.defaultTaxRate) || 18,
      notificationPollSeconds: Number(form.notificationPollSeconds) || 15,
    };

    if (isAdmin) {
      if (!form.companyName?.trim()) {
        toast.error('Company name cannot be empty');
        return;
      }
      payload.companyName = form.companyName.trim();
      payload.companyTagline = form.companyTagline?.trim() || 'Electronics Manufacturing';
      payload.fixedBrand = form.fixedBrand?.trim() || form.companyName.trim();
      payload.companyGstin = (form.companyGstin || '').trim().toUpperCase();
      payload.companyPhone = (form.companyPhone || '').trim();
      payload.companyEmail = (form.companyEmail || '').trim();
      payload.companyWebsite = (form.companyWebsite || '').trim();
      payload.companyAddress = (form.companyAddress || '').trim();
    } else {
      // Preserve existing company identity fields untouched for Manager
      payload.companyName = settings.companyName;
      payload.companyTagline = settings.companyTagline;
      payload.fixedBrand = settings.fixedBrand;
      payload.companyGstin = settings.companyGstin;
      payload.companyPhone = settings.companyPhone;
      payload.companyEmail = settings.companyEmail;
      payload.companyWebsite = settings.companyWebsite;
      payload.companyAddress = settings.companyAddress;
    }

    updateSettings(payload);
    toast.success('ERP workspace settings saved');
  };

  const handleReset = () => {
    if (!isAdmin) {
      toast.error('Only Administrators can restore all settings to defaults');
      return;
    }
    if (!window.confirm('Restore all application settings to default values?')) return;
    resetSettings();
    setForm({ ...DEFAULT_SETTINGS });
    toast.info('All settings restored to defaults');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(settings.companyName || 'erp').toLowerCase().replace(/\s+/g, '-')}-settings.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Settings exported as JSON');
  };

  const handleImportJson = (e) => {
    if (!isAdmin) {
      toast.error('Only Administrators can import configuration files');
      e.target.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        const merged = { ...DEFAULT_SETTINGS, ...parsed };
        updateSettings(merged);
        setForm(merged);
        toast.success('Settings imported and applied');
      } catch {
        toast.error('Invalid JSON settings file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const companyInputClass = `w-full rounded-xl border px-3 py-2 text-sm ${
    isAdmin
      ? 'border-slate-300 bg-white text-slate-900'
      : 'border-slate-200 bg-slate-50 text-slate-500 cursor-not-allowed'
  }`;

  const canSaveCurrentTab = isAdmin || activeTab !== 'general';

  return (
    <div>
      {/* Tabs + Save / Reset actions inline */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 mb-5 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {SETTINGS_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore Defaults
            </button>
          )}
          {canSaveCurrentTab && (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs"
            >
              <Save className="w-4 h-4" /> Save Settings
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="max-w-5xl space-y-5">
        {/* TAB 1: Company & General */}
        {activeTab === 'general' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Company Identity &amp; Contact</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Displayed in the ERP sidebar, browser tab title, tax invoices, and newly created finished goods.
                    </p>
                  </div>
                </div>
                {!isAdmin && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-800">
                    <Lock className="w-3.5 h-3.5" /> Admin Only — Read-Only View
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name *</label>
                  <input
                    required
                    disabled={!isAdmin}
                    value={form.companyName || ''}
                    onChange={(e) => setField('companyName', e.target.value)}
                    className={companyInputClass}
                    placeholder="VoltCraft"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tagline / Industry Subtitle</label>
                  <input
                    disabled={!isAdmin}
                    value={form.companyTagline || ''}
                    onChange={(e) => setField('companyTagline', e.target.value)}
                    className={companyInputClass}
                    placeholder="Electronics Manufacturing"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Fixed Product Brand (Locked on Create)</label>
                  <input
                    required
                    disabled={!isAdmin}
                    value={form.fixedBrand || ''}
                    onChange={(e) => setField('fixedBrand', e.target.value)}
                    className={companyInputClass}
                    placeholder="VoltCraft"
                  />
                  <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                    <Shield className="w-3 h-3 text-indigo-500" /> Automatically applied as brand on new final products
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Company GSTIN</label>
                  <input
                    disabled={!isAdmin}
                    value={form.companyGstin || ''}
                    onChange={(e) => setField('companyGstin', e.target.value)}
                    className={`${companyInputClass} font-mono`}
                    placeholder="27AABCV1234F1Z5"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Support Phone</label>
                  <input
                    disabled={!isAdmin}
                    value={form.companyPhone || ''}
                    onChange={(e) => setField('companyPhone', e.target.value)}
                    className={companyInputClass}
                    placeholder="+91-20-66401100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Support Email</label>
                  <input
                    type="email"
                    disabled={!isAdmin}
                    value={form.companyEmail || ''}
                    onChange={(e) => setField('companyEmail', e.target.value)}
                    className={companyInputClass}
                    placeholder="support@voltcraft.in"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Company Website</label>
                  <input
                    disabled={!isAdmin}
                    value={form.companyWebsite || ''}
                    onChange={(e) => setField('companyWebsite', e.target.value)}
                    className={companyInputClass}
                    placeholder="https://voltcraft.in"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Plant / HQ Address</label>
                  <input
                    disabled={!isAdmin}
                    value={form.companyAddress || ''}
                    onChange={(e) => setField('companyAddress', e.target.value)}
                    className={companyInputClass}
                    placeholder="Chakan MIDC Phase II, Pune, Maharashtra"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Invoicing, Tax & Document Codes */}
        {activeTab === 'invoicing' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Tax &amp; Invoice Configuration</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Default GST rate, payment terms, and footer notes applied to sales orders and auto-generated invoices.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Default GST / Tax Rate (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={form.defaultTaxRate ?? 18}
                    onChange={(e) => setField('defaultTaxRate', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Default Payment Terms</label>
                  <select
                    value={form.paymentTerms || 'Net 30'}
                    onChange={(e) => setField('paymentTerms', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Immediate">Immediate / Advance</option>
                    <option value="Net 15">Net 15 Days</option>
                    <option value="Net 30">Net 30 Days</option>
                    <option value="Net 45">Net 45 Days</option>
                    <option value="Net 60">Net 60 Days</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Footer Terms &amp; Declaration</label>
                  <textarea
                    rows={2}
                    value={form.invoiceFooterNote || ''}
                    onChange={(e) => setField('invoiceFooterNote', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <ToggleRow
                title="Auto-Generate Tax Invoice on Successful Dispatch"
                description="Immediately creates a sequential INV-0001 tax invoice linked to the sales order and delivery record."
                checked={Boolean(form.autoGenerateInvoiceOnDispatch)}
                onChange={(v) => setField('autoGenerateInvoiceOnDispatch', v)}
              />
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Active ERP Numbering Series</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sequential codes managed atomically via MySQL <code className="font-mono">document_sequences</code>.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 text-emerald-700 px-2.5 py-1 text-xs font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Active
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {DOC_CODES_REF.map((item) => (
                  <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <div className="text-[11px] text-slate-500">{item.label}</div>
                    <div className="font-mono text-sm font-bold text-indigo-700 mt-0.5">{item.pattern}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Notifications & Backup */}
        {activeTab === 'notifications' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Notification &amp; Alert Preferences</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Control polling frequency and which workflow notifications highlight in your workspace.
                  </p>
                </div>
              </div>

              <div className="max-w-xs">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Notification Refresh Interval</label>
                <select
                  value={form.notificationPollSeconds ?? 15}
                  onChange={(e) => setField('notificationPollSeconds', Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value={10}>Every 10 seconds</option>
                  <option value={15}>Every 15 seconds (Recommended)</option>
                  <option value={30}>Every 30 seconds</option>
                  <option value={60}>Every 60 seconds</option>
                </select>
              </div>

              <div>
                <ToggleRow
                  title="Sales Order Approval Alerts"
                  description="Notify Managers & Admins when new sales orders are submitted for approval."
                  checked={Boolean(form.notifySalesApprovals)}
                  onChange={(v) => setField('notifySalesApprovals', v)}
                />
                <ToggleRow
                  title="Production & QA Inspection Alerts"
                  description="Notify teams when manufacturing batches move through QA inspection and stock updates."
                  checked={Boolean(form.notifyProductionCompletions)}
                  onChange={(v) => setField('notifyProductionCompletions', v)}
                />
                <ToggleRow
                  title="Low Stock & Reorder Alerts"
                  description="Highlight products and raw materials falling below minimum stock thresholds."
                  checked={Boolean(form.notifyLowStock)}
                  onChange={(v) => setField('notifyLowStock', v)}
                />
                <ToggleRow
                  title="Purchase Order & GRN Alerts"
                  description="Show notifications when Purchase Requisitions, POs, or Quality-Inspected GRNs are updated."
                  checked={Boolean(form.notifyPurchaseGrn)}
                  onChange={(v) => setField('notifyPurchaseGrn', v)}
                />
                <ToggleRow
                  title="On-Screen Toast Confirmation Popups"
                  description="Display confirmation toast banners after creating, updating, or approving orders."
                  checked={Boolean(form.showToastAlerts)}
                  onChange={(v) => setField('showToastAlerts', v)}
                />
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Backup &amp; Portability</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Export your workspace preferences as JSON{isAdmin ? ' or import a saved configuration onto another terminal' : ''}.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  <Download className="w-4 h-4 text-indigo-600" />
                  Export Settings JSON
                </button>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700"
                    >
                      <Upload className="w-4 h-4 text-indigo-600" />
                      Import Settings JSON
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json"
                      onChange={handleImportJson}
                      className="hidden"
                    />
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
