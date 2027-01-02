import React, { useState } from 'react';
import { Check, Palette, Shirt } from 'lucide-react';
import {
  getResolvedClubKits,
  KIT_COLOR_SWATCHES,
  KIT_PATTERNS,
} from '../../engine/kitDesigner';
import type { ClubIdentity, ClubKitPattern, ClubKitsConfig, ClubKitStyle } from '../../types/game';

interface KitDesignerPanelProps {
  club: ClubIdentity;
  onSaveKits: (kits: ClubKitsConfig) => void;
}

const JerseyPreviewSvg: React.FC<{
  kit: ClubKitStyle;
  sponsorText: string;
  shortCode: string;
  idPrefix: string;
}> = ({ kit, sponsorText, shortCode, idPrefix }) => {
  const clipId = `jersey_clip_${idPrefix}`;
  return (
    <svg viewBox="0 0 180 190" className="h-40 w-40 drop-shadow-[0_12px_22px_rgba(0,0,0,0.55)]">
      <defs>
        <clipPath id={clipId}>
          <path d="M55 18 L72 28 Q90 36 108 28 L125 18 L166 48 L150 84 L132 75 L132 174 L48 174 L48 75 L30 84 L14 48 Z" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="180" height="190" fill={kit.primary} />
        {kit.pattern === 'stripes' && (
          <>
            <rect x="44" y="0" width="18" height="190" fill={kit.secondary} />
            <rect x="81" y="0" width="18" height="190" fill={kit.secondary} />
            <rect x="118" y="0" width="18" height="190" fill={kit.secondary} />
          </>
        )}
        {kit.pattern === 'hoops' && (
          <>
            <rect x="0" y="54" width="180" height="22" fill={kit.secondary} />
            <rect x="0" y="98" width="180" height="22" fill={kit.secondary} />
            <rect x="0" y="142" width="180" height="22" fill={kit.secondary} />
          </>
        )}
        {kit.pattern === 'sash' && (
          <polygon points="18,18 52,18 158,174 124,174" fill={kit.secondary} />
        )}
        {kit.pattern === 'chevron' && (
          <polygon points="44,58 90,94 136,58 136,84 90,120 44,84" fill={kit.secondary} />
        )}
        {/* Subtle jersey shading */}
        <rect x="0" y="0" width="180" height="190" fill="url(#jerseyShade)" opacity="0.16" />
      </g>

      <defs>
        <linearGradient id="jerseyShade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#000000" />
        </linearGradient>
      </defs>

      {/* Collar & Outline */}
      <path
        d="M55 18 L72 28 Q90 36 108 28 L125 18 L166 48 L150 84 L132 75 L132 174 L48 174 L48 75 L30 84 L14 48 Z"
        fill="none"
        stroke={kit.accent}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M72 26 Q90 42 108 26"
        fill="none"
        stroke={kit.accent}
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Crest Badge */}
      <circle cx="111" cy="64" r="11" fill="#0B1220" stroke={kit.accent} strokeWidth="2" />
      <text
        x="111"
        y="67"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="7"
        fontWeight="900"
        fontFamily="monospace"
      >
        {shortCode.slice(0, 3)}
      </text>

      {/* Sponsor Wordmark */}
      <rect x="56" y="92" width="68" height="22" rx="4" fill="#060B16" fillOpacity="0.65" />
      <text
        x="90"
        y="107"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="10"
        fontWeight="800"
        letterSpacing="1"
      >
        {(sponsorText || shortCode).slice(0, 12).toUpperCase()}
      </text>
    </svg>
  );
};

export const KitDesignerPanel: React.FC<KitDesignerPanelProps> = ({ club, onSaveKits }) => {
  const [draft, setDraft] = useState<ClubKitsConfig>(() => getResolvedClubKits(club));
  const [side, setSide] = useState<'home' | 'away'>('home');

  const activeKit = draft[side];
  const patchSide = (patch: Partial<ClubKitStyle>) => {
    setDraft((prev) => ({
      ...prev,
      [side]: { ...prev[side], ...patch },
    }));
  };

  return (
    <section className="surface-card flex h-full min-h-0 flex-col justify-between overflow-hidden rounded-2xl p-3">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shirt className="h-4 w-4 text-sky-400" />
          <h3 className="font-display text-lg font-extrabold uppercase text-white">
            Home &amp; Away Kit Studio
          </h3>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
          {(['home', 'away'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSide(s)}
              className={`rounded-lg px-2.5 py-1 font-bold uppercase transition ${
                side === s ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              {s} Kit
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 grid min-h-0 flex-1 grid-cols-[165px_1fr] items-stretch gap-3 overflow-hidden">
        <div className="flex min-h-0 flex-col items-center justify-center rounded-xl border border-sky-400/20 bg-[#091326] p-2">
          <div className="scale-90 sm:scale-100">
            <JerseyPreviewSvg
              kit={activeKit}
              sponsorText={draft.sponsorText}
              shortCode={club.shortCode}
              idPrefix={side}
            />
          </div>
          <span className="mt-0.5 rounded bg-slate-900 px-2 py-0.5 text-[9px] font-bold uppercase text-slate-200">
            {side === 'home' ? 'Home Stadium Kit' : 'Away Road Kit'}
          </span>
        </div>

        <div className="fm-scroll-pane min-h-0 space-y-2.5 px-1.5 py-1 text-xs">
          {/* Pattern Picker */}
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 font-bold text-slate-200">
              <Palette className="h-3.5 w-3.5 text-amber-400" />
              Jersey Pattern
            </span>
            <div className="flex flex-wrap gap-1.5">
              {KIT_PATTERNS.map((pat) => (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => patchSide({ pattern: pat.id as ClubKitPattern })}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition ${
                    activeKit.pattern === pat.id
                      ? 'border-sky-300 bg-sky-500/25 text-white'
                      : 'border-sky-400/20 bg-[#0d1930] text-slate-200 hover:text-white'
                  }`}
                >
                  {pat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Primary & Secondary Swatches */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <span className="block font-bold text-slate-200">Primary Base</span>
              <div className="flex flex-wrap gap-1.5 p-0.5">
                {KIT_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={`p_${hex}`}
                    type="button"
                    onClick={() => patchSide({ primary: hex })}
                    className={`h-6 w-6 rounded-md border border-white/25 ${
                      activeKit.primary === hex ? 'ring-2 ring-amber-300 ring-offset-1 ring-offset-slate-950' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Primary ${hex}`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="block font-bold text-slate-200">Pattern Trim</span>
              <div className="flex flex-wrap gap-1.5 p-0.5">
                {KIT_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={`s_${hex}`}
                    type="button"
                    onClick={() => patchSide({ secondary: hex })}
                    className={`h-6 w-6 rounded-md border border-white/25 ${
                      activeKit.secondary === hex ? 'ring-2 ring-amber-300 ring-offset-1 ring-offset-slate-950' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Secondary ${hex}`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Sponsor Wordmark + Save */}
          <div className="flex flex-wrap items-end gap-2 pt-0.5">
            <label className="flex-1 space-y-1">
              <span className="block font-bold text-slate-200">Chest Sponsor Wordmark</span>
              <input
                type="text"
                maxLength={14}
                value={draft.sponsorText}
                onChange={(e) => setDraft((prev) => ({ ...prev, sponsorText: e.target.value }))}
                className="w-full rounded-lg border border-sky-400/35 bg-[#091326] px-3 py-1.5 font-mono-num uppercase text-white focus:border-sky-400 focus:outline-none"
                placeholder="e.g. AIR BELGRADE"
              />
            </label>
            <button
              type="button"
              onClick={() => onSaveKits(draft)}
              className="mlbb-tile inline-flex items-center gap-1.5 border-emerald-200 bg-gradient-to-b from-emerald-400 to-green-500 px-4 py-1.5 text-xs font-black uppercase text-slate-950"
            >
              <Check className="h-4 w-4" />
              <span>Save Kits</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
