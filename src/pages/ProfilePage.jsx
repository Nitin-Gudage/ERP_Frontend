import React, { useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { authApi } from '../api/erpApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractErrorMessage, formatDateTime } from '../utils/formatters';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const toast = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }
    setSaving(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      toast.success('Password updated. Active tokens revoked — please sign in again.');
      await logout();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="My Profile & Security" subtitle="Inspect your assigned ERP roles and update account password" />

      <div className="grid grid-cols-1 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">Account Details</h2>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div><dt className="text-xs text-slate-500">Full Name</dt><dd className="font-semibold text-slate-900 mt-0.5">{user?.fullName}</dd></div>
            <div><dt className="text-xs text-slate-500">Username</dt><dd className="font-mono text-slate-900 mt-0.5">{user?.username}</dd></div>
            <div><dt className="text-xs text-slate-500">Email</dt><dd className="text-slate-900 mt-0.5">{user?.email}</dd></div>
            <div><dt className="text-xs text-slate-500">Phone</dt><dd className="text-slate-900 mt-0.5">{user?.phone || '—'}</dd></div>
            <div><dt className="text-xs text-slate-500">Last Login</dt><dd className="text-slate-900 mt-0.5">{formatDateTime(user?.lastLoginAt)}</dd></div>
            <div>
              <dt className="text-xs text-slate-500">Assigned Roles</dt>
              <dd className="flex flex-wrap gap-1.5 mt-1">
                {(user?.roles || []).map((r) => <StatusBadge key={r} status="APPROVED" label={r} />)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <KeyRound className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
              <p className="text-xs text-slate-500">Changing your password immediately invalidates all active JWT tokens.</p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Current Password *</label>
              <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">New Password (min 8 chars) *</label>
              <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Confirm New Password *</label>
              <input type="password" required minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60">
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
