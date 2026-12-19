import React, { useCallback, useEffect, useState } from 'react';
import { Check, X, Eye } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { apiRequest } from '../lib/api';
import { formatDateTime, formatInrFromCents } from '../lib/format';
import type { PaymentRequestRecord } from '../lib/types';

export function AdminPaymentsPage() {
  const [requests, setRequests] = useState<PaymentRequestRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'confirmed' | 'rejected' | 'all'>('pending');
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ requests: PaymentRequestRecord[] }>(
        `/api/admin/payment-requests?status=${statusFilter}`
      );
      setRequests(res.requests);
    } catch {
      // ignore
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (txUuid: string, action: 'confirm' | 'reject') => {
    setMsg(null);
    try {
      await apiRequest(`/api/admin/payment-requests/${txUuid}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ note: action === 'confirm' ? 'Approved by admin' : 'Rejected by admin' }),
      });
      setMsg(`Payment request ${action === 'confirm' ? 'confirmed' : 'rejected'}.`);
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Payment Approvals</h1>
            <p className="text-sm text-zinc-400">
              Inspect UTR receipts, bank/UPI details, and confirm or reject requests.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#14151b] border border-white/10">
            {(['pending', 'confirmed', 'rejected', 'all'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                  statusFilter === s ? 'bg-[#e50924] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {msg && (
          <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-300">
            {msg}
          </div>
        )}

        <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
          {requests.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-400">
              No {statusFilter === 'all' ? '' : statusFilter} payment requests found.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {requests.map((r) => (
                <div
                  key={r.tx_uuid}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold uppercase ${
                          r.request_type === 'deposit' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {r.request_type}
                      </span>
                      <span className="text-zinc-500">·</span>
                      <span className="text-white font-semibold">{r.username || `User #${r.user_id}`}</span>
                      <span className="text-zinc-500">·</span>
                      <span className="font-mono text-zinc-400">{formatDateTime(r.created_at)}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <span className="font-mono text-xl font-bold text-white tabular-nums">
                        {formatInrFromCents(r.amount_cents)}
                      </span>
                      <span className="text-xs text-zinc-400">{r.method}</span>
                      {r.utr_number && (
                        <span className="font-mono text-xs text-[#38bdf8]">UTR: {r.utr_number}</span>
                      )}
                    </div>

                    {r.request_type === 'withdrawal' && r.payout_details && (
                      <div className="text-xs font-mono text-zinc-300 bg-[#0d0e12] border border-white/8 rounded-lg px-3 py-2 inline-block">
                        {r.payout_details.payout_type === 'upi'
                          ? `UPI: ${String(r.payout_details.upi_id || '')}`
                          : `${String(r.payout_details.bank_name || '')} · ${String(
                              r.payout_details.account_holder_name || ''
                            )} · ${String(r.payout_details.account_number || '')} · IFSC ${String(
                              r.payout_details.ifsc_code || ''
                            )}`}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {r.screenshot_data_url && (
                      <button
                        type="button"
                        onClick={() => setPreviewImg(r.screenshot_data_url)}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[#0d0e12] border border-white/15 text-xs font-semibold text-zinc-200 hover:text-white"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Receipt
                      </button>
                    )}

                    {r.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => act(r.tx_uuid, 'confirm')}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3.5 rounded-lg bg-[#22a53d] hover:bg-[#1e9436] text-white text-xs font-semibold"
                        >
                          <Check className="w-4 h-4" />
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => act(r.tx_uuid, 'reject')}
                          className="inline-flex items-center gap-1 min-h-[38px] px-3.5 rounded-lg bg-[#e1273d] hover:bg-[#b8162a] text-white text-xs font-semibold"
                        >
                          <X className="w-4 h-4" />
                          Reject
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-semibold capitalize text-zinc-400 px-2">
                        {r.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Full Payment Screenshot Modal */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="max-w-3xl max-h-[90vh] bg-[#14151b] border border-white/15 rounded-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Payment Screenshot</span>
              <button
                type="button"
                onClick={() => setPreviewImg(null)}
                className="w-8 h-8 rounded-lg bg-[#0d0e12] text-zinc-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-auto flex items-center justify-center">
              <img src={previewImg} alt="Full payment receipt" className="max-h-[75vh] rounded-lg" />
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
