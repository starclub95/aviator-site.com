import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export interface UserProfile {
  id: number;
  user_uuid: string;
  auth_uid: string | null;
  email: string;
  username: string;
  password_hash: string | null;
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
}

export interface WalletRecord {
  user_id: number;
  user_uuid: string;
  balance_cents: number;
  currency: string;
  updated_at: string;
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

export interface GameVersionRecord {
  id: number;
  version_key: string;
  label: string;
  description: string | null;
  is_active: boolean;
  total_records: number;
  created_at: string;
}

export interface SerialResultRecord {
  serial_number: number;
  version_key: string;
  crash_multiplier: number;
  source: string;
  created_at: string;
}

export interface GameRoundRecord {
  serial_number: number;
  version_key: string;
  crash_multiplier: number;
  total_bets: number;
  total_staked_cents: number;
  total_payout_cents: number;
  started_at: string;
  crashed_at: string | null;
}

export interface GameHistoryRecord {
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

export interface TeamCommissionRecord {
  id: number;
  commission_uuid: string;
  beneficiary_user_id: number;
  source_user_id: number;
  source_username?: string;
  level: 1 | 2 | 3;
  event_type: 'deposit' | 'wager';
  base_amount_cents: number;
  rate_bps: number;
  commission_cents: number;
  status: 'unclaimed' | 'claimed';
  reference_tx_uuid: string | null;
  created_at: string;
  claimed_at: string | null;
}

export interface AuditLogRecord {
  id: number;
  actor_user_id: number | null;
  actor_name: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export const SERIAL_START = 202664045250;
export const SERIAL_END = 202664170249;

export function deterministicMultiplier(serial: number, versionKey = 'v1'): number {
  const hash = crypto
    .createHash('sha256')
    .update(`${versionKey}:${serial}`)
    .digest();
  const h = hash.readUInt32BE(0);
  const r = h / 0xffffffff;

  // Classic crash-game distribution with occasional high multipliers
  if (r < 0.04) return 1.00;
  if (r < 0.56) {
    // 1.01 - 1.99
    const val = 1.01 + ((r - 0.04) / 0.52) * 0.98;
    return Math.round(val * 100) / 100;
  }
  if (r < 0.90) {
    // 2.00 - 9.99
    const t = (r - 0.56) / 0.34;
    const val = 2.0 + Math.pow(t, 1.8) * 7.99;
    return Math.round(val * 100) / 100;
  }
  // 10.00 - 65.00
  const t = (r - 0.90) / 0.10;
  const val = 10.0 + Math.pow(t, 2.2) * 55.0;
  return Math.round(val * 100) / 100;
}

export function isValidUuid(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val)
  );
}

export function generateReferralCode(existing: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = 'AV';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += chars[bytes[i] % chars.length];
    }
    if (!existing.has(code)) return code;
  }
  return `AV${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

let lastUrlDiagnosis: string = 'not_checked';

function resolveSupabaseUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    lastUrlDiagnosis = 'missing';
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      lastUrlDiagnosis = 'invalid_protocol';
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'supabase.com' || parsed.pathname.includes('/dashboard/project')) {
      lastUrlDiagnosis = 'dashboard_url_paste_project_api_url';
      return null;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (cleanPath === '/rest/v1' || cleanPath.startsWith('/rest/v1/')) {
      lastUrlDiagnosis = 'normalized_stripped_rest_v1_path';
      return parsed.origin;
    }
    if (cleanPath !== '' && cleanPath !== '/') {
      lastUrlDiagnosis = 'unexpected_path';
      // For standard Supabase hosted domains, the API base is always the origin
      if (host.endsWith('.supabase.co') || host.endsWith('.supabase.in')) {
        lastUrlDiagnosis = 'normalized_stripped_extra_path';
        return parsed.origin;
      }
      return trimmed.replace(/\/+$/, '');
    }
    lastUrlDiagnosis = 'ok';
    return parsed.origin;
  } catch {
    lastUrlDiagnosis = 'invalid_url_format';
    return null;
  }
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = resolveSupabaseUrl(process.env.SUPABASE_URL);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  if (!cachedSupabase) {
    cachedSupabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedSupabase;
}

export function getSupabaseAnon(): SupabaseClient | null {
  const url = resolveSupabaseUrl(process.env.SUPABASE_URL);
  const key = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  if (!cachedSupabaseAnon) {
    cachedSupabaseAnon = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedSupabaseAnon;
}

let cachedSupabase: SupabaseClient | null = null;
let cachedSupabaseAnon: SupabaseClient | null = null;

class DataStore {
  private nextUserId = 1001;
  private nextTxId = 1;
  private nextPaymentId = 1;
  private nextPayoutId = 1;
  private nextHistoryId = 1;
  private nextCommissionId = 1;
  private nextAuditId = 1;
  private nextVersionId = 2;

  users: UserProfile[] = [];
  wallets = new Map<number, WalletRecord>();
  transactions: TransactionRecord[] = [];
  paymentRequests: PaymentRequestRecord[] = [];
  payoutAccounts: PayoutAccountRecord[] = [];
  gameVersions: GameVersionRecord[] = [
    {
      id: 1,
      version_key: 'v1',
      label: 'Primary Cycle v1',
      description: 'Default sequential 125,000-round serial curve.',
      is_active: true,
      total_records: 125000,
      created_at: new Date().toISOString(),
    },
  ];
  serialResults = new Map<string, SerialResultRecord>();
  gameRounds: GameRoundRecord[] = [];
  gameHistory: GameHistoryRecord[] = [];
  teamCommissions: TeamCommissionRecord[] = [];
  auditLogs: AuditLogRecord[] = [];
  appSettings = new Map<string, unknown>();
  loginHistory: Array<{
    id: number;
    user_id: number | null;
    email: string | null;
    event_type: string;
    ip_address: string | null;
    user_agent: string | null;
    created_at: string;
  }> = [];

  currentSerial = SERIAL_START;
  activeVersionKey = 'v1';
  cycleCount = 0;

  supabaseHydrated = false;
  supabaseLastError: string | null = null;
  supabaseErrors: Record<string, string> = {};
  supabaseErrorCodes: Record<string, string> = {};
  supabaseSerialsCount = 0;
  supabaseRoundsCount = 0;
  supabaseUsersCount = 0;
  supabaseLoginHistoryCount = 0;
  supabaseHydratedAt: string | null = null;

  private serialTableSchema: {
    serialCol: string;
    multiplierCol: string;
    hasVersionKey: boolean;
    hasSource: boolean;
    hasCreatedAt: boolean;
    detected: boolean;
  } = {
    serialCol: 'serial_number',
    multiplierCol: 'crash_multiplier',
    hasVersionKey: false,
    hasSource: false,
    hasCreatedAt: false,
    detected: false,
  };
  private hasGameStateTable = true;
  private hasPredictionsTable = true;
  private hasGameRoundsWriteCompat = true;

  constructor() {
    // Seed recent rounds for initial display immediately on boot
    const seedCount = 24;
    for (let i = seedCount; i >= 1; i--) {
      const serial = SERIAL_START + (seedCount - i);
      const mult = deterministicMultiplier(serial, 'v1');
      this.gameRounds.unshift({
        serial_number: serial,
        version_key: 'v1',
        crash_multiplier: mult,
        total_bets: 0,
        total_staked_cents: 0,
        total_payout_cents: 0,
        started_at: new Date(Date.now() - i * 20000).toISOString(),
        crashed_at: new Date(Date.now() - i * 20000 + 12000).toISOString(),
      });
    }
    this.currentSerial = SERIAL_START + seedCount;
  }

  get isSupabaseConfigured(): boolean {
    return Boolean(getSupabaseAdmin());
  }

  private serialKey(serial: number, versionKey: string): string {
    return `${versionKey}:${serial}`;
  }

  getMultiplierForSerial(serial: number, versionKey?: string): number {
    const vKey = versionKey || this.activeVersionKey;
    const imported = this.serialResults.get(this.serialKey(serial, vKey));
    if (imported) return imported.crash_multiplier;
    return deterministicMultiplier(serial, vKey);
  }

  private parsePositiveMultiplier(raw: unknown): number | null {
    const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN;
    if (Number.isFinite(num) && num >= 1) {
      return Math.round(num * 100) / 100;
    }
    return null;
  }

  private logSupabaseError(context: string, err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : String(err);
    let code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code || 'ERR')
        : 'ERR';
    const missing = this.extractMissingColumn(err);
    if (missing) code = `${code}:${missing}`;
    this.supabaseErrors[context] = msg;
    this.supabaseErrorCodes[context] = code;
    this.supabaseLastError = `${context}: ${msg}`;
    console.warn(`[Supabase] ${this.supabaseLastError} (code=${code})`);
  }

  private isMissingTableError(err: unknown): boolean {
    const msg =
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : String(err);
    return /could not find the table|relation .* does not exist/i.test(msg);
  }

  private extractMissingColumn(err: unknown): string | null {
    const msg =
      typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : '';
    const m1 = msg.match(/Could not find the '([a-zA-Z0-9_]+)' column/i);
    if (m1) return m1[1];
    const m2 = msg.match(/column\s+(?:[a-zA-Z0-9_"]+\.)?"?([a-zA-Z0-9_]+)"?\s+does not exist/i);
    if (m2) return m2[1];
    return null;
  }

  private readonly protectedColumns = new Set([
    'email',
    'username',
    'password_hash',
    'user_id',
    'balance_cents',
    'role',
    'serial_number',
    'crash_multiplier',
  ]);

  private async resilientInsert(
    sb: SupabaseClient,
    table: string,
    initialPayload: Record<string, unknown>,
    selectBack = false,
    context?: string
  ): Promise<{ data: Record<string, unknown> | null; error: unknown | null }> {
    const payload = { ...initialPayload };
    for (let attempt = 0; attempt < 10; attempt++) {
      const q = sb.from(table).insert(payload);
      const res = selectBack ? await q.select('*').single() : await q;
      if (!res.error) {
        if (context) {
          delete this.supabaseErrors[context];
          delete this.supabaseErrorCodes[context];
          if (Object.keys(this.supabaseErrors).length === 0) this.supabaseLastError = null;
        }
        return { data: (res.data as Record<string, unknown> | null) ?? null, error: null };
      }
      const missingCol = this.extractMissingColumn(res.error);
      if (missingCol && missingCol in payload && !this.protectedColumns.has(missingCol)) {
        delete payload[missingCol];
        console.warn(`[Supabase] Retrying ${table} insert without missing column '${missingCol}'`);
        continue;
      }
      return { data: null, error: res.error };
    }
    return { data: null, error: new Error(`Too many missing columns on ${table}`) };
  }

  private async resilientUpsert(
    sb: SupabaseClient,
    table: string,
    initialPayload: Record<string, unknown>,
    onConflict: string,
    context?: string
  ): Promise<{ error: unknown | null }> {
    const payload = { ...initialPayload };
    for (let attempt = 0; attempt < 10; attempt++) {
      const { error } = await sb.from(table).upsert(payload, { onConflict });
      if (!error) {
        if (context) {
          delete this.supabaseErrors[context];
          delete this.supabaseErrorCodes[context];
          if (Object.keys(this.supabaseErrors).length === 0) this.supabaseLastError = null;
        }
        return { error: null };
      }
      const missingCol = this.extractMissingColumn(error);
      if (missingCol && missingCol in payload && !this.protectedColumns.has(missingCol)) {
        delete payload[missingCol];
        console.warn(`[Supabase] Retrying ${table} upsert without missing column '${missingCol}'`);
        continue;
      }
      return { error };
    }
    return { error: new Error(`Too many missing columns on ${table}`) };
  }

  private async resilientUpdate(
    sb: SupabaseClient,
    table: string,
    matchCol: string,
    matchVal: string | number,
    initialPayload: Record<string, unknown>,
    context?: string
  ): Promise<{ error: unknown | null }> {
    const payload = { ...initialPayload };
    for (let attempt = 0; attempt < 10; attempt++) {
      if (Object.keys(payload).length === 0) return { error: null };
      const { error } = await sb.from(table).update(payload).eq(matchCol, matchVal);
      if (!error) {
        if (context) {
          delete this.supabaseErrors[context];
          delete this.supabaseErrorCodes[context];
          if (Object.keys(this.supabaseErrors).length === 0) this.supabaseLastError = null;
        }
        return { error: null };
      }
      const missingCol = this.extractMissingColumn(error);
      if (missingCol && missingCol in payload && !this.protectedColumns.has(missingCol)) {
        delete payload[missingCol];
        console.warn(`[Supabase] Retrying ${table} update without missing column '${missingCol}'`);
        continue;
      }
      return { error };
    }
    return { error: new Error(`Too many missing columns on ${table}`) };
  }

  private detectSerialSchemaFromRow(row: Record<string, unknown>) {
    const keys = Object.keys(row);
    const findKey = (candidates: string[], fallback: string): string => {
      for (const c of candidates) {
        const exact = keys.find((k) => k === c);
        if (exact) return exact;
      }
      for (const c of candidates) {
        const ci = keys.find((k) => k.toLowerCase() === c.toLowerCase());
        if (ci) return ci;
      }
      for (const c of candidates) {
        const partial = keys.find((k) => k.toLowerCase().includes(c.toLowerCase()));
        if (partial) return partial;
      }
      return fallback;
    };

    this.serialTableSchema = {
      serialCol: findKey(['serial_number', 'serial', 'round_serial', 'round_number', 'id'], 'serial_number'),
      multiplierCol: findKey(
        ['crash_multiplier', 'multiplier', 'crash_point', 'result', 'odd', 'value'],
        'crash_multiplier'
      ),
      hasVersionKey: keys.includes('version_key'),
      hasSource: keys.includes('source'),
      hasCreatedAt: keys.includes('created_at'),
      detected: true,
    };
    console.log(
      `[Supabase] Detected Real_serial_results columns: [${keys.join(', ')}] -> serial=${this.serialTableSchema.serialCol}, mult=${this.serialTableSchema.multiplierCol}, hasVersionKey=${this.serialTableSchema.hasVersionKey}`
    );
  }

  private mapSerialRow(row: Record<string, unknown>, defaultVersion: string): SerialResultRecord | null {
    const s = this.serialTableSchema;
    const rawSerial = row[s.serialCol];
    const rawMult = row[s.multiplierCol];
    const serial = typeof rawSerial === 'number' ? rawSerial : Number(String(rawSerial ?? '').replace(/[^0-9]/g, ''));
    const mult = this.parsePositiveMultiplier(rawMult);
    if (!Number.isFinite(serial) || serial <= 0 || !mult) return null;
    return {
      serial_number: Math.floor(serial),
      version_key: s.hasVersionKey && row.version_key ? String(row.version_key) : defaultVersion,
      crash_multiplier: mult,
      source: s.hasSource && row.source ? String(row.source) : 'supabase',
      created_at: s.hasCreatedAt && row.created_at ? String(row.created_at) : new Date().toISOString(),
    };
  }

  getSupabaseStatus() {
    return {
      configured: this.isSupabaseConfigured,
      urlCheck: lastUrlDiagnosis,
      anonKeyConfigured: Boolean(process.env.SUPABASE_ANON_KEY?.trim()),
      serviceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
      hydrated: this.supabaseHydrated,
      hydratedAt: this.supabaseHydratedAt,
      serialsCount: this.supabaseSerialsCount,
      cachedSerialsCount: this.serialResults.size,
      roundsCount: this.supabaseRoundsCount,
      usersCount: this.supabaseUsersCount,
      loginHistoryCount: this.supabaseLoginHistoryCount,
      serialSchema: this.serialTableSchema.detected
        ? {
            serialCol: this.serialTableSchema.serialCol,
            multiplierCol: this.serialTableSchema.multiplierCol,
            hasVersionKey: this.serialTableSchema.hasVersionKey,
          }
        : null,
      lastError: this.supabaseLastError,
      errors: this.supabaseErrors,
    };
  }

  getPublicSupabaseStatus() {
    return {
      configured: this.isSupabaseConfigured,
      urlCheck: lastUrlDiagnosis,
      hydrated: this.supabaseHydrated,
      serialsCount: this.supabaseSerialsCount,
      cachedSerialsCount: this.serialResults.size,
      roundsCount: this.supabaseRoundsCount,
      usersCount: this.supabaseUsersCount,
      hasError: Boolean(this.supabaseLastError),
      serialSchema: this.serialTableSchema.detected
        ? {
            serialCol: this.serialTableSchema.serialCol,
            multiplierCol: this.serialTableSchema.multiplierCol,
            hasVersionKey: this.serialTableSchema.hasVersionKey,
          }
        : null,
    };
  }

  async hydrateFromSupabase(): Promise<void> {
    const sb = getSupabaseAdmin();
    if (!sb) {
      this.supabaseHydrated = false;
      return;
    }

    this.supabaseLastError = null;
    this.supabaseErrors = {};
    try {
      // 1. Load game_versions
      const { data: versions, error: verErr } = await sb
        .from('game_versions')
        .select('*')
        .order('id', { ascending: true });
      if (verErr) {
        this.logSupabaseError('game_versions', verErr);
      } else if (versions && versions.length > 0) {
        this.gameVersions = versions.map((v) => ({
          id: Number(v.id),
          version_key: String(v.version_key),
          label: String(v.label),
          description: v.description ?? null,
          is_active: Boolean(v.is_active),
          total_records: Number(v.total_records || 0),
          created_at: String(v.created_at),
        }));
        const active = this.gameVersions.find((v) => v.is_active);
        if (active) this.activeVersionKey = active.version_key;
      }

      // 2. Load game_state (optional table)
      let stateRow: Record<string, unknown> | null = null;
      const { data: stateData, error: stateErr } = await sb
        .from('game_state')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (stateErr) {
        if (this.isMissingTableError(stateErr)) {
          this.hasGameStateTable = false;
        } else {
          this.logSupabaseError('game_state', stateErr);
        }
      } else if (stateData) {
        stateRow = stateData as Record<string, unknown>;
        const s = Number(stateRow.current_serial);
        if (Number.isFinite(s) && s >= SERIAL_START && s <= SERIAL_END) {
          this.currentSerial = Math.floor(s);
        }
        if (typeof stateRow.active_version_key === 'string' && stateRow.active_version_key.trim()) {
          this.activeVersionKey = stateRow.active_version_key.trim();
        }
        if (Number.isFinite(Number(stateRow.cycle_count))) {
          this.cycleCount = Math.max(0, Math.floor(Number(stateRow.cycle_count)));
        }
      }

      // 3. Load recent Real_game_rounds
      const { data: rounds, error: roundsErr, count: roundsCount } = await sb
        .from('Real_game_rounds')
        .select('*', { count: 'exact' })
        .order('serial_number', { ascending: false })
        .limit(100);
      if (roundsErr) {
        this.logSupabaseError('Real_game_rounds', roundsErr);
      } else {
        this.supabaseRoundsCount = roundsCount ?? (rounds?.length || 0);
        if (rounds && rounds.length > 0) {
          const parsedRounds: GameRoundRecord[] = [];
          for (const r of rounds) {
            const mult = this.parsePositiveMultiplier(r.crash_multiplier);
            const serial = Number(r.serial_number);
            if (!mult || !Number.isFinite(serial)) continue;
            parsedRounds.push({
              serial_number: Math.floor(serial),
              version_key: String(r.version_key || this.activeVersionKey),
              crash_multiplier: mult,
              total_bets: Number(r.total_bets || 0),
              total_staked_cents: Number(r.total_staked_cents || 0),
              total_payout_cents: Number(r.total_payout_cents || 0),
              started_at: String(r.started_at || new Date().toISOString()),
              crashed_at: r.crashed_at ? String(r.crashed_at) : null,
            });
          }
          if (parsedRounds.length > 0) {
            this.gameRounds = parsedRounds;
            if (!stateRow && parsedRounds[0].serial_number >= SERIAL_START && parsedRounds[0].serial_number < SERIAL_END) {
              this.currentSerial = parsedRounds[0].serial_number + 1;
            }
          }
        }
      }

      // 4. Inspect Real_serial_results schema, count rows, and warm cache around current serial window
      const { data: sampleRows, error: sampleErr, count: serialCount } = await sb
        .from('Real_serial_results')
        .select('*', { count: 'exact' })
        .limit(1);
      if (sampleErr) {
        this.logSupabaseError('Real_serial_results(inspect)', sampleErr);
      } else {
        this.supabaseSerialsCount = serialCount ?? 0;
        if (sampleRows && sampleRows.length > 0) {
          this.detectSerialSchemaFromRow(sampleRows[0] as Record<string, unknown>);
          const s = this.serialTableSchema;
          const { data: serialRows, error: rowsErr } = await sb
            .from('Real_serial_results')
            .select('*')
            .gte(s.serialCol, this.currentSerial - 25)
            .lte(s.serialCol, this.currentSerial + 200)
            .order(s.serialCol, { ascending: true })
            .limit(250);
          if (rowsErr) {
            this.logSupabaseError('Real_serial_results(window)', rowsErr);
          } else if (serialRows) {
            for (const raw of serialRows) {
              const rec = this.mapSerialRow(raw as Record<string, unknown>, this.activeVersionKey);
              if (!rec) continue;
              this.serialResults.set(this.serialKey(rec.serial_number, rec.version_key), rec);
            }
          }

          // Also replace initial deterministic history preview with Real_serial_results if no Real_game_rounds saved yet
          if (this.supabaseRoundsCount === 0 && this.serialResults.size > 0) {
            const hydratedRounds: GameRoundRecord[] = [];
            for (let i = 24; i >= 1; i--) {
              const serial = this.currentSerial - i;
              const rec = this.serialResults.get(this.serialKey(serial, this.activeVersionKey));
              if (rec) {
                hydratedRounds.unshift({
                  serial_number: rec.serial_number,
                  version_key: rec.version_key,
                  crash_multiplier: rec.crash_multiplier,
                  total_bets: 0,
                  total_staked_cents: 0,
                  total_payout_cents: 0,
                  started_at: new Date(Date.now() - i * 20000).toISOString(),
                  crashed_at: new Date(Date.now() - i * 20000 + 12000).toISOString(),
                });
              }
            }
            if (hydratedRounds.length > 0) {
              this.gameRounds = hydratedRounds;
            }
          }

          console.log(
            `[Supabase] Hydrated Real_serial_results count=${this.supabaseSerialsCount}, cached=${this.serialResults.size}, rounds=${this.supabaseRoundsCount}, currentSerial=${this.currentSerial}`
          );
        } else {
          console.log(
            `[Supabase] Connected, Real_serial_results is empty (0 rows), rounds=${this.supabaseRoundsCount}`
          );
        }
      }

      // 5. Hydrate users_profiles, Real_wallets, and login_history
      await this.refreshUsersFromSupabase();

      const { data: logins, error: loginErr, count: loginCount } = await sb
        .from('login_history')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .limit(200);
      if (loginErr) {
        this.logSupabaseError('login_history', loginErr);
      } else {
        this.supabaseLoginHistoryCount = loginCount ?? (logins?.length || 0);
        if (logins && logins.length > 0) {
          this.loginHistory = logins.map((l) => ({
            id: Number(l.id || 0),
            user_id: l.user_id !== null && l.user_id !== undefined ? Number(l.user_id) : null,
            email: l.email ? String(l.email) : null,
            event_type: String(l.event_type || 'login'),
            ip_address: l.ip_address ? String(l.ip_address) : null,
            user_agent: l.user_agent ? String(l.user_agent) : null,
            created_at: String(l.created_at || new Date().toISOString()),
          }));
        }
      }

      this.supabaseHydrated = true;
      this.supabaseHydratedAt = new Date().toISOString();
    } catch (err) {
      this.logSupabaseError('hydrateFromSupabase', err);
      this.supabaseHydrated = false;
    }
  }

  async resolveMultiplierForSerial(serial: number, versionKey?: string): Promise<number> {
    const vKey = versionKey || this.activeVersionKey;
    const local = this.serialResults.get(this.serialKey(serial, vKey));
    if (local) return local.crash_multiplier;

    const sb = getSupabaseAdmin();
    if (sb) {
      try {
        const s = this.serialTableSchema;
        let query = sb.from('Real_serial_results').select('*').eq(s.serialCol, serial);
        if (s.hasVersionKey) {
          query = query.eq('version_key', vKey);
        }
        const { data, error } = await query.maybeSingle();
        if (error) {
          this.logSupabaseError('Real_serial_results(lookup)', error);
        } else if (data) {
          const rec = this.mapSerialRow(data as Record<string, unknown>, vKey);
          if (rec) {
            this.serialResults.set(this.serialKey(serial, vKey), rec);
            return rec.crash_multiplier;
          }
        }

        if (this.hasPredictionsTable) {
          const { data: pred, error: predErr } = await sb
            .from('predictions')
            .select('predicted_multiplier')
            .eq('serial_number', serial)
            .eq('version_key', vKey)
            .maybeSingle();
          if (predErr) {
            if (this.isMissingTableError(predErr)) {
              this.hasPredictionsTable = false;
            } else {
              this.logSupabaseError('predictions(lookup)', predErr);
            }
          } else if (pred) {
            const mult = this.parsePositiveMultiplier(pred.predicted_multiplier);
            if (mult) return mult;
          }
        }
      } catch (err) {
        this.logSupabaseError('resolveMultiplierForSerial', err);
      }
    }
    return deterministicMultiplier(serial, vKey);
  }

  async querySerialResults(params: {
    versionKey: string;
    serialSearch?: number | null;
    offset: number;
    limit: number;
  }): Promise<{ results: SerialResultRecord[]; total: number; source: 'supabase' | 'local' }> {
    const sb = getSupabaseAdmin();
    const { versionKey, serialSearch, offset, limit } = params;
    const s = this.serialTableSchema;

    if (sb) {
      try {
        if (serialSearch && Number.isFinite(serialSearch)) {
          let query = sb.from('Real_serial_results').select('*').eq(s.serialCol, serialSearch);
          if (s.hasVersionKey) {
            query = query.eq('version_key', versionKey);
          }
          const { data, error } = await query.maybeSingle();
          if (error) {
            this.logSupabaseError('querySerialResults(single)', error);
          } else if (data) {
            const rec = this.mapSerialRow(data as Record<string, unknown>, versionKey);
            if (rec) {
              return {
                results: [rec],
                total: 1,
                source: 'supabase',
              };
            }
          }
        } else {
          let query = sb.from('Real_serial_results').select('*', { count: 'exact' });
          if (s.hasVersionKey) {
            query = query.eq('version_key', versionKey);
          }
          const { data, error, count } = await query
            .order(s.serialCol, { ascending: true })
            .range(offset, offset + limit - 1);
          if (error) {
            this.logSupabaseError('querySerialResults(page)', error);
          } else if (data && data.length > 0) {
            const rows: SerialResultRecord[] = [];
            for (const row of data) {
              const rec = this.mapSerialRow(row as Record<string, unknown>, versionKey);
              if (rec) rows.push(rec);
            }
            if (rows.length > 0) {
              return {
                results: rows,
                total: count ?? rows.length,
                source: 'supabase',
              };
            }
          }
        }
      } catch (err) {
        this.logSupabaseError('querySerialResults', err);
      }
    }

    // Fallback to in-memory/deterministic range
    if (serialSearch && Number.isFinite(serialSearch) && serialSearch >= SERIAL_START && serialSearch <= SERIAL_END) {
      const imported = this.serialResults.get(this.serialKey(serialSearch, versionKey));
      return {
        results: [
          {
            serial_number: serialSearch,
            version_key: versionKey,
            crash_multiplier: imported ? imported.crash_multiplier : this.getMultiplierForSerial(serialSearch, versionKey),
            source: imported ? imported.source : 'deterministic',
            created_at: imported ? imported.created_at : new Date().toISOString(),
          },
        ],
        total: 1,
        source: 'local',
      };
    }

    const startSerial = Math.min(SERIAL_END, SERIAL_START + offset);
    const results: SerialResultRecord[] = [];
    for (let i = 0; i < limit && startSerial + i <= SERIAL_END; i++) {
      const s = startSerial + i;
      const imported = this.serialResults.get(this.serialKey(s, versionKey));
      results.push({
        serial_number: s,
        version_key: versionKey,
        crash_multiplier: imported ? imported.crash_multiplier : this.getMultiplierForSerial(s, versionKey),
        source: imported ? imported.source : 'deterministic',
        created_at: imported ? imported.created_at : new Date().toISOString(),
      });
    }
    return { results, total: SERIAL_END - SERIAL_START + 1, source: 'local' };
  }

  getUserById(id: number): UserProfile | undefined {
    return this.users.find((u) => u.id === id);
  }

  getUserByEmail(email: string): UserProfile | undefined {
    const norm = email.trim().toLowerCase();
    return this.users.find((u) => u.email.toLowerCase() === norm);
  }

  getUserByUsername(username: string): UserProfile | undefined {
    const norm = username.trim().toLowerCase();
    return this.users.find((u) => u.username.toLowerCase() === norm);
  }

  getUserByReferralCode(code: string): UserProfile | undefined {
    const norm = code.trim().toUpperCase();
    return this.users.find((u) => u.referral_code.toUpperCase() === norm);
  }

  getUserByUuid(uuid: string): UserProfile | undefined {
    return this.users.find((u) => u.user_uuid === uuid);
  }

  private mapUserRow(row: Record<string, unknown>): UserProfile | null {
    const id = Number(row.id);
    const email = row.email ? String(row.email).trim().toLowerCase() : '';
    const username = row.username ? String(row.username).trim() : '';
    if (!Number.isFinite(id) || !email) return null;
    return {
      id: Math.floor(id),
      user_uuid: row.user_uuid ? String(row.user_uuid) : crypto.randomUUID(),
      auth_uid: row.auth_uid ? String(row.auth_uid) : null,
      email,
      username: username || email.split('@')[0],
      password_hash: row.password_hash ? String(row.password_hash) : null,
      role: row.role === 'admin' ? 'admin' : 'player',
      kyc_status:
        row.kyc_status === 'verified' || row.kyc_status === 'rejected' ? row.kyc_status : 'pending',
      age_verified: row.age_verified !== false,
      full_name: row.full_name ? String(row.full_name) : null,
      mobile_number: row.mobile_number ? String(row.mobile_number) : null,
      country: row.country ? String(row.country) : 'India',
      referral_code: row.referral_code ? String(row.referral_code) : generateReferralCode(new Set()),
      referred_by_user_id:
        row.referred_by_user_id !== null && row.referred_by_user_id !== undefined
          ? Number(row.referred_by_user_id)
          : null,
      self_excluded_until: row.self_excluded_until ? String(row.self_excluded_until) : null,
      is_suspended: Boolean(row.is_suspended),
      created_at: row.created_at ? String(row.created_at) : new Date().toISOString(),
      last_login_at: row.last_login_at ? String(row.last_login_at) : null,
    };
  }

  private upsertLocalUser(user: UserProfile) {
    const idx = this.users.findIndex((u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase());
    if (idx >= 0) {
      this.users[idx] = user;
    } else {
      this.users.push(user);
    }
    if (user.id >= this.nextUserId) {
      this.nextUserId = user.id + 1;
    }
  }

  async refreshUsersFromSupabase(): Promise<void> {
    const sb = getSupabaseAdmin();
    if (!sb) return;

    const { data: userRows, error: userErr, count: userCount } = await sb
      .from('users_profiles')
      .select('*', { count: 'exact' })
      .order('id', { ascending: true })
      .limit(1000);

    if (userErr) {
      this.logSupabaseError('users_profiles(select)', userErr);
    } else {
      delete this.supabaseErrors['users_profiles(select)'];
      this.supabaseUsersCount = userCount ?? (userRows?.length || 0);
      if (userRows) {
        for (const raw of userRows) {
          const mapped = this.mapUserRow(raw as Record<string, unknown>);
          if (mapped) this.upsertLocalUser(mapped);
        }
      }
    }

    const { data: walletRows, error: walletErr } = await sb
      .from('Real_wallets')
      .select('*')
      .limit(1000);
    if (walletErr) {
      this.logSupabaseError('Real_wallets(select)', walletErr);
    } else {
      delete this.supabaseErrors['Real_wallets(select)'];
      if (walletRows) {
        for (const w of walletRows) {
          const uid = Number(w.user_id);
          if (!Number.isFinite(uid)) continue;
          this.wallets.set(Math.floor(uid), {
            user_id: Math.floor(uid),
            user_uuid: w.user_uuid ? String(w.user_uuid) : crypto.randomUUID(),
            balance_cents: Number(w.balance_cents || 0),
            currency: w.currency ? String(w.currency) : 'INR',
            updated_at: w.updated_at ? String(w.updated_at) : new Date().toISOString(),
          });
        }
      }
    }
  }

  async findUserByIdentifierAsync(identifier: string): Promise<UserProfile | undefined> {
    const clean = identifier.trim();
    const isEmail = clean.includes('@');
    const local = isEmail ? this.getUserByEmail(clean) : this.getUserByUsername(clean);
    if (local) return local;

    const sb = getSupabaseAdmin();
    if (!sb) return undefined;

    try {
      const query = isEmail
        ? sb.from('users_profiles').select('*').ilike('email', clean).maybeSingle()
        : sb.from('users_profiles').select('*').ilike('username', clean).maybeSingle();
      const { data, error } = await query;
      if (error) {
        this.logSupabaseError('users_profiles(lookup)', error);
        return undefined;
      }
      if (!data) return undefined;
      const mapped = this.mapUserRow(data as Record<string, unknown>);
      if (!mapped) return undefined;
      this.upsertLocalUser(mapped);

      const { data: walletRow, error: wErr } = await sb
        .from('Real_wallets')
        .select('*')
        .eq('user_id', mapped.id)
        .maybeSingle();
      if (wErr) {
        this.logSupabaseError('Real_wallets(lookup)', wErr);
      } else if (walletRow) {
        this.wallets.set(mapped.id, {
          user_id: mapped.id,
          user_uuid: walletRow.user_uuid ? String(walletRow.user_uuid) : mapped.user_uuid,
          balance_cents: Number(walletRow.balance_cents || 0),
          currency: walletRow.currency ? String(walletRow.currency) : 'INR',
          updated_at: walletRow.updated_at ? String(walletRow.updated_at) : new Date().toISOString(),
        });
      }
      return mapped;
    } catch (err) {
      this.logSupabaseError('findUserByIdentifierAsync', err);
      return undefined;
    }
  }

  async updateLastLogin(userId: number, timestampIso: string): Promise<void> {
    const user = this.getUserById(userId);
    if (user) {
      user.last_login_at = timestampIso;
    }
    const sb = getSupabaseAdmin();
    if (!sb) return;
    try {
      const { error } = await this.resilientUpdate(
        sb,
        'users_profiles',
        'id',
        userId,
        { last_login_at: timestampIso },
        'users_profiles(last_login)'
      );
      if (error) {
        this.logSupabaseError('users_profiles(last_login)', error);
      }
    } catch (err) {
      this.logSupabaseError('users_profiles(last_login)', err);
    }
  }

  async updateUserFields(
    userId: number,
    patch: Partial<Pick<UserProfile, 'kyc_status' | 'is_suspended' | 'full_name' | 'mobile_number'>>
  ): Promise<void> {
    const sb = getSupabaseAdmin();
    if (!sb) return;
    try {
      const { error } = await this.resilientUpdate(
        sb,
        'users_profiles',
        'id',
        userId,
        patch as Record<string, unknown>,
        'users_profiles(update)'
      );
      if (error) {
        this.logSupabaseError('users_profiles(update)', error);
      }
    } catch (err) {
      this.logSupabaseError('users_profiles(update)', err);
    }
  }

  async createUser(input: {
    email: string;
    username: string;
    password_hash: string;
    role?: 'player' | 'admin';
    age_verified: boolean;
    referred_by_user_id: number | null;
    auth_uid?: string | null;
  }): Promise<{ user: UserProfile; wallet: WalletRecord; supabaseSaved: boolean }> {
    const now = new Date().toISOString();
    const existingCodes = new Set(this.users.map((u) => u.referral_code.toUpperCase()));
    const referralCode = generateReferralCode(existingCodes);
    const userUuid = isValidUuid(input.auth_uid) ? input.auth_uid : crypto.randomUUID();
    const authUid = isValidUuid(input.auth_uid) ? input.auth_uid : userUuid;

    const user: UserProfile = {
      id: this.nextUserId++,
      user_uuid: userUuid,
      auth_uid: authUid,
      email: input.email.trim().toLowerCase(),
      username: input.username.trim(),
      password_hash: input.password_hash,
      role: input.role ?? 'player',
      kyc_status: 'pending',
      age_verified: input.age_verified,
      full_name: null,
      mobile_number: null,
      country: 'India',
      referral_code: referralCode,
      referred_by_user_id: input.referred_by_user_id,
      self_excluded_until: null,
      is_suspended: false,
      created_at: now,
      last_login_at: now,
    };

    let supabaseSaved = false;
    const sb = getSupabaseAdmin();
    if (sb) {
      try {
        const insertPayload: Record<string, unknown> = {
          user_uuid: user.user_uuid,
          auth_uid: user.auth_uid,
          email: user.email,
          username: user.username,
          password_hash: user.password_hash,
          role: user.role,
          kyc_status: user.kyc_status,
          age_verified: user.age_verified,
          country: user.country,
          referral_code: user.referral_code,
          referred_by_user_id: user.referred_by_user_id,
          last_login_at: now,
        };
        const { data: dbUser, error } = await this.resilientInsert(
          sb,
          'users_profiles',
          insertPayload,
          true,
          'users_profiles(insert)'
        );
        if (error) {
          this.logSupabaseError('users_profiles(insert)', error);
        } else if (dbUser) {
          user.id = Number(dbUser.id);
          if (user.id >= this.nextUserId) {
            this.nextUserId = user.id + 1;
          }
          supabaseSaved = true;
          this.supabaseUsersCount = Math.max(this.supabaseUsersCount + 1, this.users.length + 1);

          const { error: walletErr } = await this.resilientUpsert(
            sb,
            'Real_wallets',
            {
              user_id: user.id,
              user_uuid: user.user_uuid,
              balance_cents: 0,
              currency: 'INR',
              updated_at: now,
            },
            'user_id',
            'Real_wallets(insert)'
          );
          if (walletErr) {
            this.logSupabaseError('Real_wallets(insert)', walletErr);
          }
        }
      } catch (err) {
        this.logSupabaseError('users_profiles(insert)', err);
      }
    }

    const wallet: WalletRecord = {
      user_id: user.id,
      user_uuid: user.user_uuid,
      balance_cents: 0,
      currency: 'INR',
      updated_at: now,
    };

    this.upsertLocalUser(user);
    this.wallets.set(user.id, wallet);
    return { user, wallet, supabaseSaved };
  }

  getWallet(userId: number): WalletRecord {
    let wallet = this.wallets.get(userId);
    if (!wallet) {
      const user = this.getUserById(userId);
      wallet = {
        user_id: userId,
        user_uuid: user?.user_uuid ?? crypto.randomUUID(),
        balance_cents: 0,
        currency: 'INR',
        updated_at: new Date().toISOString(),
      };
      this.wallets.set(userId, wallet);
    }
    return wallet;
  }

  applyWalletDelta(input: {
    userId: number;
    deltaCents: number;
    txType: TransactionRecord['tx_type'];
    status?: TransactionRecord['status'];
    method?: string | null;
    reference?: string | null;
    notes?: string | null;
    metadata?: Record<string, unknown>;
    txUuid?: string;
  }): { wallet: WalletRecord; transaction: TransactionRecord } {
    const wallet = this.getWallet(input.userId);
    const nextBalance = wallet.balance_cents + input.deltaCents;
    if (nextBalance < 0) {
      throw new Error('Insufficient balance');
    }
    const now = new Date().toISOString();
    wallet.balance_cents = nextBalance;
    wallet.updated_at = now;

    const tx: TransactionRecord = {
      id: this.nextTxId++,
      tx_uuid: input.txUuid ?? crypto.randomUUID(),
      user_id: input.userId,
      tx_type: input.txType,
      amount_cents: input.deltaCents,
      balance_after_cents: nextBalance,
      status: input.status ?? 'completed',
      method: input.method ?? null,
      reference: input.reference ?? null,
      notes: input.notes ?? null,
      metadata: input.metadata ?? {},
      created_at: now,
      updated_at: now,
    };
    this.transactions.unshift(tx);

    const sb = getSupabaseAdmin();
    if (sb) {
      Promise.resolve(
        sb.from('Real_wallets').update({ balance_cents: nextBalance, updated_at: now }).eq('user_id', input.userId)
      )
        .then(({ error }) => {
          if (error) this.logSupabaseError('Real_wallets(update)', error);
        })
        .catch((err) => this.logSupabaseError('Real_wallets(update)', err));
      Promise.resolve(
        sb.from('Real_transactions').insert({
          tx_uuid: tx.tx_uuid,
          user_id: tx.user_id,
          tx_type: tx.tx_type,
          amount_cents: tx.amount_cents,
          balance_after_cents: tx.balance_after_cents,
          status: tx.status,
          method: tx.method,
          reference: tx.reference,
          notes: tx.notes,
          metadata: tx.metadata,
        })
      )
        .then(({ error }) => {
          if (error) this.logSupabaseError('Real_transactions(insert)', error);
        })
        .catch((err) => this.logSupabaseError('Real_transactions(insert)', err));
    }

    return { wallet, transaction: tx };
  }

  recordTransactionOnly(input: {
    userId: number;
    txType: TransactionRecord['tx_type'];
    amountCents: number;
    status: TransactionRecord['status'];
    method?: string | null;
    reference?: string | null;
    notes?: string | null;
    metadata?: Record<string, unknown>;
    txUuid?: string;
  }): TransactionRecord {
    const wallet = this.getWallet(input.userId);
    const now = new Date().toISOString();
    const tx: TransactionRecord = {
      id: this.nextTxId++,
      tx_uuid: input.txUuid ?? crypto.randomUUID(),
      user_id: input.userId,
      tx_type: input.txType,
      amount_cents: input.amountCents,
      balance_after_cents: wallet.balance_cents,
      status: input.status,
      method: input.method ?? null,
      reference: input.reference ?? null,
      notes: input.notes ?? null,
      metadata: input.metadata ?? {},
      created_at: now,
      updated_at: now,
    };
    this.transactions.unshift(tx);
    return tx;
  }

  createPaymentRequest(input: {
    userId: number;
    requestType: 'deposit' | 'withdrawal';
    amountCents: number;
    method: string;
    utrNumber?: string | null;
    screenshotDataUrl?: string | null;
    payoutDetails?: Record<string, unknown>;
    txUuid?: string;
  }): PaymentRequestRecord {
    const now = new Date().toISOString();
    const rec: PaymentRequestRecord = {
      id: this.nextPaymentId++,
      tx_uuid: input.txUuid ?? crypto.randomUUID(),
      user_id: input.userId,
      request_type: input.requestType,
      amount_cents: input.amountCents,
      method: input.method,
      utr_number: input.utrNumber ?? null,
      screenshot_data_url: input.screenshotDataUrl ?? null,
      payout_details: input.payoutDetails ?? {},
      status: 'pending',
      admin_note: null,
      reviewed_by: null,
      reviewed_at: null,
      created_at: now,
    };
    this.paymentRequests.unshift(rec);

    // Sync to app_settings fallback key if Supabase exists
    const sb = getSupabaseAdmin();
    if (sb) {
      Promise.resolve(
        sb.from('payment_requests').insert({
          tx_uuid: rec.tx_uuid,
          user_id: rec.user_id,
          request_type: rec.request_type,
          amount_cents: rec.amount_cents,
          method: rec.method,
          utr_number: rec.utr_number,
          screenshot_data_url: rec.screenshot_data_url,
          payout_details: rec.payout_details,
          status: rec.status,
        })
      ).catch(() => {});
    }

    return rec;
  }

  addPayoutAccount(input: {
    userId: number;
    payoutType: 'bank' | 'upi';
    label?: string | null;
    bankName?: string | null;
    accountHolderName?: string | null;
    accountNumber?: string | null;
    ifscCode?: string | null;
    upiId?: string | null;
  }): PayoutAccountRecord {
    const rec: PayoutAccountRecord = {
      id: this.nextPayoutId++,
      account_uuid: crypto.randomUUID(),
      user_id: input.userId,
      payout_type: input.payoutType,
      label: input.label ?? null,
      bank_name: input.bankName ?? null,
      account_holder_name: input.accountHolderName ?? null,
      account_number: input.accountNumber ?? null,
      ifsc_code: input.ifscCode ? input.ifscCode.toUpperCase() : null,
      upi_id: input.upiId ?? null,
      created_at: new Date().toISOString(),
    };
    this.payoutAccounts.unshift(rec);

    const sb = getSupabaseAdmin();
    if (sb) {
      Promise.resolve(
        sb.from('user_payout_accounts').insert({
          account_uuid: rec.account_uuid,
          user_id: rec.user_id,
          payout_type: rec.payout_type,
          label: rec.label,
          bank_name: rec.bank_name,
          account_holder_name: rec.account_holder_name,
          account_number: rec.account_number,
          ifsc_code: rec.ifsc_code,
          upi_id: rec.upi_id,
        })
      ).catch(() => {});
    }
    return rec;
  }

  deletePayoutAccount(userId: number, accountUuid: string): boolean {
    const idx = this.payoutAccounts.findIndex(
      (a) => a.user_id === userId && a.account_uuid === accountUuid
    );
    if (idx === -1) return false;
    this.payoutAccounts.splice(idx, 1);

    const sb = getSupabaseAdmin();
    if (sb) {
      Promise.resolve(
        sb.from('user_payout_accounts').delete().eq('user_id', userId).eq('account_uuid', accountUuid)
      ).catch(() => {});
    }
    return true;
  }

  recordRound(round: GameRoundRecord) {
    const existingIdx = this.gameRounds.findIndex((r) => r.serial_number === round.serial_number);
    if (existingIdx >= 0) {
      this.gameRounds[existingIdx] = round;
    } else {
      this.gameRounds.unshift(round);
      if (this.gameRounds.length > 500) {
        this.gameRounds.pop();
      }
    }
    const sb = getSupabaseAdmin();
    if (sb) {
      if (this.hasGameRoundsWriteCompat) {
        this.resilientUpsert(
          sb,
          'Real_game_rounds',
          round as unknown as Record<string, unknown>,
          'serial_number',
          'Real_game_rounds(upsert)'
        )
          .then(({ error }) => {
            if (error) {
              const missing = this.extractMissingColumn(error);
              if (missing && this.protectedColumns.has(missing)) {
                this.hasGameRoundsWriteCompat = false;
              }
              this.logSupabaseError('Real_game_rounds(upsert)', error);
            } else {
              this.supabaseRoundsCount = Math.max(this.supabaseRoundsCount, this.gameRounds.length);
            }
          })
          .catch((err) => this.logSupabaseError('Real_game_rounds(upsert)', err));
      }

      if (this.hasGameStateTable) {
        Promise.resolve(
          sb.from('game_state').upsert(
            {
              id: 1,
              current_serial: this.currentSerial,
              active_version_key: this.activeVersionKey,
              cycle_count: this.cycleCount,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          )
        )
          .then(({ error }) => {
            if (error) {
              if (this.isMissingTableError(error)) this.hasGameStateTable = false;
              else this.logSupabaseError('game_state(upsert)', error);
            }
          })
          .catch((err) => this.logSupabaseError('game_state(upsert)', err));
      }
    }
  }

  recordBetHistory(input: Omit<GameHistoryRecord, 'id' | 'created_at'>): GameHistoryRecord {
    const rec: GameHistoryRecord = {
      ...input,
      id: this.nextHistoryId++,
      created_at: new Date().toISOString(),
    };
    this.gameHistory.unshift(rec);
    if (this.gameHistory.length > 2000) this.gameHistory.pop();

    const sb = getSupabaseAdmin();
    if (sb) {
      Promise.resolve(
        sb.from('Real_game_history').upsert({
          bet_uuid: rec.bet_uuid,
          round_serial: rec.round_serial,
          user_id: rec.user_id,
          username: rec.username,
          panel_index: rec.panel_index,
          stake_cents: rec.stake_cents,
          cashout_multiplier: rec.cashout_multiplier,
          payout_cents: rec.payout_cents,
          status: rec.status,
          auto_cashout: rec.auto_cashout,
        }, { onConflict: 'bet_uuid' })
      ).catch(() => {});
    }
    return rec;
  }

  updateBetHistory(betUuid: string, patch: Partial<GameHistoryRecord>) {
    const item = this.gameHistory.find((h) => h.bet_uuid === betUuid);
    if (item) {
      Object.assign(item, patch);
    }
    const sb = getSupabaseAdmin();
    if (sb) {
      Promise.resolve(
        sb.from('Real_game_history').update(patch).eq('bet_uuid', betUuid)
      ).catch(() => {});
    }
  }

  addCommission(input: Omit<TeamCommissionRecord, 'id' | 'commission_uuid' | 'created_at' | 'claimed_at'>) {
    const rec: TeamCommissionRecord = {
      ...input,
      id: this.nextCommissionId++,
      commission_uuid: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      claimed_at: null,
    };
    this.teamCommissions.unshift(rec);
    return rec;
  }

  addAuditLog(input: {
    actorUserId: number | null;
    actorName: string | null;
    action: string;
    targetType?: string | null;
    targetId?: string | null;
    details?: Record<string, unknown>;
  }) {
    const rec: AuditLogRecord = {
      id: this.nextAuditId++,
      actor_user_id: input.actorUserId,
      actor_name: input.actorName,
      action: input.action,
      target_type: input.targetType ?? null,
      target_id: input.targetId ?? null,
      details: input.details ?? {},
      created_at: new Date().toISOString(),
    };
    this.auditLogs.unshift(rec);
    if (this.auditLogs.length > 1000) this.auditLogs.pop();

    const sb = getSupabaseAdmin();
    if (sb) {
      Promise.resolve(
        sb.from('admin_audit_logs').insert({
          actor_user_id: rec.actor_user_id,
          actor_name: rec.actor_name,
          action: rec.action,
          target_type: rec.target_type,
          target_id: rec.target_id,
          details: rec.details,
        })
      ).catch(() => {});
    }
  }

  async logLogin(input: {
    userId: number | null;
    email: string | null;
    eventType: string;
    ipAddress: string | null;
    userAgent: string | null;
  }): Promise<void> {
    const now = new Date().toISOString();
    this.loginHistory.unshift({
      id: this.loginHistory.length + 1,
      user_id: input.userId,
      email: input.email,
      event_type: input.eventType,
      ip_address: input.ipAddress,
      user_agent: input.userAgent,
      created_at: now,
    });
    if (this.loginHistory.length > 500) this.loginHistory.pop();

    const sb = getSupabaseAdmin();
    if (sb) {
      try {
        const { error } = await this.resilientInsert(
          sb,
          'login_history',
          {
            user_id: input.userId,
            email: input.email,
            event_type: input.eventType,
            ip_address: input.ipAddress,
            user_agent: input.userAgent,
          },
          false,
          'login_history(insert)'
        );
        if (error) {
          this.logSupabaseError('login_history(insert)', error);
        } else {
          this.supabaseLoginHistoryCount++;
        }
      } catch (err) {
        this.logSupabaseError('login_history(insert)', err);
      }
    }
  }

  bulkImportSerials(
    versionKey: string,
    rows: Array<{ serial_number: number; crash_multiplier: number }>
  ): number {
    const now = new Date().toISOString();
    let count = 0;
    for (const row of rows) {
      if (!Number.isFinite(row.serial_number) || !Number.isFinite(row.crash_multiplier)) continue;
      if (row.crash_multiplier < 1) continue;
      const mult = Math.round(row.crash_multiplier * 100) / 100;
      this.serialResults.set(this.serialKey(row.serial_number, versionKey), {
        serial_number: row.serial_number,
        version_key: versionKey,
        crash_multiplier: mult,
        source: 'excel_import',
        created_at: now,
      });
      count++;
    }
    const existingVer = this.gameVersions.find((v) => v.version_key === versionKey);
    if (existingVer) {
      existingVer.total_records = Math.max(existingVer.total_records, count);
    } else {
      this.gameVersions.push({
        id: this.nextVersionId++,
        version_key: versionKey,
        label: `Imported ${versionKey}`,
        description: `Bulk uploaded serial dataset (${count} records).`,
        is_active: false,
        total_records: count,
        created_at: now,
      });
    }
    const sb = getSupabaseAdmin();
    if (sb && count > 0) {
      const s = this.serialTableSchema;
      const batchSize = 500;
      const deduped = new Map<number, Record<string, unknown>>();
      for (const row of rows) {
        if (!Number.isFinite(row.serial_number) || !Number.isFinite(row.crash_multiplier)) continue;
        if (row.crash_multiplier < 1) continue;
        const serialNum = Math.floor(row.serial_number);
        const payload: Record<string, unknown> = {
          [s.serialCol]: serialNum,
          [s.multiplierCol]: Math.round(row.crash_multiplier * 100) / 100,
        };
        if (s.hasVersionKey) payload.version_key = versionKey;
        if (s.hasSource) payload.source = 'excel_import';
        if (s.hasCreatedAt) payload.created_at = now;
        deduped.set(serialNum, payload);
      }
      const toUpsert = Array.from(deduped.values());
      Promise.resolve().then(async () => {
        for (let i = 0; i < toUpsert.length; i += batchSize) {
          const slice = toUpsert.slice(i, i + batchSize);
          const { error } = await sb
            .from('Real_serial_results')
            .upsert(slice, { onConflict: s.serialCol });
          if (error) {
            this.logSupabaseError('Real_serial_results(bulkUpsert)', error);
            break;
          }
        }
        this.supabaseSerialsCount = Math.max(this.supabaseSerialsCount, this.serialResults.size);
      });
    }
    return count;
  }

  createGameVersion(label: string, description: string, versionKey?: string): GameVersionRecord {
    const key =
      (versionKey || label)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `v${this.nextVersionId}`;
    const existing = this.gameVersions.find((v) => v.version_key === key);
    if (existing) return existing;
    const rec: GameVersionRecord = {
      id: this.nextVersionId++,
      version_key: key,
      label,
      description: description || null,
      is_active: false,
      total_records: 0,
      created_at: new Date().toISOString(),
    };
    this.gameVersions.push(rec);
    return rec;
  }

  setActiveVersion(versionKey: string): boolean {
    const found = this.gameVersions.find((v) => v.version_key === versionKey);
    if (!found) return false;
    for (const v of this.gameVersions) {
      v.is_active = v.version_key === versionKey;
    }
    this.activeVersionKey = versionKey;
    return true;
  }

  getSetting<T = unknown>(key: string): T | undefined {
    return this.appSettings.get(key) as T | undefined;
  }

  setSetting(key: string, value: unknown) {
    this.appSettings.set(key, value);
    const sb = getSupabaseAdmin();
    if (sb) {
      Promise.resolve(
        sb.from('app_settings').upsert({
          key,
          value,
          updated_at: new Date().toISOString(),
        })
      ).catch(() => {});
    }
  }
}

export const db = new DataStore();
