import React, { useMemo, useState } from 'react';
import { getSportConfig } from '../../data/sports';
import { getAthleteRarity } from '../../engine/tactics';
import type { Athlete } from '../../types/game';

interface AthletePortraitProps {
  athlete: Athlete;
  clubPrimary?: string;
  clubSecondary?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const MALE_PORTRAITS = [
  '/assets/portraits/m1.jpg',
  '/assets/portraits/m2.jpg',
  '/assets/portraits/m3.jpg',
  '/assets/portraits/m4.jpg',
  '/assets/portraits/m5.jpg',
  '/assets/portraits/m6.jpg',
];

const FEMALE_PORTRAITS = [
  '/assets/portraits/f1.jpg',
  '/assets/portraits/f2.jpg',
  '/assets/portraits/f3.jpg',
  '/assets/portraits/f4.jpg',
];

const SIZE_CLASSES = {
  xs: 'h-8 w-8 rounded-lg',
  sm: 'h-11 w-11 rounded-xl',
  md: 'h-14 w-14 rounded-xl',
  lg: 'h-24 w-24 rounded-2xl',
};

const STUDIO_FILTERS = [
  'contrast(1.04) saturate(1.05)',
  'contrast(1.06) brightness(1.02) saturate(0.96)',
  'contrast(1.05) brightness(0.98) saturate(1.08)',
  'contrast(1.03) saturate(1.02)',
];

/**
 * Photorealistic Studio Sports Portrait renderer (EA FC / Football Manager media-day style).
 * Maps each athlete deterministically to a high-resolution studio sports photograph
 * with club-colored ambient rim lighting, rarity border glow, and jersey number badge.
 */
export const AthletePortrait: React.FC<AthletePortraitProps> = ({
  athlete,
  clubPrimary = '#0EA5E9',
  clubSecondary = '#F59E0B',
  size = 'sm',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const config = getSportConfig(athlete.sportId);
  const rarity = getAthleteRarity(athlete.overall);

  const meta = useMemo(() => {
    const h = hashStr(`${athlete.id}_${athlete.name}`);
    const isFemale =
      config.gender === 'women' ||
      (config.gender === 'mixed' && h % 2 === 1);
    const pool = isFemale ? FEMALE_PORTRAITS : MALE_PORTRAITS;
    const src = pool[h % pool.length];
    const flipX = ((h >> 4) & 1) === 1;
    const filter = STUDIO_FILTERS[(h >> 6) % STUDIO_FILTERS.length];
    return { src, flipX, filter };
  }, [athlete.id, athlete.name, config.gender]);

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
      title={`${athlete.name} (${athlete.position} · ${athlete.overall} OVR)`}
    >
      {!imgFailed ? (
        <img
          src={meta.src}
          alt={athlete.name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          style={{
            filter: meta.filter,
            transform: meta.flipX ? 'scaleX(-1) scale(1.06)' : 'scale(1.06)',
          }}
          className="h-full w-full object-cover object-top"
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

      {/* Club-color studio rim lighting & lower jersey vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(180deg, transparent 52%, ${clubPrimary}42 84%, rgba(2,6,23,0.92) 100%)`,
        }}
      />

      {/* Subtle club color shoulder bar */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
        style={{
          background: `linear-gradient(90deg, ${clubPrimary}, ${clubSecondary})`,
        }}
      />

      {/* Jersey number tag on md/lg */}
      {(size === 'md' || size === 'lg') && athlete.jerseyNumber !== undefined && (
        <span
          className="pointer-events-none absolute bottom-1 right-1 rounded bg-slate-950/85 px-1 py-[1px] font-mono-num text-[9px] font-extrabold text-white ring-1 ring-white/15"
        >
          #{athlete.jerseyNumber}
        </span>
      )}

      {/* Subtle rarity sparkle corner for World Class / Legend */}
      {(rarity.tier === 'legend' || rarity.tier === 'world_class') && size !== 'xs' && (
        <span
          className={`pointer-events-none absolute left-1 top-1 h-1.5 w-1.5 rounded-full ${
            rarity.tier === 'legend' ? 'bg-amber-300 shadow-[0_0_6px_#fbbf24]' : 'bg-cyan-300 shadow-[0_0_6px_#22d3ee]'
          }`}
        />
      )}
    </div>
  );
};
