import React, { useMemo, useState } from 'react';
import { getSportConfig } from '../../data/sports';
import { getCountryFlag, inferOriginForAthlete } from '../../engine/athlete';
import { getAthleteRarity } from '../../engine/tactics';
import type { Athlete, AthleteRegion } from '../../types/game';

interface AthletePortraitProps {
  athlete: Athlete;
  clubPrimary?: string;
  clubSecondary?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// Region-matched studio photography pools (ready to expand seamlessly as more AI portraits are added)
const MALE_BY_REGION: Record<AthleteRegion, string[]> = {
  africa: ['/assets/portraits/m2.jpg', '/assets/portraits/m4.jpg'],
  asia: ['/assets/portraits/m6.jpg', '/assets/portraits/m4.jpg'],
  north_america: [
    '/assets/portraits/m2.jpg',
    '/assets/portraits/m5.jpg',
    '/assets/portraits/m1.jpg',
    '/assets/portraits/m4.jpg',
    '/assets/portraits/m6.jpg',
  ],
  south_america: ['/assets/portraits/m4.jpg', '/assets/portraits/m3.jpg', '/assets/portraits/m2.jpg'],
  balkans_east: ['/assets/portraits/m3.jpg', '/assets/portraits/m1.jpg', '/assets/portraits/m5.jpg'],
  western_europe: [
    '/assets/portraits/m5.jpg',
    '/assets/portraits/m1.jpg',
    '/assets/portraits/m3.jpg',
    '/assets/portraits/m2.jpg',
  ],
  oceania: ['/assets/portraits/m5.jpg', '/assets/portraits/m1.jpg', '/assets/portraits/m4.jpg'],
};

const FEMALE_BY_REGION: Record<AthleteRegion, string[]> = {
  africa: ['/assets/portraits/f2.jpg', '/assets/portraits/f3.jpg'],
  asia: ['/assets/portraits/f3.jpg', '/assets/portraits/f1.jpg'],
  north_america: [
    '/assets/portraits/f2.jpg',
    '/assets/portraits/f4.jpg',
    '/assets/portraits/f1.jpg',
    '/assets/portraits/f3.jpg',
  ],
  south_america: ['/assets/portraits/f3.jpg', '/assets/portraits/f2.jpg', '/assets/portraits/f1.jpg'],
  balkans_east: ['/assets/portraits/f1.jpg', '/assets/portraits/f3.jpg', '/assets/portraits/f4.jpg'],
  western_europe: [
    '/assets/portraits/f4.jpg',
    '/assets/portraits/f1.jpg',
    '/assets/portraits/f3.jpg',
    '/assets/portraits/f2.jpg',
  ],
  oceania: ['/assets/portraits/f4.jpg', '/assets/portraits/f1.jpg', '/assets/portraits/f3.jpg'],
};

const SIZE_CLASSES = {
  xs: 'h-8 w-8 rounded-lg',
  sm: 'h-11 w-11 rounded-xl',
  md: 'h-14 w-14 rounded-xl',
  lg: 'h-24 w-24 rounded-2xl',
  xl: 'h-28 w-28 rounded-2xl',
};

interface StudioLookPreset {
  filter: string;
  rimGlow: string;
  scale: number;
  objectPos: string;
}

const STUDIO_LOOKS: StudioLookPreset[] = [
  {
    filter: 'contrast(1.06) saturate(1.06) brightness(1.02)',
    rimGlow: 'radial-gradient(circle at 18% 15%, rgba(56,189,248,0.28), transparent 55%)',
    scale: 1.06,
    objectPos: '50% 10%',
  },
  {
    filter: 'contrast(1.08) saturate(0.95) brightness(0.98) sepia(0.06)',
    rimGlow: 'radial-gradient(circle at 82% 18%, rgba(251,191,36,0.26), transparent 55%)',
    scale: 1.12,
    objectPos: '46% 8%',
  },
  {
    filter: 'contrast(1.05) saturate(1.12) brightness(1.0)',
    rimGlow: 'radial-gradient(circle at 20% 22%, rgba(52,211,153,0.24), transparent 52%)',
    scale: 1.09,
    objectPos: '54% 12%',
  },
  {
    filter: 'contrast(1.1) saturate(0.92) brightness(1.03)',
    rimGlow: 'radial-gradient(circle at 84% 20%, rgba(244,63,94,0.24), transparent 52%)',
    scale: 1.14,
    objectPos: '50% 6%',
  },
  {
    filter: 'contrast(1.04) saturate(1.08) brightness(0.97) hue-rotate(-4deg)',
    rimGlow: 'radial-gradient(circle at 16% 18%, rgba(129,140,248,0.28), transparent 55%)',
    scale: 1.07,
    objectPos: '48% 11%',
  },
  {
    filter: 'contrast(1.07) saturate(1.02) brightness(1.04) hue-rotate(4deg)',
    rimGlow: 'radial-gradient(circle at 80% 14%, rgba(34,211,238,0.26), transparent 52%)',
    scale: 1.11,
    objectPos: '52% 9%',
  },
  {
    filter: 'contrast(1.09) saturate(0.98) brightness(0.99)',
    rimGlow: 'radial-gradient(circle at 50% 8%, rgba(249,115,22,0.22), transparent 54%)',
    scale: 1.13,
    objectPos: '47% 13%',
  },
  {
    filter: 'contrast(1.03) saturate(1.04) brightness(1.01)',
    rimGlow: 'radial-gradient(circle at 22% 16%, rgba(168,85,247,0.24), transparent 55%)',
    scale: 1.08,
    objectPos: '53% 8%',
  },
];

export type PortraitAppearanceBand = 'white' | 'black' | 'asian' | 'north_african';
export type PortraitHairHint = 'dark' | 'brown' | 'blonde';

const PORTRAIT_APPEARANCE_BAND: Record<string, PortraitAppearanceBand> = {
  '/assets/portraits/m1.jpg': 'white',
  '/assets/portraits/m2.jpg': 'black',
  '/assets/portraits/m3.jpg': 'white',
  '/assets/portraits/m4.jpg': 'north_african',
  '/assets/portraits/m5.jpg': 'white',
  '/assets/portraits/m6.jpg': 'asian',
  '/assets/portraits/f1.jpg': 'white',
  '/assets/portraits/f2.jpg': 'black',
  '/assets/portraits/f3.jpg': 'north_african',
  '/assets/portraits/f4.jpg': 'white',
};

const PORTRAIT_HAIR_HINT: Record<string, PortraitHairHint> = {
  '/assets/portraits/m1.jpg': 'dark',
  '/assets/portraits/m2.jpg': 'dark',
  '/assets/portraits/m3.jpg': 'dark',
  '/assets/portraits/m4.jpg': 'dark',
  '/assets/portraits/m5.jpg': 'blonde',
  '/assets/portraits/m6.jpg': 'dark',
  '/assets/portraits/f1.jpg': 'brown',
  '/assets/portraits/f2.jpg': 'dark',
  '/assets/portraits/f3.jpg': 'dark',
  '/assets/portraits/f4.jpg': 'blonde',
};

export interface AthletePortraitMeta {
  src: string;
  flipX: boolean;
  look: StudioLookPreset;
  flag: string;
  nationality: string;
  countryName: string;
  region: AthleteRegion;
  isFemale: boolean;
  appearanceBand: PortraitAppearanceBand;
  hairHint: PortraitHairHint;
}

/**
 * Single source of truth for an athlete's 2D portrait photo, gender, hair tone, and 3D appearance band
 * so 3D cinematics (Star Signing, Trophy Lift) ALWAYS match the athlete shown on the card.
 */
export function resolveAthletePortraitMeta(athlete: Athlete): AthletePortraitMeta {
  const config = getSportConfig(athlete.sportId);
  const h = hashStr(`${athlete.id}_${athlete.name}`);
  const origin = inferOriginForAthlete(athlete);
  const isFemale =
    config.gender === 'women' ||
    (config.gender === 'mixed' && h % 2 === 1);
  const pool = isFemale ? FEMALE_BY_REGION[origin.region] : MALE_BY_REGION[origin.region];
  const variantSeed = athlete.portraitVariant ?? h;
  const src = pool[Math.abs(variantSeed + (h >> 3)) % pool.length];
  const flipX = ((variantSeed + (h >> 4)) & 1) === 1;
  const look = STUDIO_LOOKS[Math.abs(variantSeed + (h >> 6)) % STUDIO_LOOKS.length];
  const flag = getCountryFlag(origin.nationality);
  const appearanceBand: PortraitAppearanceBand =
    PORTRAIT_APPEARANCE_BAND[src] ??
    (origin.region === 'africa'
      ? 'black'
      : origin.region === 'asia'
        ? 'asian'
        : 'white');
  const hairHint: PortraitHairHint = PORTRAIT_HAIR_HINT[src] ?? 'dark';
  return {
    src,
    flipX,
    look,
    flag,
    nationality: origin.nationality,
    countryName: origin.countryName,
    region: origin.region,
    isFemale,
    appearanceBand,
    hairHint,
  };
}

/**
 * Photorealistic Studio Sports Portrait renderer (EA FC / Football Manager media-day style).
 * Matches each athlete's region & gender to studio sports photography, layered with
 * distinct media-day lighting grades, club-colored jersey wash, rarity glow, and country flag badge.
 */
export const AthletePortrait: React.FC<AthletePortraitProps> = ({
  athlete,
  clubPrimary = '#0EA5E9',
  clubSecondary = '#F59E0B',
  size = 'sm',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const rarity = getAthleteRarity(athlete.overall);

  const meta = useMemo(() => resolveAthletePortraitMeta(athlete), [athlete]);

  const borderStyle =
    rarity.tier === 'legend'
      ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
      : rarity.tier === 'world_class'
        ? 'ring-2 ring-cyan-400/90 shadow-[0_0_12px_rgba(34,211,238,0.35)]'
        : rarity.tier === 'elite'
          ? 'ring-1 ring-emerald-400/80'
          : rarity.tier === 'gold'
            ? 'ring-1 ring-yellow-400/60'
            : 'ring-1 ring-slate-700/90';

  const initials = athlete.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-slate-950 ${SIZE_CLASSES[size]} ${borderStyle}`}
      title={`${athlete.name} · ${meta.countryName} (${athlete.position} · ${athlete.overall} OVR)`}
    >
      {!imgFailed ? (
        <img
          src={meta.src}
          alt={athlete.name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          style={{
            filter: meta.look.filter,
            objectPosition: meta.look.objectPos,
            transform: meta.flipX
              ? `scaleX(-1) scale(${meta.look.scale})`
              : `scale(${meta.look.scale})`,
          }}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center font-display text-sm font-extrabold text-white"
          style={{
            background: `linear-gradient(135deg, ${clubPrimary}, #0f172a 75%)`,
          }}
        >
          {initials}
        </div>
      )}

      {/* Distinct studio rim-light color grade */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: meta.look.rimGlow }}
      />

      {/* Dynamic club-color jersey wash & lower vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(180deg, transparent 54%, ${clubPrimary}52 82%, rgba(2,6,23,0.92) 100%)`,
          mixBlendMode: 'screen',
          opacity: 0.48,
        }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(180deg, transparent 58%, ${clubPrimary}38 86%, rgba(2,6,23,0.9) 100%)`,
        }}
      />

      {/* Club color bottom trim */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
        style={{
          background: `linear-gradient(90deg, ${clubPrimary}, ${clubSecondary})`,
        }}
      />

      {/* Country Flag Badge */}
      {size === 'lg' || size === 'xl' ? (
        <span className="pointer-events-none absolute left-1.5 top-1.5 rounded bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-bold text-slate-100 ring-1 ring-white/15 backdrop-blur-sm">
          {meta.flag} {meta.nationality}
        </span>
      ) : size === 'md' ? (
        <span className="pointer-events-none absolute left-1 top-1 rounded bg-slate-950/80 px-1 py-[1px] text-[9px] leading-none ring-1 ring-white/15">
          {meta.flag}
        </span>
      ) : null}

      {/* Jersey number tag on md/lg/xl */}
      {(size === 'md' || size === 'lg' || size === 'xl') && athlete.jerseyNumber !== undefined && (
        <span className="pointer-events-none absolute bottom-1 right-1 rounded bg-slate-950/85 px-1 py-[1px] font-mono-num text-[9px] font-extrabold text-white ring-1 ring-white/15">
          #{athlete.jerseyNumber}
        </span>
      )}

      {/* Subtle rarity sparkle corner for World Class / Legend */}
      {(rarity.tier === 'legend' || rarity.tier === 'world_class') && size !== 'xs' && (
        <span
          className={`pointer-events-none absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${
            rarity.tier === 'legend'
              ? 'bg-amber-300 shadow-[0_0_6px_#fbbf24]'
              : 'bg-cyan-300 shadow-[0_0_6px_#22d3ee]'
          }`}
        />
      )}
    </div>
  );
};
