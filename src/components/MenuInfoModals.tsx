import React from 'react';
import { Link } from 'react-router-dom';
import { X, Star, Banknote, ScrollText, ShieldCheck } from 'lucide-react';
import { useGame } from '../context/GameContext';

export type MenuModalType = 'free_bets' | 'game_limits' | 'game_rules' | 'provably_fair' | null;

interface MenuInfoModalsProps {
  activeModal: MenuModalType;
  onClose: () => void;
}

export function MenuInfoModals({ activeModal, onClose }: MenuInfoModalsProps) {
  const { serialNumber } = useGame();

  if (!activeModal) return null;

  const meta = {
    free_bets: {
      title: 'Free Bets',
      icon: <Star className="w-5 h-5 text-zinc-300" />,
    },
    game_limits: {
      title: 'Game Limits',
      icon: <Banknote className="w-5 h-5 text-zinc-300" />,
    },
    game_rules: {
      title: 'Game Rules',
      icon: <ScrollText className="w-5 h-5 text-zinc-300" />,
    },
    provably_fair: {
      title: 'Provably Fair Settings',
      icon: <ShieldCheck className="w-5 h-5 text-[#22c55e]" />,
    },
  }[activeModal];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#1f2023] border border-white/10 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#25262a] border-b border-white/8">
          <div className="flex items-center gap-2.5">
            {meta.icon}
            <h2 className="text-[15px] font-semibold text-white">{meta.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 text-sm text-zinc-300 space-y-3">
          {activeModal === 'free_bets' && (
            <div className="py-4 text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-400">
                <Star className="w-6 h-6" />
              </div>
              <p className="text-base font-semibold text-white">No Active Free Bets</p>
              <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                Promotional Free Bet vouchers credited to your account will appear here automatically.
              </p>
            </div>
          )}

          {activeModal === 'game_limits' && (
            <div className="divide-y divide-white/8 rounded-xl bg-[#16171a] border border-white/8 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-zinc-400">Minimum bet (INR)</span>
                <span className="font-mono font-semibold text-white">1.00</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-zinc-400">Maximum bet (INR)</span>
                <span className="font-mono font-semibold text-white">100,000.00</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-zinc-400">Max multiplier</span>
                <span className="font-mono font-semibold text-white">1,000.00x</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-zinc-400">Auto cash out range</span>
                <span className="font-mono font-semibold text-white">1.01x – 1,000.00x</span>
              </div>
            </div>
          )}

          {activeModal === 'game_rules' && (
            <div className="space-y-3 text-zinc-300 leading-relaxed">
              <p>
                Each round starts at <span className="font-mono text-white">1.00x</span> and rises until the plane flies away. Cash out before takeoff ends to multiply your bet.
              </p>
              <ul className="space-y-2 text-xs text-zinc-400 list-disc pl-4">
                <li>You can place up to two independent bets on each round before flight begins.</li>
                <li>Bets placed while a round is in flight are queued for the next round.</li>
                <li>Auto Cash Out triggers automatically once the server multiplier reaches your target.</li>
                <li>Unsettled bets after the plane flies away are lost for that round.</li>
              </ul>
              <Link
                to="/compliance"
                onClick={onClose}
                className="inline-block text-xs font-medium text-[#38bdf8] hover:underline pt-1"
              >
                View full Compliance &amp; Fairness page →
              </Link>
            </div>
          )}

          {activeModal === 'provably_fair' && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed">
                Every round result is determined on the server before takeoff and synchronized across all players in real time.
              </p>
              <div className="rounded-xl bg-[#16171a] border border-white/8 divide-y divide-white/8 overflow-hidden text-xs">
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-zinc-400">Current Round Serial</span>
                  <span className="font-mono font-semibold text-white">{serialNumber}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-zinc-400">Fairness Mode</span>
                  <span className="font-medium text-[#22c55e]">Server Authoritative</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-zinc-400">Round History</span>
                  <Link
                    to="/history"
                    onClick={onClose}
                    className="font-medium text-[#38bdf8] hover:underline"
                  >
                    Inspect My Bet History
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-[#191a1d] border-t border-white/8 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-5 rounded-lg bg-[#34363b] hover:bg-[#3f4248] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
