import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useGame } from '../context/GameContext';
import { formatInrFromCents, formatMultiplier } from '../lib/format';

const GROWTH_RATE = 0.048;

const PLANE_IMAGE_SRC = '/assets/aistudio/aviator_plane_exact.png';

function drawPlaneSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  propPhase: number,
  planeImg: HTMLImageElement | null,
  scaleFactor: number
) {
  ctx.save();
  ctx.translate(x, y);
  // Keep sleek horizontal pose matching the reference screenshot while subtly following climb angle
  ctx.rotate(angleRad * 0.22);
  ctx.scale(scaleFactor, scaleFactor);

  const drawW = 136;
  const drawH = drawW * (110 / 222); // exact 222x110 high-res extracted aspect ratio
  const ox = -drawW * (36 / 222); // anchor bottom-left tail skid directly onto curve tip (0,0)
  const oy = -drawH * (104 / 110);

  // Soft crimson glow halo centered behind the flying airplane body
  const halo = ctx.createRadialGradient(ox + drawW * 0.56, oy + drawH * 0.56, 8, ox + drawW * 0.56, oy + drawH * 0.56, 76);
  halo.addColorStop(0, 'rgba(229, 9, 36, 0.28)');
  halo.addColorStop(1, 'rgba(229, 9, 36, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(ox + drawW * 0.56, oy + drawH * 0.56, 76, 0, Math.PI * 2);
  ctx.fill();

  if (planeImg && planeImg.complete && planeImg.naturalWidth > 0) {
    ctx.drawImage(planeImg, ox, oy, drawW, drawH);

    // Subtle spinning propeller shimmer centered right on the nose hub so exact blades stay razor crisp
    const hubX = ox + drawW * (204 / 222);
    const hubY = oy + drawH * (58 / 110);
    ctx.save();
    ctx.translate(hubX, hubY);
    ctx.rotate(-0.18 + Math.sin(propPhase) * 0.04);

    ctx.strokeStyle = 'rgba(255, 72, 102, 0.36)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.8, 28, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 228, 232, 0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = '#ff1d3a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(drawW * 0.9, -drawH * 0.4);
    ctx.lineTo(drawW * 0.2, -drawH * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

const DEFAULT_BADGE_AVATARS = [
  { letter: 'A', bg: '#e50924' },
  { letter: 'R', bg: '#38bdf8' },
  { letter: 'K', bg: '#a855f7' },
  { letter: 'V', bg: '#22a53d' },
  { letter: 'M', bg: '#f59e0b' },
];

export function AviatorCanvas() {
  const {
    serialNumber,
    phase,
    phaseEndsAt,
    flightStartedAt,
    serverClockOffsetMs,
    multiplier,
    crashMultiplier,
    totalBets,
    currentBets,
    cashoutToast,
    animationEnabled,
  } = useGame();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [displayMult, setDisplayMult] = useState(1.0);
  const [countdownSec, setCountdownSec] = useState(0);
  const [countdownPct, setCountdownPct] = useState(100);

  // Refs synced for 60fps animation loop without restarting RAF
  const stateRef = useRef({
    phase,
    phaseEndsAt,
    flightStartedAt,
    serverClockOffsetMs,
    multiplier,
    crashMultiplier,
    animationEnabled,
  });
  stateRef.current = {
    phase,
    phaseEndsAt,
    flightStartedAt,
    serverClockOffsetMs,
    multiplier,
    crashMultiplier,
    animationEnabled,
  };

  const monotonicRef = useRef(1.0);
  const crashFlyOutRef = useRef(0);
  const lastPhaseRef = useRef(phase);
  const planeImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = PLANE_IMAGE_SRC;
    planeImgRef.current = img;

    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    let rafId = 0;
    let rotation = 0;
    let dotOffsetX = 0;
    let dotOffsetY = 0;
    let propPhase = 0;
    let lastTime = performance.now();
    let lastUiUpdate = 0;

    const resize = () => {
      const rect = wrapper.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrapper);

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      if (s.phase !== lastPhaseRef.current) {
        if (s.phase === 'waiting') {
          monotonicRef.current = 1.0;
          crashFlyOutRef.current = 0;
        } else if (s.phase === 'flying') {
          monotonicRef.current = Math.max(1.0, s.multiplier);
          crashFlyOutRef.current = 0;
        } else if (s.phase === 'crashed') {
          crashFlyOutRef.current = 0;
        }
        lastPhaseRef.current = s.phase;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Deep dark background
      ctx.fillStyle = '#090a0d';
      ctx.fillRect(0, 0, w, h);

      // 2. Rotating sunburst rays from bottom-left origin (crisp classic Aviator style)
      const padLeft = w < 500 ? 22 : 34;
      const padBottom = w < 500 ? 26 : 34;
      const originX = padLeft;
      const originY = h - padBottom;

      if (s.animationEnabled) {
        rotation += dt * (s.phase === 'flying' ? 0.14 : 0.04);
      }
      const rayCount = 26;
      const maxR = Math.hypot(w, h) * 1.25;
      ctx.save();
      ctx.translate(originX, originY);
      ctx.rotate(rotation);
      for (let i = 0; i < rayCount; i++) {
        if (i % 2 !== 0) continue;
        const a0 = (i / rayCount) * Math.PI * 2;
        const a1 = ((i + 0.56) / rayCount) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, maxR, a0, a1);
        ctx.closePath();
        ctx.fillStyle = s.phase === 'waiting' ? 'rgba(255, 255, 255, 0.025)' : 'rgba(255, 255, 255, 0.048)';
        ctx.fill();
      }
      ctx.restore();

      // Compute smooth monotonic multiplier
      const serverNow = Date.now() + s.serverClockOffsetMs;
      let liveMult = 1.0;
      let flightElapsedSec = 0;

      if (s.phase === 'flying') {
        flightElapsedSec = Math.max(0, (serverNow - s.flightStartedAt) / 1000);
        const extrapolated = Math.exp(GROWTH_RATE * flightElapsedSec);
        liveMult = Math.max(monotonicRef.current, s.multiplier, Math.floor(extrapolated * 100) / 100);
        monotonicRef.current = liveMult;
      } else if (s.phase === 'crashed') {
        liveMult = s.crashMultiplier ?? s.multiplier;
        if (s.animationEnabled) {
          crashFlyOutRef.current += dt * 480;
        }
      }

      // 3. Vivid dynamic atmospheric radial glow matching second screenshot (cyan -> purple -> magenta)
      if (s.phase === 'flying' || s.phase === 'waiting') {
        const glowRadius = Math.min(w, h) * 0.66;
        const centerGlow = ctx.createRadialGradient(w * 0.5, h * 0.46, 10, w * 0.5, h * 0.46, glowRadius);

        let r = 42;
        let g = 168;
        let b = 224;
        let glowAlpha = s.phase === 'flying' ? 0.38 : 0.10;

        if (s.phase === 'flying') {
          if (liveMult >= 10) {
            r = 218;
            g = 42;
            b = 148;
            glowAlpha = 0.50;
          } else if (liveMult >= 2) {
            r = 168;
            g = 85;
            b = 247;
            glowAlpha = 0.44;
          }
        }

        centerGlow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${glowAlpha})`);
        centerGlow.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${glowAlpha * 0.38})`);
        centerGlow.addColorStop(1, 'rgba(9, 10, 13, 0)');
        ctx.fillStyle = centerGlow;
        ctx.fillRect(0, 0, w, h);
      }

      // 4. Axis lines & scrolling dots
      if (s.phase === 'flying') {
        dotOffsetX = (dotOffsetX + dt * 72) % 48;
        dotOffsetY = (dotOffsetY + dt * 40) % 40;
        propPhase += dt * 44;
      } else {
        propPhase += dt * 20;
      }

      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(originX, 12);
      ctx.lineTo(originX, originY);
      ctx.lineTo(w - 10, originY);
      ctx.stroke();

      // Sky-blue vertical axis dots
      ctx.fillStyle = '#38bdf8';
      for (let y = originY - 14 - (dotOffsetY % 40); y > 18; y -= 40) {
        ctx.beginPath();
        ctx.arc(originX - 11, y, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bright white horizontal axis dots
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      for (let x = originX + 20 + (dotOffsetX % 48); x < w - 16; x += 48) {
        ctx.beginPath();
        ctx.arc(x, originY + 13, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Flight curve & Aviator plane
      const usableW = Math.max(120, w - originX - (w < 500 ? 48 : 88));
      const usableH = Math.max(100, originY - (w < 500 ? 52 : 76));

      const planeScale = w < 420 ? 0.68 : w < 640 ? 0.84 : w < 900 ? 0.96 : 1.08;

      if (s.phase === 'waiting') {
        // Centered transition screen lockup displays the plane cleanly without bottom-left clutter
      } else if (s.phase === 'flying') {
        const progress = Math.min(1, 1 - Math.exp(-flightElapsedSec / 5.2));
        const hoverY = Math.sin(now / 420) * (progress > 0.7 ? 8 : 3.5);
        const endX = originX + Math.max(30, progress * usableW * 0.9);
        const endY = originY - Math.max(16, Math.pow(progress, 1.48) * usableH * 0.84) + hoverY;

        const ctrlX = originX + (endX - originX) * 0.6;
        const ctrlY = originY - (originY - endY) * 0.12;

        // Solid translucent red area fill under curve dropping vertically beneath plane tail
        const fillGrad = ctx.createLinearGradient(0, endY, 0, originY);
        fillGrad.addColorStop(0, 'rgba(229, 9, 36, 0.72)');
        fillGrad.addColorStop(1, 'rgba(135, 8, 22, 0.58)');

        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
        ctx.lineTo(endX, originY);
        ctx.closePath();
        ctx.fillStyle = fillGrad;
        ctx.fill();

        // Crisp glowing red curve stroke
        ctx.save();
        ctx.shadowColor = '#e50924';
        ctx.shadowBlur = 12;
        ctx.strokeStyle = '#ff1438';
        ctx.lineWidth = w < 500 ? 3.0 : 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
        ctx.stroke();
        ctx.restore();

        // Exact uploaded plane sprite anchored directly on curve tip (endX, endY)
        const tx = endX - ctrlX;
        const ty = endY - ctrlY;
        const angle = Math.max(-0.46, Math.min(-0.12, Math.atan2(ty, tx)));
        drawPlaneSprite(
          ctx,
          endX - 1,
          endY + 1,
          angle,
          propPhase,
          planeImgRef.current,
          planeScale
        );
      } else if (s.phase === 'crashed') {
        // Plane flies off top-right
        const startX = originX + usableW * 0.74;
        const startY = originY - usableH * 0.68;
        const px = startX + crashFlyOutRef.current * 1.15;
        const py = startY - crashFlyOutRef.current * 0.68;
        if (px < w + 120 && py > -120) {
          drawPlaneSprite(
            ctx,
            px,
            py,
            -0.44,
            propPhase * 2.0,
            planeImgRef.current,
            planeScale
          );
        }
      }

      ctx.restore();

      // Throttle React text HUD updates (~20fps is ultra-crisp for digits)
      if (now - lastUiUpdate > 50) {
        lastUiUpdate = now;
        setDisplayMult(liveMult);
        if (s.phase === 'waiting') {
          const remainMs = Math.max(0, s.phaseEndsAt - serverNow);
          setCountdownSec(remainMs / 1000);
          setCountdownPct(Math.min(100, (remainMs / 7000) * 100));
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const badgeAvatars =
    currentBets.length >= 5
      ? currentBets.slice(0, 5).map((b) => ({ letter: b.avatarInitial, bg: b.avatarColor }))
      : DEFAULT_BADGE_AVATARS;

  return (
    <div
      ref={wrapperRef}
      className="relative w-full h-[245px] sm:h-[340px] md:h-[370px] lg:h-[clamp(330px,calc(100dvh-286px),580px)] rounded-2xl overflow-hidden border border-white/10 bg-[#090a0d] select-none"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Top-Left Corner: ONLY bare serial number digits */}
      <div className="pointer-events-none absolute top-2 left-3 z-10 font-mono text-xs sm:text-[13px] font-semibold text-zinc-100/95 tabular-nums tracking-tight">
        {serialNumber}
      </div>

      {/* Top-Center: Cash-Out confirmation banner */}
      {cashoutToast && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#1a3c19]/95 border border-[#46a83c] shadow-lg whitespace-nowrap">
          <span className="text-xs sm:text-sm font-semibold text-emerald-100">
            Cashed Out {formatMultiplier(cashoutToast.multiplier)}
          </span>
          <span className="font-mono text-xs sm:text-sm font-bold text-emerald-300 tabular-nums">
            +{formatInrFromCents(cashoutToast.payoutCents)}
          </span>
        </div>
      )}

      {/* Center State HUD */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center z-10">
        {phase === 'waiting' && (
          <div className="flex flex-col items-center justify-center gap-2.5 sm:gap-3.5 max-w-[92%]">
            {/* Bold Dual-Brand Lockup Layout (matching first screenshot style with original Aviator assets) */}
            <div className="flex items-center justify-center gap-3 sm:gap-5">
              <div className="flex flex-col items-end justify-center leading-none">
                <span className="font-display font-black italic text-3xl sm:text-5xl lg:text-[56px] tracking-tight text-[#ff5a5f] drop-shadow-[0_2px_12px_rgba(229,9,36,0.35)]">
                  LIVE
                </span>
              </div>

              <div className="w-[2px] h-11 sm:h-16 bg-white/85 rounded-full shrink-0" />

              <div className="flex flex-col items-center justify-center -space-y-1 sm:-space-y-1.5">
                <img
                  src="/assets/aistudio/aviator_plane.png"
                  alt=""
                  className="h-7 sm:h-11 lg:h-12 w-auto object-contain select-none"
                  draggable={false}
                />
                <img
                  src="/assets/aistudio/aviator_wordmark.png"
                  alt="Aviator"
                  className="h-6 sm:h-9 lg:h-10 w-auto object-contain select-none"
                  draggable={false}
                />
              </div>
            </div>

            {/* Bold Uppercase Headline */}
            <p className="font-display font-black uppercase text-sm sm:text-xl lg:text-2xl tracking-[0.08em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              WAITING FOR NEXT ROUND
            </p>

            {/* Sleek Coral-Red Progress Bar */}
            <div className="w-52 sm:w-80 lg:w-96 h-1.5 sm:h-2 rounded-full bg-white/15 overflow-hidden shadow-inner">
              <div
                className="h-full bg-gradient-to-r from-[#ff4d5a] to-[#ff203f] rounded-full transition-[width] duration-75"
                style={{ width: `${countdownPct}%` }}
              />
            </div>

            {/* Dark Green Bordered Status Badge (matching bottom badge silhouette of first screenshot) */}
            <div className="mt-1 inline-flex flex-col items-center gap-1 px-4 py-2 sm:px-6 sm:py-2.5 rounded-xl bg-[#112012]/90 border border-[#7ea87b]/65 shadow-[0_8px_24px_rgba(0,0,0,0.55)]">
              <div className="flex items-center gap-1.5 text-white font-display font-extrabold text-xs sm:text-sm tracking-wide">
                <span className="tabular-nums font-mono text-[#ff6b72]">
                  {countdownSec.toFixed(1)}s
                </span>
                <span>NEXT FLIGHT</span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full border border-white/55 bg-black/25 text-[11px] sm:text-xs font-semibold text-zinc-100">
                <span>Place Your Bets</span>
                <span className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-[#22c55e] flex items-center justify-center">
                  <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white stroke-[3]" />
                </span>
              </div>
              <span className="text-[10px] sm:text-[11px] font-medium text-zinc-300/90 tabular-nums font-mono">
                Round #{serialNumber}
              </span>
            </div>
          </div>
        )}

        {phase === 'flying' && (
          <div className="font-display font-extrabold text-5xl sm:text-7xl lg:text-[84px] xl:text-[96px] leading-none tracking-tight text-white tabular-nums drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]">
            {formatMultiplier(displayMult)}
          </div>
        )}

        {phase === 'crashed' && (
          <div className="flex flex-col items-center gap-1">
            <span className="font-display text-lg sm:text-2xl font-bold tracking-wider uppercase text-zinc-100">
              FLEW AWAY!
            </span>
            <span className="font-display font-extrabold text-5xl sm:text-7xl lg:text-[82px] xl:text-[92px] leading-none tracking-tight text-[#e50924] tabular-nums drop-shadow-[0_6px_28px_rgba(229,9,36,0.45)]">
              {formatMultiplier(crashMultiplier ?? displayMult)}
            </span>
          </div>
        )}
      </div>

      {/* Bottom-Right Corner: Pill badge with 3 overlapping real user avatars + TOTAL BET + count */}
      <div className="pointer-events-none absolute bottom-2 right-2 sm:bottom-3 sm:right-3 z-10 flex items-center gap-1.5 sm:gap-2 px-2 py-1 sm:px-2.5 sm:py-1 rounded-full bg-[#121318]/90 border border-white/12 backdrop-blur-sm">
        <div className="hidden sm:flex items-center -space-x-2">
          {[0, 1, 2].map((idx) => (
            <img
              key={idx}
              src={`/assets/aistudio/avatars/av_${idx}.png`}
              alt=""
              className="w-6 h-6 rounded-full border border-[#090a0d] object-cover select-none"
              draggable={false}
            />
          ))}
        </div>
        <div className="flex items-center gap-1 sm:gap-1.5 pr-0.5 sm:pr-1">
          <span className="text-[9px] sm:text-[11px] font-bold tracking-wide text-zinc-300 uppercase">
            TOTAL BET
          </span>
          <span className="font-mono text-[11px] sm:text-sm font-bold text-white tabular-nums">
            {totalBets}
          </span>
        </div>
      </div>
    </div>
  );
}
