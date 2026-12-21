import React, { useMemo } from 'react';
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

const SKIN_PALETTES = [
  { base: '#F5CBA7', shadow: '#C99063', light: '#FCE1C9' },
  { base: '#E5B285', shadow: '#B57B4F', light: '#F6CCA6' },
  { base: '#C68652', shadow: '#8E562E', light: '#DF9F6C' },
  { base: '#965A34', shadow: '#633519', light: '#B8744A' },
  { base: '#F1C2A0', shadow: '#C28662', light: '#FCD9BF' },
];

const HAIR_COLORS = ['#18181B', '#3B281B', '#6B4423', '#B8894B', '#27272A', '#4A2C1D'];
const EYE_COLORS = ['#1E293B', '#3B2F2F', '#1D4ED8', '#15803D', '#78350F'];

const SIZE_CLASSES = {
  xs: 'h-8 w-8 rounded-lg',
  sm: 'h-11 w-11 rounded-xl',
  md: 'h-14 w-14 rounded-xl',
  lg: 'h-24 w-24 rounded-2xl',
};

/**
 * Deterministic 3D-shaded Studio Athlete Portrait renderer.
 * Uses layered radial lighting, facial contouring, club-colored kits, sport gear
 * (water polo cap, basketball headband, female/male hair styles), and Rarity Rim Glow.
 */
export const AthletePortrait: React.FC<AthletePortraitProps> = ({
  athlete,
  clubPrimary = '#0EA5E9',
  clubSecondary = '#F59E0B',
  size = 'sm',
}) => {
  const config = getSportConfig(athlete.sportId);
  const rarity = getAthleteRarity(athlete.overall);

  const traits = useMemo(() => {
    const h = hashStr(`${athlete.id}_${athlete.name}`);
    const isFemale =
      config.gender === 'women' ||
      (config.gender === 'mixed' && (h % 2 === 1));
    const skin = SKIN_PALETTES[h % SKIN_PALETTES.length];
    const hair = HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
    const eye = EYE_COLORS[(h >> 6) % EYE_COLORS.length];
    const hairStyle = (h >> 9) % 4;
    const hasBeard = !isFemale && athlete.age >= 22 && ((h >> 12) % 3 !== 0);
    const hasHeadband = athlete.sportId === 'basketball' && ((h >> 15) % 3 === 0);
    const isWaterPolo = athlete.sportId === 'water_polo';
    const uid = `p_${h.toString(36)}`;
    return { isFemale, skin, hair, eye, hairStyle, hasBeard, hasHeadband, isWaterPolo, uid };
  }, [athlete.id, athlete.name, athlete.age, athlete.sportId, config.gender]);

  const rimColor =
    rarity.tier === 'legend'
      ? '#FACC15'
      : rarity.tier === 'world_class'
        ? '#22D3EE'
        : rarity.tier === 'elite'
          ? '#10B981'
          : rarity.tier === 'gold'
            ? '#F59E0B'
            : rarity.tier === 'silver'
              ? '#94A3B8'
              : '#B45309';

  return (
    <div
      className={`relative shrink-0 overflow-hidden border shadow-md ${SIZE_CLASSES[size]}`}
      style={{ borderColor: `${rimColor}88` }}
      aria-label={`Portrait of ${athlete.name}`}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <defs>
          {/* Studio Rim-Lit Backdrop */}
          <radialGradient id={`${traits.uid}_bg`} cx="50%" cy="32%" r="72%">
            <stop offset="0%" stopColor={rimColor} stopOpacity="0.42" />
            <stop offset="55%" stopColor="#17233B" />
            <stop offset="100%" stopColor="#090F1D" />
          </radialGradient>
          {/* 3D Subsurface Skin Shading */}
          <radialGradient id={`${traits.uid}_skin`} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor={traits.skin.light} />
            <stop offset="58%" stopColor={traits.skin.base} />
            <stop offset="100%" stopColor={traits.skin.shadow} />
          </radialGradient>
          {/* 3D Jersey Lighting */}
          <linearGradient id={`${traits.uid}_kit`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={clubPrimary} />
            <stop offset="72%" stopColor={clubPrimary} />
            <stop offset="100%" stopColor="#090F1D" />
          </linearGradient>
        </defs>

        {/* Backdrop + subtle stadium floodlight bokeh */}
        <rect width="100" height="100" fill={`url(#${traits.uid}_bg)`} />
        <circle cx="18" cy="18" r="9" fill="#FFFFFF" fillOpacity="0.08" />
        <circle cx="84" cy="22" r="7" fill={rimColor} fillOpacity="0.16" />

        {/* Back hair for female athletes */}
        {traits.isFemale && (
          <path
            d="M25 46 C22 65, 25 82, 32 86 L68 86 C75 82, 78 65, 75 46 Z"
            fill={traits.hair}
          />
        )}

        {/* 3D Shoulders & Club Jersey */}
        <path
          d="M10 102 C14 78, 28 70, 50 70 C72 70, 86 78, 90 102 Z"
          fill={`url(#${traits.uid}_kit)`}
        />
        {/* Secondary Kit Trim & Collar */}
        <path
          d="M36 72 L50 86 L64 72 L58 69 L50 78 L42 69 Z"
          fill={clubSecondary}
        />
        <path d="M18 96 L28 76 L34 78 L25 98 Z" fill={clubSecondary} fillOpacity="0.65" />
        <path d="M82 96 L72 76 L66 78 L75 98 Z" fill={clubSecondary} fillOpacity="0.65" />

        {/* Neck with 3D cast chin shadow */}
        <rect x="42" y="59" width="16" height="17" rx="6" fill={traits.skin.shadow} />
        <rect x="43" y="58" width="14" height="14" rx="5" fill={`url(#${traits.uid}_skin)`} />
        <ellipse cx="50" cy="65" rx="9" ry="4" fill="#000000" fillOpacity="0.18" />

        {/* Ears */}
        <ellipse cx="29.5" cy="46" rx="4" ry="6" fill={traits.skin.shadow} />
        <ellipse cx="70.5" cy="46" rx="4" ry="6" fill={traits.skin.shadow} />

        {/* Sculpted 3D Head */}
        <path
          d="M31 41 C31 23, 69 23, 69 41 C69 55, 61 65, 50 66 C39 65, 31 55, 31 41 Z"
          fill={`url(#${traits.uid}_skin)`}
        />

        {/* Cheek & Jaw Soft 3D Specular Highlights */}
        <ellipse cx="41" cy="46" rx="5.5" ry="3.2" fill={traits.skin.light} fillOpacity="0.45" />
        <ellipse cx="59" cy="46" rx="5.5" ry="3.2" fill={traits.skin.light} fillOpacity="0.3" />

        {/* Brows & Eyes with realistic catchlights */}
        <path d="M37 39 Q42 36.5 46 38.5" stroke={traits.hair} strokeWidth="2.1" fill="none" strokeLinecap="round" />
        <path d="M54 38.5 Q58 36.5 63 39" stroke={traits.hair} strokeWidth="2.1" fill="none" strokeLinecap="round" />
        <ellipse cx="42" cy="43" rx="3.2" ry="2.2" fill="#FFFFFF" />
        <ellipse cx="58" cy="43" rx="3.2" ry="2.2" fill="#FFFFFF" />
        <circle cx="42.2" cy="43" r="1.7" fill={traits.eye} />
        <circle cx="58.2" cy="43" r="1.7" fill={traits.eye} />
        <circle cx="41.6" cy="42.4" r="0.65" fill="#FFFFFF" />
        <circle cx="57.6" cy="42.4" r="0.65" fill="#FFFFFF" />

        {/* Nose bridge highlight & shadow */}
        <path d="M50 42 L48.5 50.5 L51.5 51" stroke={traits.skin.shadow} strokeWidth="1.5" fill="none" strokeLinecap="round" />

        {/* Confident athletic mouth */}
        <path
          d="M44.5 56 Q50 58.8 55.5 56"
          stroke={traits.skin.shadow}
          strokeWidth="1.8"
          fill="none"
          strokeLinecap="round"
        />

        {/* Optional Trimmed Beard / Stubble */}
        {traits.hasBeard && (
          <path
            d="M34 50 C35 61, 43 66.5, 50 67 C57 66.5, 65 61, 66 50 C63 57, 56 61, 50 61 C44 61, 37 57, 34 50 Z"
            fill={traits.hair}
            fillOpacity="0.68"
          />
        )}

        {/* Water Polo Cap OR Sport-Specific Hair */}
        {traits.isWaterPolo ? (
          <g>
            <path d="M29 41 C29 20, 71 20, 71 41 C63 35, 37 35, 29 41 Z" fill={clubPrimary} />
            <circle cx="29" cy="46" r="5" fill={clubSecondary} />
            <circle cx="71" cy="46" r="5" fill={clubSecondary} />
          </g>
        ) : traits.isFemale ? (
          <path
            d="M28 43 C27 21, 73 21, 72 43 C66 32, 54 29, 39 33 C33 35, 30 39, 28 43 Z"
            fill={traits.hair}
          />
        ) : traits.hairStyle === 0 ? (
          <path
            d="M30 40 C29 21, 71 21, 70 40 C66 31, 56 29, 50 30 C42 29, 34 32, 30 40 Z"
            fill={traits.hair}
          />
        ) : traits.hairStyle === 1 ? (
          <path
            d="M29 39 C27 18, 67 16, 72 34 C72 38, 70 40, 69 40 C64 30, 44 28, 30 39 Z"
            fill={traits.hair}
          />
        ) : traits.hairStyle === 2 ? (
          <path
            d="M29 38 C28 19, 72 19, 71 38 C67 30, 60 27, 50 27 C40 27, 33 30, 29 38 Z"
            fill={traits.hair}
          />
        ) : (
          <path
            d="M31 38 C31 23, 69 23, 69 38 C63 32, 37 32, 31 38 Z"
            fill={traits.hair}
            fillOpacity="0.85"
          />
        )}

        {/* Basketball Headband */}
        {traits.hasHeadband && (
          <rect x="30" y="31" width="40" height="4.5" rx="2" fill={clubSecondary} />
        )}
      </svg>
    </div>
  );
};
