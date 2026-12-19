import crypto from 'crypto';
import { db, PaymentRequestRecord } from './store.ts';

// 3-tier referral commission rates in basis points (1% = 100 bps)
const DEPOSIT_RATES_BPS: Record<1 | 2 | 3, number> = {
  1: 500, // 5%
  2: 200, // 2%
  3: 100, // 1%
};

const WAGER_RATES_BPS: Record<1 | 2 | 3, number> = {
  1: 100, // 1%
  2: 50,  // 0.5%
  3: 25,  // 0.25%
};

export function awardTeamCommissionsTx(input: {
  sourceUserId: number;
  eventType: 'deposit' | 'wager';
  baseAmountCents: number;
  referenceTxUuid?: string | null;
}) {
  if (input.baseAmountCents <= 0) return [];
  const sourceUser = db.getUserById(input.sourceUserId);
  if (!sourceUser) return [];

  const rates = input.eventType === 'deposit' ? DEPOSIT_RATES_BPS : WAGER_RATES_BPS;
  const awarded = [];

  let currentInviterId = sourceUser.referred_by_user_id;
  for (const level of [1, 2, 3] as const) {
    if (!currentInviterId) break;
    const beneficiary = db.getUserById(currentInviterId);
    if (!beneficiary || beneficiary.id === sourceUser.id) break;

    const rateBps = rates[level];
    const commissionCents = Math.floor((input.baseAmountCents * rateBps) / 10000);
    if (commissionCents > 0) {
      const rec = db.addCommission({
        beneficiary_user_id: beneficiary.id,
        source_user_id: sourceUser.id,
        source_username: sourceUser.username,
        level,
        event_type: input.eventType,
        base_amount_cents: input.baseAmountCents,
        rate_bps: rateBps,
        commission_cents: commissionCents,
        status: 'unclaimed',
        reference_tx_uuid: input.referenceTxUuid ?? null,
      });
      awarded.push(rec);
    }
    currentInviterId = beneficiary.referred_by_user_id;
  }

  return awarded;
}

export function validateScreenshotDataUrl(dataUrl: unknown): string | null {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) return null;
  const trimmed = dataUrl.trim();
  const allowed = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
  if (!allowed.test(trimmed)) return null;
  // Cap around ~3.5 MB encoded string
  if (trimmed.length > 3_500_000) return null;
  return trimmed;
}

export function createDepositRequest(input: {
  userId: number;
  amountInr: number;
  method: string;
  utrNumber: string;
  screenshotDataUrl?: string | null;
}): { ok: true; request: PaymentRequestRecord } | { ok: false; error: string } {
  const amount = Number(input.amountInr);
  if (!Number.isFinite(amount) || amount < 5 || amount > 50000) {
    return { ok: false, error: 'Deposit amount must be between ₹5 and ₹50,000 per request.' };
  }

  const utr = String(input.utrNumber || '').trim().toUpperCase();
  if (utr.length < 6 || utr.length > 40 || !/^[A-Z0-9-]+$/.test(utr)) {
    return { ok: false, error: 'Please enter a valid UTR / Transaction Reference Number (6–40 characters).' };
  }

  // Prevent duplicate UTR submissions
  const duplicate = db.paymentRequests.find(
    (r) => r.request_type === 'deposit' && r.utr_number && r.utr_number.toUpperCase() === utr
  );
  if (duplicate) {
    return { ok: false, error: 'This UTR number has already been submitted.' };
  }

  let validatedScreenshot: string | null = null;
  if (input.screenshotDataUrl) {
    validatedScreenshot = validateScreenshotDataUrl(input.screenshotDataUrl);
    if (!validatedScreenshot) {
      return { ok: false, error: 'Screenshot must be a valid PNG, JPG, or WEBP image under 2.5 MB.' };
    }
  }

  const amountCents = Math.round(amount * 100);
  const txUuid = crypto.randomUUID();
  const method = String(input.method || 'UPI / BANK TRANSFER').trim().slice(0, 60);

  const reqRec = db.createPaymentRequest({
    userId: input.userId,
    requestType: 'deposit',
    amountCents,
    method,
    utrNumber: utr,
    screenshotDataUrl: validatedScreenshot,
    txUuid,
  });

  db.recordTransactionOnly({
    userId: input.userId,
    txType: 'deposit',
    amountCents,
    status: 'pending',
    method,
    reference: utr,
    notes: 'Pending admin verification',
    txUuid,
    metadata: {
      has_screenshot: Boolean(validatedScreenshot),
      request_type: 'deposit',
    },
  });

  return { ok: true, request: reqRec };
}

export function createWithdrawalRequest(input: {
  userId: number;
  amountInr: number;
  method: string;
  payoutDetails: Record<string, unknown>;
}): { ok: true; request: PaymentRequestRecord; balanceCents: number } | { ok: false; error: string } {
  const user = db.getUserById(input.userId);
  if (!user) return { ok: false, error: 'User not found.' };

  if (user.kyc_status !== 'verified') {
    return { ok: false, error: 'Please complete KYC verification in your Profile before withdrawing.' };
  }

  const amount = Number(input.amountInr);
  if (!Number.isFinite(amount) || amount < 10 || amount > 50000) {
    return { ok: false, error: 'Withdrawal amount must be between ₹10 and ₹50,000 per request.' };
  }

  const amountCents = Math.round(amount * 100);
  const wallet = db.getWallet(input.userId);
  if (wallet.balance_cents < amountCents) {
    return { ok: false, error: 'Insufficient wallet balance for this withdrawal.' };
  }

  const method = String(input.method || 'Bank Transfer').trim().slice(0, 60);
  const txUuid = crypto.randomUUID();
  const ref = `WD-${Date.now().toString(36).toUpperCase()}`;

  // Reserve funds immediately by deducting into pending transaction
  const { wallet: updatedWallet } = db.applyWalletDelta({
    userId: input.userId,
    deltaCents: -amountCents,
    txType: 'withdrawal',
    status: 'pending',
    method,
    reference: ref,
    notes: 'Withdrawal reserved pending admin approval',
    metadata: { payout_details: input.payoutDetails },
    txUuid,
  });

  const reqRec = db.createPaymentRequest({
    userId: input.userId,
    requestType: 'withdrawal',
    amountCents,
    method,
    utrNumber: ref,
    payoutDetails: input.payoutDetails,
    txUuid,
  });

  return { ok: true, request: reqRec, balanceCents: updatedWallet.balance_cents };
}

export function confirmPaymentRequest(
  txUuid: string,
  adminUserId: number,
  adminName: string,
  adminNote?: string
): { ok: true; request: PaymentRequestRecord } | { ok: false; error: string } {
  const rec = db.paymentRequests.find((r) => r.tx_uuid === txUuid);
  if (!rec) return { ok: false, error: 'Payment request not found.' };
  if (rec.status !== 'pending') {
    return { ok: false, error: `Request is already ${rec.status}.` };
  }

  const now = new Date().toISOString();
  rec.status = 'confirmed';
  rec.reviewed_by = adminUserId;
  rec.reviewed_at = now;
  rec.admin_note = adminNote?.trim() || 'Confirmed by admin';

  const tx = db.transactions.find((t) => t.tx_uuid === txUuid);

  if (rec.request_type === 'deposit') {
    const { wallet } = db.applyWalletDelta({
      userId: rec.user_id,
      deltaCents: rec.amount_cents,
      txType: 'deposit',
      status: 'completed',
      method: rec.method,
      reference: rec.utr_number,
      notes: rec.admin_note,
      metadata: { approved_from_request: txUuid },
    });
    if (tx) {
      tx.status = 'completed';
      tx.balance_after_cents = wallet.balance_cents;
      tx.notes = rec.admin_note;
      tx.updated_at = now;
    }
    // Award 3-tier referral commissions on confirmed deposits
    awardTeamCommissionsTx({
      sourceUserId: rec.user_id,
      eventType: 'deposit',
      baseAmountCents: rec.amount_cents,
      referenceTxUuid: txUuid,
    });
  } else {
    // Withdrawal was already deducted when queued; mark completed
    if (tx) {
      tx.status = 'completed';
      tx.notes = rec.admin_note;
      tx.updated_at = now;
    }
  }

  db.addAuditLog({
    actorUserId: adminUserId,
    actorName: adminName,
    action: `payment_${rec.request_type}_confirmed`,
    targetType: 'payment_request',
    targetId: txUuid,
    details: { amount_cents: rec.amount_cents, user_id: rec.user_id, utr: rec.utr_number },
  });

  return { ok: true, request: rec };
}

export function rejectPaymentRequest(
  txUuid: string,
  adminUserId: number,
  adminName: string,
  adminNote?: string
): { ok: true; request: PaymentRequestRecord } | { ok: false; error: string } {
  const rec = db.paymentRequests.find((r) => r.tx_uuid === txUuid);
  if (!rec) return { ok: false, error: 'Payment request not found.' };
  if (rec.status !== 'pending') {
    return { ok: false, error: `Request is already ${rec.status}.` };
  }

  const now = new Date().toISOString();
  rec.status = 'rejected';
  rec.reviewed_by = adminUserId;
  rec.reviewed_at = now;
  rec.admin_note = adminNote?.trim() || 'Rejected by admin';

  const tx = db.transactions.find((t) => t.tx_uuid === txUuid);
  if (tx) {
    tx.status = 'rejected';
    tx.notes = rec.admin_note;
    tx.updated_at = now;
  }

  // Refund reserved balance if withdrawal is rejected
  if (rec.request_type === 'withdrawal') {
    db.applyWalletDelta({
      userId: rec.user_id,
      deltaCents: rec.amount_cents,
      txType: 'refund',
      status: 'completed',
      method: rec.method,
      reference: rec.utr_number,
      notes: `Withdrawal rejected refund: ${rec.admin_note}`,
      metadata: { rejected_request: txUuid },
    });
  }

  db.addAuditLog({
    actorUserId: adminUserId,
    actorName: adminName,
    action: `payment_${rec.request_type}_rejected`,
    targetType: 'payment_request',
    targetId: txUuid,
    details: { amount_cents: rec.amount_cents, user_id: rec.user_id, note: rec.admin_note },
  });

  return { ok: true, request: rec };
}
