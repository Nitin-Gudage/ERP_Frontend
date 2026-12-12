import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Cpu,
  Lock,
  User,
  Loader2,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  Factory,
  ShieldCheck,
  Truck,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { authApi } from '../api/erpApi';
import { extractErrorMessage } from '../utils/formatters';
import Modal from '../components/Modal';

const WORKFLOW_HIGHLIGHTS = [
  { icon: Factory, title: 'Smart BOM & MRP Production', desc: 'Real-time raw material reservation & shortage PR automation' },
  { icon: ShieldCheck, title: 'Dedicated QA Inspection Gate', desc: 'Mandatory post-production quality verification before warehousing' },
  { icon: Truck, title: 'Verified Dispatch & GST Invoicing', desc: 'Authorized packing, atomic stock deduction & instant tax invoices' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const { settings } = useSettings();
  const navigate = useNavigate();

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('Admin@123');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState('request');
  const [resetLoading, setResetLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const loggedInUser = await login(username.trim(), password);
      toast.success(`Welcome back, ${loggedInUser.fullName || loggedInUser.username}`);
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Login failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setResetLoading(true);
    try {
      const res = await authApi.forgotPassword({ email: resetEmail.trim() });
      toast.info(res?.instructions || 'Password reset token generated.');
      if (res?.resetToken) {
        setResetToken(res.resetToken);
      }
      setResetStep('confirm');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setResetLoading(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setResetLoading(true);
    try {
      await authApi.resetPassword({ token: resetToken.trim(), newPassword });
      toast.success('Password reset successfully. You may now sign in.');
      setResetModalOpen(false);
      setResetStep('request');
      setResetEmail('');
      setResetToken('');
      setNewPassword('');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-hostinger-aura">
      {/* Left Hostinger-Style Obsidian & Electric Purple Showcase Panel */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative flex-col justify-between p-12 text-white overflow-hidden">
        {/* Brand Header */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#5025d1] flex items-center justify-center shadow-lg shadow-[#673de6]/40 ring-1 ring-[#b8a6ff]/35">
            <Cpu className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight text-white">
              {settings.companyName} <span className="text-[#8c85ff]">ERP</span>
            </div>
            <div className="text-xs text-slate-400">{settings.companyTagline}</div>
          </div>
        </div>

        {/* Center Hero Copy & Feature Cards */}
        <div className="relative z-10 max-w-xl my-auto py-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#673de6]/20 border border-[#8c85ff]/35 px-3.5 py-1 text-xs font-semibold text-[#b8a6ff] mb-5">
            <Sparkles className="w-3.5 h-3.5 text-[#8c85ff]" />
            6-Stage Manufacturing Command Center
          </div>
          <h2 className="text-4xl xl:text-5xl font-extrabold tracking-tight leading-[1.12] text-white">
            Control your plant. Bring every order to life.
          </h2>
          <p className="mt-4 text-sm text-slate-300/80 leading-relaxed max-w-lg">
            Unified role-based ERP workspace for Admin, Manager, Sales, Production, Quality Assurance, and Warehouse teams.
          </p>

          <div className="mt-8 space-y-3">
            {WORKFLOW_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl bg-white/[0.05] border border-white/[0.1] p-4 backdrop-blur-md hover:border-[#8c85ff]/40 transition"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#673de6]/25 text-[#b8a6ff] flex items-center justify-center shrink-0 ring-1 ring-[#8c85ff]/30">
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">{item.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{item.desc}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Badges */}
        <div className="relative z-10 flex flex-wrap items-center gap-5 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#8c85ff]" /> Strict Separation of Duties
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#8c85ff]" /> Immutable Stock &amp; Audit Ledger
          </span>
        </div>
      </div>

      {/* Right Crisp White Floating Sign-In Card */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex items-center justify-center gap-2.5 mb-6">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#7c5cff] to-[#5025d1] flex items-center justify-center shadow-lg shadow-[#673de6]/40">
              <Cpu className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-lg font-extrabold text-white">
                {settings.companyName} <span className="text-[#8c85ff]">ERP</span>
              </div>
              <div className="text-[11px] text-slate-400">{settings.companyTagline}</div>
            </div>
          </div>

          <div className="bg-white rounded-3xl shadow-[0_24px_80px_rgba(0,0,0,0.55)] border border-white/15 p-8 sm:p-9">
            <div className="mb-7">
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Sign in to workspace</h1>
              <p className="text-xs text-slate-500 mt-1.5">
                Enter your department credentials to access your role dashboard.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username or Company Email
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="username or name@voltcraft.in"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#673de6] outline-none transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep('request');
                      setResetModalOpen(true);
                    }}
                    className="text-xs font-semibold text-[#673de6] hover:text-[#5025d1]"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-10 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#673de6] outline-none transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#673de6] hover:bg-[#5025d1] text-white font-semibold py-2.5 px-4 text-sm shadow-lg shadow-[#673de6]/30 transition disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="rounded-2xl bg-[#f5f3ff] border border-[#d8ceff] p-3.5 text-xs text-slate-600">
                <div className="font-bold text-[#2f147d] mb-1">Development Default Admin</div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    User: <code className="bg-white border border-[#d8ceff] px-1.5 py-0.5 rounded font-mono font-semibold text-slate-900">admin</code>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    Pass: <code className="bg-white border border-[#d8ceff] px-1.5 py-0.5 rounded font-mono font-semibold text-slate-900">Admin@123</code>
                  </span>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Password Reset Modal */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset Account Password"
        subtitle="Request a password reset token and set a new password"
        size="sm"
      >
        {resetStep === 'request' ? (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Registered Email</label>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="admin@manufacturing-erp.local"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#673de6] outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetLoading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#673de6] text-white text-sm font-semibold hover:bg-[#5025d1] disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                {resetLoading ? 'Requesting...' : 'Generate Reset Token'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Reset Token</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Paste reset token"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono focus:border-[#673de6] outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">New Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#673de6] outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetStep('request')}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={resetLoading}
                className="px-4 py-2 rounded-xl bg-[#673de6] text-white text-sm font-semibold hover:bg-[#5025d1] disabled:opacity-60"
              >
                {resetLoading ? 'Resetting...' : 'Reset Password'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
