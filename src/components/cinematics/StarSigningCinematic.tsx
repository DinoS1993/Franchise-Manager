import React, { useEffect, useRef, useState } from 'react';
import { Award, CheckCircle2, Pause, Play, RotateCcw, Share2, Sparkles, Star, X } from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import {
  computeStarRating,
  getCountryFlag,
  inferOriginForAthlete,
} from '../../engine/athlete';
import { getAthleteRarity, SPECIAL_ABILITY_META } from '../../engine/tactics';
import { hapticsService } from '../../services/hapticsService';
import { shareBragCard } from '../../services/shareService';
import { soundEngine } from '../../services/soundEngine';
import type { ClubIdentity } from '../../types/game';
import { formatCurrency, formatStars } from '../../utils/format';
import { AthletePortrait } from '../shared/AthletePortrait';
import { resolveAthleteCardTheme } from '../shared/athleteCardThemes';
import { ClubShield } from '../shared/ClubShield';
import { getStarAnnouncementTier, type StarSigningPayload } from './cinematicTypes';
import { StarSigning3DStage } from './StarSigning3DStage';
import {
  getSigningVideoCandidates,
  probeFirstAvailableVideo,
} from './cinematicAssetLoader';
import {
  getDeveloperModeEnabled,
  getGraphicsQuality,
  getPerfDebugEnabled,
  setGraphicsQuality,
  subscribeDeveloperMode,
  subscribePerfDebug,
  type GraphicsQuality,
} from '../../three/renderCore';

interface StarSigningCinematicProps {
  payload: StarSigningPayload;
  club: ClubIdentity;
  onClose: () => void;
}

const DURATION_MS = 10800;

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
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [assetStatus, setAssetStatus] = useState<string>('');
  const [quality, setQuality] = useState<GraphicsQuality>(() => getGraphicsQuality());
  const [devMode, setDevMode] = useState<boolean>(() => getDeveloperModeEnabled());
  const [perfDebug, setPerfDebug] = useState<boolean>(() => getPerfDebugEnabled());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pausedRef = useRef(paused);
  const elapsedMsRef = useRef(0);

  useEffect(() => {
    const unsubDev = subscribeDeveloperMode(setDevMode);
    const unsubPerf = subscribePerfDebug(setPerfDebug);
    return () => {
      unsubDev();
      unsubPerf();
    };
  }, []);
  const showDevPills = devMode && perfDebug;

  const toggleQuality = () => {
    const next: GraphicsQuality = quality === 'high' ? 'performance' : 'high';
    setQuality(next);
    setGraphicsQuality(next);
  };

  useEffect(() => {
    pausedRef.current = paused;
    const vid = videoRef.current;
    if (vid) {
      if (paused) vid.pause();
      else void vid.play().catch(() => {});
    }
  }, [paused]);

  // Option 3 Priority 1: Auto-detect HD .mp4/.webm signing clip in /videos/ before falling back to Realistic GLB 3D
  useEffect(() => {
    const ctrl = new AbortController();
    setVideoUrl(null);
    void probeFirstAvailableVideo(
      getSigningVideoCandidates(athlete.sportId),
      ctrl.signal
    ).then((found) => {
      if (!ctrl.signal.aborted && found) {
        setVideoUrl(found);
        setAssetStatus('HD Video');
      }
    });
    return () => ctrl.abort();
  }, [athlete.sportId]);

  // Synchronized broadcast audio & tactile haptics across all 3 signing acts
  useEffect(() => {
    soundEngine.play('ui_contract');
    soundEngine.play('derby_hype');
    hapticsService.medium();
    const presentTimer = window.setTimeout(() => {
      soundEngine.play('walkout_reveal');
      hapticsService.celebrate();
    }, 3600);
    const arenaTimer = window.setTimeout(() => {
      soundEngine.play('crowd_cheer');
      hapticsService.heavy();
    }, 6800);
    const finishTimer = window.setTimeout(() => {
      soundEngine.play('ui_reward');
    }, 9600);
    return () => {
      window.clearTimeout(presentTimer);
      window.clearTimeout(arenaTimer);
      window.clearTimeout(finishTimer);
    };
  }, [runKey]);

  // Master broadcast video timeline clock:
  // Updates `elapsedMsRef` at native 60/120fps for silky WebGL camera & animation while
  // throttling React scouting-card re-renders to ~25fps (with instant flush on act boundaries).
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSyncTs = lastTs;
    let lastAct: 1 | 2 | 3 = 1;
    let isFirstTick = true;
    elapsedMsRef.current = 0;
    setElapsedMs(0);

    const tick = (now: number) => {
      const rawDt = now - lastTs;
      lastTs = now;
      const dt = isFirstTick ? 0 : Math.min(34, Math.max(0, rawDt));
      isFirstTick = false;

      if (!pausedRef.current && elapsedMsRef.current < DURATION_MS) {
        const nextMs = Math.min(DURATION_MS, elapsedMsRef.current + dt);
        elapsedMsRef.current = nextMs;
        const nextAct: 1 | 2 | 3 = nextMs < 3600 ? 1 : nextMs < 6800 ? 2 : 3;
        if (nextAct !== lastAct || nextMs >= DURATION_MS || now - lastUiSyncTs >= 40) {
          lastAct = nextAct;
          lastUiSyncTs = now;
          setElapsedMs(nextMs);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [runKey]);

  const act: 1 | 2 | 3 = elapsedMs < 3600 ? 1 : elapsedMs < 6800 ? 2 : 3;
  const progressPct = Math.min(100, (elapsedMs / DURATION_MS) * 100);
  const currentSec = Math.floor(elapsedMs / 1000);
  const totalSec = Math.floor(DURATION_MS / 1000);

  // Smooth animated stat roll-up while the video plays
  const ovrRamp = Math.min(1, Math.max(0, (elapsedMs - 300) / 1700));
  const shownOvr = Math.round(45 + (athlete.overall - 45) * ovrRamp);
  const shownPot = Math.round(50 + (athlete.potential - 50) * ovrRamp);

  const statRows = [
    { key: 'attack', label: 'Attack', value: athlete.attack, delayMs: 120, barColor: 'from-rose-500 to-amber-400' },
    { key: 'defense', label: 'Defense', value: athlete.defense, delayMs: 260, barColor: 'from-sky-500 to-cyan-300' },
    { key: 'physical', label: 'Physical', value: athlete.physical, delayMs: 400, barColor: 'from-emerald-500 to-lime-300' },
    { key: 'tacticalIQ', label: 'Tactical IQ', value: athlete.tacticalIQ, delayMs: 540, barColor: 'from-violet-500 to-fuchsia-400' },
  ];
  const peakStatValue = Math.max(...statRows.map((s) => s.value));

  const actItems: { id: 1 | 2 | 3; label: string; startMs: number }[] = [
    { id: 1, label: '1. Press Desk', startMs: 0 },
    { id: 2, label: '2. Photo-Op', startMs: 3650 },
    { id: 3, label: '3. Arena Debut', startMs: 6850 },
  ];

  const handleJumpToAct = (startMs: number) => {
    elapsedMsRef.current = startMs;
    setElapsedMs(startMs);
    setPaused(false);
    const vid = videoRef.current;
    if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
      vid.currentTime = Math.min(vid.duration - 0.1, (startMs / DURATION_MS) * vid.duration);
    }
    if (startMs >= 6800) soundEngine.play('crowd_cheer');
    else if (startMs >= 3600) soundEngine.play('walkout_reveal');
    else soundEngine.play('ui_tab');
  };

  const handleReplay = () => {
    elapsedMsRef.current = 0;
    setElapsedMs(0);
    setPaused(false);
    setRunKey((k) => k + 1);
    const vid = videoRef.current;
    if (vid) {
      vid.currentTime = 0;
      void vid.play().catch(() => {});
    }
  };

  const specialMeta = athlete.specialAbility ? SPECIAL_ABILITY_META[athlete.specialAbility] : null;

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between overflow-hidden bg-[#050914]"
      role="dialog"
      aria-modal="true"
      aria-label={`Star Signing Presentation — ${athlete.name}`}
    >
      {/* Option 3: Play HD Video from /videos/ if present, otherwise Real-Time GLB 2-Phase Cutscene */}
      {videoUrl ? (
        <video
          ref={videoRef}
          key={`${videoUrl}_${runKey}`}
          src={videoUrl}
          autoPlay
          playsInline
          muted
          loop
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <StarSigning3DStage
          payload={payload}
          club={club}
          elapsedMsRef={elapsedMsRef}
          paused={paused}
          runKey={runKey}
          quality={quality}
          onAssetStatus={setAssetStatus}
        />
      )}

      {/* Subtle directional vignette keeping 3D action crisp and stats legible */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(4,7,18,0.4)_0%,rgba(4,7,18,0.08)_45%,rgba(4,7,18,0.78)_100%)] sm:bg-[linear-gradient(90deg,rgba(4,7,18,0.12)_0%,rgba(4,7,18,0.08)_55%,rgba(4,7,18,0.74)_100%)]" />

      {/* Top Broadcast Letterbox Bar + Act Switcher (Zero backdrop-blur over WebGL!) */}
      <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-gradient-to-b from-black/90 via-black/65 to-transparent px-3 py-1.5 sm:px-5 sm:py-2 [@media(max-height:540px)]:py-1">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.16em] text-slate-950 shadow-sm"
            style={{ background: `linear-gradient(90deg, ${tier.accentFrom}, ${tier.accentTo})` }}
          >
            <Sparkles className="h-3 w-3" />
            {tier.tag}
          </span>

          {!videoUrl && (
            <div className="flex items-center gap-0.5 rounded-full border border-white/15 bg-[#070d1b]/90 p-0.5">
              {actItems.map((item) => {
                const active = act === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleJumpToAct(item.startMs)}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                      active
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {showDevPills && assetStatus && (
            <span className="hidden rounded-full border border-emerald-400/35 bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-200 lg:inline-flex">
              {assetStatus}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {showDevPills && !videoUrl && (
            <button
              type="button"
              onClick={toggleQuality}
              className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold uppercase transition ${
                quality === 'high'
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                  : 'border-white/15 bg-[#070d1b]/90 text-slate-300 hover:text-white'
              }`}
            >
              {quality === 'high' ? 'Bloom: High' : 'Bloom: Off'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void shareBragCard({
                kind: 'signing',
                club,
                eyebrow: payload.sourceLabel,
                headline: athlete.name,
                subtitle: `${sportConfig.shortName} · ${athlete.position} · Age ${athlete.age} · ${origin.countryName}`,
                highlightBadge: `${athlete.overall} OVR · ${athlete.potential} POT`,
                statPills: [
                  `#${athlete.jerseyNumber ?? 10} ${rarity.label}`,
                  payload.feeLabel || 'New Signing',
                  sportConfig.shortName,
                ],
                accentHex: tier.accentFrom,
              });
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-500/20 px-2.5 py-1 text-xs font-bold text-sky-200 transition hover:bg-sky-500/30"
            title="Share Star Signing Card"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-[#070d1b]/90 px-2.5 py-1 text-xs font-bold text-slate-100 transition hover:bg-slate-800"
          >
            <span>Skip</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Floating Broadcast Collectible Signing Card Overlay (Viewport-safe on landscape phones, zero backdrop-blur over WebGL!) */}
      {(() => {
        const cardTheme = resolveAthleteCardTheme(athlete);
        return (
          <div className="pointer-events-none relative z-10 flex min-h-0 flex-1 items-center justify-end overflow-hidden px-3 py-2 sm:px-5 sm:py-3 [@media(max-height:540px)]:py-1.5">
            <aside
              className={`pointer-events-auto relative flex max-h-full w-full max-w-[324px] flex-col justify-between gap-2.5 overflow-hidden rounded-2xl border p-3.5 sm:max-w-[344px] sm:gap-3 sm:p-4 [@media(min-height:600px)]:min-h-[410px] [@media(max-height:540px)]:h-full [@media(max-height:540px)]:max-h-[348px] [@media(max-height:540px)]:max-w-[320px] [@media(max-height:540px)]:gap-1.5 [@media(max-height:540px)]:rounded-xl [@media(max-height:540px)]:p-2.5 ${cardTheme.borderClass}`}
              style={{ background: cardTheme.cardBg }}
            >
              {/* Geometric tier foil texture & animated metallic sweep */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{ background: cardTheme.patternBg }}
              />
              {cardTheme.foilGradient && (
                <div
                  className={cardTheme.fastFoil ? 'fm-card-sheen-fast' : 'fm-card-sheen'}
                  style={{ background: cardTheme.foilGradient }}
                />
              )}
              <div
                className="pointer-events-none absolute inset-x-6 top-0 h-[2px] rounded-b-full"
                style={{
                  background: `linear-gradient(90deg, transparent, ${cardTheme.accentHex}, transparent)`,
                }}
              />
              {cardTheme.showSparkles && (
                <span
                  className="fm-card-sparkle pointer-events-none absolute right-3 top-3 h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: cardTheme.accentHex,
                    boxShadow: `0 0 10px ${cardTheme.accentHex}`,
                  }}
                />
              )}

              {/* Club + Signing Headline Header */}
              <div className="relative z-10 flex items-center justify-between gap-2 border-b border-white/10 pb-2 [@media(max-height:540px)]:pb-1.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <ClubShield
                    shortCode={club.shortCode}
                    primaryColor={club.primaryColor}
                    secondaryColor={club.secondaryColor}
                    crest={club.crest}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p
                      className="truncate text-[9.5px] font-black uppercase tracking-[0.15em]"
                      style={{ color: cardTheme.accentHex }}
                    >
                      {payload.sourceLabel}
                    </p>
                    <p className="truncate text-xs font-bold text-white">{club.name}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-md border border-white/15 bg-slate-950/75 px-2 py-0.5 font-mono text-xs font-black text-white">
                  #{athlete.jerseyNumber ?? 10}
                </span>
              </div>

              {/* Athlete Portrait + Name + Nationality + Tier & Prodigy Badges */}
              <div className="relative z-10 flex items-center gap-2.5">
                <AthletePortrait
                  athlete={athlete}
                  clubPrimary={club.primaryColor}
                  clubSecondary={club.secondaryColor}
                  size="md"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="truncate text-sm font-black uppercase leading-tight text-white sm:text-base [@media(max-height:540px)]:text-[13.5px]">
                    {athlete.name}
                  </h2>
                  <p className="truncate text-[10.5px] font-semibold text-slate-300 [@media(max-height:540px)]:text-[10px]">
                    {getCountryFlag(origin.nationality)} {origin.countryName} · {athlete.position} · Age{' '}
                    {athlete.age}
                  </p>
                  <div className="flex flex-nowrap items-center gap-1.5 overflow-hidden pt-0.5">
                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[8.5px] font-bold uppercase leading-none text-cyan-200">
                      {sportConfig.shortName}
                    </span>
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 text-[8.5px] font-black uppercase leading-none ${cardTheme.tierBadgeClass}`}
                    >
                      {cardTheme.showCrown ? '👑 ' : ''}
                      {rarity.label}
                    </span>
                    {cardTheme.isProdigy && (
                      <span className="shrink-0 rounded border border-fuchsia-400/75 bg-fuchsia-500/25 px-1.5 py-0.5 text-[8.5px] font-black uppercase leading-none text-fuchsia-100">
                        ★ Prodigy
                      </span>
                    )}
                    <span className="truncate text-[10px] font-bold leading-none text-amber-300">
                      {formatStars(computeStarRating(athlete.overall))}
                    </span>
                  </div>
                </div>
              </div>

              {/* Live Roll-Up OVR & POT Gauges */}
              <div className="relative z-10 grid grid-cols-2 gap-2">
                <div
                  className="rounded-xl border px-2.5 py-1.5 text-center [@media(max-height:540px)]:rounded-lg [@media(max-height:540px)]:py-1"
                  style={{
                    borderColor: `${cardTheme.accentHex}66`,
                    background: 'rgba(2, 6, 23, 0.72)',
                  }}
                >
                  <div
                    className="text-[9px] font-bold uppercase tracking-widest"
                    style={{ color: cardTheme.accentHex }}
                  >
                    Overall
                  </div>
                  <div
                    className={`text-2xl font-black leading-tight sm:text-[26px] [@media(max-height:540px)]:text-xl ${cardTheme.ovrTextClass}`}
                  >
                    {shownOvr}
                  </div>
                </div>
                <div className="rounded-xl border border-cyan-400/35 bg-slate-950/75 px-2.5 py-1.5 text-center [@media(max-height:540px)]:rounded-lg [@media(max-height:540px)]:py-1">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-cyan-200/90">
                    Potential
                  </div>
                  <div className="text-2xl font-black leading-tight text-cyan-300 sm:text-[26px] [@media(max-height:540px)]:text-xl">
                    {shownPot}
                  </div>
                </div>
              </div>

              {/* Live Highlighted Scouting Attribute Bars (2x2 on landscape phones, 1-col on tall screens) */}
              <div className="relative z-10 grid grid-cols-2 gap-x-3 gap-y-2 [@media(min-height:600px)]:grid-cols-1 [@media(max-height:540px)]:gap-y-1.5">
                {statRows.map((stat) => {
                  const hasStarted = elapsedMs >= stat.delayMs;
                  const barProgress = Math.min(1, Math.max(0, (elapsedMs - stat.delayMs) / 720));
                  const animatedVal = Math.round(stat.value * barProgress);
                  const isPeak = stat.value === peakStatValue && barProgress > 0.8;
                  return (
                    <div key={stat.key}>
                      <div className="flex items-center justify-between text-[10.5px] [@media(max-height:540px)]:text-[10px]">
                        <span className={`font-bold ${isPeak ? 'text-amber-300' : 'text-slate-200'}`}>
                          {stat.label}
                          {isPeak ? ' ★' : ''}
                        </span>
                        <span className="font-mono font-black text-white">
                          {hasStarted ? animatedVal : '--'}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${stat.barColor} transition-[width] duration-100`}
                          style={{ width: `${hasStarted ? Math.min(100, animatedVal) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Special Ability, Personality & Contract Fee Badges */}
              <div className="relative z-10 flex flex-nowrap items-center gap-1.5 overflow-hidden border-t border-white/10 pt-2 text-[9.5px] [@media(max-height:540px)]:pt-1.5">
                {specialMeta && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/45 bg-amber-500/20 px-2 py-0.5 font-extrabold leading-none text-amber-200">
                    <Award className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">{specialMeta.label}</span>
                  </span>
                )}
                {athlete.personality && (
                  <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2 py-0.5 font-bold leading-none text-cyan-200">
                    <Star className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">{athlete.personality}</span>
                  </span>
                )}
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-bold leading-none text-emerald-200">
                  <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
                  {payload.feeLabel || formatCurrency(athlete.marketValue, true)}
                </span>
              </div>

              {act === 3 && (
                <button
                  type="button"
                  onClick={onClose}
                  className="relative z-10 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-3 py-2 text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:brightness-110 [@media(max-height:540px)]:py-1.5 [@media(max-height:540px)]:text-[10.5px]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Welcome to the Squad</span>
                </button>
              )}
            </aside>
          </div>
        );
      })()}

      {/* Bottom Broadcast Timeline & Playback Controls (Zero backdrop-blur over WebGL!) */}
      <div className="relative z-10 shrink-0 border-t border-white/10 bg-[#050914]/94 px-3 py-1.5 sm:px-5 sm:py-2 [@media(max-height:540px)]:py-1">
        <div className="mx-auto flex max-w-5xl items-center gap-2 text-xs text-slate-300 sm:gap-3">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
            aria-label={paused ? 'Play signing video' : 'Pause signing video'}
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[11px] font-bold text-white transition hover:bg-white/20"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Replay</span>
          </button>

          <div className="flex flex-1 items-center gap-2">
            <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full transition-[width] duration-75"
                style={{
                  width: `${progressPct}%`,
                  background: `linear-gradient(90deg, ${tier.accentFrom}, ${tier.accentTo})`,
                }}
              />
              <span className="absolute top-0 left-[33.3%] h-full w-0.5 bg-black/70" />
              <span className="absolute top-0 left-[63%] h-full w-0.5 bg-black/70" />
            </div>
            <span className="shrink-0 whitespace-nowrap text-right font-mono text-[11px] text-slate-300">
              00:{String(currentSec).padStart(2, '0')} / 00:{String(totalSec).padStart(2, '0')}
            </span>
          </div>

          <span className="hidden text-[11px] font-semibold text-cyan-300 sm:inline">
            {act === 1
              ? 'Press Conference · Official Contract'
              : act === 2
                ? 'Official Club Photo-Op'
                : `${sportConfig.shortName} Stadium Unveiling`}
          </span>
        </div>
      </div>
    </div>
  );
};
