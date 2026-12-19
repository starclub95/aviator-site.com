import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import {
  formatDateTime,
  formatInrFromCents,
  formatMultiplier,
  getMultiplierChipClass,
} from '../lib/format';
import type { BetHistoryRecord, TransactionRecord } from '../lib/types';

export function HistoryPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'bets' | 'transactions'>('bets');
  const [bets, setBets] = useState<BetHistoryRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    apiRequest<{ bets: BetHistoryRecord[]; transactions: TransactionRecord[] }>('/api/history')
      .then((res) => {
        setBets(res.bets);
        setTransactions(res.transactions);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-white mb-2">History</h1>
          <p className="text-sm text-zinc-400 mb-6">Sign in to view your betting and wallet history.</p>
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

  return (
    <AppShell>
      <div className="max-w-[1300px] mx-auto px-4 py-6 sm:py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">History</h1>
          <div className="inline-flex p-1 rounded-xl bg-[#14151b] border border-white/10">
            <button
              type="button"
              onClick={() => setTab('bets')}
              className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold ${
                tab === 'bets' ? 'bg-[#e50924] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Betting History
            </button>
            <button
              type="button"
              onClick={() => setTab('transactions')}
              className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold ${
                tab === 'transactions' ? 'bg-[#e50924] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Wallet Transactions
            </button>
          </div>
        </div>

        <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
          {tab === 'bets' ? (
            bets.length === 0 ? (
              <div className="p-10 text-center text-sm text-zinc-400">
                {loading ? 'Loading bets...' : 'No betting rounds recorded yet.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
                    <tr>
                      <th className="px-4 py-3">Round Serial</th>
                      <th className="px-4 py-3">Panel</th>
                      <th className="px-4 py-3 text-right">Stake</th>
                      <th className="px-4 py-3 text-center">Cash Out</th>
                      <th className="px-4 py-3 text-right">Payout</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {bets.map((b) => (
                      <tr key={b.bet_uuid}>
                        <td className="px-4 py-3 font-mono text-zinc-200">{b.round_serial}</td>
                        <td className="px-4 py-3 text-zinc-400">#{b.panel_index + 1}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-white">
                          {formatInrFromCents(b.stake_cents)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {b.cashout_multiplier ? (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold border ${getMultiplierChipClass(
                                b.cashout_multiplier
                              )}`}
                            >
                              {formatMultiplier(b.cashout_multiplier)}
                            </span>
                          ) : (
                            <span className="text-zinc-500">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-400">
                          {b.payout_cents > 0 ? formatInrFromCents(b.payout_cents) : '—'}
                        </td>
                        <td className="px-4 py-3 capitalize text-xs text-zinc-300">
                          {b.status.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400">
                          {formatDateTime(b.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : transactions.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-400">
              {loading ? 'Loading transactions...' : 'No wallet transactions recorded yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
                  <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Balance After</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {transactions.map((t) => (
                    <tr key={t.tx_uuid}>
                      <td className="px-4 py-3 capitalize font-medium text-white">{t.tx_type}</td>
                      <td className="px-4 py-3 font-mono text-xs text-zinc-400">{t.reference || '—'}</td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                          t.amount_cents >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {t.amount_cents >= 0 ? '+' : ''}
                        {formatInrFromCents(t.amount_cents)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-200">
                        {formatInrFromCents(t.balance_after_cents)}
                      </td>
                      <td className="px-4 py-3 capitalize text-xs text-zinc-300">{t.status}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400">
                        {formatDateTime(t.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
