import React, { useCallback, useEffect, useState } from 'react';
import { AdminLayout } from './AdminLayout';
import { apiRequest } from '../lib/api';
import { formatInrFromCents, formatMultiplier, getMultiplierChipClass } from '../lib/format';

interface OverviewData {
  serialNumber: number;
  serialRange: { start: number; end: number };
  phase: string;
  currentMultiplier: number;
  manualOverrideMultiplier: number | null;
  activeVersionKey: string;
  cycleCount: number;
  versions: Array<{ version_key: string; label: string; is_active: boolean; total_records: number }>;
  diagnostics: {
    mode: string;
    usersCount: number;
    pendingPayments: number;
    totalDepositsCents: number;
    totalBetsCount: number;
    importedSerialsCount: number;
  };
  recentRounds: Array<{
    serial_number: number;
    crash_multiplier: number;
    total_bets: number;
    total_staked_cents: number;
    total_payout_cents: number;
  }>;
}

export function AdminOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [overrideMult, setOverrideMult] = useState('');
  const [jumpSerial, setJumpSerial] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<OverviewData>('/api/admin/overview');
      setData(res);
    } catch {
      // handled silently
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  const applyOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest('/api/admin/game/override', {
        method: 'POST',
        body: JSON.stringify({
          multiplier: overrideMult ? Number(overrideMult) : null,
          serialNumber: jumpSerial ? Number(jumpSerial) : undefined,
        }),
      });
      setMsg('Game cycle override saved.');
      setOverrideMult('');
      setJumpSerial('');
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Override failed.');
    }
  };

  const switchVersion = async (versionKey: string) => {
    try {
      await apiRequest('/api/admin/game/version', {
        method: 'POST',
        body: JSON.stringify({ versionKey }),
      });
      setMsg(`Switched active version to ${versionKey}.`);
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to switch version.');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Overview &amp; Cycles</h1>
          <p className="text-sm text-zinc-400">Live round engine diagnostics, active version, and cycle overrides.</p>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-[#14151b] border border-white/10 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Active Serial Number</p>
            <p className="mt-1 font-mono text-lg font-bold text-white tabular-nums">
              {data?.serialNumber ?? '—'}
            </p>
          </div>
          <div className="bg-[#14151b] border border-white/10 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Phase / Multiplier</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#38bdf8] uppercase tabular-nums">
              {data ? `${data.phase} · ${formatMultiplier(data.currentMultiplier)}` : '—'}
            </p>
          </div>
          <div className="bg-[#14151b] border border-white/10 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Pending Payment Approvals</p>
            <p className="mt-1 font-mono text-lg font-bold text-amber-400 tabular-nums">
              {data?.diagnostics.pendingPayments ?? 0}
            </p>
          </div>
          <div className="bg-[#14151b] border border-white/10 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Total Confirmed Deposits</p>
            <p className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
              {formatInrFromCents(data?.diagnostics.totalDepositsCents ?? 0)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Manual Cycle Override */}
          <form
            onSubmit={applyOverride}
            className="bg-[#14151b] border border-white/10 rounded-2xl p-5 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-white">Manual Cycle Override</h2>
            {data?.manualOverrideMultiplier && (
              <p className="text-xs text-amber-400 font-mono">
                Queued next round override: {formatMultiplier(data.manualOverrideMultiplier)}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Next Round Multiplier</label>
                <input
                  type="number"
                  step="0.01"
                  min={1}
                  max={1000}
                  value={overrideMult}
                  onChange={(e) => setOverrideMult(e.target.value)}
                  placeholder="e.g. 3.50"
                  className="w-full h-10 px-3 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Jump to Serial</label>
                <input
                  type="number"
                  value={jumpSerial}
                  onChange={(e) => setJumpSerial(e.target.value)}
                  placeholder={`${data?.serialRange.start ?? 202664045250}`}
                  className="w-full h-10 px-3 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-5 rounded-lg bg-[#e50924] hover:bg-[#c80820] text-white text-sm font-semibold"
            >
              Apply Override
            </button>
            {msg && <p className="text-xs text-emerald-400">{msg}</p>}
          </form>

          {/* Version Selector & System Diagnostics */}
          <div className="bg-[#14151b] border border-white/10 rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-white">Active Version &amp; Diagnostics</h2>
            <div className="flex flex-wrap gap-2">
              {data?.versions.map((v) => (
                <button
                  key={v.version_key}
                  type="button"
                  onClick={() => switchVersion(v.version_key)}
                  className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                    v.is_active
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-[#0d0e12] border-white/10 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  {v.label} ({v.version_key})
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/8 text-xs">
              <div>
                <span className="text-zinc-500">Storage Mode</span>
                <p className="font-mono text-zinc-200 mt-0.5">{data?.diagnostics.mode ?? '—'}</p>
              </div>
              <div>
                <span className="text-zinc-500">Registered Users</span>
                <p className="font-mono text-zinc-200 mt-0.5">{data?.diagnostics.usersCount ?? 0}</p>
              </div>
              <div>
                <span className="text-zinc-500">Imported Serials</span>
                <p className="font-mono text-zinc-200 mt-0.5">{data?.diagnostics.importedSerialsCount ?? 0}</p>
              </div>
              <div>
                <span className="text-zinc-500">Total Bets Recorded</span>
                <p className="font-mono text-zinc-200 mt-0.5">{data?.diagnostics.totalBetsCount ?? 0}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Rounds */}
        <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/8">
            <h2 className="font-display text-base font-bold text-white">Recent Rounds</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
                <tr>
                  <th className="px-4 py-3">Serial</th>
                  <th className="px-4 py-3 text-center">Crash Multiplier</th>
                  <th className="px-4 py-3 text-right">Bets</th>
                  <th className="px-4 py-3 text-right">Staked</th>
                  <th className="px-4 py-3 text-right">Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {data?.recentRounds.map((r) => (
                  <tr key={r.serial_number}>
                    <td className="px-4 py-3 font-mono text-zinc-200">{r.serial_number}</td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold border ${getMultiplierChipClass(
                          r.crash_multiplier
                        )}`}
                      >
                        {formatMultiplier(r.crash_multiplier)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-zinc-300">{r.total_bets}</td>
                    <td className="px-4 py-3 text-right font-mono text-zinc-200 tabular-nums">
                      {formatInrFromCents(r.total_staked_cents)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-400 tabular-nums">
                      {formatInrFromCents(r.total_payout_cents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
