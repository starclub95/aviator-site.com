import React from 'react';
import { AppShell } from '../components/AppShell';

export function CompliancePage() {
  return (
    <AppShell>
      <div className="max-w-[900px] mx-auto px-4 py-8 space-y-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
          Compliance &amp; Fairness Overview
        </h1>
        <div className="bg-[#14151b] border border-white/10 rounded-2xl p-6 space-y-4 text-sm text-zinc-300 leading-relaxed">
          <section className="space-y-1.5">
            <h2 className="font-display text-base font-bold text-white">Server-Authoritative Rounds</h2>
            <p className="text-zinc-400">
              Every round serial number and crash multiplier is resolved on the server before takeoff and synchronized across all connected clients over WebSocket.
            </p>
          </section>
          <section className="space-y-1.5 pt-3 border-t border-white/8">
            <h2 className="font-display text-base font-bold text-white">18+ Age &amp; KYC Policy</h2>
            <p className="text-zinc-400">
              Accounts are restricted to adults aged 18 years or older. Withdrawals require completed KYC verification matching your legal identity and payout destination.
            </p>
          </section>
          <section className="space-y-1.5 pt-3 border-t border-white/8">
            <h2 className="font-display text-base font-bold text-white">Security &amp; Auditability</h2>
            <p className="text-zinc-400">
              All deposits, withdrawals, wagers, cash-outs, refunds, and referral commissions are logged immutably with timestamps and balance reconciliation records.
            </p>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
