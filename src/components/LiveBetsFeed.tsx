import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useGame } from '../context/GameContext';
import { formatMultiplier } from '../lib/format';

function formatAmountPlain(cents: number): string {
  const val = (Number.isFinite(cents) ? cents : 0) / 100;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

const WIN_SHOW_MULT = 1.05;

export function LiveBetsFeed() {
  const { user } = useAuth();
  const {
    phase,
    multiplier,
    crashMultiplier,
    totalBets,
    totalWinCents,
    currentBets,
    previousBets,
  } = useGame();

  const [tab, setTab] = useState<'all' | 'my' | 'previous' | 'top'>('all');

  const sourceList = tab === 'previous' ? previousBets : currentBets;

  const displayedBets = useMemo(() => {
    if (tab === 'my') {
      if (!user) return [];
      return sourceList.filter((b) => b.userId === user.id);
    }
    if (tab === 'top') {
      return [...sourceList]
        .sort((a, b) => (b.payoutCents || b.stakeCents) - (a.payoutCents || a.stakeCents))
        .slice(0, 40);
    }
    return sourceList;
  }, [tab, sourceList, user]);

  const activeMult = phase === 'crashed' ? (crashMultiplier ?? multiplier) : multiplier;
  const canShowWin =
    tab === 'previous' || (phase !== 'waiting' && activeMult >= WIN_SHOW_MULT);
  const targetWinCents = canShowWin ? totalWinCents : 0;

  const [smoothWinCents, setSmoothWinCents] = useState(0);
  const smoothRef = useRef(0);
  const targetRef = useRef(targetWinCents);
  targetRef.current = targetWinCents;

  const isPositive = targetWinCents > 0;

  useEffect(() => {
    if (!isPositive) {
      smoothRef.current = 0;
      setSmoothWinCents(0);
      return;
    }

    if (phase === 'crashed' || tab === 'previous') {
      smoothRef.current = targetRef.current;
      setSmoothWinCents(targetRef.current);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const target = targetRef.current;
      const current = smoothRef.current;
      if (target > current) {
        const alpha = 1 - Math.exp(-dt * 4.5);
        const next = current + (target - current) * alpha;
        smoothRef.current = target - next < 100 ? target : next;
        setSmoothWinCents(Math.round(smoothRef.current));
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPositive, phase, tab]);

  useEffect(() => {
    if ((phase === 'crashed' || tab === 'previous') && targetWinCents !== smoothRef.current) {
      smoothRef.current = targetWinCents;
      setSmoothWinCents(targetWinCents);
    }
  }, [phase, tab, targetWinCents]);

  const shownTotalBets = tab === 'previous' ? previousBets.length : totalBets;
  const cashedCount = useMemo(
    () => sourceList.filter((b) => b.status === 'cashed_out').length,
    [sourceList]
  );
  const activeBarCount = sourceList.length
    ? Math.max(0, Math.min(100, Math.round((cashedCount / sourceList.length) * 100)))
    : 0;
  const displayedCashedTotal =
    tab === 'previous'
      ? cashedCount
      : Math.min(shownTotalBets, Math.round((activeBarCount / 100) * shownTotalBets));

  return (
    <aside className="bg-[#18191c] border border-white/8 rounded-2xl flex flex-col overflow-hidden h-full max-h-[500px] sm:max-h-[560px] lg:max-h-none lg:h-[calc(100dvh-64px)] lg:min-h-[540px] lg:sticky lg:top-[56px]">
      {/* Segmented Tabs + Summary Header */}
      <div className="p-2.5 sm:p-3 pb-2 flex flex-col gap-2.5">
        <div className="grid grid-cols-4 p-0.5 rounded-full bg-[#0d0e12] border border-white/6">
          {(
            [
              { id: 'all', label: 'All Bets' },
              { id: 'previous', label: 'Previous' },
              { id: 'my', label: 'My Bets' },
              { id: 'top', label: 'Top' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[30px] rounded-full text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap px-1 ${
                tab === item.id
                  ? 'bg-[#2c2e36] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Summary Card: Overlapping 3 Avatars + Bets Count (left) | Total win INR (right) */}
        <div className="flex flex-col gap-2 px-0.5 pt-0.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <div className="flex items-center -space-x-2">
                {[0, 1, 2].map((idx) => (
                  <img
                    key={idx}
                    src={`/assets/aistudio/avatars/av_${idx}.png`}
                    alt=""
                    className="w-7 h-7 rounded-full border-2 border-[#18191c] object-cover select-none"
                    draggable={false}
                  />
                ))}
              </div>
              <div className="text-xs sm:text-[13px] font-mono tabular-nums leading-none">
                <span className="font-bold text-white">{displayedCashedTotal}</span>
                <span className="text-zinc-400">/{shownTotalBets}</span>{' '}
                <span className="font-sans text-[11px] sm:text-xs font-medium text-zinc-400">
                  Bets
                </span>
              </div>
            </div>

            <div className="flex flex-col items-end justify-end">
              <span className="font-mono text-lg sm:text-xl font-extrabold text-white tabular-nums leading-tight">
                {formatAmountPlain(smoothWinCents)}
              </span>
              <span className="text-[11px] sm:text-xs font-medium text-zinc-400 leading-tight mt-0.5">
                Total win INR
              </span>
            </div>
          </div>

          {/* Slim Green Progress Bar */}
          <div className="w-full h-[4px] rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#5cb821] transition-[width] duration-300"
              style={{ width: `${phase === 'waiting' && tab !== 'previous' ? 0 : activeBarCount}%` }}
            />
          </div>
        </div>
      </div>

      {/* Column Headers */}
      <div className="grid grid-cols-[1.06fr_0.80fr_0.74fr_1.04fr] px-3 pb-1.5 pt-0.5 text-[11px] sm:text-xs font-medium text-zinc-400">
        <span>Player</span>
        <span className="text-right">Bet INR</span>
        <span className="text-center">X</span>
        <span className="text-right">Win INR</span>
      </div>

      {/* Feed Rows matching exact screenshot text sizes, colors, and X pill chips */}
      <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-1 min-h-[240px]">
        {displayedBets.length === 0 ? (
          <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-4">
            <p className="text-sm font-medium text-zinc-400">
              {tab === 'my' && !user
                ? 'Sign in to view your live round bets.'
                : tab === 'previous'
                  ? 'No bets recorded in the previous round.'
                  : 'Waiting for player bets in this round.'}
            </p>
          </div>
        ) : (
          displayedBets.map((bet, rowIdx) => {
            const won = bet.status === 'cashed_out';
            const isCrowd = bet.userId < 0;
            const avatarIdx = isCrowd
              ? Number.isInteger(Number(bet.avatarInitial))
                ? Math.abs(Number(bet.avatarInitial)) % 10
                : rowIdx % 10
              : null;

            const multPillClass = !bet.cashoutMultiplier
              ? 'text-zinc-400 bg-transparent'
              : bet.cashoutMultiplier >= 10
                ? 'text-[#e0389c] bg-[#24101f]'
                : bet.cashoutMultiplier >= 2
                  ? 'text-[#b455f7] bg-[#1b1126]'
                  : 'text-[#34b3f1] bg-[#0c1a24]';

            return (
              <div
                key={bet.betUuid}
                className={`grid grid-cols-[1.06fr_0.80fr_0.74fr_1.04fr] items-center px-2 py-1.5 rounded-lg border text-[13px] sm:text-sm transition-colors ${
                  won
                    ? 'bg-[#153408] border-[#3a7c1c]/80'
                    : 'bg-[#0e0f13] border-white/6'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {avatarIdx !== null ? (
                    <img
                      src={`/assets/aistudio/avatars/av_${avatarIdx}.png`}
                      alt=""
                      className="w-8 h-8 rounded-full shrink-0 object-cover select-none"
                      draggable={false}
                    />
                  ) : (
                    <span
                      style={{ backgroundColor: bet.avatarColor }}
                      className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-bold text-white"
                    >
                      {bet.avatarInitial}
                    </span>
                  )}
                  <span
                    className={`truncate font-medium ${
                      won ? 'text-[#c6d3c1]' : 'text-zinc-300'
                    }`}
                  >
                    {user?.id === bet.userId ? bet.username : bet.maskedUsername}
                  </span>
                </div>

                <span
                  className={`text-right font-mono font-medium tabular-nums ${
                    won ? 'text-[#f1f5ef]' : 'text-zinc-200'
                  }`}
                >
                  {formatAmountPlain(bet.stakeCents)}
                </span>

                <div className="flex justify-center">
                  {won && bet.cashoutMultiplier ? (
                    <span
                      className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] sm:text-xs font-mono font-bold tabular-nums leading-tight ${multPillClass}`}
                    >
                      {formatMultiplier(bet.cashoutMultiplier)}
                    </span>
                  ) : (
                    <span />
                  )}
                </div>

                <span
                  className={`text-right font-mono tabular-nums pr-0.5 ${
                    won ? 'text-white font-semibold' : 'text-zinc-500'
                  }`}
                >
                  {won ? formatAmountPlain(bet.payoutCents) : ''}
                </span>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
