import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  CreditCard,
  Users,
  FileSpreadsheet,
  Database,
  Search,
  Layers,
  ScrollText,
  Menu,
  X,
  Lock,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { AdminSetupStatus, UserProfile } from '../lib/types';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview & Cycles', icon: LayoutDashboard },
  { to: '/admin/payments', label: 'Payment Approvals', icon: CreditCard },
  { to: '/admin/users', label: 'Users & KYC', icon: Users },
  { to: '/admin/import-history', label: 'Excel Import', icon: FileSpreadsheet },
  { to: '/admin/datasets', label: 'Datasets', icon: Database },
  { to: '/admin/serial-results', label: '125k Serial Lookup', icon: Search },
  { to: '/admin/game-versions', label: 'Game Versions', icon: Layers },
  { to: '/admin/audit-logs', label: 'Audit & Rounds', icon: ScrollText },
];

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, adminUnlocked, unlockAdmin } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [setup, setSetup] = useState<AdminSetupStatus | null>(null);
  const [passcode, setPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<AdminSetupStatus>('/api/admin/status')
      .then((res) => setSetup(res))
      .catch(() => {});
  }, []);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ adminToken: string; user: UserProfile }>('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      unlockAdmin(res.adminToken, res.user);
      setPasscode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim admin access.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ adminToken: string }>('/api/admin/unlock', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      unlockAdmin(res.adminToken);
      setPasscode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid admin passcode.');
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <AppShell>
        <div className="max-w-md mx-auto px-4 py-16 text-center">
          <Lock className="w-10 h-10 text-[#e50924] mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-white mb-2">Admin Console</h1>
          <p className="text-sm text-zinc-400 mb-6">
            Please sign in with your account first to access or claim the admin console.
          </p>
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

  if (!adminUnlocked && user.role !== 'admin') {
    const isFirstRun = Boolean(setup?.needsFirstRunClaim);
    return (
      <AppShell>
        <div className="max-w-md mx-auto px-4 py-16">
          <div className="bg-[#14151b] border border-white/10 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#e50924]/15 border border-[#e50924]/30 flex items-center justify-center text-[#e50924]">
                <Lock className="w-5 h-5" />
              </span>
              <div>
                <h1 className="font-display text-xl font-bold text-white">
                  {isFirstRun ? 'First-Run Admin Setup' : 'Admin Passcode Verification'}
                </h1>
                <p className="text-xs text-zinc-400">
                  {isFirstRun
                    ? 'Set a master admin passcode (min 6 chars) to lock the console.'
                    : 'Enter the configured admin passcode to unlock controls.'}
                </p>
              </div>
            </div>

            <form onSubmit={isFirstRun ? handleClaim : handleUnlock} className="space-y-4">
              <input
                type="password"
                required
                minLength={isFirstRun ? 6 : 1}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={isFirstRun ? 'Choose admin passcode (min 6 chars)' : 'Enter admin passcode'}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white focus:outline-none focus:border-[#e50924]"
              />
              {error && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] rounded-lg bg-[#e50924] hover:bg-[#c80820] text-white text-sm font-semibold disabled:opacity-60"
              >
                {busy
                  ? 'Verifying...'
                  : isFirstRun
                    ? 'Claim Admin Console'
                    : 'Unlock Admin Console'}
              </button>
            </form>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell compactFooter>
      <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-4 lg:py-6 flex flex-col lg:flex-row gap-5">
        {/* Mobile Admin Drawer Toggle */}
        <div className="lg:hidden flex items-center justify-between bg-[#14151b] border border-white/10 rounded-xl px-4 py-3">
          <span className="font-display font-bold text-white text-sm">Admin Console</span>
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="w-9 h-9 rounded-lg bg-[#0d0e12] border border-white/10 flex items-center justify-center text-white"
          >
            {sidebarOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

        {/* Sidebar */}
        <aside
          className={`${
            sidebarOpen ? 'block' : 'hidden'
          } lg:block lg:w-64 shrink-0 bg-[#14151b] border border-white/10 rounded-2xl p-3 self-start`}
        >
          <div className="px-3 py-2 mb-2 border-b border-white/8 hidden lg:block">
            <p className="font-display font-bold text-sm text-white">Admin Console</p>
            <p className="text-[11px] text-zinc-400">Signed in as {user.username}</p>
          </div>
          <nav className="space-y-1">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active =
                item.to === '/admin'
                  ? location.pathname === '/admin'
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-2.5 min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#e50924] text-white'
                      : 'text-zinc-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Main Admin Content */}
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </AppShell>
  );
}
