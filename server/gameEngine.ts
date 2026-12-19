import crypto from 'crypto';
import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { db, SERIAL_END, SERIAL_START } from './store.ts';
import { resolveAuthFromToken } from './auth.ts';
import { awardTeamCommissionsTx } from './paymentHelpers.ts';

export type RoundPhase = 'waiting' | 'flying' | 'crashed';

export interface ActiveBet {
  betUuid: string;
  userId: number;
  username: string;
  maskedUsername: string;
  avatarInitial: string;
  avatarColor: string;
  panelIndex: 0 | 1;
  roundSerial: number;
  stakeCents: number;
  autoCashout: number | null;
  status: 'placed' | 'cashed_out' | 'lost';
  cashoutMultiplier: number | null;
  payoutCents: number;
  placedAt: number;
}

export interface QueuedBet {
  userId: number;
  username: string;
  panelIndex: 0 | 1;
  stakeCents: number;
  autoCashout: number | null;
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

export interface GameSnapshot {
  type: 'state';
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
  recentHistory: Array<{ serialNumber: number; multiplier: number; crashedAt: string | null }>;
  onlineCount: number;
}

const WAITING_MS = 7000;
const CRASHED_MS = 3800;
const GROWTH_RATE = 0.048; // calm classic pacing: 1.5x ~8.4s, 2x ~14.4s, 10x ~48s
const WIN_DISPLAY_THRESHOLD = 1.05;

const AVATAR_COLORS = [
  '#e50924',
  '#38bdf8',
  '#a855f7',
  '#22a53d',
  '#f59e0b',
  '#ec4899',
  '#14b8a6',
];

function maskName(name: string): string {
  const clean = name.trim();
  if (clean.length <= 2) return `${clean[0] ?? 'P'}***`;
  return `${clean[0]}***${clean[clean.length - 1]}`;
}

function colorForUser(userId: number): string {
  return AVATAR_COLORS[Math.abs(userId) % AVATAR_COLORS.length];
}

export function multiplierAtElapsed(elapsedMs: number): number {
  const seconds = Math.max(0, elapsedMs / 1000);
  const raw = Math.exp(GROWTH_RATE * seconds);
  return Math.max(1.0, Math.floor(raw * 100) / 100);
}

export function elapsedForMultiplier(target: number): number {
  if (target <= 1.0) return 0;
  return (Math.log(target) / GROWTH_RATE) * 1000;
}

interface AuthedSocket extends WebSocket {
  userId?: number;
  isAlive?: boolean;
}

class AviatorGameEngine {
  private wss: WebSocketServer | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private started = false;

  phase: RoundPhase = 'waiting';
  serialNumber = db.currentSerial;
  targetCrashMultiplier = 2.0;
  manualOverrideMultiplier: number | null = null;
  phaseStartedAt = Date.now();
  phaseEndsAt = Date.now() + WAITING_MS;
  flightStartedAt = 0;
  currentMultiplier = 1.0;

  currentBets: ActiveBet[] = [];
  previousBets: PublicBetItem[] = [];
  private nextRoundQueues: QueuedBet[] = [];

  // Display-only live crowd metrics synced across clients (never touch wallets/DB/My Bets)
  private crowdBets: Array<ActiveBet & { plannedCashout: number | null }> = [];
  private previousCrowdBets: PublicBetItem[] = [];
  private crowdTotalBetsTarget = 26566;
  private crowdTotalBetsCurrent = 0;
  private crowdBaseWinFactorCents = 0;
  private crowdDisplayedWinCents = 0;
  private crowdLockedWinCents = 0;

  private seedCrowdRound() {
    const names = [
      '1***4', '1***5', '1***b', '1***6', '1***1', '1***2', '1***a', '1***d',
      '1***c', '2***7', '3***9', '8***e', '1***8', '4***k', '7***3', '5***m',
      '9***2', '6***f', '1***0', '2***p', '3***4', '8***r', '5***6', '7***a',
      '4***9', '9***b', '6***1', '2***d', '1***7', '3***e', '8***4', '5***9',
    ];
    const stakes = [8000, 8000, 7000, 7000, 7000, 7000, 7000, 7000, 7000, 6000, 6000, 5000, 5000, 4000, 4000, 3500, 3000, 3000, 2500, 2000, 2000, 1500, 1500, 1000, 1000, 800, 500, 500];
    const colors = ['#e50924', '#22a53d', '#a855f7', '#0284c7', '#0d9488', '#db2777', '#d97706', '#6366f1'];

    // Deterministic-ish round seed
    const seed = crypto.randomBytes(4).readUInt32BE(0);
    this.crowdTotalBetsTarget = 21500 + (seed % 7800);
    this.crowdTotalBetsCurrent = Math.floor(this.crowdTotalBetsTarget * 0.28);
    // Round win target (₹55L–₹1.65Cr INR); climbed slowly ONLY after multiplier reaches 1.05x
    this.crowdBaseWinFactorCents = (5500000 + (seed % 11000000)) * 100;
    this.crowdDisplayedWinCents = 0;
    this.crowdLockedWinCents = 0;

    const list: Array<ActiveBet & { plannedCashout: number | null }> = [];
    for (let i = 0; i < 28; i++) {
      const name = names[(i + (seed % 4)) % names.length];
      const stakeInr = stakes[i % stakes.length];
      const randByte = crypto.randomBytes(2).readUInt16BE(0) / 0xffff;
      const willCashOut = randByte < 0.78;
      const plannedCashout = willCashOut
        ? Math.round((1.12 + Math.pow(randByte, 1.35) * 8.4) * 100) / 100
        : null;
      list.push({
        betUuid: `crowd-${this.serialNumber}-${i}`,
        userId: -1000 - i,
        username: name,
        maskedUsername: name,
        avatarInitial: String(i % 10),
        avatarColor: colors[(seed + i) % colors.length],
        panelIndex: (i % 2) as 0 | 1,
        roundSerial: this.serialNumber,
        stakeCents: stakeInr * 100,
        autoCashout: plannedCashout,
        status: 'placed',
        cashoutMultiplier: null,
        payoutCents: 0,
        placedAt: Date.now(),
        plannedCashout,
      });
    }
    this.crowdBets = list;
  }

  private getDisplayTotalBets(): number {
    return this.currentBets.length + this.crowdTotalBetsCurrent;
  }

  private getCombinedCurrentBets(): PublicBetItem[] {
    const real = this.currentBets.map(this.toPublicBet);
    const crowd = this.crowdBets.map(this.toPublicBet);
    return [...real, ...crowd];
  }

  private getCombinedPreviousBets(): PublicBetItem[] {
    return [...this.previousBets, ...this.previousCrowdBets];
  }

  attach(server: HttpServer) {
    if (this.wss) return;
    this.wss = new WebSocketServer({ server, path: '/ws/game' });

    this.wss.on('connection', (ws: AuthedSocket, req) => {
      ws.isAlive = true;
      try {
        const url = new URL(req.url || '/ws/game', 'http://localhost');
        const token = url.searchParams.get('token');
        const auth = resolveAuthFromToken(token);
        if (auth) {
          ws.userId = auth.user.id;
        }
      } catch {
        // anonymous viewer allowed
      }

      ws.send(JSON.stringify(this.getSnapshot()));

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(String(raw)) as { type?: string; token?: string };
          if (msg.type === 'auth' && typeof msg.token === 'string') {
            const resolved = resolveAuthFromToken(msg.token);
            ws.userId = resolved?.user.id;
          } else if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', serverTime: Date.now() }));
          }
        } catch {
          // ignore malformed messages
        }
      });
    });

    if (!this.started) {
      this.started = true;
      this.serialNumber = db.currentSerial;
      this.startWaitingRound();
      this.tickTimer = setInterval(() => this.tick(), 60);

      // Keepalive heartbeat
      setInterval(() => {
        if (!this.wss) return;
        for (const client of this.wss.clients) {
          const sock = client as AuthedSocket;
          if (sock.isAlive === false) {
            sock.terminate();
            continue;
          }
          sock.isAlive = false;
          sock.ping();
        }
      }, 25000);
    }
  }

  private nextSerial(): number {
    let next = this.serialNumber + 1;
    if (next > SERIAL_END) {
      next = SERIAL_START;
      db.cycleCount++;
    }
    this.serialNumber = next;
    db.currentSerial = next;
    return next;
  }

  private startWaitingRound() {
    this.phase = 'waiting';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + WAITING_MS;
    this.flightStartedAt = 0;
    this.currentMultiplier = 1.0;

    // Resolve crash target ahead of time (server-only, never broadcast until crashed)
    const roundSerial = this.serialNumber;
    const roundVersion = db.activeVersionKey;
    if (this.manualOverrideMultiplier !== null && this.manualOverrideMultiplier >= 1) {
      this.targetCrashMultiplier = Math.round(this.manualOverrideMultiplier * 100) / 100;
      this.manualOverrideMultiplier = null;
    } else {
      this.targetCrashMultiplier = db.getMultiplierForSerial(roundSerial, roundVersion);
      // Resolve live from Supabase Real_serial_results (or predictions) during waiting window
      db.resolveMultiplierForSerial(roundSerial, roundVersion)
        .then((resolved) => {
          if (
            this.phase === 'waiting' &&
            this.serialNumber === roundSerial &&
            Number.isFinite(resolved) &&
            resolved >= 1
          ) {
            this.targetCrashMultiplier = resolved;
          }
        })
        .catch(() => {});
    }

    // Seed display crowd for the new round
    this.seedCrowdRound();

    // Apply queued bets from players who clicked Bet during previous flight
    const queued = [...this.nextRoundQueues];
    this.nextRoundQueues = [];
    for (const q of queued) {
      this.placeBetInternal(q.userId, q.panelIndex, q.stakeCents / 100, q.autoCashout);
    }

    this.broadcast(this.getSnapshot());
  }

  private startFlyingRound() {
    this.phase = 'flying';
    this.phaseStartedAt = Date.now();
    this.flightStartedAt = this.phaseStartedAt;
    this.phaseEndsAt = this.phaseStartedAt + elapsedForMultiplier(this.targetCrashMultiplier);
    this.currentMultiplier = 1.0;
    this.crowdTotalBetsCurrent = this.crowdTotalBetsTarget;

    if (this.targetCrashMultiplier <= 1.0) {
      this.triggerCrash();
      return;
    }
    this.broadcast(this.getSnapshot());
  }

  private triggerCrash() {
    this.phase = 'crashed';
    this.phaseStartedAt = Date.now();
    this.phaseEndsAt = this.phaseStartedAt + CRASHED_MS;
    this.currentMultiplier = this.targetCrashMultiplier;

    // Lock crowd win total at crash (0 if crashed before 1.05x)
    this.crowdLockedWinCents =
      this.targetCrashMultiplier < WIN_DISPLAY_THRESHOLD ? 0 : this.crowdDisplayedWinCents;

    let totalStaked = 0;
    let totalPayout = 0;

    for (const bet of this.currentBets) {
      totalStaked += bet.stakeCents;
      if (bet.status === 'placed') {
        bet.status = 'lost';
        db.updateBetHistory(bet.betUuid, { status: 'lost', payout_cents: 0 });
      } else if (bet.status === 'cashed_out') {
        totalPayout += bet.payoutCents;
      }
    }

    for (const cb of this.crowdBets) {
      if (cb.status === 'placed') cb.status = 'lost';
    }

    // Persist ONLY real round stats to DB
    db.recordRound({
      serial_number: this.serialNumber,
      version_key: db.activeVersionKey,
      crash_multiplier: this.targetCrashMultiplier,
      total_bets: this.currentBets.length,
      total_staked_cents: totalStaked,
      total_payout_cents: totalPayout,
      started_at: new Date(this.flightStartedAt || this.phaseStartedAt).toISOString(),
      crashed_at: new Date(this.phaseStartedAt).toISOString(),
    });

    this.previousBets = this.currentBets.map(this.toPublicBet);
    this.previousCrowdBets = this.crowdBets.map(this.toPublicBet);

    const combinedWin =
      this.targetCrashMultiplier < WIN_DISPLAY_THRESHOLD
        ? 0
        : totalPayout + this.crowdLockedWinCents;

    this.broadcast({
      type: 'crash',
      serverTime: Date.now(),
      serialNumber: this.serialNumber,
      crashMultiplier: this.targetCrashMultiplier,
      totalBets: this.getDisplayTotalBets(),
      totalWinCents: combinedWin,
    });
    this.broadcast(this.getSnapshot());
  }

  private lastBroadcastMs = 0;

  private tick() {
    const now = Date.now();

    if (this.phase === 'waiting') {
      const progress = Math.min(1, Math.max(0, (now - this.phaseStartedAt) / WAITING_MS));
      this.crowdTotalBetsCurrent = Math.floor(
        this.crowdTotalBetsTarget * (0.28 + 0.72 * Math.pow(progress, 0.72))
      );

      if (now >= this.phaseEndsAt) {
        this.startFlyingRound();
      } else if (now - this.lastBroadcastMs >= 200) {
        this.lastBroadcastMs = now;
        this.broadcast({
          type: 'tick',
          serverTime: now,
          phase: this.phase,
          serialNumber: this.serialNumber,
          phaseEndsAt: this.phaseEndsAt,
          multiplier: 1.0,
          totalBets: this.getDisplayTotalBets(),
          totalWinCents: 0,
        });
      }
      return;
    }

    if (this.phase === 'flying') {
      const elapsed = now - this.flightStartedAt;
      const nextMult = multiplierAtElapsed(elapsed);
      if (nextMult >= this.targetCrashMultiplier) {
        this.triggerCrash();
        return;
      }

      this.currentMultiplier = Math.max(this.currentMultiplier, nextMult);

      // Smoothly and continuously climb TOTAL WIN INR AFTER 1.05x with NO ceiling cap while multiplier rises
      if (this.currentMultiplier >= WIN_DISPLAY_THRESHOLD) {
        const excess = Math.max(0, this.currentMultiplier - WIN_DISPLAY_THRESHOLD);
        const growthCurve =
          Math.log1p(excess * 1.4) * 0.72 + Math.pow(excess, 0.78) * 0.14;
        const desiredCents = Math.floor(this.crowdBaseWinFactorCents * growthCurve);
        const minTickStep = Math.max(8000, Math.floor(this.crowdBaseWinFactorCents * 0.0018));
        const gap = desiredCents - this.crowdDisplayedWinCents;
        const step = gap > 0 ? Math.max(minTickStep, Math.floor(gap * 0.14)) : minTickStep;
        this.crowdDisplayedWinCents += step;
      } else {
        this.crowdDisplayedWinCents = 0;
      }

      // Process real auto cash-outs server-authoritatively
      let changed = false;
      for (const bet of this.currentBets) {
        if (
          bet.status === 'placed' &&
          bet.autoCashout !== null &&
          this.currentMultiplier >= bet.autoCashout
        ) {
          this.cashOutBetInternal(bet, bet.autoCashout);
          changed = true;
        }
      }

      // Update live crowd cash-outs for visual feed
      for (const cb of this.crowdBets) {
        if (
          cb.status === 'placed' &&
          cb.plannedCashout !== null &&
          this.currentMultiplier >= cb.plannedCashout
        ) {
          cb.status = 'cashed_out';
          cb.cashoutMultiplier = cb.plannedCashout;
          cb.payoutCents = Math.floor(cb.stakeCents * cb.plannedCashout);
          changed = true;
          this.broadcast({
            type: 'cashout',
            bet: this.toPublicBet(cb),
            totalBets: this.getDisplayTotalBets(),
            totalWinCents: this.computeTotalWinCents(),
          });
        }
      }

      if (changed || now - this.lastBroadcastMs >= 80) {
        this.lastBroadcastMs = now;
        this.broadcast({
          type: 'tick',
          serverTime: now,
          phase: this.phase,
          serialNumber: this.serialNumber,
          flightStartedAt: this.flightStartedAt,
          multiplier: this.currentMultiplier,
          totalBets: this.getDisplayTotalBets(),
          totalWinCents: this.computeTotalWinCents(),
        });
      }
      return;
    }

    if (this.phase === 'crashed') {
      if (now >= this.phaseEndsAt) {
        this.currentBets = [];
        this.crowdBets = [];
        this.nextSerial();
        this.startWaitingRound();
      }
    }
  }

  private computeCrowdWinCents(): number {
    if (this.phase === 'waiting') return 0;
    if (this.phase === 'crashed') {
      return this.targetCrashMultiplier < WIN_DISPLAY_THRESHOLD ? 0 : this.crowdLockedWinCents;
    }
    if (this.currentMultiplier < WIN_DISPLAY_THRESHOLD) return 0;
    return this.crowdDisplayedWinCents;
  }

  private computeTotalWinCents(): number {
    if (this.phase === 'waiting') return 0;
    if (this.phase === 'flying' && this.currentMultiplier < WIN_DISPLAY_THRESHOLD) return 0;
    if (this.phase === 'crashed' && this.targetCrashMultiplier < WIN_DISPLAY_THRESHOLD) return 0;
    let total = 0;
    for (const b of this.currentBets) {
      if (b.status === 'cashed_out') {
        total += b.payoutCents;
      } else if (b.status === 'placed' && this.phase === 'flying') {
        total += Math.floor(b.stakeCents * this.currentMultiplier);
      }
    }
    return total + this.computeCrowdWinCents();
  }

  private toPublicBet = (b: ActiveBet): PublicBetItem => ({
    betUuid: b.betUuid,
    userId: b.userId,
    username: b.username,
    maskedUsername: b.maskedUsername,
    avatarInitial: b.avatarInitial,
    avatarColor: b.avatarColor,
    panelIndex: b.panelIndex,
    stakeCents: b.stakeCents,
    autoCashout: b.autoCashout,
    status: b.status,
    cashoutMultiplier: b.cashoutMultiplier,
    payoutCents: b.payoutCents,
  });

  getSnapshot(): GameSnapshot {
    const recentHistory = db.gameRounds.slice(0, 35).map((r) => ({
      serialNumber: r.serial_number,
      multiplier: r.crash_multiplier,
      crashedAt: r.crashed_at,
    }));

    return {
      type: 'state',
      serverTime: Date.now(),
      serialNumber: this.serialNumber,
      versionKey: db.activeVersionKey,
      phase: this.phase,
      phaseStartedAt: this.phaseStartedAt,
      phaseEndsAt: this.phaseEndsAt,
      flightStartedAt: this.flightStartedAt,
      multiplier: this.currentMultiplier,
      crashMultiplier: this.phase === 'crashed' ? this.targetCrashMultiplier : null,
      totalBets: this.getDisplayTotalBets(),
      totalWinCents: this.computeTotalWinCents(),
      currentBets: this.getCombinedCurrentBets(),
      previousBets: this.getCombinedPreviousBets(),
      recentHistory,
      onlineCount: this.wss ? Math.max(1, this.wss.clients.size) : 1,
    };
  }

  placeBet(
    userId: number,
    panelIndex: 0 | 1,
    stakeInr: number,
    autoCashout: number | null
  ):
    | { ok: true; mode: 'active' | 'queued'; bet?: PublicBetItem; balanceCents: number }
    | { ok: false; error: string } {
    const user = db.getUserById(userId);
    if (!user) return { ok: false, error: 'User not found.' };
    if (user.is_suspended) return { ok: false, error: 'Account is suspended.' };
    if (user.self_excluded_until && new Date(user.self_excluded_until).getTime() > Date.now()) {
      return { ok: false, error: 'Account is currently in self-exclusion.' };
    }

    const stake = Number(stakeInr);
    if (!Number.isFinite(stake) || stake < 1 || stake > 100000) {
      return { ok: false, error: 'Stake must be between ₹1 and ₹100,000.' };
    }
    const cleanAuto =
      autoCashout !== null && Number.isFinite(Number(autoCashout)) && Number(autoCashout) >= 1.01
        ? Math.min(1000, Math.round(Number(autoCashout) * 100) / 100)
        : null;

    if (this.phase === 'waiting') {
      return this.placeBetInternal(userId, panelIndex, stake, cleanAuto);
    }

    // During flying/crashed, allow queueing for next round
    const existingQueue = this.nextRoundQueues.find(
      (q) => q.userId === userId && q.panelIndex === panelIndex
    );
    if (existingQueue) {
      return { ok: false, error: 'Bet is already queued for the next round.' };
    }
    const stakeCents = Math.round(stake * 100);
    const wallet = db.getWallet(userId);
    if (wallet.balance_cents < stakeCents) {
      return { ok: false, error: 'Insufficient wallet balance.' };
    }

    this.nextRoundQueues.push({
      userId,
      username: user.username,
      panelIndex,
      stakeCents,
      autoCashout: cleanAuto,
    });

    return { ok: true, mode: 'queued', balanceCents: wallet.balance_cents };
  }

  private placeBetInternal(
    userId: number,
    panelIndex: 0 | 1,
    stakeInr: number,
    autoCashout: number | null
  ):
    | { ok: true; mode: 'active'; bet: PublicBetItem; balanceCents: number }
    | { ok: false; error: string } {
    const user = db.getUserById(userId);
    if (!user) return { ok: false, error: 'User not found.' };

    const dup = this.currentBets.find(
      (b) => b.userId === userId && b.panelIndex === panelIndex && b.status === 'placed'
    );
    if (dup) {
      return { ok: false, error: 'You already have a bet on this panel for the current round.' };
    }

    const stakeCents = Math.round(stakeInr * 100);
    const wallet = db.getWallet(userId);
    if (wallet.balance_cents < stakeCents) {
      return { ok: false, error: 'Insufficient wallet balance.' };
    }

    const { wallet: updatedWallet, transaction } = db.applyWalletDelta({
      userId,
      deltaCents: -stakeCents,
      txType: 'bet',
      status: 'completed',
      method: 'AVIATOR_GAME',
      reference: String(this.serialNumber),
      notes: `Round ${this.serialNumber} panel ${panelIndex + 1}`,
    });

    // 3-tier wager referral commission
    awardTeamCommissionsTx({
      sourceUserId: userId,
      eventType: 'wager',
      baseAmountCents: stakeCents,
      referenceTxUuid: transaction.tx_uuid,
    });

    const betUuid = crypto.randomUUID();
    const bet: ActiveBet = {
      betUuid,
      userId,
      username: user.username,
      maskedUsername: maskName(user.username),
      avatarInitial: (user.username[0] || 'P').toUpperCase(),
      avatarColor: colorForUser(userId),
      panelIndex,
      roundSerial: this.serialNumber,
      stakeCents,
      autoCashout,
      status: 'placed',
      cashoutMultiplier: null,
      payoutCents: 0,
      placedAt: Date.now(),
    };
    this.currentBets.unshift(bet);

    db.recordBetHistory({
      bet_uuid: betUuid,
      round_serial: this.serialNumber,
      user_id: userId,
      username: user.username,
      panel_index: panelIndex,
      stake_cents: stakeCents,
      cashout_multiplier: null,
      payout_cents: 0,
      status: 'placed',
      auto_cashout: autoCashout,
    });

    const pub = this.toPublicBet(bet);
    this.broadcast({
      type: 'bet_placed',
      bet: pub,
      totalBets: this.getDisplayTotalBets(),
      totalWinCents: this.computeTotalWinCents(),
    });
    return { ok: true, mode: 'active', bet: pub, balanceCents: updatedWallet.balance_cents };
  }

  cancelBet(
    userId: number,
    panelIndex: 0 | 1
  ): { ok: true; balanceCents: number } | { ok: false; error: string } {
    // Check queued bet first
    const qIdx = this.nextRoundQueues.findIndex(
      (q) => q.userId === userId && q.panelIndex === panelIndex
    );
    if (qIdx >= 0) {
      this.nextRoundQueues.splice(qIdx, 1);
      return { ok: true, balanceCents: db.getWallet(userId).balance_cents };
    }

    if (this.phase !== 'waiting') {
      return { ok: false, error: 'Cannot cancel a bet once the plane has launched.' };
    }

    const idx = this.currentBets.findIndex(
      (b) => b.userId === userId && b.panelIndex === panelIndex && b.status === 'placed'
    );
    if (idx === -1) {
      return { ok: false, error: 'No active waiting bet found on this panel.' };
    }

    const [removed] = this.currentBets.splice(idx, 1);
    const { wallet } = db.applyWalletDelta({
      userId,
      deltaCents: removed.stakeCents,
      txType: 'refund',
      status: 'completed',
      method: 'AVIATOR_GAME',
      reference: String(this.serialNumber),
      notes: `Cancelled bet round ${this.serialNumber}`,
    });

    db.updateBetHistory(removed.betUuid, { status: 'cancelled', payout_cents: 0 });
    this.broadcast({
      type: 'bet_cancelled',
      betUuid: removed.betUuid,
      totalBets: this.getDisplayTotalBets(),
      totalWinCents: this.computeTotalWinCents(),
    });

    return { ok: true, balanceCents: wallet.balance_cents };
  }

  cashOut(
    userId: number,
    panelIndex: 0 | 1
  ):
    | { ok: true; multiplier: number; payoutCents: number; balanceCents: number; bet: PublicBetItem }
    | { ok: false; error: string } {
    if (this.phase !== 'flying') {
      return { ok: false, error: 'Cannot cash out right now.' };
    }
    const bet = this.currentBets.find(
      (b) => b.userId === userId && b.panelIndex === panelIndex && b.status === 'placed'
    );
    if (!bet) {
      return { ok: false, error: 'No active in-flight bet on this panel.' };
    }
    const mult = Math.min(this.currentMultiplier, this.targetCrashMultiplier);
    const result = this.cashOutBetInternal(bet, mult);
    return { ok: true, ...result };
  }

  private cashOutBetInternal(bet: ActiveBet, multiplier: number) {
    const cleanMult = Math.max(1.01, Math.floor(multiplier * 100) / 100);
    const payoutCents = Math.floor(bet.stakeCents * cleanMult);
    bet.status = 'cashed_out';
    bet.cashoutMultiplier = cleanMult;
    bet.payoutCents = payoutCents;

    const { wallet } = db.applyWalletDelta({
      userId: bet.userId,
      deltaCents: payoutCents,
      txType: 'cashout',
      status: 'completed',
      method: 'AVIATOR_GAME',
      reference: String(this.serialNumber),
      notes: `Cashed out ${cleanMult.toFixed(2)}x on round ${this.serialNumber}`,
    });

    db.updateBetHistory(bet.betUuid, {
      status: 'cashed_out',
      cashout_multiplier: cleanMult,
      payout_cents: payoutCents,
    });

    const pub = this.toPublicBet(bet);
    this.broadcast({
      type: 'cashout',
      bet: pub,
      totalBets: this.getDisplayTotalBets(),
      totalWinCents: this.computeTotalWinCents(),
    });

    return {
      multiplier: cleanMult,
      payoutCents,
      balanceCents: wallet.balance_cents,
      bet: pub,
    };
  }

  setManualOverride(multiplier: number | null) {
    if (multiplier === null) {
      this.manualOverrideMultiplier = null;
      return;
    }
    if (Number.isFinite(multiplier) && multiplier >= 1.0 && multiplier <= 1000) {
      this.manualOverrideMultiplier = Math.round(multiplier * 100) / 100;
    }
  }

  jumpToSerial(serial: number) {
    if (Number.isFinite(serial) && serial >= SERIAL_START && serial <= SERIAL_END) {
      this.serialNumber = Math.floor(serial);
      db.currentSerial = this.serialNumber;
    }
  }

  private broadcast(payload: unknown) {
    if (!this.wss) return;
    const data = JSON.stringify(payload);
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    }
  }
}

export const gameEngine = new AviatorGameEngine();
