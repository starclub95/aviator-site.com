-- Core Aviator Crash Platform Schema for Supabase PostgreSQL

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users_profiles (
  id BIGSERIAL PRIMARY KEY,
  user_uuid UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  kyc_status TEXT NOT NULL DEFAULT 'pending' CHECK (kyc_status IN ('pending', 'verified', 'rejected')),
  age_verified BOOLEAN NOT NULL DEFAULT TRUE,
  full_name TEXT,
  mobile_number TEXT,
  country TEXT DEFAULT 'India',
  referral_code TEXT NOT NULL UNIQUE,
  referred_by_user_id BIGINT REFERENCES users_profiles(id) ON DELETE SET NULL,
  self_excluded_until TIMESTAMPTZ,
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS "Real_wallets" (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES users_profiles(id) ON DELETE CASCADE,
  user_uuid UUID NOT NULL UNIQUE,
  balance_cents BIGINT NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "Real_transactions" (
  id BIGSERIAL PRIMARY KEY,
  tx_uuid UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  user_id BIGINT NOT NULL REFERENCES users_profiles(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('deposit', 'withdrawal', 'bet', 'cashout', 'refund', 'commission', 'admin_adjustment')),
  amount_cents BIGINT NOT NULL,
  balance_after_cents BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'rejected', 'cancelled')),
  method TEXT,
  reference TEXT,
  notes TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS game_versions (
  id BIGSERIAL PRIMARY KEY,
  version_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  total_records INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "Real_serial_results" (
  serial_number BIGINT PRIMARY KEY,
  version_key TEXT NOT NULL DEFAULT 'v1',
  crash_multiplier NUMERIC(10, 2) NOT NULL,
  source TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS predictions (
  id BIGSERIAL PRIMARY KEY,
  serial_number BIGINT NOT NULL,
  version_key TEXT NOT NULL DEFAULT 'v1',
  predicted_multiplier NUMERIC(10, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(serial_number, version_key)
);

CREATE TABLE IF NOT EXISTS game_state (
  id INTEGER PRIMARY KEY DEFAULT 1,
  current_serial BIGINT NOT NULL DEFAULT 202664045250,
  active_version_key TEXT NOT NULL DEFAULT 'v1',
  cycle_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "Real_game_rounds" (
  id BIGSERIAL PRIMARY KEY,
  serial_number BIGINT NOT NULL UNIQUE,
  version_key TEXT NOT NULL DEFAULT 'v1',
  crash_multiplier NUMERIC(10, 2) NOT NULL,
  total_bets INTEGER NOT NULL DEFAULT 0,
  total_staked_cents BIGINT NOT NULL DEFAULT 0,
  total_payout_cents BIGINT NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  crashed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS "Real_game_history" (
  id BIGSERIAL PRIMARY KEY,
  bet_uuid UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  round_serial BIGINT NOT NULL,
  user_id BIGINT NOT NULL REFERENCES users_profiles(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  panel_index INTEGER NOT NULL DEFAULT 0,
  stake_cents BIGINT NOT NULL,
  cashout_multiplier NUMERIC(10, 2),
  payout_cents BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'cashed_out', 'lost', 'cancelled')),
  auto_cashout NUMERIC(10, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS team_commissions (
  id BIGSERIAL PRIMARY KEY,
  commission_uuid UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  beneficiary_user_id BIGINT NOT NULL REFERENCES users_profiles(id) ON DELETE CASCADE,
  source_user_id BIGINT NOT NULL REFERENCES users_profiles(id) ON DELETE CASCADE,
  level INTEGER NOT NULL CHECK (level IN (1, 2, 3)),
  event_type TEXT NOT NULL CHECK (event_type IN ('deposit', 'wager')),
  base_amount_cents BIGINT NOT NULL,
  rate_bps INTEGER NOT NULL,
  commission_cents BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unclaimed' CHECK (status IN ('unclaimed', 'claimed')),
  reference_tx_uuid UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users_profiles(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS login_history (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT REFERENCES users_profiles(id) ON DELETE SET NULL,
  email TEXT,
  event_type TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_users (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT UNIQUE REFERENCES users_profiles(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Primary Admin',
  passcode_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id BIGINT REFERENCES users_profiles(id) ON DELETE SET NULL,
  actor_name TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
