import React, { useEffect, useRef, useState } from 'react';
import { Crown, Pause, Play, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import type { ClubIdentity } from '../../types/game';
import { soundEngine } from '../../services/soundEngine';
import { ClubShield } from '../shared/ClubShield';
import type { TrophyCeremonyPayload } from './cinematicTypes';

interface TrophyCelebrationCinematicProps {
  payload: TrophyCeremonyPayload;
  club: ClubIdentity;
  onClose: () => void;
}

const DURATION_MS = 8500;

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vrot: number;
  color: string;
  alpha: number;
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export const TrophyCelebrationCinematic: React.FC<TrophyCelebrationCinematicProps> = ({
  payload,
  club,
  onClose,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Synchronized stadium roar + victory brass fanfare
  useEffect(() => {
    soundEngine.play('crowd_cheer');
    const fanfareTimer = window.setTimeout(() => {
      soundEngine.play('victory_fanfare');
    }, 2250);
    const finaleTimer = window.setTimeout(() => {
      soundEngine.play('ui_reward');
    }, 5800);
    return () => {
      window.clearTimeout(fanfareTimer);
      window.clearTimeout(finaleTimer);
    };
  }, [runKey]);

  // Master broadcast video timeline clock
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(80, now - lastTs);
      lastTs = now;
      if (!pausedRef.current) {
        setElapsedMs((prev) => Math.min(DURATION_MS, prev + dt));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [runKey]);

  // 60fps metallic confetti cannon, fireworks bursts & sweeping stadium floodlights
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = [
      '#FBBF24',
      '#FDE68A',
      '#FFFFFF',
      club.primaryColor || '#0EA5E9',
      club.secondaryColor || '#F59E0B',
      payload.accentColor || '#38BDF8',
    ];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const confetti: ConfettiPiece[] = [];
    const sparks: FireworkSpark[] = [];

    const spawnConfettiBurst = (count: number, fromTop: boolean) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (let i = 0; i < count; i++) {
        confetti.push({
          x: fromTop ? Math.random() * w : w * (0.2 + Math.random() * 0.6),
          y: fromTop ? -20 - Math.random() * h * 0.5 : h * 0.78,
          vx: (Math.random() - 0.5) * (fromTop ? 2.2 : 9),
          vy: fromTop ? 1.8 + Math.random() * 3.4 : -7 - Math.random() * 7.5,
          w: 6 + Math.random() * 7,
          h: 3 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.22,
          color: palette[Math.floor(Math.random() * palette.length)],
          alpha: 0.92,
        });
      }
    };

    const spawnFirework = (cx: number, cy: number) => {
      const baseColor = palette[Math.floor(Math.random() * palette.length)];
      for (let i = 0; i < 38; i++) {
        const angle = (Math.PI * 2 * i) / 38 + Math.random() * 0.15;
        const speed = 2.2 + Math.random() * 4.8;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 45 + Math.random() * 25,
          color: i % 3 === 0 ? '#FFFFFF' : baseColor,
          size: 2 + Math.random() * 2.2,
        });
      }
    };

    spawnConfettiBurst(110, false);
    spawnConfettiBurst(75, true);

    let frame = 0;
    let rafId = 0;
    const render = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Volumetric sweeping championship floodlight beams
      const t = frame * 0.014;
      for (let b = 0; b < 4; b++) {
        const originX = (w / 3) * b;
        const sway = Math.sin(t + b * 1.4) * 0.34;
        const grad = ctx.createLinearGradient(originX, h, originX + sway * w * 0.6, 0);
        grad.addColorStop(0, b % 2 === 0 ? 'rgba(251, 191, 36, 0.18)' : 'rgba(56, 189, 248, 0.14)');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(originX - 24, h);
        ctx.lineTo(originX + 24, h);
        ctx.lineTo(originX + sway * w * 0.75 + 160, 0);
        ctx.lineTo(originX + sway * w * 0.75 - 160, 0);
        ctx.closePath();
        ctx.fill();
      }

      if (!pausedRef.current) {
        frame++;
        if (frame % 48 === 12) {
          spawnFirework(w * (0.15 + Math.random() * 0.7), h * (0.14 + Math.random() * 0.32));
        }
        if (frame % 35 === 0 && confetti.length < 220) {
          spawnConfettiBurst(18, true);
        }
      }

      // Draw & update fireworks sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        if (!pausedRef.current) {
          s.x += s.vx;
          s.y += s.vy;
          s.vy += 0.06;
          s.vx *= 0.98;
          s.life++;
        }
        const a = Math.max(0, 1 - s.life / s.maxLife);
        if (a <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = a;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw & update metallic confetti
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        if (!pausedRef.current) {
          c.x += c.vx + Math.sin(frame * 0.04 + i) * 0.5;
          c.y += c.vy;
          c.vy = Math.min(4.2, c.vy + 0.085);
          c.rot += c.vrot;
          if (c.y > h + 25) {
            c.y = -15;
            c.x = Math.random() * w;
            c.vy = 1.6 + Math.random() * 2.4;
          }
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.globalAlpha = c.alpha;
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [club.primaryColor, club.secondaryColor, payload.accentColor, runKey]);

  const scene: 1 | 2 | 3 = elapsedMs < 2350 ? 1 : elapsedMs < 5750 ? 2 : 3;
  const progressPct = Math.min(100, (elapsedMs / DURATION_MS) * 100);
  const currentSec = Math.floor(elapsedMs / 1000);
  const totalSec = Math.floor(DURATION_MS / 1000);

  const handleReplay = () => {
    setElapsedMs(0);
    setPaused(false);
    setRunKey((k) => k + 1);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between overflow-hidden bg-[#050811]"
      role="dialog"
      aria-modal="true"
      aria-label="Championship Trophy Lift Ceremony"
    >
      {/* Stadium Glow Backdrop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 42%, ${club.primaryColor}45 0%, rgba(251,191,36,0.14) 36%, #050811 78%)`,
        }}
      />

      {/* 60fps Confetti, Fireworks & Floodlight Canvas */}
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* Cinema Letterbox Top Bar */}
      <div className="relative z-20 flex items-center justify-between border-b border-amber-400/20 bg-black/75 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-white">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            LIVE CEREMONY
          </span>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-200">
            {payload.subtitle}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1 text-xs font-bold text-slate-200 hover:border-amber-400 hover:text-white"
        >
          <span>Skip</span>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Main Broadcast Stage */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 text-center">
        {/* SCENE 1: CHAMPIONS INTRO SLAM */}
        {scene === 1 && (
          <div key={`s1-${runKey}`} className="animate-cinematic-zoom flex flex-col items-center gap-4">
            <div className="relative">
              <div className="absolute -inset-8 rounded-full bg-amber-400/25 blur-2xl" />
              <ClubShield
                shortCode={club.shortCode}
                primaryColor={club.primaryColor}
                secondaryColor={club.secondaryColor}
                crest={club.crest}
                size="lg"
              />
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-amber-400/20 px-4 py-1 text-xs font-black uppercase tracking-[0.22em] text-amber-200">
              <Crown className="h-4 w-4 text-amber-300" />
              <span>WE ARE THE CHAMPIONS</span>
            </div>
            <h1 className="max-w-3xl bg-gradient-to-b from-white via-amber-100 to-amber-400 bg-clip-text font-display text-5xl font-black uppercase leading-none tracking-wider text-transparent drop-shadow-[0_6px_30px_rgba(251,191,36,0.5)] sm:text-7xl">
              {club.name}
            </h1>
            <p className="font-display text-2xl font-extrabold uppercase tracking-widest text-sky-300 sm:text-3xl">
              {payload.title}
            </p>
          </div>
        )}

        {/* SCENE 2: THE TROPHY LIFT */}
        {scene === 2 && (
          <div key={`s2-${runKey}`} className="flex flex-col items-center gap-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-slate-950/80 px-4 py-1 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300 backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5" />
              <span>THE TROPHY LIFT</span>
            </div>

            <div className="relative flex items-center justify-center">
              {/* Rotating Golden Sunburst Halo */}
              <div
                className="animate-rays-spin pointer-events-none absolute -inset-12 rounded-full opacity-45 blur-md"
                style={{
                  background:
                    'conic-gradient(from 0deg, transparent 0deg, rgba(251,191,36,0.55) 20deg, transparent 40deg, rgba(251,191,36,0.4) 90deg, transparent 115deg, rgba(251,191,36,0.55) 180deg, transparent 210deg, rgba(251,191,36,0.4) 270deg, transparent 300deg)',
                }}
              />
              {/* High-Res Shipped Trophy Image */}
              <div className="animate-trophy-rise relative h-56 w-56 overflow-hidden rounded-3xl border-2 border-amber-300/85 bg-slate-950 shadow-[0_0_70px_rgba(251,191,36,0.55)] sm:h-64 sm:w-64">
                <img
                  src={payload.trophyImageUrl}
                  alt={payload.trophyName}
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-amber-300/15" />
                <div className="absolute inset-x-0 bottom-2 px-3 text-center">
                  <p className="font-display text-lg font-black uppercase tracking-wider text-amber-200 drop-shadow">
                    {payload.trophyName}
                  </p>
                </div>
              </div>
            </div>

            {/* Animated Cheering Squad Silhouettes Raising the Cup in Club Colors */}
            <div className="flex items-end justify-center gap-3 pt-1">
              {[-2, -1, 0, 1, 2].map((slot) => (
                <div
                  key={slot}
                  className="animate-squad-cheer flex flex-col items-center"
                  style={{ animationDelay: `${Math.abs(slot) * 0.14}s` }}
                >
                  <div
                    className="h-3.5 w-3.5 rounded-full border border-white/40"
                    style={{ backgroundColor: slot === 0 ? '#FBBF24' : '#F8FAFC' }}
                  />
                  <div
                    className={`mt-0.5 rounded-t-lg border border-white/30 ${
                      slot === 0 ? 'h-9 w-7' : 'h-7 w-6'
                    }`}
                    style={{
                      background: `linear-gradient(180deg, ${club.primaryColor} 0%, ${club.secondaryColor} 100%)`,
                    }}
                  />
                </div>
              ))}
            </div>

            <p className="font-display text-xl font-extrabold uppercase tracking-wider text-white sm:text-2xl">
              {payload.captainName
                ? `${payload.captainName} lifts the ${payload.trophyName} for ${club.name}!`
                : `${club.name} lift the ${payload.trophyName} to the sky!`}
            </p>
          </div>
        )}

        {/* SCENE 3: DYNASTY IMMORTALIZED FINALE */}
        {scene === 3 && (
          <div
            key={`s3-${runKey}`}
            className="animate-cinematic-zoom w-full max-w-xl rounded-3xl border-2 border-amber-400/70 bg-slate-950/90 p-6 shadow-[0_0_80px_rgba(251,191,36,0.35)] backdrop-blur-xl"
          >
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:text-left">
              <div className="relative h-36 w-36 shrink-0 overflow-hidden rounded-2xl border-2 border-amber-300/80 shadow-xl">
                <img
                  src={payload.trophyImageUrl}
                  alt={payload.trophyName}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-md bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>DYNASTY IMMORTALIZED</span>
                </div>
                <h2 className="font-display text-3xl font-black uppercase leading-none text-white">
                  {payload.title}
                </h2>
                <p className="text-xs font-bold text-amber-200">{payload.trophyName}</p>
                <p className="text-xs text-slate-300">{payload.subtitle}</p>
                <p className="text-[11px] font-semibold text-emerald-300">
                  Added to Club Trophy Museum · +350 Dynasty Points
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-200 hover:border-amber-400 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Replay Ceremony</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-amber-300"
              >
                <Crown className="h-4 w-4" />
                <span>Continue Dynasty</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Cinema Letterbox Bottom Playback Bar */}
      <div className="relative z-20 border-t border-amber-400/20 bg-black/80 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <button
            type="button"
            onClick={() => (elapsedMs >= DURATION_MS ? handleReplay() : setPaused((p) => !p))}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300"
            aria-label={paused ? 'Play Ceremony' : 'Pause Ceremony'}
          >
            {elapsedMs >= DURATION_MS ? (
              <RotateCcw className="h-4 w-4" />
            ) : paused ? (
              <Play className="h-4 w-4 fill-current" />
            ) : (
              <Pause className="h-4 w-4" />
            )}
          </button>

          <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 transition-[width] duration-75"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <span className="shrink-0 font-mono-num text-[11px] font-bold text-slate-300">
            {`00:0${currentSec} / 00:0${totalSec}`}
          </span>
        </div>
      </div>
    </div>
  );
};
