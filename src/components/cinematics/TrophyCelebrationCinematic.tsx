import React, { useEffect, useRef, useState } from 'react';
import { Crown, RotateCcw, Share2, Sparkles, X } from 'lucide-react';
import type { ClubIdentity } from '../../types/game';
import { hapticsService } from '../../services/hapticsService';
import { shareBragCard } from '../../services/shareService';
import { soundEngine } from '../../services/soundEngine';
import { ClubShield } from '../shared/ClubShield';
import type { TrophyCeremonyPayload } from './cinematicTypes';
import { TrophyCeremony3DStage } from './TrophyCeremony3DStage';
import {
  getTrophyVideoCandidates,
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
  const [runKey, setRunKey] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [assetStatus, setAssetStatus] = useState<string>('');
  const [quality, setQuality] = useState<GraphicsQuality>(() => getGraphicsQuality());
  const [devMode, setDevMode] = useState<boolean>(() => getDeveloperModeEnabled());
  const [perfDebug, setPerfDebug] = useState<boolean>(() => getPerfDebugEnabled());
  const videoRef = useRef<HTMLVideoElement | null>(null);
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

  // Synchronized stadium roar + trophy hoist brass fanfare + celebration chime & haptics
  useEffect(() => {
    soundEngine.play('crowd_cheer');
    hapticsService.medium();
    const fanfareTimer = window.setTimeout(() => {
      soundEngine.play('trophy_brass');
      soundEngine.play('victory_fanfare');
      hapticsService.celebrate();
    }, 2450);
    const cheerTimer = window.setTimeout(() => {
      soundEngine.play('crowd_cheer');
      hapticsService.heavy();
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

      if (elapsedMsRef.current < DURATION_MS) {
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
  const isFinished = elapsedMs >= DURATION_MS;

  const actLabel =
    act === 1
      ? 'Podium Presentation'
      : act === 2
        ? 'The Trophy Lift'
        : 'Champions Celebration';

  const handleReplay = () => {
    elapsedMsRef.current = 0;
    setElapsedMs(0);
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
          paused={false}
          runKey={runKey}
          quality={quality}
          onAssetStatus={setAssetStatus}
        />
      )}

      {/* Subtle cinematic vignette keeping center stage crystal-clear */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,transparent_48%,rgba(3,7,18,0.68)_100%)]" />

      {/* Top Cinematic Letterbox Bar + Broadcast Bug (Zero backdrop-blur over WebGL!) */}
      <div className="relative z-10 flex items-center justify-between gap-2 border-b border-amber-400/20 bg-gradient-to-b from-black/90 via-black/65 to-transparent px-3 py-1.5 sm:px-5 sm:py-2 [@media(max-height:540px)]:py-1">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-[#1a1305]/90 px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.16em] text-amber-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
            LIVE CEREMONY
          </span>
          <span className="rounded-full border border-white/15 bg-[#070d1b]/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-200">
            {actLabel}
          </span>
          {showDevPills && assetStatus && (
            <span className="hidden rounded-full border border-emerald-400/35 bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-200 sm:inline-flex">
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
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-[#070d1b]/90 px-2.5 py-1 text-xs font-bold text-slate-100 transition hover:bg-slate-800"
          >
            <span>Skip</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Broadcast Lower-Third Overlay (Zero video scrubber during playback; Replay/Continue once finished) */}
      <div className="relative z-10 mt-auto bg-gradient-to-t from-black/92 via-black/55 to-transparent px-3 pb-2 pt-3 sm:px-5 sm:pb-2.5 sm:pt-4 [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:pb-1.5 [@media(max-height:540px)]:pt-2">
        <div className="mx-auto flex max-w-3xl flex-col gap-1.5 [@media(max-height:540px)]:gap-1">
          {/* Sleek TV Lower-Third Championship Banner */}
          <div className="flex items-center justify-between gap-2.5 rounded-xl border border-amber-400/35 bg-gradient-to-r from-[#081020]/94 via-[#070d1b]/94 to-[#050a16]/94 px-3 py-2 shadow-[0_8px_28px_rgba(0,0,0,0.75)] sm:px-4 sm:py-2 [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:py-1.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-amber-300/60 bg-slate-900 shadow-[0_0_16px_rgba(251,191,36,0.3)] sm:h-11 sm:w-11 [@media(max-height:540px)]:h-8 [@media(max-height:540px)]:w-8">
                <img
                  src={payload.trophyImageUrl}
                  alt={payload.trophyName}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[9.5px] font-black uppercase tracking-[0.15em] text-amber-300">
                    <Crown className="h-3 w-3" />
                    {payload.trophyName}
                  </span>
                  {payload.scoreline && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9.5px] font-black text-amber-200">
                      {payload.scoreline}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <h2 className="truncate text-sm font-black uppercase tracking-tight text-white sm:text-lg [@media(max-height:540px)]:text-sm">
                    {payload.title}
                  </h2>
                  <div className="flex min-w-0 items-center gap-1.5 text-[10.5px] text-slate-300">
                    <span className="inline-flex shrink-0 items-center gap-1 font-bold text-white">
                      <ClubShield
                        shortCode={club.shortCode}
                        primaryColor={club.primaryColor}
                        secondaryColor={club.secondaryColor}
                        crest={club.crest}
                        size="sm"
                      />
                      {club.name}
                    </span>
                    <span className="hidden text-slate-500 sm:inline">•</span>
                    <span className="hidden truncate sm:inline">
                      {payload.captainName
                        ? `Capt. ${payload.captainName}`
                        : `Season ${payload.season}`}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  void shareBragCard({
                    kind: 'trophy',
                    club,
                    eyebrow: payload.trophyName,
                    headline: payload.title,
                    subtitle: payload.captainName
                      ? `Captain ${payload.captainName} · Season ${payload.season}`
                      : `Championship Season ${payload.season}`,
                    highlightBadge: payload.scoreline
                      ? `FINAL ${payload.scoreline}`
                      : `SEASON ${payload.season} CHAMPIONS`,
                    statPills: [
                      payload.trophyName,
                      `${club.name}`,
                      `Season ${payload.season}`,
                    ],
                    accentHex: '#FBBF24',
                  });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/25 [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1"
                title="Share Trophy Highlight Card"
              >
                <Share2 className="h-3 w-3" />
                <span>Share</span>
              </button>
              {isFinished && (
                <>
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/20 [@media(max-height:540px)]:px-2 [@media(max-height:540px)]:py-1"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Replay</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-500 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-lg shadow-amber-500/30 transition hover:brightness-110 [@media(max-height:540px)]:px-2.5 [@media(max-height:540px)]:py-1"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Continue</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
