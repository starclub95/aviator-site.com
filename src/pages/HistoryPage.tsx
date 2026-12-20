import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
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

interface SerialResultItem {
  serial_number: number;
  version_key: string;
  crash_multiplier: number;
  source: string;
  created_at?: string;
}

const PAGE_SIZE = 50;

export function HistoryPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'results' || !user ? 'results' : 'bets';
  const [tab, setTab] = useState<'results' | 'bets' | 'transactions'>(initialTab);

  // User history
  const [bets, setBets] = useState<BetHistoryRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Live Supabase CSV Results (publicly browsable)
  const [serialQuery, setSerialQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [results, setResults] = useState<SerialResultItem[]>([]);
  const [resultsTotal, setResultsTotal] = useState(0);
  const [resultsSource, setResultsSource] = useState<'supabase' | 'local'>('supabase');
  const [resultsLoading, setResultsLoading] = useState(false);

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

  const loadResults = useCallback(async () => {
    setResultsLoading(true);
    try {
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (serialQuery.trim()) {
        qs.set('serial', serialQuery.trim());
      }
      const res = await apiRequest<{
        results: SerialResultItem[];
        total: number;
        source: 'supabase' | 'local';
      }>(`/api/results?${qs.toString()}`);
      setResults(res.results);
      setResultsTotal(res.total);
      setResultsSource(res.source);
    } catch {
      setResults([]);
    } finally {
      setResultsLoading(false);
    }
  }, [offset, serialQuery]);

  useEffect(() => {
    if (tab === 'results') {
      loadResults();
    }
  }, [tab, loadResults]);

  const totalPages = Math.max(1, Math.ceil(resultsTotal / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <AppShell>
      <div className="max-w-[1300px] mx-auto px-4 py-6 sm:py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">History &amp; Results</h1>
          <div className="inline-flex p-1 rounded-xl bg-[#14151b] border border-white/10">
            <button
              type="button"
              onClick={() => setTab('results')}
              className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                tab === 'results' ? 'bg-[#e50924] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              All Results
            </button>
            <button
              type="button"
              onClick={() => setTab('bets')}
              className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                tab === 'bets' ? 'bg-[#e50924] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Betting History
            </button>
            <button
              type="button"
              onClick={() => setTab('transactions')}
              className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                tab === 'transactions' ? 'bg-[#e50924] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Wallet Transactions
            </button>
          </div>
        </div>

        {tab === 'results' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#14151b] border border-white/10 rounded-xl p-3.5">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={serialQuery}
                  onChange={(e) => {
                    setOffset(0);
                    setSerialQuery(e.target.value);
                  }}
                  placeholder="Search serial number (e.g. 202664045250)"
                  className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white"
                />
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-zinc-400">
                <span>
                  {resultsTotal.toLocaleString()} records ({resultsSource === 'supabase' ? 'Supabase' : 'Local'})
                </span>
              </div>
            </div>

            <div className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
              {resultsLoading && results.length === 0 ? (
                <div className="p-10 text-center text-sm text-zinc-400">Loading results...</div>
              ) : results.length === 0 ? (
                <div className="p-10 text-center text-sm text-zinc-400">No serial results found.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
                      <tr>
                        <th className="px-4 py-3">Serial Number</th>
                        <th className="px-4 py-3 text-center">Crash Multiplier</th>
                        <th className="px-4 py-3 text-right">Dataset</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/6">
                      {results.map((r) => (
                        <tr key={r.serial_number} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-mono text-zinc-100">{r.serial_number}</td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border ${getMultiplierChipClass(
                                r.crash_multiplier
                              )}`}
                            >
                              {formatMultiplier(r.crash_multiplier)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-zinc-400">{r.version_key}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {!serialQuery.trim() && resultsTotal > PAGE_SIZE && (
                <div className="flex items-center justify-between px-4 py-3 bg-[#0d0e12] border-t border-white/8 text-xs">
                  <span className="font-mono text-zinc-400">
                    Page {currentPage.toLocaleString()} / {totalPages.toLocaleString()}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={offset === 0}
                      onClick={() => setOffset((v) => Math.max(0, v - PAGE_SIZE))}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#18191f] border border-white/10 text-zinc-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={offset + PAGE_SIZE >= resultsTotal}
                      onClick={() => setOffset((v) => v + PAGE_SIZE)}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#18191f] border border-white/10 text-zinc-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {(tab === 'bets' || tab === 'transactions') && !user ? (
          <section className="bg-[#14151b] border border-white/10 rounded-2xl p-10 text-center">
            <p className="text-sm text-zinc-400 mb-5">Sign in to view your betting and wallet history.</p>
            <Link
              to="/login"
              className="inline-flex items-center justify-center min-h-[42px] px-6 rounded-lg aviator-btn-bet text-white text-sm font-semibold"
            >
              Sign In
            </Link>
          </section>
        ) : tab !== 'results' ? (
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
        ) : null}
      </div>
    </AppShell>
  );
}
