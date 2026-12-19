import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { apiRequest } from '../lib/api';
import { aviatorAudio } from '../lib/aviatorAudio';
import type {
  GameSnapshot,
  PublicBetItem,
  RoundHistoryChip,
  RoundPhase,
} from '../lib/types';
import { useAuth } from './AuthContext';

export interface CashoutToast {
  id: number;
  multiplier: number;
  payoutCents: number;
}

export interface PanelBetState {
  status: 'idle' | 'queued' | 'placed' | 'cashed_out';
  stakeInr: number;
  autoCashout: number | null;
  cashoutMultiplier?: number;
  payoutCents?: number;
}

interface GameContextValue {
  connected: boolean;
  serialNumber: number;
  phase: RoundPhase;
  phaseEndsAt: number;
  flightStartedAt: number;
  serverClockOffsetMs: number;
  multiplier: number;
  crashMultiplier: number | null;
  totalBets: number;
  totalWinCents: number;
  currentBets: PublicBetItem[];
  previousBets: PublicBetItem[];
  recentHistory: RoundHistoryChip[];
  soundEnabled: boolean;
  toggleSound: () => void;
  musicEnabled: boolean;
  toggleMusic: () => void;
  animationEnabled: boolean;
  toggleAnimation: () => void;
  cashoutToast: CashoutToast | null;
  panelStates: [PanelBetState, PanelBetState];
  placeBet: (panelIndex: 0 | 1, stakeInr: number, autoCashout: number | null) => Promise<void>;
  cancelBet: (panelIndex: 0 | 1) => Promise<void>;
  cashOut: (panelIndex: 0 | 1) => Promise<void>;
}

const DEFAULT_PANEL: PanelBetState = {
  status: 'idle',
  stakeInr: 10,
  autoCashout: null,
};

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const { user, token, updateBalanceLocal } = useAuth();
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevPhaseRef = useRef<RoundPhase>('waiting');
  const maxFlightMultRef = useRef<number>(1.0);
  const clockOffsetRef = useRef<number>(0);

  const [connected, setConnected] = useState(false);
  const [serialNumber, setSerialNumber] = useState(202664045250);
  const [phase, setPhase] = useState<RoundPhase>('waiting');
  const [phaseEndsAt, setPhaseEndsAt] = useState(Date.now() + 7000);
  const [flightStartedAt, setFlightStartedAt] = useState(0);
  const [multiplier, setMultiplier] = useState(1.0);
  const [crashMultiplier, setCrashMultiplier] = useState<number | null>(null);
  const [totalBets, setTotalBets] = useState(0);
  const [totalWinCents, setTotalWinCents] = useState(0);
  const [currentBets, setCurrentBets] = useState<PublicBetItem[]>([]);
  const [previousBets, setPreviousBets] = useState<PublicBetItem[]>([]);
  const [recentHistory, setRecentHistory] = useState<RoundHistoryChip[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('aviator_pref_sound');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('aviator_pref_music');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [animationEnabled, setAnimationEnabled] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('aviator_pref_animation');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    aviatorAudio.setSoundEnabled(soundEnabled);
    aviatorAudio.setMusicEnabled(musicEnabled);
  }, [soundEnabled, musicEnabled]);
  const [cashoutToast, setCashoutToast] = useState<CashoutToast | null>(null);
  const [panelStates, setPanelStates] = useState<[PanelBetState, PanelBetState]>([
    { ...DEFAULT_PANEL },
    { ...DEFAULT_PANEL },
  ]);

  const userRef = useRef(user);
  userRef.current = user;

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showCashoutToast = useCallback((mult: number, payoutCents: number) => {
    setCashoutToast({ id: Date.now(), multiplier: mult, payoutCents });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setCashoutToast(null), 3200);
  }, []);

  const syncPanelStatesFromBets = useCallback(
    (bets: PublicBetItem[], nextPhase: RoundPhase) => {
      const uid = userRef.current?.id;
      if (!uid) return;
      setPanelStates((prev) => {
        const next: [PanelBetState, PanelBetState] = [{ ...prev[0] }, { ...prev[1] }];
        for (const pIdx of [0, 1] as const) {
          const mine = bets.find((b) => b.userId === uid && b.panelIndex === pIdx);
          if (mine) {
            if (mine.status === 'cashed_out') {
              next[pIdx] = {
                ...next[pIdx],
                status: 'cashed_out',
                stakeInr: mine.stakeCents / 100,
                cashoutMultiplier: mine.cashoutMultiplier ?? undefined,
                payoutCents: mine.payoutCents,
              };
            } else if (mine.status === 'placed') {
              next[pIdx] = {
                ...next[pIdx],
                status: 'placed',
                stakeInr: mine.stakeCents / 100,
              };
            } else {
              next[pIdx] = {
                ...next[pIdx],
                status: next[pIdx].status === 'queued' ? 'queued' : 'idle',
              };
            }
          } else if (nextPhase === 'waiting' && next[pIdx].status !== 'queued') {
            next[pIdx] = { ...next[pIdx], status: 'idle', cashoutMultiplier: undefined, payoutCents: undefined };
          } else if (nextPhase === 'crashed' && next[pIdx].status !== 'queued') {
            next[pIdx] = { ...next[pIdx], status: 'idle' };
          }
        }
        return next;
      });
    },
    []
  );

  const applySnapshot = useCallback(
    (snap: GameSnapshot) => {
      if (snap.serverTime) {
        clockOffsetRef.current = snap.serverTime - Date.now();
      }
      setSerialNumber(snap.serialNumber);
      setPhase(snap.phase);
      setPhaseEndsAt(snap.phaseEndsAt);
      setFlightStartedAt(snap.flightStartedAt);
      setTotalBets(snap.totalBets);
      setTotalWinCents(snap.totalWinCents);
      setCurrentBets(snap.currentBets);
      setPreviousBets(snap.previousBets);
      setRecentHistory(snap.recentHistory);

      if (snap.phase === 'waiting') {
        maxFlightMultRef.current = 1.0;
        setMultiplier(1.0);
        setCrashMultiplier(null);
        aviatorAudio.stopFlightLoop();
      } else if (snap.phase === 'flying') {
        const nextMult = Math.max(maxFlightMultRef.current, snap.multiplier);
        maxFlightMultRef.current = nextMult;
        setMultiplier(nextMult);
        setCrashMultiplier(null);
        if (prevPhaseRef.current !== 'flying') {
          aviatorAudio.playTakeoff();
          aviatorAudio.startFlightLoop();
        }
        aviatorAudio.updateFlightPitch(nextMult);
      } else if (snap.phase === 'crashed') {
        setCrashMultiplier(snap.crashMultiplier ?? snap.multiplier);
        setMultiplier(snap.crashMultiplier ?? snap.multiplier);
        if (prevPhaseRef.current !== 'crashed') {
          aviatorAudio.playCrash();
        }
      }
      prevPhaseRef.current = snap.phase;
      syncPanelStatesFromBets(snap.currentBets, snap.phase);
    },
    [syncPanelStatesFromBets]
  );

  // Initial REST snapshot fetch so UI populates immediately before WS handshake finishes
  useEffect(() => {
    apiRequest<GameSnapshot>('/api/game/state')
      .then((snap) => applySnapshot(snap))
      .catch(() => {});
  }, [applySnapshot]);

  // WebSocket connection with automatic reconnection
  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = token ? `?token=${encodeURIComponent(token)}` : '';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/game${qs}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!unmounted) setConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.serverTime) {
            clockOffsetRef.current = msg.serverTime - Date.now();
          }

          if (msg.type === 'state') {
            applySnapshot(msg as GameSnapshot);
          } else if (msg.type === 'tick') {
            setPhase(msg.phase);
            setSerialNumber(msg.serialNumber);
            if (msg.phaseEndsAt) setPhaseEndsAt(msg.phaseEndsAt);
            if (msg.flightStartedAt) setFlightStartedAt(msg.flightStartedAt);
            setTotalBets(msg.totalBets ?? 0);
            setTotalWinCents(msg.totalWinCents ?? 0);

            if (msg.phase === 'flying') {
              const nextMult = Math.max(maxFlightMultRef.current, Number(msg.multiplier || 1));
              maxFlightMultRef.current = nextMult;
              setMultiplier(nextMult);
              aviatorAudio.updateFlightPitch(nextMult);
            }
          } else if (msg.type === 'bet_placed') {
            setCurrentBets((prev) => {
              if (prev.some((b) => b.betUuid === msg.bet.betUuid)) return prev;
              return [msg.bet, ...prev];
            });
            setTotalBets(msg.totalBets ?? 0);
            setTotalWinCents(msg.totalWinCents ?? 0);
          } else if (msg.type === 'bet_cancelled') {
            setCurrentBets((prev) => prev.filter((b) => b.betUuid !== msg.betUuid));
            setTotalBets(msg.totalBets ?? 0);
            setTotalWinCents(msg.totalWinCents ?? 0);
          } else if (msg.type === 'cashout') {
            const updatedBet = msg.bet as PublicBetItem;
            setCurrentBets((prev) =>
              prev.map((b) => (b.betUuid === updatedBet.betUuid ? updatedBet : b))
            );
            setTotalWinCents(msg.totalWinCents ?? 0);

            if (userRef.current && updatedBet.userId === userRef.current.id) {
              aviatorAudio.playCashOut();
              showCashoutToast(updatedBet.cashoutMultiplier || 1, updatedBet.payoutCents);
              setPanelStates((prev) => {
                const next: [PanelBetState, PanelBetState] = [{ ...prev[0] }, { ...prev[1] }];
                next[updatedBet.panelIndex] = {
                  ...next[updatedBet.panelIndex],
                  status: 'cashed_out',
                  cashoutMultiplier: updatedBet.cashoutMultiplier ?? undefined,
                  payoutCents: updatedBet.payoutCents,
                };
                return next;
              });
              // Refresh wallet balance after server auto-cashout
              apiRequest<{ user: { balance_cents: number } }>('/api/auth/me')
                .then((res) => updateBalanceLocal(res.user.balance_cents))
                .catch(() => {});
            }
          } else if (msg.type === 'crash') {
            setPhase('crashed');
            setCrashMultiplier(msg.crashMultiplier);
            setMultiplier(msg.crashMultiplier);
            setTotalWinCents(msg.totalWinCents ?? 0);
            aviatorAudio.playCrash();
            prevPhaseRef.current = 'crashed';
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnected(false);
        reconnectTimerRef.current = setTimeout(connect, 1800);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
      aviatorAudio.stopFlightLoop();
    };
  }, [token, applySnapshot, showCashoutToast, updateBalanceLocal]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      aviatorAudio.setSoundEnabled(next);
      try {
        localStorage.setItem('aviator_pref_sound', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleMusic = useCallback(() => {
    setMusicEnabled((prev) => {
      const next = !prev;
      aviatorAudio.setMusicEnabled(next);
      try {
        localStorage.setItem('aviator_pref_music', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleAnimation = useCallback(() => {
    setAnimationEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('aviator_pref_animation', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const placeBet = useCallback(
    async (panelIndex: 0 | 1, stakeInr: number, autoCashout: number | null) => {
      const res = await apiRequest<{
        ok: boolean;
        mode: 'active' | 'queued';
        balanceCents: number;
      }>('/api/game/bet', {
        method: 'POST',
        body: JSON.stringify({ panelIndex, stake: stakeInr, autoCashout }),
      });
      updateBalanceLocal(res.balanceCents);
      setPanelStates((prev) => {
        const next: [PanelBetState, PanelBetState] = [{ ...prev[0] }, { ...prev[1] }];
        next[panelIndex] = {
          status: res.mode === 'queued' ? 'queued' : 'placed',
          stakeInr,
          autoCashout,
        };
        return next;
      });
    },
    [updateBalanceLocal]
  );

  const cancelBet = useCallback(
    async (panelIndex: 0 | 1) => {
      const res = await apiRequest<{ ok: boolean; balanceCents: number }>('/api/game/cancel', {
        method: 'POST',
        body: JSON.stringify({ panelIndex }),
      });
      updateBalanceLocal(res.balanceCents);
      setPanelStates((prev) => {
        const next: [PanelBetState, PanelBetState] = [{ ...prev[0] }, { ...prev[1] }];
        next[panelIndex] = { ...next[panelIndex], status: 'idle' };
        return next;
      });
    },
    [updateBalanceLocal]
  );

  const cashOut = useCallback(
    async (panelIndex: 0 | 1) => {
      const res = await apiRequest<{
        ok: boolean;
        multiplier: number;
        payoutCents: number;
        balanceCents: number;
      }>('/api/game/cashout', {
        method: 'POST',
        body: JSON.stringify({ panelIndex }),
      });
      updateBalanceLocal(res.balanceCents);
      aviatorAudio.playCashOut();
      showCashoutToast(res.multiplier, res.payoutCents);
      setPanelStates((prev) => {
        const next: [PanelBetState, PanelBetState] = [{ ...prev[0] }, { ...prev[1] }];
        next[panelIndex] = {
          ...next[panelIndex],
          status: 'cashed_out',
          cashoutMultiplier: res.multiplier,
          payoutCents: res.payoutCents,
        };
        return next;
      });
    },
    [updateBalanceLocal, showCashoutToast]
  );

  return (
    <GameContext.Provider
      value={{
        connected,
        serialNumber,
        phase,
        phaseEndsAt,
        flightStartedAt,
        serverClockOffsetMs: clockOffsetRef.current,
        multiplier,
        crashMultiplier,
        totalBets,
        totalWinCents,
        currentBets,
        previousBets,
        recentHistory,
        soundEnabled,
        toggleSound,
        musicEnabled,
        toggleMusic,
        animationEnabled,
        toggleAnimation,
        cashoutToast,
        panelStates,
        placeBet,
        cancelBet,
        cashOut,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
