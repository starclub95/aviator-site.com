import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { UserProfile } from '../lib/types';

export function SettingsPage() {
  const { user, setUserLocal } = useAuth();
  const [days, setDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!user) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-white mb-2">Settings</h1>
          <p className="text-sm text-zinc-400 mb-6">Sign in to manage responsible gaming controls.</p>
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

  const applyExclusion = async (d: number) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ message: string; user: UserProfile }>('/api/settings/self-exclude', {
        method: 'POST',
        body: JSON.stringify({ days: d }),
      });
      setUserLocal(res.user);
      setMsg(res.message);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to update settings.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-[780px] mx-auto px-4 py-8 space-y-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Responsible Gaming Settings
        </h1>

        <section className="bg-[#14151b] border border-white/10 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-white">Self-Exclusion</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Pause betting access on your account for a chosen cooling-off period.
            </p>
          </div>

          {user.self_excluded_until && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
              Self-exclusion active until{' '}
              <span className="font-mono font-semibold">{formatDateTime(user.self_excluded_until)}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="h-11 px-3 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white"
            >
              <option value="1">1 Day</option>
              <option value="7">7 Days</option>
              <option value="30">30 Days</option>
              <option value="90">90 Days</option>
              <option value="365">1 Year</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => applyExclusion(Number(days))}
              className="min-h-[44px] px-5 rounded-lg bg-[#e50924] hover:bg-[#c80820] text-white text-sm font-semibold disabled:opacity-60"
            >
              Activate Cooling-Off
            </button>
            {user.self_excluded_until && (
              <button
                type="button"
                disabled={busy}
                onClick={() => applyExclusion(0)}
                className="min-h-[44px] px-4 rounded-lg bg-[#1c1e26] border border-white/10 text-zinc-200 text-sm font-semibold"
              >
                Clear Pause
              </button>
            )}
          </div>

          {msg && <p className="text-xs text-emerald-400 font-medium">{msg}</p>}
        </section>
      </div>
    </AppShell>
  );
}
