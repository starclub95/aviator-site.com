export type RoundPhase = 'waiting' | 'flying' | 'crashed';

export interface UserProfile {
  id: number;
  user_uuid: string;
  auth_uid: string | null;
  email: string;
  username: string;
  role: 'player' | 'admin';
  kyc_status: 'pending' | 'verified' | 'rejected';
  age_verified: boolean;
  full_name: string | null;
  mobile_number: string | null;
  country: string | null;
  referral_code: string;
  referred_by_user_id: number | null;
  self_excluded_until: string | null;
  is_suspended: boolean;
  created_at: string;
  last_login_at: string | null;
  balance_cents: number;
  currency: string;
}

export interface PublicBetItem {
  betUuid: string;
  userId: number;
  username: string;
  maskedUsername: string;
  avatarInitial: string;
  avatarColor: string;
  panelIndex: 0 | 1;
  stakeCents: number;
  autoCashout: number | null;
  status: 'placed' | 'cashed_out' | 'lost';
  cashoutMultiplier: number | null;
  payoutCents: number;
}

export interface RoundHistoryChip {
  serialNumber: number;
  multiplier: number;
  crashedAt: string | null;
}

export interface GameSnapshot {
  type?: 'state';
  serverTime: number;
  serialNumber: number;
  versionKey: string;
  phase: RoundPhase;
  phaseStartedAt: number;
  phaseEndsAt: number;
  flightStartedAt: number;
  multiplier: number;
  crashMultiplier: number | null;
  totalBets: number;
  totalWinCents: number;
  currentBets: PublicBetItem[];
  previousBets: PublicBetItem[];
  recentHistory: RoundHistoryChip[];
  onlineCount: number;
}

export interface TransactionRecord {
  id: number;
  tx_uuid: string;
  user_id: number;
  tx_type: 'deposit' | 'withdrawal' | 'bet' | 'cashout' | 'refund' | 'commission' | 'admin_adjustment';
  amount_cents: number;
  balance_after_cents: number;
  status: 'pending' | 'completed' | 'rejected' | 'cancelled';
  method: string | null;
  reference: string | null;
  notes: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface PaymentRequestRecord {
  id: number;
  tx_uuid: string;
  user_id: number;
  username?: string;
  email?: string;
  request_type: 'deposit' | 'withdrawal';
  amount_cents: number;
  method: string;
  utr_number: string | null;
  screenshot_data_url: string | null;
  payout_details: Record<string, unknown>;
  status: 'pending' | 'confirmed' | 'rejected';
  admin_note: string | null;
  reviewed_by: number | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface PayoutAccountRecord {
  id: number;
  account_uuid: string;
  user_id: number;
  payout_type: 'bank' | 'upi';
  label: string | null;
  bank_name: string | null;
  account_holder_name: string | null;
  account_number: string | null;
  ifsc_code: string | null;
  upi_id: string | null;
  created_at: string;
}

export interface BetHistoryRecord {
  id: number;
  bet_uuid: string;
  round_serial: number;
  user_id: number;
  username: string;
  panel_index: number;
  stake_cents: number;
  cashout_multiplier: number | null;
  payout_cents: number;
  status: 'placed' | 'cashed_out' | 'lost' | 'cancelled';
  auto_cashout: number | null;
  created_at: string;
}

export interface AdminSetupStatus {
  envConfigured: boolean;
  isClaimed: boolean;
  needsFirstRunClaim: boolean;
}
