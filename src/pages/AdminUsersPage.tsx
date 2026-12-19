import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { apiRequest } from '../lib/api';
import { formatInrFromCents } from '../lib/format';
import type { UserProfile } from '../lib/types';

interface AdminUserRow extends UserProfile {
  total_wagered_cents: number;
  total_bets: number;
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [query, setQuery] = useState('');
  const [adjUserId, setAdjUserId] = useState('');
  const [adjType, setAdjType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjNotes, setAdjNotes] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ users: AdminUserRow[] }>(
        `/api/admin/users?q=${encodeURIComponent(query.trim())}`
      );
      setUsers(res.users);
    } catch {
      // silent
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleKyc = async (u: AdminUserRow) => {
    const next = u.kyc_status === 'verified' ? 'pending' : 'verified';
    await apiRequest(`/api/admin/users/${u.id}/kyc`, {
      method: 'POST',
      body: JSON.stringify({ status: next }),
    });
    await load();
  };

  const toggleSuspend = async (u: AdminUserRow) => {
    await apiRequest(`/api/admin/users/${u.id}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ suspended: !u.is_suspended }),
    });
    await load();
  };

  const submitWalletAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest('/api/admin/wallet/transaction', {
        method: 'POST',
        body: JSON.stringify({
          userId: Number(adjUserId),
          type: adjType,
          amount: Number(adjAmount),
          notes: adjNotes.trim() || 'Admin wallet adjustment',
        }),
      });
      setMsg(`Successfully applied ${adjType} of ₹${adjAmount} for User ID ${adjUserId}.`);
      setAdjAmount('');
      setAdjNotes('');
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Wallet adjustment failed.');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Users &amp; KYC</h1>
          <p className="text-sm text-zinc-400">
            Search users, toggle KYC/suspension status, and apply manual wallet deposits or withdrawals by User ID.
          </p>
        </div>

        {/* Admin Wallet Deposit/Withdrawal by User ID */}
        <form
          onSubmit={submitWalletAdjustment}
          className="bg-[#14151b] border border-white/10 rounded-2xl p-5 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-white">
            Admin Wallet Deposit / Withdrawal by User ID
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="number"
              required
              placeholder="User ID (e.g. 1001)"
              value={adjUserId}
              onChange={(e) => setAdjUserId(e.target.value)}
              className="h-10 px-3 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white"
            />
            <select
              value={adjType}
              onChange={(e) => setAdjType(e.target.value as 'deposit' | 'withdrawal')}
              className="h-10 px-3 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white"
            >
              <option value="deposit">Deposit (+)</option>
              <option value="withdrawal">Withdrawal (-)</option>
            </select>
            <input
              type="number"
              required
              min={1}
              step="0.01"
              placeholder="Amount (INR)"
              value={adjAmount}
              onChange={(e) => setAdjAmount(e.target.value)}
              className="h-10 px-3 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white"
            />
            <input
              type="text"
              placeholder="Reason / note"
              value={adjNotes}
              onChange={(e) => setAdjNotes(e.target.value)}
              className="h-10 px-3 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-lg aviator-btn-bet text-white text-sm font-semibold"
            >
              Apply Adjustment
            </button>
          </div>
          {msg && <p className="text-xs text-emerald-400 font-medium">{msg}</p>}
        </form>

        {/* Users Directory */}
        <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-white">Registered Players</h2>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search ID, email, username..."
                className="h-9 pl-9 pr-3 rounded-lg bg-[#0d0e12] border border-white/10 text-xs text-white w-60"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
                <tr>
                  <th className="px-4 py-3">User ID</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3 text-right">Wagered</th>
                  <th className="px-4 py-3">KYC</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-zinc-400">
                      No matching users found.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-mono text-zinc-200">{u.id}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{u.username}</p>
                        <p className="text-xs text-zinc-400">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                        {formatInrFromCents(u.balance_cents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-zinc-300 tabular-nums">
                        {formatInrFromCents(u.total_wagered_cents)}
                      </td>
                      <td className="px-4 py-3 capitalize font-medium text-xs text-zinc-200">
                        {u.kyc_status}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => toggleKyc(u)}
                          className="px-2.5 py-1 rounded bg-[#0d0e12] border border-white/15 text-xs text-zinc-200 hover:text-white"
                        >
                          {u.kyc_status === 'verified' ? 'Revoke KYC' : 'Verify KYC'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSuspend(u)}
                          className={`px-2.5 py-1 rounded text-xs font-medium ${
                            u.is_suspended
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-red-500/20 text-red-300'
                          }`}
                        >
                          {u.is_suspended ? 'Unsuspend' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
