import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, getSupabaseAdmin, isValidUuid, UserProfile } from './store.ts';

// Ephemeral fallback secret stored only in memory if SESSION_SECRET env var isn't supplied
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface AuthPayload {
  userId: number;
  userUuid: string;
  role: 'player' | 'admin';
  adminUnlocked?: boolean;
  exp: number;
}

export interface AuthedRequest extends Request {
  auth?: AuthPayload;
  user?: UserProfile;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64').toString('utf8');
}

export function signToken(payload: Omit<AuthPayload, 'exp'>): string {
  const fullPayload: AuthPayload = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`av1.${encoded}`)
    .digest();
  return `av1.${encoded}.${base64UrlEncode(sig)}`;
}

export function verifyToken(token: string): AuthPayload | null {
  try {
    if (!token.startsWith('av1.')) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [, encoded, sigPart] = parts;
    const expectedSig = base64UrlEncode(
      crypto
        .createHmac('sha256', SESSION_SECRET)
        .update(`av1.${encoded}`)
        .digest()
    );
    const a = Buffer.from(sigPart);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(base64UrlDecode(encoded)) as AuthPayload;
    if (!payload || typeof payload.userId !== 'number' || typeof payload.exp !== 'number') {
      return null;
    }
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function sanitizeUser(user: UserProfile) {
  const wallet = db.getWallet(user.id);
  return {
    id: user.id,
    user_uuid: user.user_uuid,
    auth_uid: user.auth_uid,
    email: user.email,
    username: user.username,
    role: user.role,
    kyc_status: user.kyc_status,
    age_verified: user.age_verified,
    full_name: user.full_name,
    mobile_number: user.mobile_number,
    country: user.country,
    referral_code: user.referral_code,
    referred_by_user_id: user.referred_by_user_id,
    self_excluded_until: user.self_excluded_until,
    is_suspended: user.is_suspended,
    created_at: user.created_at,
    last_login_at: user.last_login_at,
    balance_cents: wallet.balance_cents,
    currency: wallet.currency,
  };
}

export function resolveAuthFromToken(token: string | null): { auth: AuthPayload; user: UserProfile } | null {
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  const user = db.getUserById(payload.userId);
  if (!user || user.is_suspended) return null;
  return { auth: payload, user };
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  // First try HMAC av1 token
  const local = resolveAuthFromToken(token);
  if (local) {
    req.auth = local.auth;
    req.user = local.user;
    next();
    return;
  }

  // Try Supabase Auth JWT if configured
  const sb = getSupabaseAdmin();
  if (sb) {
    try {
      const { data, error } = await sb.auth.getUser(token);
      if (!error && data?.user && isValidUuid(data.user.id)) {
        const user = db.getUserByUuid(data.user.id) || (data.user.email ? db.getUserByEmail(data.user.email) : undefined);
        if (user && !user.is_suspended) {
          req.user = user;
          req.auth = {
            userId: user.id,
            userUuid: user.user_uuid,
            role: user.role,
            exp: Date.now() + 3600000,
          };
          next();
          return;
        }
      }
    } catch {
      // fall through to 401
    }
  }

  res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
}

export function isAdminEnvPasscodeSet(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE?.trim());
}

export function getSavedAdminPasscodeHash(): string | null {
  const val = db.getSetting<string>('admin_passcode_hash');
  return typeof val === 'string' && val.includes(':') ? val : null;
}

export function getAdminSetupStatus() {
  const envConfigured = isAdminEnvPasscodeSet();
  const claimedHash = getSavedAdminPasscodeHash();
  return {
    envConfigured,
    isClaimed: envConfigured || Boolean(claimedHash),
    needsFirstRunClaim: !envConfigured && !claimedHash,
  };
}

export function verifyAdminPasscode(passcode: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPass);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  const savedHash = getSavedAdminPasscodeHash();
  if (!savedHash) return false;
  return verifyPassword(passcode, savedHash);
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const adminHeader = req.headers['x-admin-token'];
    let adminTokenUnlocked = false;
    if (typeof adminHeader === 'string' && adminHeader.startsWith('av1.')) {
      const parsed = verifyToken(adminHeader);
      if (parsed && parsed.userId === user.id && parsed.adminUnlocked) {
        adminTokenUnlocked = true;
      }
    }

    if (user.role === 'admin' || req.auth?.adminUnlocked || adminTokenUnlocked) {
      next();
      return;
    }
    res.status(403).json({ error: 'Admin access required.' });
  });
}

export function resolveReferralInviterId(rawCode: unknown): {
  inviterId: number | null;
  error: string | null;
} {
  if (rawCode === undefined || rawCode === null || String(rawCode).trim() === '') {
    return { inviterId: null, error: null };
  }
  const code = String(rawCode).trim().toUpperCase();
  const inviter = db.getUserByReferralCode(code);
  if (!inviter) {
    return {
      inviterId: null,
      error: 'अमान्य रेफरल कोड (Invalid referral code).',
    };
  }
  return { inviterId: inviter.id, error: null };
}
