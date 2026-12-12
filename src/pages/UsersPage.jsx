import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Search, Pencil, Ban, Eye, EyeOff, Lock } from 'lucide-react';
import { authApi, usersApi } from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatDate, formatDateTime, todayIso } from '../utils/formatters';
import { useDebouncedValue, patchPageRow } from '../utils/statePatch';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';

/** Single role -> official Department mapping (strictly 1 role per employee/user). */
const ROLE_DEPARTMENTS = [
  { role: 'ADMIN', department: 'System Administrator' },
  { role: 'MANAGER', department: 'Management' },
  { role: 'SALES', department: 'Sales' },
  { role: 'PRODUCTION', department: 'Production' },
  { role: 'QA', department: 'Quality Assurance' },
  { role: 'WAREHOUSE', department: 'Warehouse' },
];

/** Role-specific designation dropdown options. */
const ROLE_DESIGNATIONS = {
  ADMIN: ['System Administrator', 'IT Administrator', 'ERP Administrator'],
  MANAGER: ['Operations Manager', 'Plant Manager', 'General Manager', 'Department Manager'],
  SALES: [
    'Sales Executive',
    'Senior Sales Executive',
    'Sales Manager',
    'Account Manager',
    'Business Development Executive',
  ],
  PRODUCTION: [
    'Production Supervisor',
    'Production Engineer',
    'Production Manager',
    'Assembly Line Lead',
    'Manufacturing Technician',
  ],
  QA: ['QA Inspector', 'Quality Control Engineer', 'QA Lead', 'Quality Assurance Manager'],
  WAREHOUSE: [
    'Warehouse Executive',
    'Inventory Controller',
    'Store Keeper',
    'Warehouse Manager',
    'Dispatch Coordinator',
  ],
};

const GENDER_OPTIONS = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
];

function getDepartmentForRole(role) {
  return ROLE_DEPARTMENTS.find((r) => r.role === role)?.department || 'General';
}

function getDesignationsForRole(role) {
  return ROLE_DESIGNATIONS[role] || ['Executive'];
}

function formatGender(value) {
  if (!value) return '—';
  const match = GENDER_OPTIONS.find((g) => g.value === String(value).toUpperCase());
  return match ? match.label : value;
}

/** Auto-builds immutable username: firstname+lastname+empCodeDigits (e.g., nitingudage001) */
function buildAutoUsername(firstName = '', lastName = '', empCode = '') {
  const namePart = `${firstName}${lastName}`.toLowerCase().replace(/[^a-z0-9]/g, '');
  const digits = String(empCode || '').replace(/[^0-9]/g, '');
  return namePart ? `${namePart}${digits}` : '';
}

/** Auto-builds immutable company email: username@companyname.in (e.g., nitingudage001@voltcraft.in) */
function buildAutoEmail(username = '', companyName = 'voltcraft') {
  const local = String(username || '').toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const domain = String(companyName || 'voltcraft').toLowerCase().replace(/[^a-z0-9]/g, '') || 'voltcraft';
  return local ? `${local}@${domain}.in` : '';
}

function splitFullName(fullName = '') {
  const trimmed = String(fullName || '').trim();
  if (!trimmed) return { firstName: '', lastName: '' };
  const idx = trimmed.indexOf(' ');
  if (idx === -1) return { firstName: trimmed, lastName: '' };
  return { firstName: trimmed.slice(0, idx), lastName: trimmed.slice(idx + 1).trim() };
}

export default function UsersPage() {
  const { hasAnyRole } = useAuth();
  const { settings } = useSettings();
  const toast = useToast();
  const canManage = hasAnyRole('ADMIN');

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [activeFilter, setActiveFilter] = useState('true');
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detailUser, setDetailUser] = useState(null);
  const [disableTarget, setDisableTarget] = useState(null);
  const [disableLeavingDate, setDisableLeavingDate] = useState(todayIso());
  const [saving, setSaving] = useState(false);

  const [nextEmpCode, setNextEmpCode] = useState('E-001');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    gender: 'MALE',
    dateOfBirth: '',
    phone: '',
    personalEmail: '',
    address: '',
    email: '',
    role: 'SALES',
    designation: getDesignationsForRole('SALES')[0],
    username: '',
    password: '',
    confirmPassword: '',
    joiningDate: todayIso(),
    leavingDate: '',
    active: true,
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await usersApi.list({
        page,
        size: 15,
        search: debouncedSearch.trim() || undefined,
        active: activeFilter === '' ? undefined : activeFilter === 'true',
      });
      setPageData(res);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, activeFilter, toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreate = () => {
    setEditing(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    const fallbackCode = `E-${String((pageData?.totalElements || 0) + 1).padStart(3, '0')}`;
    setNextEmpCode(fallbackCode);
    usersApi
      .nextCode()
      .then((code) => {
        if (code) setNextEmpCode(code);
      })
      .catch(() => {});
    setForm({
      firstName: '',
      lastName: '',
      gender: 'MALE',
      dateOfBirth: '',
      phone: '',
      personalEmail: '',
      address: '',
      email: '',
      role: 'SALES',
      designation: getDesignationsForRole('SALES')[0],
      username: '',
      password: '',
      confirmPassword: '',
      joiningDate: todayIso(),
      leavingDate: '',
      active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (user) => {
    setEditing(user);
    setShowPassword(false);
    setShowConfirmPassword(false);
    const fallback = splitFullName(user.fullName);
    const singleRole = (user.roles && user.roles[0]) || 'WAREHOUSE';
    const roleOptions = getDesignationsForRole(singleRole);
    setForm({
      firstName: user.firstName || fallback.firstName,
      lastName: user.lastName || fallback.lastName,
      gender: user.gender || 'MALE',
      dateOfBirth: user.dateOfBirth || '',
      phone: user.phone || '',
      personalEmail: user.personalEmail || '',
      address: user.address || '',
      email: user.email || '',
      role: singleRole,
      designation: user.designation || roleOptions[0],
      username: user.username,
      password: '',
      confirmPassword: '',
      joiningDate: user.joiningDate || todayIso(),
      leavingDate: user.leavingDate || '',
      active: user.active,
    });
    setModalOpen(true);
  };

  const openDisableModal = (user) => {
    setDisableTarget(user);
    setDisableLeavingDate(user.leavingDate || todayIso());
  };

  const handleNameChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleRoleChange = (nextRole) => {
    const nextOptions = getDesignationsForRole(nextRole);
    setForm((prev) => ({
      ...prev,
      role: nextRole,
      designation: nextOptions.includes(prev.designation) ? prev.designation : nextOptions[0],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim()) {
      toast.error('Both First Name and Last Name are required');
      return;
    }
    if (!form.role) {
      toast.error('Please select a role');
      return;
    }
    if (!form.designation) {
      toast.error('Please select a designation');
      return;
    }
    if (!editing) {
      if (!form.password || form.password.length < 8) {
        toast.error('Password must be at least 8 characters');
        return;
      }
      if (form.password !== form.confirmPassword) {
        toast.error('Password and Confirm Password do not match');
        return;
      }
    }
    if (editing && !form.active && !form.leavingDate) {
      toast.error('Leaving Date is required when disabling an employee');
      return;
    }

    setSaving(true);
    try {
      const department = getDepartmentForRole(form.role);
      const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`;

      if (editing) {
        const updated = await usersApi.update(editing.id, {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          gender: form.gender,
          dateOfBirth: form.dateOfBirth || null,
          fullName,
          personalEmail: form.personalEmail.trim() || null,
          phone: form.phone.trim(),
          department,
          designation: form.designation,
          joiningDate: form.joiningDate || undefined,
          leavingDate: form.active ? null : form.leavingDate,
          address: form.address.trim(),
          active: form.active,
          roles: [form.role],
        });
        toast.success('Employee / user updated successfully');
        setModalOpen(false);
        if (updated?.id) {
          patchPageRow(setPageData, updated);
        } else {
          loadUsers();
        }
      } else {
        await authApi.register({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          gender: form.gender,
          dateOfBirth: form.dateOfBirth || null,
          fullName,
          phone: form.phone.trim(),
          personalEmail: form.personalEmail.trim(),
          address: form.address.trim(),
          department,
          designation: form.designation,
          password: form.password,
          confirmPassword: form.confirmPassword,
          joiningDate: todayIso(),
          companyName: settings.companyName || 'VoltCraft',
          roles: [form.role],
        });
        toast.success('Employee / user created successfully');
        setModalOpen(false);
        loadUsers();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDisable = async (e) => {
    e.preventDefault();
    if (!disableTarget || !disableLeavingDate) {
      toast.error('Please enter the Leaving Date');
      return;
    }
    setSaving(true);
    try {
      await usersApi.deactivate(disableTarget.id, disableLeavingDate);
      toast.success(`"${disableTarget.fullName}" disabled (Leaving Date: ${formatDate(disableLeavingDate)})`);
      setDisableTarget(null);
      loadUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const autoPreviewUsername = editing
    ? form.username
    : buildAutoUsername(form.firstName, form.lastName, nextEmpCode);
  const hiddenCompanyEmail = buildAutoEmail(autoPreviewUsername, settings.companyName);
  const designationOptions = (() => {
    const base = getDesignationsForRole(form.role);
    if (form.designation && !base.includes(form.designation)) {
      return [form.designation, ...base];
    }
    return base;
  })();
  const passwordMismatch = !editing && form.confirmPassword.length > 0 && form.password !== form.confirmPassword;

  const columns = [
    {
      key: 'employeeCode',
      header: 'Emp Code',
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-indigo-700">
          {r.employeeCode || `E-${String(r.id).padStart(3, '0')}`}
        </span>
      ),
    },
    {
      key: 'fullName',
      header: 'Employee Name',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">
            {r.firstName || r.lastName ? `${r.firstName || ''} ${r.lastName || ''}`.trim() : r.fullName}
          </div>
          <div className="font-mono text-[11px] text-slate-500">@{r.username}</div>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department & Role',
      render: (r) => (
        <div>
          <div className="text-xs font-semibold text-slate-800">{r.department || getDepartmentForRole((r.roles || [])[0])}</div>
          <div className="mt-0.5 flex flex-wrap gap-1">
            {(r.roles || []).map((role) => (
              <span key={role} className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                {role}
              </span>
            ))}
          </div>
        </div>
      ),
    },
    {
      key: 'designation',
      header: 'Designation',
      render: (r) => <span className="text-xs text-slate-700">{r.designation || '—'}</span>,
    },
    {
      key: 'email',
      header: 'Company Email & Mobile',
      render: (r) => (
        <div>
          <div className="text-xs text-slate-800">{r.email}</div>
          <div className="text-[11px] text-slate-500">{r.phone || '—'}</div>
        </div>
      ),
    },
    {
      key: 'joiningDate',
      header: 'Joining / Leaving',
      render: (r) => (
        <div className="text-xs">
          <div className="text-slate-800">{formatDate(r.joiningDate)}</div>
          {r.leavingDate && <div className="text-[11px] text-rose-600 font-medium">Left: {formatDate(r.leavingDate)}</div>}
        </div>
      ),
    },
    { key: 'active', header: 'Status', render: (r) => <StatusBadge status={r.active ? 'ACTIVE' : 'INACTIVE'} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDetailUser(r)}
            className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
            title="View Employee Details"
          >
            <Eye className="w-4 h-4" />
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => openEdit(r)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
                title="Edit Employee / User"
              >
                <Pencil className="w-4 h-4" />
              </button>
              {r.active && (
                <button
                  type="button"
                  onClick={() => openDisableModal(r)}
                  className="p-1.5 rounded-lg text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                  title="Disable Employee (Enter Leaving Date)"
                >
                  <Ban className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search emp code, name, username, department, or email..."
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={activeFilter}
            onChange={(e) => {
              setActiveFilter(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="true">Active Employees</option>
            <option value="">All Employees</option>
            <option value="false">Disabled / Left</option>
          </select>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold shadow-xs"
          >
            <UserPlus className="w-4 h-4" />
            Add Employee / User
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={pageData?.content || []}
        loading={loading}
        pageData={pageData}
        onPageChange={setPage}
        emptyText="No employees / users found."
      />

      {/* Create / Edit Employee & User Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Employee: ${editing.fullName}` : 'Add New Employee / User'}
        subtitle={
          editing
            ? `${editing.employeeCode || ''} • @${editing.username}`
            : 'Employee Code & Company Email are auto-generated on creation'
        }
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. First Name */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">First Name *</label>
              <input
                required
                value={form.firstName}
                onChange={(e) => handleNameChange('firstName', e.target.value)}
                placeholder="Enter first name"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {/* 2. Last Name */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Last Name *</label>
              <input
                required
                value={form.lastName}
                onChange={(e) => handleNameChange('lastName', e.target.value)}
                placeholder="Enter last name"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {/* 3. Gender */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Gender *</label>
              <select
                required
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {GENDER_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Date of Birth */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date of Birth *</label>
              <input
                type="date"
                required
                max={todayIso()}
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {/* 5. Contact Number */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Number *</label>
              <input
                required
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91-98XXXXXXXX"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {/* 6. Personal Email */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Personal Email *</label>
              <input
                type="email"
                required={!editing}
                value={form.personalEmail}
                onChange={(e) => setForm({ ...form, personalEmail: e.target.value })}
                placeholder="name@gmail.com"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {/* 7. Address */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Address *</label>
              <textarea
                required
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Full residential address"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {/* 8. Company Email (auto-generated as username@company.in, visible & NOT editable) */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Company Email{' '}
                <span className="text-[11px] font-normal text-slate-400">
                  (Auto: username@{(settings.companyName || 'voltcraft').toLowerCase().replace(/[^a-z0-9]/g, '') || 'voltcraft'}.in — not editable)
                </span>
              </label>
              <div className="relative">
                <input
                  type="email"
                  readOnly
                  disabled
                  value={editing ? form.email : hiddenCompanyEmail}
                  placeholder="Auto-generated from username"
                  className="w-full rounded-xl border border-slate-200 bg-slate-100 pl-3 pr-9 py-2 text-sm font-mono text-slate-600 cursor-not-allowed"
                />
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* 9. Role Selection (1 Role per User, auto-maps Department) */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Role *</label>
              <select
                required
                value={form.role}
                onChange={(e) => handleRoleChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {ROLE_DEPARTMENTS.map((item) => (
                  <option key={item.role} value={item.role}>
                    {item.role} — {item.department}
                  </option>
                ))}
              </select>
            </div>

            {/* 10. Designation Selection (Dropdown for selected role) */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Designation *</label>
              <select
                required
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {designationOptions.map((title) => (
                  <option key={title} value={title}>
                    {title}
                  </option>
                ))}
              </select>
            </div>

            {/* 11. Username (auto-created as firstname+lastname+empCodeDigits, NOT editable) */}
            <div className={editing ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Username{' '}
                <span className="text-[11px] font-normal text-slate-400">
                  (Auto: firstnamelastname+empcode — not editable)
                </span>
              </label>
              <div className="relative">
                <input
                  readOnly
                  disabled
                  value={autoPreviewUsername}
                  placeholder="Auto-generated from name + emp code"
                  className="w-full rounded-xl border border-slate-200 bg-slate-100 pl-3 pr-9 py-2 text-sm font-mono text-slate-600 cursor-not-allowed"
                />
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {editing && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Joining Date *</label>
                <input
                  type="date"
                  required
                  value={form.joiningDate}
                  onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            {/* 12. Password & 13. Confirm Password (with show/hide buttons on create) */}
            {!editing && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Password (min 8 characters) *</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder="Enter password"
                      className="w-full rounded-xl border border-slate-300 pl-3 pr-10 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-indigo-600"
                      title={showPassword ? 'Hide password' : 'Show password'}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Confirm Password *</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                      placeholder="Re-enter password"
                      className={`w-full rounded-xl border pl-3 pr-10 py-2 text-sm ${
                        passwordMismatch ? 'border-rose-400 focus:border-rose-500' : 'border-slate-300'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-indigo-600"
                      title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {passwordMismatch && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">Passwords do not match</p>
                  )}
                </div>
              </>
            )}

            {/* Active / Leaving Date (when editing & disabling) */}
            {editing && (
              <>
                <div className="flex items-center">
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(form.active)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setForm({
                          ...form,
                          active: checked,
                          leavingDate: checked ? '' : form.leavingDate || todayIso(),
                        });
                      }}
                    />
                    Active Employee Account
                  </label>
                </div>
                {!form.active && (
                  <div>
                    <label className="block text-xs font-semibold text-rose-700 mb-1">Leaving Date (Required when disabled) *</label>
                    <input
                      type="date"
                      required
                      value={form.leavingDate}
                      onChange={(e) => setForm({ ...form, leavingDate: e.target.value })}
                      className="w-full rounded-xl border border-rose-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || passwordMismatch}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Update Employee' : 'Create Employee'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Disable Employee & Enter Leaving Date Popup */}
      <Modal
        open={Boolean(disableTarget)}
        onClose={() => setDisableTarget(null)}
        title={`Disable Employee — ${disableTarget?.fullName || ''}`}
        subtitle="Enter the employee's leaving date. Their login account and active sessions will be revoked immediately."
        size="sm"
      >
        <form onSubmit={handleConfirmDisable} className="space-y-4">
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
            <strong>{disableTarget?.employeeCode}</strong> (@{disableTarget?.username}) — {disableTarget?.department}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Leaving Date *</label>
            <input
              type="date"
              required
              value={disableLeavingDate}
              onChange={(e) => setDisableLeavingDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setDisableTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60">
              {saving ? 'Disabling...' : 'Confirm Disable'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Unified Employee Detail Modal */}
      <Modal
        open={Boolean(detailUser)}
        onClose={() => setDetailUser(null)}
        title={detailUser?.fullName || 'Employee Details'}
        subtitle={detailUser ? `${detailUser.employeeCode || ''} • @${detailUser.username}` : ''}
        size="md"
      >
        {detailUser && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4">
              <img
                src={`https://ui-avatars.com/api/?name=${encodeURIComponent(detailUser.fullName || detailUser.username)}&background=673de6&color=ffffff&bold=true&size=96`}
                alt={detailUser.fullName || detailUser.username}
                className="w-12 h-12 rounded-xl object-cover ring-2 ring-indigo-500/25 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-base font-bold text-slate-900 truncate">{detailUser.fullName}</div>
                <div className="font-mono text-xs text-slate-500">
                  {detailUser.employeeCode || `E-${String(detailUser.id).padStart(3, '0')}`} • @{detailUser.username}
                </div>
              </div>
              <StatusBadge status={detailUser.active ? 'ACTIVE' : 'INACTIVE'} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">First Name</div>
                <div className="font-semibold text-slate-900 mt-0.5">{detailUser.firstName || splitFullName(detailUser.fullName).firstName || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Last Name</div>
                <div className="font-semibold text-slate-900 mt-0.5">{detailUser.lastName || splitFullName(detailUser.fullName).lastName || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Gender</div>
                <div className="font-semibold text-slate-900 mt-0.5">{formatGender(detailUser.gender)}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Date of Birth</div>
                <div className="font-semibold text-slate-900 mt-0.5">{detailUser.dateOfBirth ? formatDate(detailUser.dateOfBirth) : '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Contact Number</div>
                <div className="font-semibold text-slate-900 mt-0.5">{detailUser.phone || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Personal Email</div>
                <div className="font-semibold text-slate-900 mt-0.5 break-all">{detailUser.personalEmail || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Company Email</div>
                <div className="font-semibold text-slate-900 mt-0.5 break-all">{detailUser.email || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Department</div>
                <div className="font-semibold text-slate-900 mt-0.5">{detailUser.department || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Role &amp; Designation</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  {(detailUser.roles || []).join(', ') || '—'}
                  {detailUser.designation ? ` • ${detailUser.designation}` : ''}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Joining Date</div>
                <div className="font-medium text-slate-800 mt-0.5">{formatDate(detailUser.joiningDate) || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Leaving Date</div>
                <div className={`font-medium mt-0.5 ${detailUser.leavingDate ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                  {detailUser.leavingDate ? formatDate(detailUser.leavingDate) : 'Active / N/A'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Address</div>
                <div className="font-medium text-slate-800 mt-0.5">{detailUser.address || '—'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Last Login</div>
                <div className="font-medium text-slate-800 mt-0.5">{formatDateTime(detailUser.lastLoginAt) || 'Never'}</div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailUser;
                    setDetailUser(null);
                    openEdit(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Employee
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
