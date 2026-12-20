import express, { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { db, SERIAL_END, SERIAL_START } from './store.ts';
import {
  AuthedRequest,
  getAdminSetupStatus,
  hashPassword,
  requireAdmin,
  requireAuth,
  resolveReferralInviterId,
  sanitizeUser,
  signToken,
  verifyAdminPasscode,
  verifyPassword,
} from './auth.ts';
import {
  confirmPaymentRequest,
  createDepositRequest,
  createWithdrawalRequest,
  rejectPaymentRequest,
} from './paymentHelpers.ts';
import { gameEngine } from './gameEngine.ts';

const ALLOWED_EXCEL_EXT = /\.(xlsx|xls|csv)$/i;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_EXCEL_EXT.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error('Only .xlsx, .xls, or .csv files are allowed.'));
    }
  },
});

const registerSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters.')
    .max(24, 'Username must be at most 24 characters.')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username may only contain letters, numbers, and underscores.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  referralCode: z.string().optional().nullable(),
  ageVerified: z.boolean().refine((v) => v === true, 'You must confirm you are 18 years or older.'),
});

const loginSchema = z.object({
  email: z.string().min(1, 'Email or username is required.'),
  password: z.string().min(1, 'Password is required.'),
});

export function createApiRouter(): Router {
  const router = express.Router();

  // ---- Health / Status ----
  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      mode: db.isSupabaseConfigured ? 'supabase' : 'local_memory',
      serialNumber: gameEngine.serialNumber,
      activeVersionKey: db.activeVersionKey,
      adminSetup: getAdminSetupStatus(),
      supabase: db.getPublicSupabaseStatus(),
    });
  });

  // ---- Auth ----
  router.post('/auth/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }
    const { email, username, password, referralCode, ageVerified } = parsed.data;

    if (await db.findUserByIdentifierAsync(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    if (await db.findUserByIdentifierAsync(username)) {
      res.status(409).json({ error: 'This username is already taken.' });
      return;
    }

    // Strict referral code lookup rule: NEVER write referral code into user_uuid / auth_uid
    const refLookup = resolveReferralInviterId(referralCode);
    if (refLookup.error) {
      res.status(400).json({ error: refLookup.error });
      return;
    }

    const passwordHash = hashPassword(password);
    const { user, supabaseSaved } = await db.createUser({
      email,
      username,
      password_hash: passwordHash,
      role: 'player',
      age_verified: ageVerified,
      referred_by_user_id: refLookup.inviterId,
    });

    await db.logLogin({
      userId: user.id,
      email: user.email,
      eventType: 'register',
      ipAddress: req.ip || null,
      userAgent: req.headers['user-agent'] || null,
    });

    const token = signToken({
      userId: user.id,
      userUuid: user.user_uuid,
      role: user.role,
    });

    res.status(201).json({ token, user: sanitizeUser(user), supabaseSaved });
  });

  router.post('/auth/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login data.' });
      return;
    }
    const identifier = parsed.data.email.trim();
    const user = await db.findUserByIdentifierAsync(identifier);

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email/username or password.' });
      return;
    }
    if (user.is_suspended) {
      res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
      return;
    }

    const now = new Date().toISOString();
    await db.updateLastLogin(user.id, now);
    await db.logLogin({
      userId: user.id,
      email: user.email,
      eventType: 'login',
      ipAddress: req.ip || null,
      userAgent: req.headers['user-agent'] || null,
    });

    const token = signToken({
      userId: user.id,
      userUuid: user.user_uuid,
      role: user.role,
    });

    res.json({ token, user: sanitizeUser(user) });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.user!) });
  });

  router.post('/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  // ---- Game Endpoints ----
  router.get('/game/state', (_req, res) => {
    res.json(gameEngine.getSnapshot());
  });

  // Public read-only paginated Supabase Real_serial_results feed
  router.get('/results', async (req, res) => {
    const versionKey = String(req.query.versionKey || db.activeVersionKey).trim() || db.activeVersionKey;
    const search = String(req.query.serial || '').trim();
    const offset = Math.max(0, Math.floor(Number(req.query.offset || 0) || 0));
    const limit = Math.min(100, Math.max(10, Math.floor(Number(req.query.limit || 50) || 50)));

    const serialSearch = search ? Number(search.replace(/[^0-9]/g, '')) : null;
    if (search && (!serialSearch || !Number.isFinite(serialSearch))) {
      res.json({ results: [], total: 0, source: 'local' });
      return;
    }

    const payload = await db.querySerialResults({
      versionKey,
      serialSearch: serialSearch && serialSearch > 0 ? Math.floor(serialSearch) : null,
      offset,
      limit,
    });
    res.json(payload);
  });

  router.post('/game/bet', requireAuth, (req: AuthedRequest, res) => {
    const panelIndex = Number(req.body?.panelIndex) === 1 ? 1 : 0;
    const stake = Number(req.body?.stake);
    const autoCashout =
      req.body?.autoCashout !== undefined && req.body?.autoCashout !== null && req.body?.autoCashout !== ''
        ? Number(req.body.autoCashout)
        : null;

    const result = gameEngine.placeBet(req.user!.id, panelIndex, stake, autoCashout);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  router.post('/game/cancel', requireAuth, (req: AuthedRequest, res) => {
    const panelIndex = Number(req.body?.panelIndex) === 1 ? 1 : 0;
    const result = gameEngine.cancelBet(req.user!.id, panelIndex);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  router.post('/game/cashout', requireAuth, (req: AuthedRequest, res) => {
    const panelIndex = Number(req.body?.panelIndex) === 1 ? 1 : 0;
    const result = gameEngine.cashOut(req.user!.id, panelIndex);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  router.get('/game/my-bets', requireAuth, (req: AuthedRequest, res) => {
    const rows = db.gameHistory
      .filter((h) => h.user_id === req.user!.id)
      .slice(0, 100);
    res.json({ bets: rows });
  });

  // ---- Wallet & Transactions ----
  router.get('/wallet/summary', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const wallet = db.getWallet(userId);
    const txs = db.transactions.filter((t) => t.user_id === userId);
    const bets = db.gameHistory.filter((h) => h.user_id === userId);

    const totalDepositedCents = txs
      .filter((t) => t.tx_type === 'deposit' && t.status === 'completed')
      .reduce((sum, t) => sum + Math.max(0, t.amount_cents), 0);

    const totalWithdrawnCents = txs
      .filter((t) => t.tx_type === 'withdrawal' && t.status === 'completed')
      .reduce((sum, t) => sum + Math.abs(t.amount_cents), 0);

    const totalWageredCents = bets
      .filter((b) => b.status !== 'cancelled')
      .reduce((sum, b) => sum + b.stake_cents, 0);

    const totalWonCents = bets
      .filter((b) => b.status === 'cashed_out')
      .reduce((sum, b) => sum + b.payout_cents, 0);

    const depositRequests = db.paymentRequests.filter(
      (r) => r.user_id === userId && r.request_type === 'deposit'
    );
    const withdrawalRequests = db.paymentRequests.filter(
      (r) => r.user_id === userId && r.request_type === 'withdrawal'
    );

    res.json({
      balance_cents: wallet.balance_cents,
      currency: wallet.currency,
      total_deposited_cents: totalDepositedCents,
      total_withdrawn_cents: totalWithdrawnCents,
      total_wagered_cents: totalWageredCents,
      total_won_cents: totalWonCents,
      transactions: txs.slice(0, 200),
      deposit_requests: depositRequests.slice(0, 100),
      withdrawal_requests: withdrawalRequests.slice(0, 100),
    });
  });

  router.post('/wallet/deposit-request', requireAuth, (req: AuthedRequest, res) => {
    const result = createDepositRequest({
      userId: req.user!.id,
      amountInr: Number(req.body?.amount),
      method: String(req.body?.method || 'UPI / BANK TRANSFER'),
      utrNumber: String(req.body?.utrNumber || ''),
      screenshotDataUrl: req.body?.screenshotDataUrl || null,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({
      message: 'Deposit request submitted successfully. Pending admin approval.',
      request: result.request,
    });
  });

  router.post('/wallet/withdraw', requireAuth, (req: AuthedRequest, res) => {
    const payoutDetails =
      typeof req.body?.payoutDetails === 'object' && req.body?.payoutDetails !== null
        ? req.body.payoutDetails
        : {};
    const result = createWithdrawalRequest({
      userId: req.user!.id,
      amountInr: Number(req.body?.amount),
      method: String(req.body?.method || 'Bank Transfer'),
      payoutDetails,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({
      message: 'Withdrawal request submitted. Pending admin approval.',
      request: result.request,
      balance_cents: result.balanceCents,
    });
  });

  // ---- Saved Bank & UPI Accounts ----
  router.get('/wallet/payout-accounts', requireAuth, (req: AuthedRequest, res) => {
    const accounts = db.payoutAccounts.filter((a) => a.user_id === req.user!.id);
    res.json({ accounts });
  });

  router.post('/wallet/payout-accounts', requireAuth, (req: AuthedRequest, res) => {
    const payoutType = req.body?.payoutType === 'upi' ? 'upi' : 'bank';
    if (payoutType === 'upi') {
      const upiId = String(req.body?.upiId || '').trim();
      if (!upiId || !upiId.includes('@')) {
        res.status(400).json({ error: 'Please enter a valid UPI ID (e.g. name@upi).' });
        return;
      }
      const acc = db.addPayoutAccount({
        userId: req.user!.id,
        payoutType: 'upi',
        label: String(req.body?.label || 'UPI Account').trim().slice(0, 40),
        upiId,
      });
      res.status(201).json({ account: acc });
      return;
    }

    const bankName = String(req.body?.bankName || '').trim();
    const accountHolderName = String(req.body?.accountHolderName || '').trim();
    const accountNumber = String(req.body?.accountNumber || '').trim();
    const ifscCode = String(req.body?.ifscCode || '').trim().toUpperCase();

    if (!bankName || !accountHolderName || accountNumber.length < 6 || ifscCode.length < 6) {
      res.status(400).json({ error: 'Please complete all Bank Account details accurately.' });
      return;
    }

    const acc = db.addPayoutAccount({
      userId: req.user!.id,
      payoutType: 'bank',
      label: `${bankName} • ${accountNumber.slice(-4)}`,
      bankName,
      accountHolderName,
      accountNumber,
      ifscCode,
    });
    res.status(201).json({ account: acc });
  });

  router.delete('/wallet/payout-accounts/:accountUuid', requireAuth, (req: AuthedRequest, res) => {
    const deleted = db.deletePayoutAccount(req.user!.id, String(req.params.accountUuid));
    if (!deleted) {
      res.status(404).json({ error: 'Payout account not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---- Team & 3-Tier Referral Network ----
  router.get('/team/overview', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const todayStr = new Date().toISOString().slice(0, 10);

    const level1 = db.users.filter((u) => u.referred_by_user_id === userId);
    const l1Ids = new Set(level1.map((u) => u.id));
    const level2 = db.users.filter((u) => u.referred_by_user_id && l1Ids.has(u.referred_by_user_id));
    const l2Ids = new Set(level2.map((u) => u.id));
    const level3 = db.users.filter((u) => u.referred_by_user_id && l2Ids.has(u.referred_by_user_id));

    const taggedMembers = [
      ...level1.map((u) => ({ user: u, level: 1 as const })),
      ...level2.map((u) => ({ user: u, level: 2 as const })),
      ...level3.map((u) => ({ user: u, level: 3 as const })),
    ];

    const teamMemberIds = new Set(taggedMembers.map((m) => m.user.id));

    let teamTotalDepositsCents = 0;
    let teamTodayDepositsCents = 0;
    let teamTotalWagersCents = 0;
    let teamTodayWagersCents = 0;
    let activeToday = 0;

    const dailyDepositMap = new Map<string, { date: string; amountCents: number; count: number }>();

    const members = taggedMembers.map(({ user: m, level }) => {
      const mTxs = db.transactions.filter(
        (t) => t.user_id === m.id && t.tx_type === 'deposit' && t.status === 'completed'
      );
      const mBets = db.gameHistory.filter((b) => b.user_id === m.id && b.status !== 'cancelled');

      const depTotal = mTxs.reduce((s, t) => s + Math.max(0, t.amount_cents), 0);
      const depToday = mTxs
        .filter((t) => t.created_at.slice(0, 10) === todayStr)
        .reduce((s, t) => s + Math.max(0, t.amount_cents), 0);
      const wagTotal = mBets.reduce((s, b) => s + b.stake_cents, 0);
      const wagToday = mBets
        .filter((b) => b.created_at.slice(0, 10) === todayStr)
        .reduce((s, b) => s + b.stake_cents, 0);

      teamTotalDepositsCents += depTotal;
      teamTodayDepositsCents += depToday;
      teamTotalWagersCents += wagTotal;
      teamTodayWagersCents += wagToday;

      if (m.last_login_at?.slice(0, 10) === todayStr || depToday > 0 || wagToday > 0) {
        activeToday++;
      }

      for (const t of mTxs) {
        const d = t.created_at.slice(0, 10);
        const cur = dailyDepositMap.get(d) || { date: d, amountCents: 0, count: 0 };
        cur.amountCents += Math.max(0, t.amount_cents);
        cur.count++;
        dailyDepositMap.set(d, cur);
      }

      return {
        id: m.id,
        username: m.username,
        level,
        kyc_status: m.kyc_status,
        joined_at: m.created_at,
        total_deposits_cents: depTotal,
        total_wagers_cents: wagTotal,
      };
    });

    const myCommissions = db.teamCommissions.filter((c) => c.beneficiary_user_id === userId);
    const unclaimedCents = myCommissions
      .filter((c) => c.status === 'unclaimed')
      .reduce((s, c) => s + c.commission_cents, 0);
    const claimedCents = myCommissions
      .filter((c) => c.status === 'claimed')
      .reduce((s, c) => s + c.commission_cents, 0);

    const dailyDeposits = Array.from(dailyDepositMap.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    res.json({
      referral_code: req.user!.referral_code,
      total_members: teamMemberIds.size,
      level_counts: { l1: level1.length, l2: level2.length, l3: level3.length },
      active_today: activeToday,
      team_total_deposits_cents: teamTotalDepositsCents,
      team_today_deposits_cents: teamTodayDepositsCents,
      team_total_wagers_cents: teamTotalWagersCents,
      team_today_wagers_cents: teamTodayWagersCents,
      unclaimed_commission_cents: unclaimedCents,
      claimed_commission_cents: claimedCents,
      members,
      daily_deposits: dailyDeposits,
      recent_commissions: myCommissions.slice(0, 100),
    });
  });

  router.post('/team/claim-commission', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const unclaimed = db.teamCommissions.filter(
      (c) => c.beneficiary_user_id === userId && c.status === 'unclaimed'
    );
    const totalCents = unclaimed.reduce((s, c) => s + c.commission_cents, 0);
    if (totalCents <= 0) {
      res.status(400).json({ error: 'No unclaimed commission available to claim.' });
      return;
    }

    const now = new Date().toISOString();
    for (const c of unclaimed) {
      c.status = 'claimed';
      c.claimed_at = now;
    }

    const { wallet } = db.applyWalletDelta({
      userId,
      deltaCents: totalCents,
      txType: 'commission',
      status: 'completed',
      method: 'TEAM_COMMISSION',
      reference: `COMM-${Date.now().toString(36).toUpperCase()}`,
      notes: `Claimed ${unclaimed.length} team commission entries`,
    });

    res.json({
      claimed_cents: totalCents,
      balance_cents: wallet.balance_cents,
      count: unclaimed.length,
    });
  });

  // ---- Profile & KYC ----
  router.post('/profile/kyc', requireAuth, (req: AuthedRequest, res) => {
    const fullName = String(req.body?.fullName || '').trim();
    const mobileNumber = String(req.body?.mobileNumber || '').trim();
    const country = String(req.body?.country || 'India').trim();
    const ageVerified = Boolean(req.body?.ageVerified);

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (mobileNumber.length < 8) {
      res.status(400).json({ error: 'Please enter a valid mobile number.' });
      return;
    }
    if (!ageVerified) {
      res.status(400).json({ error: 'You must confirm you are 18+ years of age.' });
      return;
    }

    const user = req.user!;
    user.full_name = fullName;
    user.mobile_number = mobileNumber;
    user.country = country || 'India';
    user.age_verified = true;
    user.kyc_status = 'verified';

    res.json({ message: 'KYC verification completed successfully.', user: sanitizeUser(user) });
  });

  // ---- Settings / Self Exclusion ----
  router.post('/settings/self-exclude', requireAuth, (req: AuthedRequest, res) => {
    const days = Number(req.body?.days || 0);
    const user = req.user!;
    if (days <= 0) {
      user.self_excluded_until = null;
      res.json({ message: 'Self-exclusion cleared.', user: sanitizeUser(user) });
      return;
    }
    const clampedDays = Math.min(365, Math.max(1, Math.floor(days)));
    const until = new Date(Date.now() + clampedDays * 86400000).toISOString();
    user.self_excluded_until = until;
    res.json({
      message: `Self-exclusion active for ${clampedDays} day(s).`,
      user: sanitizeUser(user),
    });
  });

  // ---- History ----
  router.get('/history', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const bets = db.gameHistory.filter((h) => h.user_id === userId).slice(0, 200);
    const transactions = db.transactions.filter((t) => t.user_id === userId).slice(0, 200);
    res.json({ bets, transactions });
  });

  // ---- Admin Auth & First-Run Claim ----
  router.get('/admin/status', (_req, res) => {
    res.json(getAdminSetupStatus());
  });

  router.post('/admin/claim', requireAuth, (req: AuthedRequest, res) => {
    const setup = getAdminSetupStatus();
    if (!setup.needsFirstRunClaim) {
      res.status(409).json({ error: 'Admin passcode is already configured. Please unlock instead.' });
      return;
    }
    const passcode = String(req.body?.passcode || '').trim();
    if (passcode.length < 6) {
      res.status(400).json({ error: 'Admin passcode must be at least 6 characters.' });
      return;
    }
    const hash = hashPassword(passcode);
    db.setSetting('admin_passcode_hash', hash);
    req.user!.role = 'admin';

    db.addAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.username,
      action: 'admin_passcode_claimed',
      targetType: 'system',
      targetId: 'admin_console',
    });

    const adminToken = signToken({
      userId: req.user!.id,
      userUuid: req.user!.user_uuid,
      role: 'admin',
      adminUnlocked: true,
    });

    res.json({ ok: true, adminToken, user: sanitizeUser(req.user!) });
  });

  router.post('/admin/unlock', requireAuth, (req: AuthedRequest, res) => {
    const passcode = String(req.body?.passcode || '');
    if (!verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    const adminToken = signToken({
      userId: req.user!.id,
      userUuid: req.user!.user_uuid,
      role: 'admin',
      adminUnlocked: true,
    });
    res.json({ ok: true, adminToken });
  });

  // ---- Admin Overview & Game Control ----
  router.get('/admin/overview', requireAdmin, (_req, res) => {
    const pendingPayments = db.paymentRequests.filter((r) => r.status === 'pending').length;
    const totalDepositsCents = db.transactions
      .filter((t) => t.tx_type === 'deposit' && t.status === 'completed')
      .reduce((s, t) => s + Math.max(0, t.amount_cents), 0);
    const totalBetsCount = db.gameHistory.length;

    res.json({
      serialNumber: gameEngine.serialNumber,
      serialRange: { start: SERIAL_START, end: SERIAL_END },
      phase: gameEngine.phase,
      currentMultiplier: gameEngine.currentMultiplier,
      manualOverrideMultiplier: gameEngine.manualOverrideMultiplier,
      activeVersionKey: db.activeVersionKey,
      cycleCount: db.cycleCount,
      versions: db.gameVersions,
      diagnostics: {
        mode: db.isSupabaseConfigured ? 'Supabase PostgreSQL' : 'In-Memory Runtime Store',
        usersCount: db.users.length,
        pendingPayments,
        totalDepositsCents,
        totalBetsCount,
        importedSerialsCount: Math.max(db.serialResults.size, db.supabaseSerialsCount),
        supabase: db.getSupabaseStatus(),
      },
      recentRounds: db.gameRounds.slice(0, 15),
    });
  });

  router.post('/admin/game/override', requireAdmin, (req: AuthedRequest, res) => {
    const rawMult = req.body?.multiplier;
    if (rawMult === null || rawMult === '' || rawMult === undefined) {
      gameEngine.setManualOverride(null);
    } else {
      const m = Number(rawMult);
      if (!Number.isFinite(m) || m < 1.0 || m > 1000) {
        res.status(400).json({ error: 'Multiplier override must be between 1.00 and 1000.00.' });
        return;
      }
      gameEngine.setManualOverride(m);
    }

    if (req.body?.serialNumber) {
      const s = Number(req.body.serialNumber);
      if (!Number.isFinite(s) || s < SERIAL_START || s > SERIAL_END) {
        res.status(400).json({
          error: `Serial number must be between ${SERIAL_START} and ${SERIAL_END}.`,
        });
        return;
      }
      gameEngine.jumpToSerial(s);
    }

    db.addAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.username,
      action: 'admin_cycle_override',
      targetType: 'game_state',
      targetId: String(gameEngine.serialNumber),
      details: { override: gameEngine.manualOverrideMultiplier },
    });

    res.json({
      ok: true,
      serialNumber: gameEngine.serialNumber,
      manualOverrideMultiplier: gameEngine.manualOverrideMultiplier,
    });
  });

  router.post('/admin/game/version', requireAdmin, (req: AuthedRequest, res) => {
    const versionKey = String(req.body?.versionKey || '').trim();
    if (!db.setActiveVersion(versionKey)) {
      res.status(404).json({ error: 'Game version not found.' });
      return;
    }
    db.addAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.username,
      action: 'admin_version_switched',
      targetType: 'game_version',
      targetId: versionKey,
    });
    res.json({ ok: true, activeVersionKey: db.activeVersionKey, versions: db.gameVersions });
  });

  router.post('/admin/game/versions', requireAdmin, (req: AuthedRequest, res) => {
    const label = String(req.body?.label || '').trim();
    if (!label) {
      res.status(400).json({ error: 'Version label is required.' });
      return;
    }
    const ver = db.createGameVersion(
      label,
      String(req.body?.description || '').trim(),
      req.body?.versionKey ? String(req.body.versionKey) : undefined
    );
    res.status(201).json({ version: ver, versions: db.gameVersions });
  });

  // ---- Admin Payment Approvals ----
  router.get('/admin/payment-requests', requireAdmin, (req, res) => {
    const statusFilter = String(req.query.status || 'all');
    const typeFilter = String(req.query.type || 'all');

    let items = db.paymentRequests.map((r) => {
      const user = db.getUserById(r.user_id);
      return {
        ...r,
        username: user?.username || `User ${r.user_id}`,
        email: user?.email || '',
      };
    });

    if (statusFilter !== 'all') {
      items = items.filter((r) => r.status === statusFilter);
    }
    if (typeFilter !== 'all') {
      items = items.filter((r) => r.request_type === typeFilter);
    }

    res.json({ requests: items });
  });

  router.post('/admin/payment-requests/:txUuid/confirm', requireAdmin, (req: AuthedRequest, res) => {
    const result = confirmPaymentRequest(
      String(req.params.txUuid),
      req.user!.id,
      req.user!.username,
      req.body?.note ? String(req.body.note) : undefined
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, request: result.request });
  });

  router.post('/admin/payment-requests/:txUuid/reject', requireAdmin, (req: AuthedRequest, res) => {
    const result = rejectPaymentRequest(
      String(req.params.txUuid),
      req.user!.id,
      req.user!.username,
      req.body?.note ? String(req.body.note) : undefined
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, request: result.request });
  });

  // ---- Admin Users & Wallet Adjustment ----
  router.get('/admin/users', requireAdmin, async (req, res) => {
    await db.refreshUsersFromSupabase();
    const q = String(req.query.q || '').trim().toLowerCase();
    let list = db.users;
    if (q) {
      list = list.filter(
        (u) =>
          String(u.id).includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.user_uuid.toLowerCase().includes(q)
      );
    }

    const enriched = list.map((u) => {
      const wallet = db.getWallet(u.id);
      const bets = db.gameHistory.filter((b) => b.user_id === u.id && b.status !== 'cancelled');
      const totalWagered = bets.reduce((s, b) => s + b.stake_cents, 0);
      return {
        ...sanitizeUser(u),
        balance_cents: wallet.balance_cents,
        total_wagered_cents: totalWagered,
        total_bets: bets.length,
      };
    });

    res.json({ users: enriched });
  });

  router.post('/admin/users/:userId/kyc', requireAdmin, async (req: AuthedRequest, res) => {
    const user = db.getUserById(Number(req.params.userId));
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const status = String(req.body?.status || 'verified');
    if (!['pending', 'verified', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'Invalid KYC status.' });
      return;
    }
    user.kyc_status = status as 'pending' | 'verified' | 'rejected';
    await db.updateUserFields(user.id, { kyc_status: user.kyc_status });
    db.addAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.username,
      action: 'admin_kyc_updated',
      targetType: 'user',
      targetId: String(user.id),
      details: { status },
    });
    res.json({ ok: true, user: sanitizeUser(user) });
  });

  router.post('/admin/users/:userId/suspend', requireAdmin, async (req: AuthedRequest, res) => {
    const user = db.getUserById(Number(req.params.userId));
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    user.is_suspended = Boolean(req.body?.suspended);
    await db.updateUserFields(user.id, { is_suspended: user.is_suspended });
    db.addAuditLog({
      actorUserId: req.user!.id,
      actorName: req.user!.username,
      action: user.is_suspended ? 'admin_user_suspended' : 'admin_user_unsuspended',
      targetType: 'user',
      targetId: String(user.id),
    });
    res.json({ ok: true, user: sanitizeUser(user) });
  });

  router.post('/admin/wallet/transaction', requireAdmin, (req: AuthedRequest, res) => {
    const userId = Number(req.body?.userId);
    const type = req.body?.type === 'withdrawal' ? 'withdrawal' : 'deposit';
    const amountInr = Number(req.body?.amount);
    const notes = String(req.body?.notes || 'Admin wallet adjustment').trim();

    const user = db.getUserById(userId);
    if (!user) {
      res.status(404).json({ error: 'User ID not found.' });
      return;
    }
    if (!Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 10000000) {
      res.status(400).json({ error: 'Please enter a valid positive INR amount.' });
      return;
    }

    const amountCents = Math.round(amountInr * 100);
    const delta = type === 'deposit' ? amountCents : -amountCents;

    try {
      const { wallet, transaction } = db.applyWalletDelta({
        userId: user.id,
        deltaCents: delta,
        txType: type,
        status: 'completed',
        method: 'ADMIN_ADJUSTMENT',
        reference: `ADM-${Date.now().toString(36).toUpperCase()}`,
        notes,
        metadata: { actor_user_id: req.user!.id, actor_name: req.user!.username },
      });

      db.addAuditLog({
        actorUserId: req.user!.id,
        actorName: req.user!.username,
        action: `admin_wallet_${type}`,
        targetType: 'user',
        targetId: String(user.id),
        details: { amount_cents: amountCents, notes },
      });

      res.json({ ok: true, balance_cents: wallet.balance_cents, transaction });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to apply wallet adjustment.',
      });
    }
  });

  // ---- Admin Excel Bulk Import ----
  router.post(
    '/admin/import-history',
    requireAdmin,
    upload.single('file'),
    (req: AuthedRequest, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload an .xlsx, .xls, or .csv file.' });
        return;
      }
      const versionKey = String(req.body?.versionKey || db.activeVersionKey).trim() || 'v1';

      try {
        const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
        const firstSheet = workbook.SheetNames[0];
        if (!firstSheet) {
          res.status(400).json({ error: 'The uploaded spreadsheet contains no sheets.' });
          return;
        }
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], {
          defval: '',
        });

        const parsedRows: Array<{ serial_number: number; crash_multiplier: number }> = [];
        for (const row of rows.slice(0, 125000)) {
          const vals = Object.entries(row);
          let serialNum = NaN;
          let mult = NaN;

          for (const [k, v] of vals) {
            const key = k.toLowerCase();
            if (key.includes('serial') || key === 'id' || key === 'round') {
              serialNum = Number(String(v).replace(/[^0-9]/g, ''));
            } else if (key.includes('mult') || key.includes('crash') || key.includes('result') || key.includes('odd')) {
              mult = Number(String(v).replace(/[^0-9.]/g, ''));
            }
          }

          if (!Number.isFinite(serialNum) && vals[0]) {
            serialNum = Number(String(vals[0][1]).replace(/[^0-9]/g, ''));
          }
          if (!Number.isFinite(mult) && vals[1]) {
            mult = Number(String(vals[1][1]).replace(/[^0-9.]/g, ''));
          }

          if (Number.isFinite(serialNum) && serialNum > 0 && Number.isFinite(mult) && mult >= 1) {
            parsedRows.push({ serial_number: Math.floor(serialNum), crash_multiplier: mult });
          }
        }

        const importedCount = db.bulkImportSerials(versionKey, parsedRows);
        db.addAuditLog({
          actorUserId: req.user!.id,
          actorName: req.user!.username,
          action: 'admin_excel_import',
          targetType: 'serial_results',
          targetId: versionKey,
          details: { filename: req.file.originalname, rows_parsed: rows.length, importedCount },
        });

        res.json({
          ok: true,
          versionKey,
          totalRows: rows.length,
          importedCount,
        });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Failed to parse spreadsheet.',
        });
      }
    }
  );

  // ---- Admin Serial Results Lookup ----
  router.get('/admin/serial-results', requireAdmin, async (req, res) => {
    const versionKey = String(req.query.versionKey || db.activeVersionKey).trim() || db.activeVersionKey;
    const search = String(req.query.serial || '').trim();
    const offset = Math.max(0, Math.floor(Number(req.query.offset || 0) || 0));
    const limit = Math.min(100, Math.max(10, Math.floor(Number(req.query.limit || 50) || 50)));

    const serialSearch = search ? Number(search.replace(/[^0-9]/g, '')) : null;
    if (search && (!serialSearch || !Number.isFinite(serialSearch))) {
      res.json({ results: [], total: 0, source: 'local' });
      return;
    }

    const payload = await db.querySerialResults({
      versionKey,
      serialSearch: serialSearch && serialSearch > 0 ? Math.floor(serialSearch) : null,
      offset,
      limit,
    });
    res.json(payload);
  });

  // ---- Admin Datasets & Audit Logs ----
  router.get('/admin/datasets', requireAdmin, (_req, res) => {
    res.json({
      versions: db.gameVersions,
      importedCount: Math.max(db.serialResults.size, db.supabaseSerialsCount),
      totalRange: SERIAL_END - SERIAL_START + 1,
      serialStart: SERIAL_START,
      serialEnd: SERIAL_END,
      supabase: db.getSupabaseStatus(),
    });
  });

  router.get('/admin/audit-logs', requireAdmin, (_req, res) => {
    res.json({
      auditLogs: db.auditLogs.slice(0, 200),
      rounds: db.gameRounds.slice(0, 100),
    });
  });

  return router;
}
