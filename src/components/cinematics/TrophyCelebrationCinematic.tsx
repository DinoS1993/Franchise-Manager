import React, { useEffect, useRef, useState } from 'react';
import { Crown, Pause, Play, RotateCcw, Sparkles, Trophy, X } from 'lucide-react';
import type { ClubIdentity } from '../../types/game';
import { soundEngine } from '../../services/soundEngine';
import { ClubShield } from '../shared/ClubShield';
import type { TrophyCeremonyPayload } from './cinematicTypes';
import { TrophyCeremony3DStage } from './TrophyCeremony3DStage';
import {
  getTrophyVideoCandidates,
  probeFirstAvailableVideo,
} from './cinematicAssetLoader';
import {
  getGraphicsQuality,
  setGraphicsQuality,
  type GraphicsQuality,
} from '../../three/renderCore';

interface TrophyCelebrationCinematicProps {
  payload: TrophyCeremonyPayload;
  club: ClubIdentity;
  onClose: () => void;
}

const DURATION_MS = 9000;

export const TrophyCelebrationCinematic: React.FC<TrophyCelebrationCinematicProps> = ({
  payload,
  club,
  onClose,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [assetStatus, setAssetStatus] = useState<string>('');
  const [quality, setQuality] = useState<GraphicsQuality>(() => getGraphicsQuality());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pausedRef = useRef(paused);
  const elapsedMsRef = useRef(0);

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

  // Option 3 Priority 1: Check for an optional HD video in /videos/ before falling back to Realistic GLB 3D
  useEffect(() => {
    const ctrl = new AbortController();
    setVideoUrl(null);
    void probeFirstAvailableVideo(
      getTrophyVideoCandidates(payload.category, payload.sportId),
      ctrl.signal
    ).then((found) => {
      if (!ctrl.signal.aborted && found) {
        setVideoUrl(found);
        setAssetStatus('HD Video');
      }
    });
    return () => ctrl.abort();
  }, [payload.category, payload.sportId]);

  // Synchronized stadium roar + trophy hoist brass fanfare + celebration chime
  useEffect(() => {
    soundEngine.play('crowd_cheer');
    const fanfareTimer = window.setTimeout(() => {
      soundEngine.play('victory_fanfare');
    }, 2450);
    const cheerTimer = window.setTimeout(() => {
      soundEngine.play('crowd_cheer');
    }, 3150);
    const finaleTimer = window.setTimeout(() => {
      soundEngine.play('ui_reward');
    }, 6200);
    return () => {
      window.clearTimeout(fanfareTimer);
      window.clearTimeout(cheerTimer);
      window.clearTimeout(finaleTimer);
    };
  }, [runKey]);

  // Master broadcast video timeline clock:
  // Updates `elapsedMsRef` at native 60/120fps for silky WebGL motion while throttling
  // React HUD re-renders to ~20fps (with instant flush on act boundaries).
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
      // Skip initial mount compile spike on tick 1 so the ceremony starts smoothly at t = 0
      const dt = isFirstTick ? 0 : Math.min(34, Math.max(0, rawDt));
      isFirstTick = false;

      if (!pausedRef.current && elapsedMsRef.current < DURATION_MS) {
        const nextMs = Math.min(DURATION_MS, elapsedMsRef.current + dt);
        elapsedMsRef.current = nextMs;
        const nextAct: 1 | 2 | 3 = nextMs < 2450 ? 1 : nextMs < 5400 ? 2 : 3;
        if (nextAct !== lastAct || nextMs >= DURATION_MS || now - lastUiSyncTs >= 50) {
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

  const act: 1 | 2 | 3 = elapsedMs < 2450 ? 1 : elapsedMs < 5400 ? 2 : 3;
  const progressPct = Math.min(100, (elapsedMs / DURATION_MS) * 100);
  const currentSec = Math.floor(elapsedMs / 1000);
  const totalSec = Math.floor(DURATION_MS / 1000);

  const actLabel =
    act === 1
      ? 'Podium Presentation'
      : act === 2
        ? 'The Trophy Lift'
        : 'Champions Celebration';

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

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between overflow-hidden bg-[#050915]"
      role="dialog"
      aria-modal="true"
      aria-label={`Trophy Celebration Ceremony — ${payload.title}`}
    >
      {/* Option 3: Play HD Video if dropped into /videos/, else Real-Time GLB + trophy.glb 3D Ceremony */}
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
        <TrophyCeremony3DStage
          payload={payload}
          club={club}
          elapsedMsRef={elapsedMsRef}
          paused={paused}
          runKey={runKey}
          quality={quality}
          onAssetStatus={setAssetStatus}
        />
      )}

      {/* Subtle cinematic vignette keeping center stage crystal-clear */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,transparent_48%,rgba(3,7,18,0.68)_100%)]" />

      {/* Top Cinematic Letterbox Bar + Broadcast Bug (Zero backdrop-blur over WebGL!) */}
      <div className="relative z-10 flex items-center justify-between gap-2 border-b border-amber-400/20 bg-gradient-to-b from-black/90 via-black/65 to-transparent px-3 py-2 sm:px-6 sm:py-2.5">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-[#1a1305]/90 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.18em] text-amber-200">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            LIVE CEREMONY
          </span>
          <span className="rounded-full border border-white/15 bg-[#070d1b]/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-200">
            {actLabel}
          </span>
          {assetStatus && (
            <span className="hidden rounded-full border border-emerald-400/35 bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-200 sm:inline-flex">
              {assetStatus}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {!videoUrl && (
            <button
              type="button"
              onClick={toggleQuality}
              className={`rounded-lg border px-2.5 py-1 text-[10px] font-extrabold uppercase transition ${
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
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#070d1b]/90 px-2.5 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-slate-800"
          >
            <span>Skip</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Broadcast Lower-Third Overlay (never blocks the players hoisting the trophy!) */}
      <div className="relative z-10 mt-auto bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 pb-3 pt-8 sm:px-6 sm:pb-4 sm:pt-10">
        <div className="mx-auto flex max-w-5xl flex-col gap-2.5 sm:gap-3">
          {/* TV Lower-Third Championship Banner */}
          <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-amber-400/35 bg-gradient-to-b from-[#081020]/94 to-[#050a16]/96 p-3 shadow-[0_12px_40px_rgba(0,0,0,0.75)] sm:flex-row sm:items-center sm:px-5 sm:py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-amber-300/60 bg-slate-900 shadow-[0_0_24px_rgba(251,191,36,0.35)] sm:h-16 sm:w-16">
                <img
                  src={payload.trophyImageUrl}
                  alt={payload.trophyName}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">
                    <Crown className="h-3.5 w-3.5" />
                    {payload.trophyName}
                  </span>
                  {payload.scoreline && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                      {payload.scoreline}
                    </span>
                  )}
                </div>
                <h2 className="truncate text-base font-black uppercase tracking-tight text-white sm:text-2xl">
                  {payload.title}
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300 sm:text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-white">
                    <ClubShield
                      shortCode={club.shortCode}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      crest={club.crest}
                      size="sm"
                    />
                    {club.name}
                  </span>
                  <span className="text-slate-500">•</span>
                  <span className="truncate">
                    {payload.captainName
                      ? `Captain ${payload.captainName} lifts the trophy`
                      : `Season ${payload.season} Trophy Ceremony`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {act === 3 && (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 px-4 py-2 text-xs font-black uppercase tracking-wider text-slate-950 shadow-lg shadow-amber-500/30 transition hover:brightness-110 sm:w-auto"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Continue</span>
                </button>
              )}
            </div>
          </div>

          {/* Video Timeline & Playback Controls */}
          <div className="flex items-center gap-2.5 text-xs text-slate-300 sm:gap-3">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
              aria-label={paused ? 'Play ceremony' : 'Pause ceremony'}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/20"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Replay</span>
            </button>

            <div className="flex flex-1 items-center gap-2">
              <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
                <span className="absolute top-0 left-[27%] h-full w-0.5 bg-black/60" />
                <span className="absolute top-0 left-[60%] h-full w-0.5 bg-black/60" />
              </div>
              <span className="shrink-0 whitespace-nowrap text-right font-mono text-[11px] text-slate-300">
                00:0{currentSec} / 00:0{totalSec}
              </span>
            </div>

            <span className="hidden items-center gap-1 text-[11px] font-semibold text-amber-300 sm:inline-flex">
              <Trophy className="h-3.5 w-3.5" />
              <span>Season {payload.season}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
