import React, { useEffect, useState } from 'react';
import { Award, Building2, CheckCircle2, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../../services/soundEngine';
import { resolveAssetUrl } from '../../three/renderCore';
import type { ClubIdentity } from '../../types/game';
import { ClubShield } from '../shared/ClubShield';
import type { FacilityRevealPayload } from './cinematicTypes';

interface FacilityRevealOverlayProps {
  payload: FacilityRevealPayload;
  club: ClubIdentity;
  onClose: () => void;
}

/**
 * Zero-WebGL 2.5D Facility Upgrade Reveal:
 * Smooth CSS Ken Burns drone drift over dusk aerial photography + warm floodlight shimmer +
 * live club-colored broadcast lower-third. Zero GPU / WebGL memory overhead on Android WebView.
 */
export const FacilityRevealOverlay: React.FC<FacilityRevealOverlayProps> = ({
  payload,
  club,
  onClose,
}) => {
  const [imgSrc, setImgSrc] = useState<string>(resolveAssetUrl(payload.imageUrl));
  const [usedFallback, setUsedFallback] = useState(false);

  useEffect(() => {
    setImgSrc(resolveAssetUrl(payload.imageUrl));
    setUsedFallback(false);
    soundEngine.play('ui_reward');
  }, [payload.facilityId, payload.newLevel, payload.imageUrl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleImageError = () => {
    if (!usedFallback) {
      setUsedFallback(true);
      setImgSrc(resolveAssetUrl(payload.fallbackImageUrl));
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col justify-between overflow-hidden bg-[#050914]"
      role="dialog"
      aria-modal="true"
      aria-label={`Facility Upgrade Complete — ${payload.facilityName}`}
    >
      {/* Inline keyframes for smooth zero-GPU Ken Burns drone sweep & floodlight shimmer */}
      <style>{`
        @keyframes fmKenBurnsDrift {
          0% { transform: scale(1.03) translate3d(-1.2%, -0.6%, 0); }
          50% { transform: scale(1.12) translate3d(1.2%, 0.6%, 0); }
          100% { transform: scale(1.06) translate3d(-0.4%, 0.2%, 0); }
        }
        @keyframes fmFloodlightSweep {
          0% { opacity: 0.22; transform: translateX(-18%) rotate(-8deg); }
          50% { opacity: 0.44; transform: translateX(18%) rotate(-8deg); }
          100% { opacity: 0.22; transform: translateX(-18%) rotate(-8deg); }
        }
      `}</style>

      {/* 2.5D Animated Aerial Background */}
      <img
        src={imgSrc}
        alt={payload.facilityName}
        onError={handleImageError}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        style={{ animation: 'fmKenBurnsDrift 14s ease-in-out infinite alternate' }}
      />

      {/* Warm dusk floodlight shimmer & club-tinted broadcast vignette */}
      <div
        className="pointer-events-none absolute -inset-x-24 -top-24 h-2/3"
        style={{
          background: `radial-gradient(ellipse at 50% 0%, ${club.primaryColor}55 0%, rgba(251,191,36,0.22) 38%, transparent 72%)`,
          animation: 'fmFloodlightSweep 9s ease-in-out infinite',
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040814] via-[#040814]/45 to-[#040814]/75" />

      {/* Top Broadcast Letterbox Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 border-b border-white/15 bg-gradient-to-b from-black/90 to-black/40 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.18em] text-emerald-200">
            <Building2 className="h-3 w-3" />
            CAMPUS MILESTONE
          </span>
          <span className="rounded-full border border-white/15 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-200">
            {payload.stageTitle}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-slate-950/85 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-slate-800"
        >
          <X className="h-3.5 w-3.5" />
          <span>Skip</span>
        </button>
      </div>

      {/* Center Subtle Architectural Tag */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-4">
        <div className="rounded-2xl border border-amber-300/35 bg-gradient-to-b from-[#091224]/88 to-[#050a16]/92 px-6 py-4 text-center shadow-[0_20px_60px_rgba(0,0,0,0.75)]">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.22em] text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Construction Complete</span>
          </p>
          <h2 className="mt-1 font-display text-2xl font-black uppercase tracking-wide text-white sm:text-4xl">
            {payload.facilityName}
          </h2>
          <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-1 text-xs font-extrabold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span className="font-mono-num">
              LEVEL {payload.newLevel} / {payload.maxLevel} UNLOCKED
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Broadcast Lower-Third Card (No backdrop-filter blur) */}
      <div className="relative z-10 border-t border-white/15 bg-gradient-to-t from-[#040814] via-[#070e1f]/95 to-[#070e1f]/80 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ClubShield
              shortCode={club.shortCode}
              primaryColor={club.primaryColor}
              secondaryColor={club.secondaryColor}
              crest={club.crest}
              size="sm"
            />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                {club.name} Campus Complex · {payload.stageTitle}
              </p>
              <p className="text-xs font-semibold text-slate-100 sm:text-sm">
                {payload.effectSummary}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 font-mono-num text-xs font-black text-amber-200">
              <Award className="h-4 w-4 text-amber-400" />
              +{payload.prestigeGained} Prestige
            </span>
            <button
              type="button"
              onClick={onClose}
              className="mlbb-tile border-emerald-300 bg-gradient-to-b from-emerald-400 to-emerald-600 px-5 py-2 text-xs font-black uppercase text-slate-950"
            >
              Continue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
