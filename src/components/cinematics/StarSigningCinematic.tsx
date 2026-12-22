import React, { useEffect, useRef, useState } from 'react';
import { Award, Pause, Play, RotateCcw, Sparkles, Star, X } from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import {
  computeStarRating,
  getCountryFlag,
  inferOriginForAthlete,
} from '../../engine/athlete';
import { getAthleteRarity, SPECIAL_ABILITY_META } from '../../engine/tactics';
import { soundEngine } from '../../services/soundEngine';
import type { ClubIdentity } from '../../types/game';
import { formatStars } from '../../utils/format';
import { AthletePortrait } from '../shared/AthletePortrait';
import { ClubShield } from '../shared/ClubShield';
import { getStarAnnouncementTier, type StarSigningPayload } from './cinematicTypes';

interface StarSigningCinematicProps {
  payload: StarSigningPayload;
  club: ClubIdentity;
  onClose: () => void;
}

const DURATION_MS = 6800;

interface TunnelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
}

interface CameraFlash {
  x: number;
  y: number;
  r: number;
  life: number;
  maxLife: number;
}

export const StarSigningCinematic: React.FC<StarSigningCinematicProps> = ({
  payload,
  club,
  onClose,
}) => {
  const { athlete } = payload;
  const sportConfig = getSportConfig(athlete.sportId);
  const origin = inferOriginForAthlete(athlete);
  const rarity = getAthleteRarity(athlete.overall);
  const tier = getStarAnnouncementTier(athlete);

  const [elapsedMs, setElapsedMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Synchronized walkout build-up + explosive reveal brass chord
  useEffect(() => {
    soundEngine.play('derby_hype');
    const revealTimer = window.setTimeout(() => {
      soundEngine.play('walkout_reveal');
    }, 1680);
    const lockTimer = window.setTimeout(() => {
      soundEngine.play('ui_reward');
    }, 4150);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(lockTimer);
    };
  }, [runKey]);

  // Master cinema playback clock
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

  // 60fps tunnel laser spotlights, rising aura sparks & paparazzi camera flashes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = [
      tier.accentFrom,
      tier.accentTo,
      club.primaryColor || '#0EA5E9',
      club.secondaryColor || '#F59E0B',
      '#FFFFFF',
    ];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: TunnelParticle[] = Array.from({ length: 85 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 0.9,
      vy: -0.8 - Math.random() * 2.1,
      size: 1.5 + Math.random() * 2.8,
      alpha: 0.35 + Math.random() * 0.65,
      color: palette[Math.floor(Math.random() * palette.length)],
    }));

    const flashes: CameraFlash[] = [];
    let frame = 0;
    let rafId = 0;

    const render = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Sweeping press-room tunnel laser beams
      const t = frame * 0.022;
      for (let i = 0; i < 4; i++) {
        const fromLeft = i < 2;
        const ox = fromLeft ? 0 : w;
        const oy = h * (0.15 + (i % 2) * 0.55);
        const angle = (fromLeft ? 0.15 : Math.PI - 0.15) + Math.sin(t + i * 1.3) * 0.25;
        const len = Math.max(w, h) * 1.1;
        const tx = ox + Math.cos(angle) * len;
        const ty = oy + Math.sin(angle) * len;
        const grad = ctx.createLinearGradient(ox, oy, tx, ty);
        grad.addColorStop(0, i % 2 === 0 ? `${tier.accentFrom}38` : `${club.primaryColor}35`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(ox, oy - 12);
        ctx.lineTo(ox, oy + 12);
        ctx.lineTo(tx, ty + 110);
        ctx.lineTo(tx, ty - 110);
        ctx.closePath();
        ctx.fill();
      }

      if (!pausedRef.current) {
        frame++;
        // Paparazzi camera flashes
        if (frame % 14 === 0) {
          flashes.push({
            x: w * (0.08 + Math.random() * 0.84),
            y: h * (0.14 + Math.random() * 0.72),
            r: 22 + Math.random() * 44,
            life: 0,
            maxLife: 16,
          });
        }
      }

      // Draw camera flashes
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        if (!pausedRef.current) f.life++;
        const a = Math.max(0, 1 - f.life / f.maxLife);
        if (a <= 0) {
          flashes.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, f.r);
        grad.addColorStop(0, `rgba(255,255,255,${0.85 * a})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rising starlight sparks
      for (const p of particles) {
        if (!pausedRef.current) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -10) {
            p.y = h + 10;
            p.x = Math.random() * w;
          }
        }
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [club.primaryColor, club.secondaryColor, tier.accentFrom, tier.accentTo, runKey]);

  const scene: 1 | 2 | 3 = elapsedMs < 1700 ? 1 : elapsedMs < 4100 ? 2 : 3;
  const progressPct = Math.min(100, (elapsedMs / DURATION_MS) * 100);
  const currentSec = Math.floor(elapsedMs / 1000);
  const totalSec = Math.floor(DURATION_MS / 1000);

  // Smooth animated stat roll-up during Scene 2
  const statRamp = Math.min(1, Math.max(0, (elapsedMs - 1700) / 1400));
  const shownOvr = Math.round(45 + (athlete.overall - 45) * statRamp);
  const shownPot = Math.round(50 + (athlete.potential - 50) * statRamp);

  const handleReplay = () => {
    setElapsedMs(0);
    setPaused(false);
    setRunKey((k) => k + 1);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between overflow-hidden bg-[#040710]"
      role="dialog"
      aria-modal="true"
      aria-label={`Star Signing Unveiling — ${athlete.name}`}
    >
      {/* Club-tinted Tunnel Glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 45%, ${tier.glowColor} 0%, ${club.primaryColor}25 38%, #040710 78%)`,
        }}
      />

      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* Broadcast Top Bar */}
      <div className="relative z-20 flex items-center justify-between border-b border-white/10 bg-black/75 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-slate-950">
            <Sparkles className="h-3 w-3" />
            BREAKING NEWS
          </span>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
            {payload.sourceLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1 text-xs font-bold text-slate-200 hover:border-sky-400 hover:text-white"
        >
          <span>Skip</span>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Main Walkout Stage */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 text-center">
        {/* SCENE 1: BREAKING NEWS — FLAG & POSITION TEASE */}
        {scene === 1 && (
          <div key={`w1-${runKey}`} className="animate-cinematic-zoom flex flex-col items-center gap-4">
            <span
              className="rounded-full border px-4 py-1 text-xs font-black uppercase tracking-[0.24em] text-white"
              style={{
                borderColor: tier.accentFrom,
                backgroundColor: `${tier.accentFrom}25`,
              }}
            >
              {tier.tag}
            </span>
            <div className="text-7xl drop-shadow-[0_0_30px_rgba(255,255,255,0.45)] sm:text-8xl">
              {getCountryFlag(origin.nationality)}
            </div>
            <p className="font-display text-3xl font-black uppercase tracking-widest text-white sm:text-5xl">
              {origin.countryName}
            </p>
            <div className="flex items-center gap-2">
              <span
                className="rounded-lg px-3 py-1 font-mono-num text-sm font-black uppercase text-slate-950"
                style={{ backgroundColor: sportConfig.accentColor }}
              >
                {sportConfig.shortName}
              </span>
              <span className="rounded-lg border border-white/25 bg-slate-900/90 px-3 py-1 font-mono-num text-sm font-black uppercase text-white">
                {athlete.position}
              </span>
            </div>
          </div>
        )}

        {/* SCENE 2: STAR WALKOUT BURST */}
        {scene === 2 && (
          <div key={`w2-${runKey}`} className="animate-walkout-burst flex flex-col items-center gap-4">
            <p
              className="font-display text-lg font-black uppercase tracking-[0.25em]"
              style={{ color: tier.accentFrom }}
            >
              {tier.headline}
            </p>

            <div className="relative flex items-center justify-center">
              <div
                className="animate-rays-spin pointer-events-none absolute -inset-12 rounded-full opacity-45 blur-md"
                style={{
                  background: `conic-gradient(from 0deg, transparent 0deg, ${tier.accentFrom}80 25deg, transparent 50deg, ${tier.accentTo}60 120deg, transparent 150deg, ${tier.accentFrom}80 240deg, transparent 280deg)`,
                }}
              />
              <div
                className={`relative rounded-3xl border-2 bg-slate-950/90 p-5 shadow-2xl ${tier.borderColor}`}
                style={{ boxShadow: `0 0 70px ${tier.glowColor}` }}
              >
                <AthletePortrait
                  athlete={athlete}
                  clubPrimary={club.primaryColor}
                  clubSecondary={club.secondaryColor}
                  size="lg"
                />
              </div>
            </div>

            <h1 className="bg-gradient-to-b from-white via-slate-100 to-amber-200 bg-clip-text font-display text-5xl font-black uppercase leading-none tracking-wider text-transparent sm:text-6xl">
              {athlete.name}
            </h1>

            <div className="flex items-center gap-4">
              <div className="rounded-2xl border border-white/20 bg-slate-950/90 px-5 py-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">OVR</p>
                <p className="font-mono-num text-4xl font-black text-white">{shownOvr}</p>
              </div>
              <div className="rounded-2xl border border-emerald-400/40 bg-emerald-950/50 px-5 py-2">
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">POT</p>
                <p className="font-mono-num text-4xl font-black text-emerald-300">{shownPot}</p>
              </div>
            </div>

            {athlete.specialAbility && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-amber-500/20 px-4 py-1 text-xs font-extrabold text-amber-200">
                <Star className="h-3.5 w-3.5 fill-current text-amber-300" />
                <span>{SPECIAL_ABILITY_META[athlete.specialAbility].label}</span>
              </div>
            )}
          </div>
        )}

        {/* SCENE 3: OFFICIAL PRESS UNVEILING HERO CARD */}
        {scene === 3 && (
          <div
            key={`w3-${runKey}`}
            className={`animate-cinematic-zoom w-full max-w-xl rounded-3xl border-2 bg-slate-950/92 p-6 shadow-2xl backdrop-blur-xl ${tier.borderColor}`}
            style={{ boxShadow: `0 0 80px ${tier.glowColor}` }}
          >
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:text-left">
              <div className="relative shrink-0">
                <AthletePortrait
                  athlete={athlete}
                  clubPrimary={club.primaryColor}
                  clubSecondary={club.secondaryColor}
                  size="lg"
                />
                <div className="absolute -bottom-2 -right-2">
                  <ClubShield
                    shortCode={club.shortCode}
                    primaryColor={club.primaryColor}
                    secondaryColor={club.secondaryColor}
                    crest={club.crest}
                    size="sm"
                  />
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                  <span className={`rounded border px-2 py-0.5 text-[10px] font-black uppercase ${rarity.badgeClass}`}>
                    {rarity.label}
                  </span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                    {`${getCountryFlag(origin.nationality)} ${origin.countryName}`}
                  </span>
                  <span className="rounded bg-sky-500/20 px-2 py-0.5 font-mono-num text-[10px] font-bold text-sky-300">
                    {`#${athlete.jerseyNumber ?? 9} · ${athlete.position}`}
                  </span>
                </div>

                <h2 className="font-display text-3xl font-black uppercase leading-none text-white sm:text-4xl">
                  {athlete.name}
                </h2>

                <p className="text-xs font-semibold text-amber-200">
                  {`Welcome to ${club.name}! · ${sportConfig.name}`}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 text-xs sm:justify-start">
                  <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono-num font-extrabold text-white">
                    {`${athlete.overall} OVR`}
                  </span>
                  <span className="rounded-lg bg-emerald-950/60 px-2.5 py-1 font-mono-num font-extrabold text-emerald-300">
                    {`${athlete.potential} POT`}
                  </span>
                  <span className="text-slate-400">{`Age ${athlete.age}`}</span>
                  <span className="text-amber-400">
                    {formatStars(computeStarRating(athlete.overall))}
                  </span>
                </div>

                {athlete.specialAbility && (
                  <p className="text-[11px] font-bold text-amber-300">
                    {`★ ${SPECIAL_ABILITY_META[athlete.specialAbility].label}`}
                  </p>
                )}
                {payload.feeLabel && (
                  <p className="text-[11px] text-slate-400">{payload.feeLabel}</p>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold text-slate-200 hover:border-sky-400 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Replay Unveiling</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-extrabold uppercase tracking-wider text-slate-950 hover:bg-emerald-400"
              >
                <Award className="h-4 w-4" />
                <span>Welcome to the Club!</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Cinema Playback Progress Bar */}
      <div className="relative z-20 border-t border-white/10 bg-black/80 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <button
            type="button"
            onClick={() => (elapsedMs >= DURATION_MS ? handleReplay() : setPaused((p) => !p))}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-400 text-slate-950 hover:bg-sky-300"
            aria-label={paused ? 'Play Unveiling' : 'Pause Unveiling'}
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
              className="h-full transition-[width] duration-75"
              style={{
                width: `${progressPct}%`,
                background: `linear-gradient(90deg, ${tier.accentFrom}, ${tier.accentTo})`,
              }}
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
