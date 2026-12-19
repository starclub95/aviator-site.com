import React from 'react';
import { X, Plane, ArrowUpRight, ShieldCheck } from 'lucide-react';

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#14151b] border border-white/10 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
          <h2 className="font-display text-lg font-bold text-white">How to Play Aviator</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-lg bg-[#0d0e12] border border-white/10 flex items-center justify-center text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm text-zinc-300">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#22a53d]/20 border border-[#22a53d]/30 flex items-center justify-center shrink-0 text-emerald-400">
              <Plane className="w-4 h-4" />
            </span>
            <div>
              <p className="font-semibold text-white">01. Place one or two bets</p>
              <p className="text-zinc-400 mt-0.5">
                Choose your stake between ₹1 and ₹100,000 on either independent betting panel before takeoff.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-400">
              <ArrowUpRight className="w-4 h-4" />
            </span>
            <div>
              <p className="font-semibold text-white">02. Watch the multiplier climb</p>
              <p className="text-zinc-400 mt-0.5">
                As the red plane ascends, your payout grows in real time. Tap Cash Out before the plane flies away to lock your win.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#38bdf8]/20 border border-[#38bdf8]/30 flex items-center justify-center shrink-0 text-[#38bdf8]">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div>
              <p className="font-semibold text-white">03. Auto Bet &amp; Auto Cash Out</p>
              <p className="text-zinc-400 mt-0.5">
                Switch either panel to Auto mode to automatically enter rounds and cash out once the server hits your target multiplier.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-white/8 flex flex-wrap gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-full border text-[#38bdf8] bg-[#16212e] border-[#38bdf8]/25">
              &lt; 2.00x Cyan
            </span>
            <span className="px-2.5 py-1 rounded-full border text-[#a855f7] bg-[#211a2e] border-[#a855f7]/25">
              2.00x – 9.99x Purple
            </span>
            <span className="px-2.5 py-1 rounded-full border text-[#ec4899] bg-[#2a1728] border-[#ec4899]/25">
              10.00x+ Pink
            </span>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#0d0e12] border-t border-white/8 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 rounded-lg bg-[#e50924] hover:bg-[#c80820] text-white text-sm font-semibold transition-colors"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
