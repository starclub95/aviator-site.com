import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Check, Share2, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { formatDateTime, formatInrFromCents } from '../lib/format';

interface TeamOverview {
  referral_code: string;
  total_members: number;
  level_counts: { l1: number; l2: number; l3: number };
  active_today: number;
  team_total_deposits_cents: number;
  team_today_deposits_cents: number;
  team_total_wagers_cents: number;
  team_today_wagers_cents: number;
  unclaimed_commission_cents: number;
  claimed_commission_cents: number;
  members: Array<{
    id: number;
    username: string;
    level: 1 | 2 | 3;
    kyc_status: string;
    joined_at: string;
    total_deposits_cents: number;
    total_wagers_cents: number;
  }>;
  daily_deposits: Array<{ date: string; amountCents: number; count: number }>;
  recent_commissions: Array<{
    commission_uuid: string;
    source_username?: string;
    level: number;
    event_type: 'deposit' | 'wager';
    base_amount_cents: number;
    rate_bps: number;
    commission_cents: number;
    status: 'unclaimed' | 'claimed';
    created_at: string;
  }>;
}

export function TeamPage() {
  const { user, updateBalanceLocal } = useAuth();
  const [data, setData] = useState<TeamOverview | null>(null);
  const [copiedField, setCopiedField] = useState<'code' | 'link' | null>(null);
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | '1' | '2' | '3'>('all');
  const [claiming, setClaiming] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<TeamOverview>('/api/team/overview');
      setData(res);
    } catch {
      // silent
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const inviteCode = data?.referral_code || user?.referral_code || '';
  const inviteLink =
    typeof window !== 'undefined' ? `${window.location.origin}/register?ref=${inviteCode}` : '';

  const copyText = async (text: string, field: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // fallback ignore
    }
  };

  const handleClaim = async () => {
    setClaiming(true);
    setMsg(null);
    try {
      const res = await apiRequest<{ claimed_cents: number; balance_cents: number }>(
        '/api/team/claim-commission',
        { method: 'POST' }
      );
      updateBalanceLocal(res.balance_cents);
      setMsg(`Claimed ${formatInrFromCents(res.claimed_cents)} into your wallet!`);
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to claim commission.');
    } finally {
      setClaiming(false);
    }
  };

  const filteredMembers = useMemo(() => {
    const list = data?.members || [];
    const q = search.trim().toLowerCase();
    return list.filter((m) => {
      if (levelFilter !== 'all' && String(m.level) !== levelFilter) return false;
      if (q && !m.username.toLowerCase().includes(q) && !String(m.id).includes(q)) return false;
      return true;
    });
  }, [data, search, levelFilter]);

  if (!user) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-white mb-2">Team &amp; Referrals</h1>
          <p className="text-sm text-zinc-400 mb-6">
            Sign in to get your invite link and earn 3-tier referral commissions.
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

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join Aviator Game Online using my invite link: ${inviteLink}`
  )}`;

  return (
    <AppShell>
      <div className="max-w-[1400px] mx-auto px-4 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Team &amp; 3-Tier Referral Network
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Earn automatic commissions on deposits (L1: 5% · L2: 2% · L3: 1%) and wagers (L1: 1% · L2: 0.5% · L3: 0.25%).
            </p>
          </div>
          <button
            type="button"
            disabled={claiming || (data?.unclaimed_commission_cents || 0) <= 0}
            onClick={handleClaim}
            className="min-h-[44px] px-5 rounded-lg aviator-btn-bet text-white text-sm font-semibold disabled:opacity-50"
          >
            {claiming
              ? 'Claiming...'
              : `Claim Commission (${formatInrFromCents(data?.unclaimed_commission_cents || 0)})`}
          </button>
        </div>

        {msg && (
          <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-300 font-medium">
            {msg}
          </div>
        )}

        {/* Invite Code & Share Box */}
        <section className="bg-[#14151b] border border-white/10 rounded-2xl p-5 grid grid-cols-1 lg:grid-cols-[1fr_2fr_auto] gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Referral Code</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm font-bold text-white flex items-center">
                {inviteCode}
              </div>
              <button
                type="button"
                onClick={() => copyText(inviteCode, 'code')}
                className="h-11 px-3.5 rounded-lg bg-[#1c1e26] border border-white/10 hover:border-white/25 text-white flex items-center gap-1.5 text-xs font-semibold"
              >
                {copiedField === 'code' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {copiedField === 'code' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Invite Link</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-xs text-zinc-300 flex items-center truncate">
                {inviteLink}
              </div>
              <button
                type="button"
                onClick={() => copyText(inviteLink, 'link')}
                className="h-11 px-3.5 rounded-lg bg-[#1c1e26] border border-white/10 hover:border-white/25 text-white flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                {copiedField === 'link' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {copiedField === 'link' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 rounded-lg bg-[#22a53d] hover:bg-[#1e9436] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            Share on Whats'up
          </a>
        </section>

        {/* KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            {
              label: 'Total Team Members',
              value: String(data?.total_members ?? 0),
              sub: `L1: ${data?.level_counts.l1 ?? 0} · L2: ${data?.level_counts.l2 ?? 0} · L3: ${data?.level_counts.l3 ?? 0}`,
            },
            {
              label: 'Active Today',
              value: String(data?.active_today ?? 0),
              sub: 'Members active today',
            },
            {
              label: 'Team Deposits (Today / Total)',
              value: formatInrFromCents(data?.team_today_deposits_cents ?? 0, false),
              sub: `Total ${formatInrFromCents(data?.team_total_deposits_cents ?? 0)}`,
            },
            {
              label: 'Team Wagers (Today / Total)',
              value: formatInrFromCents(data?.team_today_wagers_cents ?? 0, false),
              sub: `Total ${formatInrFromCents(data?.team_total_wagers_cents ?? 0)}`,
            },
            {
              label: 'Unclaimed Commission',
              value: formatInrFromCents(data?.unclaimed_commission_cents ?? 0),
              sub: 'Ready to claim',
              highlight: 'text-emerald-400',
            },
            {
              label: 'Claimed Commission',
              value: formatInrFromCents(data?.claimed_commission_cents ?? 0),
              sub: 'Transferred to wallet',
            },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-[#14151b] border border-white/10 rounded-xl p-4">
              <p className="text-xs text-zinc-400 font-medium">{kpi.label}</p>
              <p className={`mt-1.5 font-mono text-lg sm:text-xl font-bold tabular-nums ${kpi.highlight || 'text-white'}`}>
                {kpi.value}
              </p>
              <p className="mt-1 text-[11px] font-mono text-zinc-500">{kpi.sub}</p>
            </div>
          ))}
        </div>

        {/* Team Members Table */}
        <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-white">Team Members</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search member..."
                  className="h-9 pl-8 pr-3 rounded-lg bg-[#0d0e12] border border-white/10 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="inline-flex p-0.5 rounded-lg bg-[#0d0e12] border border-white/10">
                {(['all', '1', '2', '3'] as const).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setLevelFilter(lv)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold ${
                      levelFilter === lv ? 'bg-[#262834] text-white' : 'text-zinc-400'
                    }`}
                  >
                    {lv === 'all' ? 'All' : `L${lv}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredMembers.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-zinc-400">
              No team members yet. Share your invite link to build your network.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Tier</th>
                    <th className="px-4 py-3 text-right">Deposits</th>
                    <th className="px-4 py-3 text-right">Wagers</th>
                    <th className="px-4 py-3 text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {filteredMembers.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3 font-medium text-white">
                        {m.username}{' '}
                        <span className="font-mono text-[11px] text-zinc-500">#{m.id}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#38bdf8]">L{m.level}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-400">
                        {formatInrFromCents(m.total_deposits_cents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-200">
                        {formatInrFromCents(m.total_wagers_cents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400">
                        {formatDateTime(m.joined_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Bottom 2 Tables: Daily Deposit Summary & Recent Commissions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/8">
              <h2 className="font-display text-base font-bold text-white">Daily Team Deposit Summary</h2>
            </div>
            {(data?.daily_deposits.length || 0) === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-zinc-400">No daily deposit records yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-center">Count</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {data?.daily_deposits.map((d) => (
                      <tr key={d.date}>
                        <td className="px-4 py-3 font-mono text-zinc-200">{d.date}</td>
                        <td className="px-4 py-3 text-center font-mono text-zinc-400">{d.count}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                          {formatInrFromCents(d.amountCents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/8">
              <h2 className="font-display text-base font-bold text-white">Recent Commissions</h2>
            </div>
            {(data?.recent_commissions.length || 0) === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-zinc-400">No commission entries yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
                    <tr>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3 text-right">Commission</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {data?.recent_commissions.map((c) => (
                      <tr key={c.commission_uuid}>
                        <td className="px-4 py-3 text-zinc-200">
                          {c.source_username || 'Member'}{' '}
                          <span className="font-mono text-[11px] text-[#38bdf8]">L{c.level}</span>
                        </td>
                        <td className="px-4 py-3 capitalize text-zinc-400">{c.event_type}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                          +{formatInrFromCents(c.commission_cents)}
                        </td>
                        <td className="px-4 py-3 text-right capitalize font-medium text-xs text-zinc-300">
                          {c.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
