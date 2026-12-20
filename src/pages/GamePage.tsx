import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Volume2, VolumeX, ChevronDown, ChevronUp } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AviatorCanvas } from '../components/AviatorCanvas';
import { BetPanel } from '../components/BetPanel';
import { LiveBetsFeed } from '../components/LiveBetsFeed';
import { useGame } from '../context/GameContext';
import { formatMultiplier, getMultiplierChipClass } from '../lib/format';

export function GamePage() {
  const { recentHistory, soundEnabled, toggleSound } = useGame();
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);

  return (
    <AppShell compactFooter>
      <div className="max-w-[1680px] mx-auto px-2 sm:px-3 py-2">
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] xl:grid-cols-[390px_1fr] 2xl:grid-cols-[430px_1fr] gap-2.5 items-stretch">
          {/* Desktop Left Column: Live Bets Feed (stacks below on mobile) */}
          <div className="order-2 lg:order-1 min-w-0">
            <LiveBetsFeed />
          </div>

          {/* Primary Right Column: History Strip + Canvas + Dual Bet Panels */}
          <div className="order-1 lg:order-2 flex flex-col gap-2.5 min-w-0">
            {/* Slim Unboxed Top Results Strip matching uploaded screenshot */}
            <div className="relative px-1 sm:px-1.5 py-0.5 flex items-center gap-2 min-h-[32px]">
              <div className="relative flex-1 min-w-0 overflow-hidden">
                <div className="overflow-x-auto no-scrollbar flex items-center gap-3 sm:gap-3.5 pr-6">
                  {recentHistory.slice(0, 30).map((item) => {
                    const textColor =
                      item.multiplier >= 10
                        ? 'text-[#e0389c]'
                        : item.multiplier >= 2
                          ? 'text-[#b455f7]'
                          : 'text-[#34b3f1]';
                    return (
                      <span
                        key={item.serialNumber}
                        title={`Serial ${item.serialNumber}`}
                        className={`shrink-0 text-xs sm:text-[13px] font-mono font-bold tabular-nums tracking-tight ${textColor}`}
                      >
                        {formatMultiplier(item.multiplier)}
                      </span>
                    );
                  })}
                </div>
                <div className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#0e0e10] to-transparent" />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen((v) => !v)}
                  title="Round History"
                  className={`inline-flex items-center gap-1 h-7 px-2 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    historyDrawerOpen
                      ? 'bg-[#2a2c36] border-white/25 text-white'
                      : 'bg-[#1b1c1f] border-white/10 text-zinc-300 hover:text-white'
                  }`}
                >
                  <History className="w-3.5 h-3.5 text-zinc-300" />
                  {historyDrawerOpen ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleSound}
                  title={soundEnabled ? 'Mute music & sound' : 'Play music & sound'}
                  className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#1b1c1f] border border-white/10 text-zinc-300 hover:text-white transition-colors cursor-pointer"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#22c55e]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-zinc-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Expandable Round History Drawer */}
            {historyDrawerOpen && (
              <div className="bg-[#18191c] border border-white/10 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-zinc-200">Recent Round Multipliers</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-mono text-zinc-500">
                      {recentHistory.length} rounds
                    </span>
                    <Link
                      to="/history?tab=results"
                      className="text-[11px] font-medium text-[#34b3f1] hover:underline"
                    >
                      All Results →
                    </Link>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentHistory.map((item) => (
                    <span
                      key={item.serialNumber}
                      title={`Serial ${item.serialNumber}`}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border tabular-nums ${getMultiplierChipClass(
                        item.multiplier
                      )}`}
                    >
                      {formatMultiplier(item.multiplier)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Aviator Canvas */}
            <AviatorCanvas />

            {/* Dual Independent Betting Panels */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <BetPanel panelIndex={0} />
              <BetPanel panelIndex={1} />
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
