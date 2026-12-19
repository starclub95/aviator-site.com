import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGame } from '../context/GameContext';

interface BetPanelProps {
  panelIndex: 0 | 1;
}

const PRESET_AMOUNTS = [10, 100, 500, 1000];

export function BetPanel({ panelIndex }: BetPanelProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { phase, multiplier, panelStates, placeBet, cancelBet, cashOut } = useGame();

  const [mode, setMode] = useState<'bet' | 'auto'>('bet');
  const [stakeText, setStakeText] = useState('10.00');
  const [autoBetEnabled, setAutoBetEnabled] = useState(false);
  const [autoCashoutEnabled, setAutoCashoutEnabled] = useState(false);
  const [autoCashoutText, setAutoCashoutText] = useState('2.00');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const panelState = panelStates[panelIndex];
  const lastPhaseRef = useRef(phase);

  const stakeNum = Math.max(1, Math.min(100000, Number(stakeText) || 10));
  const autoCashoutNum = autoCashoutEnabled
    ? Math.max(1.01, Math.min(1000, Number(autoCashoutText) || 2.0))
    : null;

  // Trigger Auto Bet automatically when a new waiting round begins
  useEffect(() => {
    if (
      lastPhaseRef.current !== 'waiting' &&
      phase === 'waiting' &&
      autoBetEnabled &&
      user &&
      panelState.status === 'idle' &&
      !busy
    ) {
      placeBet(panelIndex, stakeNum, autoCashoutNum).catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Auto bet failed');
      });
    }
    lastPhaseRef.current = phase;
  }, [phase, autoBetEnabled, user, panelState.status, busy, panelIndex, stakeNum, autoCashoutNum, placeBet]);

  const adjustStake = (delta: number) => {
    const next = Math.max(1, Math.min(100000, Math.round((stakeNum + delta) * 100) / 100));
    setStakeText(String(next));
    setErrorMsg(null);
  };

  const handleAction = async () => {
    setErrorMsg(null);
    if (!user) {
      navigate('/login');
      return;
    }

    setBusy(true);
    try {
      if (panelState.status === 'placed' && phase === 'flying') {
        await cashOut(panelIndex);
      } else if (panelState.status === 'placed' && phase === 'waiting') {
        await cancelBet(panelIndex);
      } else if (panelState.status === 'queued') {
        await cancelBet(panelIndex);
      } else {
        await placeBet(panelIndex, stakeNum, autoCashoutNum);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const isPlacedWaiting = panelState.status === 'placed' && phase === 'waiting';
  const isPlacedFlying = panelState.status === 'placed' && phase === 'flying';
  const isQueued = panelState.status === 'queued';
  const livePayout = (panelState.stakeInr || stakeNum) * multiplier;

  const formattedStake = stakeNum.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const formattedLivePayout = livePayout.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const formattedPlacedStake = panelState.stakeInr.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  let buttonClass = 'aviator-btn-bet text-white';
  let primaryLabel = 'Bet';
  let amountValue = formattedStake;
  let amountUnit: string | null = 'INR';

  if (isPlacedFlying) {
    buttonClass = 'aviator-btn-cashout text-zinc-950';
    primaryLabel = 'Cash Out';
    amountValue = formattedLivePayout;
    amountUnit = 'INR';
  } else if (isPlacedWaiting || isQueued) {
    buttonClass = 'aviator-btn-cancel text-white';
    primaryLabel = 'Cancel';
    amountValue = isQueued ? 'Waiting for next round' : formattedPlacedStake;
    amountUnit = isQueued ? null : 'INR';
  }

  return (
    <div className="bg-[#1b1c1d] border border-white/5 rounded-[18px] px-4 sm:px-6 pt-2.5 pb-4 flex flex-col gap-3.5 sm:gap-4">
      {/* Top Row: Centered Segmented Bet | Auto Toggle */}
      <div className="flex items-center justify-center relative">
        <div className="inline-flex p-0.5 rounded-full bg-[#141516] w-[216px] h-[28px]">
          <button
            type="button"
            onClick={() => setMode('bet')}
            className={`flex-1 rounded-full text-[12px] sm:text-[13px] font-medium transition-colors cursor-pointer ${
              mode === 'bet' ? 'bg-[#2c2d30] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Bet
          </button>
          <button
            type="button"
            onClick={() => setMode('auto')}
            className={`flex-1 rounded-full text-[12px] sm:text-[13px] font-medium transition-colors cursor-pointer ${
              mode === 'auto' ? 'bg-[#2c2d30] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Auto
          </button>
        </div>
      </div>

      {/* Main Controls centered inside panel matching uploaded screenshot proportions */}
      <div className="w-full max-w-[404px] mx-auto grid grid-cols-[minmax(132px,42%)_1fr] gap-2.5 sm:gap-3 items-stretch">
        {/* Stake Input + 2x2 Presets */}
        <div className="flex flex-col gap-1.5 min-w-0">
          <div className="flex items-center justify-between h-[34px] rounded-full bg-[#0f1011] border border-white/10 px-1.5">
            <button
              type="button"
              disabled={isPlacedWaiting || isPlacedFlying}
              onClick={() => adjustStake(-10)}
              aria-label="Decrease stake"
              className="w-[22px] h-[22px] shrink-0 rounded-full bg-[#2c2d30] hover:bg-[#3a3b40] text-zinc-200 hover:text-white flex items-center justify-center disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Minus className="w-3 h-3 stroke-[2.5]" />
            </button>
            <input
              type="number"
              min={1}
              max={100000}
              step="1"
              value={stakeText}
              disabled={isPlacedWaiting || isPlacedFlying}
              onChange={(e) => {
                setStakeText(e.target.value);
                setErrorMsg(null);
              }}
              aria-label="Bet stake in INR"
              className="w-full min-w-0 px-1 text-center bg-transparent font-mono font-bold text-[15px] sm:text-[17px] text-white focus:outline-none tabular-nums disabled:opacity-50"
            />
            <button
              type="button"
              disabled={isPlacedWaiting || isPlacedFlying}
              onClick={() => adjustStake(10)}
              aria-label="Increase stake"
              className="w-[22px] h-[22px] shrink-0 rounded-full bg-[#2c2d30] hover:bg-[#3a3b40] text-zinc-200 hover:text-white flex items-center justify-center disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3 stroke-[2.5]" />
            </button>
          </div>

          {/* 4 Quick Presets */}
          <div className="grid grid-cols-2 gap-1.5">
            {PRESET_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={isPlacedWaiting || isPlacedFlying}
                onClick={() => {
                  setStakeText(amt.toFixed(2));
                  setErrorMsg(null);
                }}
                className="h-[26px] rounded-full bg-[#141516] border border-white/5 hover:border-white/15 text-[12px] sm:text-[13px] font-medium text-zinc-400 hover:text-white transition-colors disabled:opacity-40 tabular-nums cursor-pointer"
              >
                {amt.toLocaleString('en-US')}
              </button>
            ))}
          </div>
        </div>

        {/* Large Iconic Action Button matching uploaded screenshot */}
        <button
          type="button"
          disabled={busy}
          onClick={handleAction}
          className={`h-[98px] min-h-[98px] rounded-[18px] border-[1.5px] flex flex-col items-center justify-center gap-0.5 px-2.5 sm:px-3 transition-transform active:scale-[0.98] disabled:opacity-70 cursor-pointer min-w-0 ${
            isPlacedFlying
              ? 'border-amber-200/80'
              : isPlacedWaiting || isQueued
                ? 'border-rose-300/70'
                : 'border-[#b2f2a2]'
          } ${buttonClass}`}
        >
          <span className="font-sans font-normal text-[21px] sm:text-[23px] tracking-wide leading-[1.12] text-center">
            {busy ? '...' : primaryLabel}
          </span>
          <span className="flex items-baseline justify-center gap-1 leading-[1.12] whitespace-nowrap">
            <span
              className={`font-sans font-normal tabular-nums ${
                amountUnit ? 'text-[21px] sm:text-[24px]' : 'text-xs sm:text-sm font-medium'
              }`}
            >
              {amountValue}
            </span>
            {amountUnit && (
              <span className="font-sans font-normal text-[15px] sm:text-[17px] opacity-95">
                {amountUnit}
              </span>
            )}
          </span>
        </button>
      </div>

      {/* Auto Mode Row */}
      {mode === 'auto' && (
        <div className="pt-2.5 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-300 cursor-pointer min-h-[32px]">
            <input
              type="checkbox"
              checked={autoBetEnabled}
              onChange={(e) => setAutoBetEnabled(e.target.checked)}
              className="w-4 h-4 rounded accent-[#22a53d]"
            />
            Auto Bet
          </label>

          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-300 cursor-pointer min-h-[32px]">
              <input
                type="checkbox"
                checked={autoCashoutEnabled}
                onChange={(e) => setAutoCashoutEnabled(e.target.checked)}
                className="w-4 h-4 rounded accent-[#f59e0b]"
              />
              Auto Cash Out
            </label>
            <div className="inline-flex items-center h-8 rounded-full bg-[#0d0e12] border border-white/10 px-2.5">
              <input
                type="number"
                min={1.01}
                max={1000}
                step="0.05"
                value={autoCashoutText}
                onChange={(e) => setAutoCashoutText(e.target.value)}
                disabled={!autoCashoutEnabled}
                className="w-12 bg-transparent font-mono text-xs font-semibold text-white text-right focus:outline-none tabular-nums disabled:opacity-40"
              />
              <span className="text-xs font-mono text-zinc-400 ml-0.5">x</span>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs text-red-400 font-medium">{errorMsg}</p>
      )}
    </div>
  );
}
