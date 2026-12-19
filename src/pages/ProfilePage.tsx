import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { UserProfile } from '../lib/types';

export function ProfilePage() {
  const { user, setUserLocal } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [mobileNumber, setMobileNumber] = useState(user?.mobile_number || '');
  const [country, setCountry] = useState(user?.country || 'India');
  const [ageVerified, setAgeVerified] = useState(user?.age_verified ?? true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!user) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-white mb-2">Profile</h1>
          <p className="text-sm text-zinc-400 mb-6">Sign in to view your account details and KYC status.</p>
          <Link
            to="/login"
            className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-lg aviator-btn-bet text-white text-sm font-semibold"
          >
            Sign In
          </Link>
        </div>
      </AppShell>
    );
  }

  const submitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string; user: UserProfile }>('/api/profile/kyc', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          mobileNumber: mobileNumber.trim(),
          country: country.trim(),
          ageVerified,
        }),
      });
      setUserLocal(res.user);
      setMsg({ type: 'ok', text: res.message });
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'KYC submission failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-[960px] mx-auto px-4 py-6 sm:py-8 space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Account Profile</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Review your account metadata and complete identity verification.
          </p>
        </div>

        {/* Account Metadata */}
        <section className="bg-[#14151b] border border-white/10 rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-base font-bold text-white mb-4">Account Metadata</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="p-3.5 rounded-xl bg-[#0d0e12] border border-white/8">
              <p className="text-xs text-zinc-400">User ID</p>
              <p className="mt-1 font-mono text-sm font-semibold text-white">{user.id}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0d0e12] border border-white/8">
              <p className="text-xs text-zinc-400">Username</p>
              <p className="mt-1 text-sm font-semibold text-white">{user.username}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0d0e12] border border-white/8">
              <p className="text-xs text-zinc-400">Email</p>
              <p className="mt-1 text-sm font-semibold text-white truncate">{user.email}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0d0e12] border border-white/8">
              <p className="text-xs text-zinc-400">Role</p>
              <p className="mt-1 text-sm font-semibold capitalize text-white">{user.role}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0d0e12] border border-white/8">
              <p className="text-xs text-zinc-400">Account Created</p>
              <p className="mt-1 font-mono text-xs font-medium text-zinc-200">
                {formatDateTime(user.created_at)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0d0e12] border border-white/8">
              <p className="text-xs text-zinc-400">KYC Status</p>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                {user.kyc_status === 'verified' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-400">Verified</span>
                  </>
                ) : user.kyc_status === 'rejected' ? (
                  <>
                    <XCircle className="w-4 h-4 text-red-400" />
                    <span className="text-red-400">Rejected</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-4 h-4 text-amber-400" />
                    <span className="text-amber-400">Pending</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* KYC Verification Form */}
        <section className="bg-[#14151b] border border-white/10 rounded-2xl p-5 sm:p-6">
          <h2 className="font-display text-base font-bold text-white mb-1">KYC Verification</h2>
          <p className="text-xs text-zinc-400 mb-5">
            Required to unlock wallet withdrawals.
          </p>

          <form onSubmit={submitKyc} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your legal name"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Country</label>
              <input
                type="text"
                required
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-zinc-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={ageVerified}
                onChange={(e) => setAgeVerified(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[#22a53d]"
              />
              <span>I confirm I am 18+ years old and the details above belong to me.</span>
            </label>

            {msg && (
              <div
                className={`px-3.5 py-2.5 rounded-lg text-xs font-medium border ${
                  msg.type === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
                }`}
              >
                {msg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-6 rounded-lg aviator-btn-bet text-white text-sm font-semibold disabled:opacity-60"
            >
              {busy ? 'Verifying...' : user.kyc_status === 'verified' ? 'Update KYC Details' : 'Verify KYC'}
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
