import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ExternalLink,
  Upload,
  Trash2,
  Plus,
  Building2,
  Smartphone,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import {
  compressImageToDataUrl,
  formatDateTime,
  formatInrFromCents,
  SUPPORT_TELEGRAM_URL,
} from '../lib/format';
import type {
  PaymentRequestRecord,
  PayoutAccountRecord,
  TransactionRecord,
} from '../lib/types';

interface WalletSummary {
  balance_cents: number;
  currency: string;
  total_deposited_cents: number;
  total_withdrawn_cents: number;
  total_wagered_cents: number;
  total_won_cents: number;
  transactions: TransactionRecord[];
  deposit_requests: PaymentRequestRecord[];
  withdrawal_requests: PaymentRequestRecord[];
}

const DEPOSIT_PRESETS = [500, 1000, 5000, 10000];
const DEPOSIT_METHODS = [
  'UPI / BANK TRANSFER',
  'UPI / Verified Card',
  'IMPS / Bank Transfer',
  'NetBanking / PSP',
];

function StatusBadge({ status }: { status: string }) {
  if (status === 'completed' || status === 'confirmed') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Completed
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
        <Clock className="w-3.5 h-3.5" />
        Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">
      <XCircle className="w-3.5 h-3.5" />
      Rejected
    </span>
  );
}

interface DashboardPageProps {
  mode: 'dashboard' | 'deposit' | 'withdrawal';
}

export function DashboardPage({ mode }: DashboardPageProps) {
  const { user, updateBalanceLocal } = useAuth();
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [accounts, setAccounts] = useState<PayoutAccountRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Deposit form state
  const [depAmount, setDepAmount] = useState('500');
  const [depMethod, setDepMethod] = useState(DEPOSIT_METHODS[0]);
  const [utrNumber, setUtrNumber] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [depBusy, setDepBusy] = useState(false);
  const [depMsg, setDepMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Withdrawal form state
  const [wdAmount, setWdAmount] = useState('500');
  const [selectedAccountUuid, setSelectedAccountUuid] = useState<string>('');
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newAccType, setNewAccType] = useState<'bank' | 'upi'>('bank');
  const [bankName, setBankName] = useState('');
  const [holderName, setHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [wdBusy, setWdBusy] = useState(false);
  const [wdMsg, setWdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Dashboard mixed transactions filter
  const [txFilter, setTxFilter] = useState<'all' | 'deposit' | 'withdrawal'>('all');

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [sumRes, accRes] = await Promise.all([
        apiRequest<WalletSummary>('/api/wallet/summary'),
        apiRequest<{ accounts: PayoutAccountRecord[] }>('/api/wallet/payout-accounts'),
      ]);
      setSummary(sumRes);
      updateBalanceLocal(sumRes.balance_cents);
      setAccounts(accRes.accounts);
      if (accRes.accounts.length > 0 && !selectedAccountUuid) {
        setSelectedAccountUuid(accRes.accounts[0].account_uuid);
      }
    } catch {
      // handled silently
    } finally {
      setLoading(false);
    }
  }, [user, updateBalanceLocal, selectedAccountUuid]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleScreenshotChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDepMsg(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setScreenshotDataUrl(dataUrl);
    } catch (err) {
      setDepMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to process image.',
      });
    }
  };

  const submitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepMsg(null);
    setDepBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/wallet/deposit-request', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(depAmount),
          method: depMethod,
          utrNumber: utrNumber.trim(),
          screenshotDataUrl,
        }),
      });
      setDepMsg({ type: 'ok', text: res.message });
      setUtrNumber('');
      setScreenshotDataUrl(null);
      await loadData();
    } catch (err) {
      setDepMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to submit deposit request.',
      });
    } finally {
      setDepBusy(false);
    }
  };

  const handleSavePayoutAccount = async () => {
    setWdMsg(null);
    try {
      const payload =
        newAccType === 'upi'
          ? { payoutType: 'upi', upiId: upiId.trim(), label: 'UPI Account' }
          : {
              payoutType: 'bank',
              bankName: bankName.trim(),
              accountHolderName: holderName.trim(),
              accountNumber: accountNumber.trim(),
              ifscCode: ifscCode.trim().toUpperCase(),
            };
      const res = await apiRequest<{ account: PayoutAccountRecord }>('/api/wallet/payout-accounts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAccounts((prev) => [res.account, ...prev]);
      setSelectedAccountUuid(res.account.account_uuid);
      setShowAddAccount(false);
      setBankName('');
      setHolderName('');
      setAccountNumber('');
      setIfscCode('');
      setUpiId('');
      setWdMsg({ type: 'ok', text: 'Payout account saved.' });
    } catch (err) {
      setWdMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save payout account.',
      });
    }
  };

  const handleDeletePayoutAccount = async (uuid: string) => {
    try {
      await apiRequest(`/api/wallet/payout-accounts/${uuid}`, { method: 'DELETE' });
      setAccounts((prev) => prev.filter((a) => a.account_uuid !== uuid));
      if (selectedAccountUuid === uuid) {
        setSelectedAccountUuid('');
      }
    } catch (err) {
      setWdMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete account.',
      });
    }
  };

  const submitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setWdMsg(null);
    const chosen = accounts.find((a) => a.account_uuid === selectedAccountUuid);
    if (!chosen) {
      setWdMsg({ type: 'err', text: 'Please select or add a Bank / UPI payout account.' });
      return;
    }

    setWdBusy(true);
    try {
      const res = await apiRequest<{ message: string; balance_cents: number }>('/api/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(wdAmount),
          method: chosen.payout_type === 'upi' ? 'UPI Transfer' : 'Bank Transfer',
          payoutDetails:
            chosen.payout_type === 'upi'
              ? { payout_type: 'upi', upi_id: chosen.upi_id }
              : {
                  payout_type: 'bank',
                  bank_name: chosen.bank_name,
                  account_holder_name: chosen.account_holder_name,
                  account_number: chosen.account_number,
                  ifsc_code: chosen.ifsc_code,
                },
        }),
      });
      updateBalanceLocal(res.balance_cents);
      setWdMsg({ type: 'ok', text: res.message });
      await loadData();
    } catch (err) {
      setWdMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to submit withdrawal.',
      });
    } finally {
      setWdBusy(false);
    }
  };

  if (!user) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-white mb-2">Sign in required</h1>
          <p className="text-sm text-zinc-400 mb-6">
            Please sign in to access your wallet balance, deposits, and withdrawals.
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

  const pageTitle =
    mode === 'deposit'
      ? 'Deposit Funds'
      : mode === 'withdrawal'
        ? 'Withdraw Funds'
        : 'Player Dashboard';

  const depositHistoryRows = (summary?.transactions || []).filter((t) => t.tx_type === 'deposit');
  const withdrawalHistoryRows = (summary?.transactions || []).filter((t) => t.tx_type === 'withdrawal');
  const mixedHistoryRows = (summary?.transactions || []).filter((t) => {
    if (txFilter === 'deposit') return t.tx_type === 'deposit';
    if (txFilter === 'withdrawal') return t.tx_type === 'withdrawal';
    return t.tx_type === 'deposit' || t.tx_type === 'withdrawal';
  });

  const DepositPanel = (
    <section className="bg-[#14151b] border border-white/10 rounded-2xl p-5 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
            <ArrowDownLeft className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-white">Deposit</h2>
            <p className="text-xs text-zinc-400">Min ₹5 · Max ₹50,000 per request</p>
          </div>
        </div>
        <a
          href={SUPPORT_TELEGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-[#0d0e12] border border-white/10 hover:border-emerald-500/40 text-xs font-semibold text-zinc-200 transition-colors"
        >
          Get Payment Details
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <form onSubmit={submitDeposit} className="space-y-4">
        {/* Quick Preset Amounts */}
        <div className="grid grid-cols-4 gap-2">
          {DEPOSIT_PRESETS.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setDepAmount(String(amt))}
              className={`min-h-[40px] rounded-lg border font-mono text-xs sm:text-sm font-semibold tabular-nums transition-colors ${
                Number(depAmount) === amt
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#0d0e12] border-white/10 text-zinc-300 hover:border-white/25'
              }`}
            >
              ₹{amt}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Amount (INR)</label>
            <input
              type="number"
              min={5}
              max={50000}
              required
              value={depAmount}
              onChange={(e) => setDepAmount(e.target.value)}
              className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white focus:outline-none focus:border-emerald-500 tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Payment Method</label>
            <select
              value={depMethod}
              onChange={(e) => setDepMethod(e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500"
            >
              {DEPOSIT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* SUBMIT UTR NUMBER Box */}
        <div className="pt-3 border-t border-white/8 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wider text-emerald-400 uppercase">
              SUBMIT UTR NUMBER
            </h3>
            <a
              href={SUPPORT_TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[#38bdf8] hover:underline"
            >
              Pay Support
            </a>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              UTR / Transaction Reference Number
            </label>
            <input
              type="text"
              required
              value={utrNumber}
              onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
              placeholder="e.g. 429183746502"
              className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white uppercase focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Full Payment Screenshot (PNG / JPG / WEBP)
            </label>
            <label className="flex items-center justify-center gap-2 min-h-[52px] px-4 rounded-lg border border-dashed border-white/20 bg-[#0d0e12] hover:border-emerald-500/50 cursor-pointer text-xs text-zinc-300 transition-colors">
              <Upload className="w-4 h-4 text-emerald-400" />
              <span>{screenshotDataUrl ? 'Screenshot attached (click to change)' : 'Upload payment screenshot'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleScreenshotChange}
                className="sr-only"
              />
            </label>
            {screenshotDataUrl && (
              <div className="mt-2 flex items-center gap-3">
                <img
                  src={screenshotDataUrl}
                  alt="Payment screenshot preview"
                  className="h-20 w-auto rounded-lg border border-white/10 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setScreenshotDataUrl(null)}
                  className="text-xs text-red-400 hover:underline"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>

        {depMsg && (
          <div
            className={`px-3.5 py-2.5 rounded-lg text-xs font-medium border ${
              depMsg.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            {depMsg.text}
          </div>
        )}

        <button
          type="submit"
          disabled={depBusy}
          className="w-full min-h-[44px] rounded-lg aviator-btn-bet text-white text-sm font-semibold disabled:opacity-60"
        >
          {depBusy ? 'Submitting...' : 'Submit UTR Request'}
        </button>
      </form>
    </section>
  );

  const WithdrawalPanel = (
    <section className="bg-[#14151b] border border-white/10 rounded-2xl p-5 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-400">
            <ArrowUpRight className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-white">Withdrawal</h2>
            <p className="text-xs text-zinc-400">Min ₹10 · Max ₹50,000 per request</p>
          </div>
        </div>
        {user.kyc_status !== 'verified' && (
          <Link
            to="/profile"
            className="text-xs font-semibold text-amber-400 hover:underline whitespace-nowrap"
          >
            Verify KYC →
          </Link>
        )}
      </div>

      {/* Saved Bank & UPI Accounts */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-300">Saved Bank &amp; UPI Accounts</span>
          <button
            type="button"
            onClick={() => setShowAddAccount((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300"
          >
            <Plus className="w-3.5 h-3.5" />
            Add New Bank / UPI
          </button>
        </div>

        {accounts.length > 0 && (
          <div className="space-y-2">
            {accounts.map((acc) => {
              const selected = acc.account_uuid === selectedAccountUuid;
              return (
                <div
                  key={acc.account_uuid}
                  onClick={() => setSelectedAccountUuid(acc.account_uuid)}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    selected
                      ? 'bg-amber-500/10 border-amber-500/50'
                      : 'bg-[#0d0e12] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {acc.payout_type === 'upi' ? (
                      <Smartphone className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : (
                      <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        {acc.payout_type === 'upi'
                          ? acc.upi_id
                          : `${acc.bank_name} · ${acc.account_holder_name}`}
                      </p>
                      <p className="text-[11px] font-mono text-zinc-400 truncate">
                        {acc.payout_type === 'upi'
                          ? 'UPI ID'
                          : `${acc.account_number} · ${acc.ifsc_code}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete payout account"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeletePayoutAccount(acc.account_uuid);
                    }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-red-400 hover:bg-red-500/10 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {showAddAccount && (
          <div className="p-3.5 rounded-xl bg-[#0d0e12] border border-white/10 space-y-3">
            <div className="inline-flex p-0.5 rounded-lg bg-[#16171d] border border-white/10">
              <button
                type="button"
                onClick={() => setNewAccType('bank')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                  newAccType === 'bank' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400'
                }`}
              >
                Bank Transfer
              </button>
              <button
                type="button"
                onClick={() => setNewAccType('upi')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                  newAccType === 'upi' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400'
                }`}
              >
                UPI ID
              </button>
            </div>

            {newAccType === 'bank' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Bank Name"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="h-10 px-3 rounded-lg bg-[#14151b] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  placeholder="Account Holder Name"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  className="h-10 px-3 rounded-lg bg-[#14151b] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  placeholder="Bank Account Number"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="h-10 px-3 rounded-lg bg-[#14151b] border border-white/10 font-mono text-xs text-white focus:outline-none focus:border-amber-500"
                />
                <input
                  type="text"
                  placeholder="IFSC Code"
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  className="h-10 px-3 rounded-lg bg-[#14151b] border border-white/10 font-mono text-xs text-white uppercase focus:outline-none focus:border-amber-500"
                />
              </div>
            ) : (
              <input
                type="text"
                placeholder="yourname@okaxis"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#14151b] border border-white/10 font-mono text-xs text-white focus:outline-none focus:border-amber-500"
              />
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddAccount(false)}
                className="min-h-[36px] px-3 rounded-lg text-xs text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePayoutAccount}
                className="min-h-[36px] px-4 rounded-lg bg-amber-500 hover:bg-amber-600 text-zinc-950 text-xs font-semibold"
              >
                Save Account
              </button>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={submitWithdrawal} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">
            Withdrawal Amount (INR)
          </label>
          <input
            type="number"
            min={10}
            max={50000}
            required
            value={wdAmount}
            onChange={(e) => setWdAmount(e.target.value)}
            className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white focus:outline-none focus:border-amber-500 tabular-nums"
          />
          <p className="mt-1 text-[11px] font-mono text-zinc-400">
            Available: {formatInrFromCents(user.balance_cents)}
          </p>
        </div>

        {wdMsg && (
          <div
            className={`px-3.5 py-2.5 rounded-lg text-xs font-medium border ${
              wdMsg.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            {wdMsg.text}
          </div>
        )}

        <button
          type="submit"
          disabled={wdBusy}
          className="w-full min-h-[44px] rounded-lg aviator-btn-cashout text-zinc-950 text-sm font-bold disabled:opacity-60"
        >
          {wdBusy ? 'Submitting...' : 'Request Withdrawal'}
        </button>
      </form>
    </section>
  );

  const renderTxTable = (title: string, rows: TransactionRecord[], showFilter = false) => (
    <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold text-white">{title}</h2>
        {showFilter && (
          <div className="inline-flex p-0.5 rounded-lg bg-[#0d0e12] border border-white/10">
            {(['all', 'deposit', 'withdrawal'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setTxFilter(f)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize ${
                  txFilter === f ? 'bg-[#262834] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {f === 'all' ? 'All' : f === 'deposit' ? 'Deposits' : 'Withdrawals'}
              </button>
            ))}
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-zinc-400">
          {loading ? 'Loading records...' : 'No transactions recorded yet.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Method / Ref</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {rows.map((tx) => (
                <tr key={tx.tx_uuid} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-medium capitalize text-white whitespace-nowrap">
                    {tx.tx_type}
                  </td>
                  <td className="px-4 py-3 text-zinc-400 whitespace-nowrap">
                    <span className="block text-xs text-zinc-300">{tx.method || '—'}</span>
                    <span className="font-mono text-[11px] text-zinc-500">{tx.reference || '—'}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                    <span
                      className={
                        tx.tx_type === 'deposit' ? 'text-emerald-400' : 'text-amber-400'
                      }
                    >
                      {tx.tx_type === 'deposit' ? '+' : '-'}
                      {formatInrFromCents(Math.abs(tx.amount_cents))}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <StatusBadge status={tx.status} />
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400 whitespace-nowrap">
                    {formatDateTime(tx.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  return (
    <AppShell>
      <div className="max-w-[1400px] mx-auto px-4 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">{pageTitle}</h1>
            <p className="text-sm text-zinc-400 mt-1">
              {mode === 'deposit'
                ? 'Submit UPI or Bank UTR receipts for wallet top-up verification.'
                : mode === 'withdrawal'
                  ? 'Manage saved payout destinations and submit withdrawal requests.'
                  : 'Track your wallet balance, deposits, withdrawals, and betting activity.'}
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-lg bg-[#e50924] hover:bg-[#c80820] text-white text-sm font-semibold transition-colors"
          >
            Play Aviator
          </Link>
        </div>

        {/* KPI Cards on /dashboard */}
        {mode === 'dashboard' && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              {
                label: 'Available Real Balance',
                value: formatInrFromCents(summary?.balance_cents ?? user.balance_cents),
                color: 'text-emerald-400',
              },
              {
                label: 'Total Deposited',
                value: formatInrFromCents(summary?.total_deposited_cents ?? 0),
                color: 'text-white',
              },
              {
                label: 'Total Wagered',
                value: formatInrFromCents(summary?.total_wagered_cents ?? 0),
                color: 'text-white',
              },
              {
                label: 'Total Won',
                value: formatInrFromCents(summary?.total_won_cents ?? 0),
                color: 'text-[#38bdf8]',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="bg-[#14151b] border border-white/10 rounded-xl p-4"
              >
                <p className="text-xs text-zinc-400 font-medium">{kpi.label}</p>
                <p className={`mt-1.5 font-mono text-lg sm:text-2xl font-bold tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Dedicated /deposit view: ONLY Deposit form + Deposit History */}
        {mode === 'deposit' && (
          <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-6 items-start">
            {DepositPanel}
            {renderTxTable('Deposit History', depositHistoryRows)}
          </div>
        )}

        {/* Dedicated /withdrawal view: ONLY Withdrawal form + Withdrawal History */}
        {mode === 'withdrawal' && (
          <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-6 items-start">
            {WithdrawalPanel}
            {renderTxTable('Withdrawal History', withdrawalHistoryRows)}
          </div>
        )}

        {/* Full /dashboard view: Deposit & Withdrawal side-by-side + Mixed All Transactions */}
        {mode === 'dashboard' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {DepositPanel}
              {WithdrawalPanel}
            </div>
            {renderTxTable('All Transactions (Deposit & Withdrawal)', mixedHistoryRows, true)}
          </>
        )}
      </div>
    </AppShell>
  );
}
