import { getAthleteRarity } from '../../engine/tactics';
import type { AthleteRarity } from '../../types/game';

export interface AthleteCardTheme {
  tier: AthleteRarity;
  label: string;
  isProdigy: boolean;
  /** Primary card surface gradient */
  cardBg: string;
  /** Subtle geometric overlay pattern (SVG data URI / CSS gradient) */
  patternBg: string;
  /** Metallic outer border & shadow classes */
  borderClass: string;
  /** Accent hex color for inline borders, pips & highlights */
  accentHex: string;
  /** Secondary highlight hex */
  secondaryHex: string;
  /** Text class for large OVR numeral */
  ovrTextClass: string;
  /** Pill class for tier label */
  tierBadgeClass: string;
  /** Portrait frame ring & glow classes */
  portraitRingClass: string;
  /** Foil sweep gradient (null for bronze/silver matte cards) */
  foilGradient: string | null;
  /** Faster sweep for World Class / Legend / Prodigy */
  fastFoil: boolean;
  /** Show subtle starlight corner sparkles */
  showSparkles: boolean;
  /** Show royal crown accent */
  showCrown: boolean;
}

export function isWonderkidProdigy(athlete: {
  age?: number;
  potential?: number;
  overall: number;
}): boolean {
  const age = athlete.age ?? 25;
  const pot = athlete.potential ?? athlete.overall;
  return age <= 20 && pot >= 84;
}

/**
 * Resolves a rich, GPU-friendly 6-tier OVR metallic/holographic card visual theme
 * plus an optional U20 High-POT Wonderkid ("Prodigy") shimmer overlay.
 */
export function resolveAthleteCardTheme(athlete: {
  overall: number;
  potential?: number;
  age?: number;
}): AthleteCardTheme {
  const rarity = getAthleteRarity(athlete.overall);
  const isProdigy = isWonderkidProdigy(athlete);

  switch (rarity.tier) {
    case 'legend':
      return {
        tier: 'legend',
        label: rarity.label,
        isProdigy,
        cardBg:
          'linear-gradient(148deg, #3b2205 0%, #170e04 38%, #090b14 72%, #291804 100%)',
        patternBg:
          'repeating-linear-gradient(135deg, rgba(253,224,71,0.08) 0px, rgba(253,224,71,0.08) 2px, transparent 2px, transparent 10px)',
        borderClass:
          'border-[1.5px] border-amber-200 shadow-[0_0_26px_rgba(251,191,36,0.5),inset_0_1px_0_rgba(254,240,138,0.75)]',
        accentHex: '#FDE047',
        secondaryHex: '#F59E0B',
        ovrTextClass:
          'bg-gradient-to-b from-amber-100 via-amber-300 to-orange-400 bg-clip-text text-transparent',
        tierBadgeClass:
          'border-amber-300/90 bg-gradient-to-r from-amber-400/35 to-orange-500/30 text-amber-100',
        portraitRingClass:
          'ring-2 ring-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.65)]',
        foilGradient:
          'linear-gradient(90deg, transparent 0%, rgba(254,240,138,0.14) 25%, rgba(251,191,36,0.52) 50%, rgba(255,255,255,0.48) 56%, rgba(249,115,22,0.2) 76%, transparent 100%)',
        fastFoil: true,
        showSparkles: true,
        showCrown: true,
      };

    case 'world_class':
      return {
        tier: 'world_class',
        label: rarity.label,
        isProdigy,
        cardBg:
          'linear-gradient(148deg, #0d3d64 0%, #131f4a 45%, #070e21 80%, #1a2c5e 100%)',
        patternBg:
          'repeating-linear-gradient(125deg, rgba(56,189,248,0.1) 0px, rgba(56,189,248,0.1) 1.5px, transparent 1.5px, transparent 9px)',
        borderClass:
          'border-[1.5px] border-cyan-300/95 shadow-[0_0_22px_rgba(34,211,238,0.45),inset_0_1px_0_rgba(165,243,252,0.65)]',
        accentHex: '#38BDF8',
        secondaryHex: '#A78BFA',
        ovrTextClass:
          'bg-gradient-to-b from-cyan-100 via-sky-300 to-indigo-300 bg-clip-text text-transparent',
        tierBadgeClass:
          'border-cyan-300/80 bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 text-cyan-100',
        portraitRingClass:
          'ring-2 ring-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.5)]',
        foilGradient:
          'linear-gradient(90deg, transparent 0%, rgba(56,189,248,0.16) 26%, rgba(165,243,252,0.46) 48%, rgba(167,139,250,0.38) 62%, transparent 100%)',
        fastFoil: true,
        showSparkles: true,
        showCrown: false,
      };

    case 'elite':
      return {
        tier: 'elite',
        label: rarity.label,
        isProdigy,
        cardBg:
          'linear-gradient(148deg, #084534 0%, #072422 48%, #07111e 86%, #0c362a 100%)',
        patternBg:
          'repeating-linear-gradient(135deg, rgba(52,211,153,0.09) 0px, rgba(52,211,153,0.09) 2px, transparent 2px, transparent 11px)',
        borderClass:
          'border-[1.5px] border-emerald-300/85 shadow-[0_0_18px_rgba(16,185,129,0.38),inset_0_1px_0_rgba(110,231,183,0.55)]',
        accentHex: '#34D399',
        secondaryHex: '#2DD4BF',
        ovrTextClass:
          'bg-gradient-to-b from-emerald-100 via-emerald-300 to-teal-400 bg-clip-text text-transparent',
        tierBadgeClass: 'border-emerald-300/75 bg-emerald-500/25 text-emerald-100',
        portraitRingClass:
          'ring-2 ring-emerald-400/95 shadow-[0_0_13px_rgba(16,185,129,0.42)]',
        foilGradient:
          'linear-gradient(90deg, transparent 0%, rgba(52,211,153,0.16) 30%, rgba(167,243,208,0.4) 52%, rgba(45,212,191,0.16) 74%, transparent 100%)',
        fastFoil: false,
        showSparkles: false,
        showCrown: false,
      };

    case 'gold':
      return {
        tier: 'gold',
        label: rarity.label,
        isProdigy,
        cardBg:
          'linear-gradient(148deg, #47330d 0%, #221a0b 46%, #0b1120 88%, #31240b 100%)',
        patternBg:
          'linear-gradient(135deg, rgba(250,204,21,0.09) 0%, transparent 55%, rgba(245,158,11,0.09) 100%)',
        borderClass:
          'border-[1.5px] border-amber-300/85 shadow-[0_0_16px_rgba(245,158,11,0.32),inset_0_1px_0_rgba(253,230,138,0.55)]',
        accentHex: '#FBBF24',
        secondaryHex: '#D97706',
        ovrTextClass:
          'bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent',
        tierBadgeClass: 'border-amber-300/75 bg-amber-500/25 text-amber-100',
        portraitRingClass:
          'ring-2 ring-amber-400/90 shadow-[0_0_12px_rgba(245,158,11,0.36)]',
        foilGradient: isProdigy
          ? 'linear-gradient(90deg, transparent 0%, rgba(192,132,252,0.18) 28%, rgba(253,224,71,0.38) 52%, rgba(168,85,247,0.24) 72%, transparent 100%)'
          : 'linear-gradient(90deg, transparent 0%, rgba(253,224,71,0.14) 32%, rgba(254,240,138,0.34) 50%, rgba(245,158,11,0.12) 70%, transparent 100%)',
        fastFoil: isProdigy,
        showSparkles: isProdigy,
        showCrown: false,
      };

    case 'silver':
      return {
        tier: 'silver',
        label: rarity.label,
        isProdigy,
        cardBg: isProdigy
          ? 'linear-gradient(148deg, #32245c 0%, #192038 50%, #090f1d 100%)'
          : 'linear-gradient(148deg, #33435a 0%, #182235 50%, #0a101d 100%)',
        patternBg:
          'linear-gradient(135deg, rgba(226,232,240,0.09) 0%, transparent 52%, rgba(148,163,184,0.07) 100%)',
        borderClass: isProdigy
          ? 'border-[1.5px] border-fuchsia-400/85 shadow-[0_0_16px_rgba(192,132,252,0.36),inset_0_1px_0_rgba(232,121,249,0.5)]'
          : 'border-[1.5px] border-slate-200/70 shadow-[0_0_10px_rgba(203,213,225,0.16),inset_0_1px_0_rgba(241,245,249,0.45)]',
        accentHex: isProdigy ? '#E879F9' : '#E2E8F0',
        secondaryHex: isProdigy ? '#818CF8' : '#94A3B8',
        ovrTextClass: 'text-slate-100',
        tierBadgeClass: 'border-slate-300/60 bg-slate-400/20 text-slate-100',
        portraitRingClass: isProdigy
          ? 'ring-2 ring-fuchsia-400/90 shadow-[0_0_12px_rgba(192,132,252,0.4)]'
          : 'ring-[1.5px] ring-slate-200/85 shadow-[0_0_8px_rgba(203,213,225,0.22)]',
        foilGradient: isProdigy
          ? 'linear-gradient(90deg, transparent 0%, rgba(192,132,252,0.18) 30%, rgba(240,171,252,0.4) 52%, rgba(56,189,248,0.18) 74%, transparent 100%)'
          : null,
        fastFoil: isProdigy,
        showSparkles: isProdigy,
        showCrown: false,
      };

    default:
      // bronze (< 60 OVR)
      return {
        tier: 'bronze',
        label: rarity.label,
        isProdigy,
        cardBg: isProdigy
          ? 'linear-gradient(148deg, #3b2049 0%, #1f1628 50%, #0a0f1c 100%)'
          : 'linear-gradient(148deg, #472a18 0%, #22150e 50%, #0b0f1a 100%)',
        patternBg:
          'linear-gradient(135deg, rgba(251,146,60,0.09) 0%, transparent 55%, rgba(180,83,9,0.08) 100%)',
        borderClass: isProdigy
          ? 'border-[1.5px] border-fuchsia-400/80 shadow-[0_0_15px_rgba(192,132,252,0.34)]'
          : 'border-[1.5px] border-orange-400/65 shadow-[0_0_10px_rgba(234,88,12,0.2),inset_0_1px_0_rgba(253,186,116,0.42)]',
        accentHex: isProdigy ? '#E879F9' : '#FB923C',
        secondaryHex: isProdigy ? '#818CF8' : '#C2410C',
        ovrTextClass: 'text-orange-200',
        tierBadgeClass: 'border-orange-400/65 bg-orange-600/30 text-orange-100',
        portraitRingClass: isProdigy
          ? 'ring-2 ring-fuchsia-400/90 shadow-[0_0_11px_rgba(192,132,252,0.36)]'
          : 'ring-[1.5px] ring-orange-400/80 shadow-[0_0_8px_rgba(234,88,12,0.25)]',
        foilGradient: isProdigy
          ? 'linear-gradient(90deg, transparent 0%, rgba(192,132,252,0.18) 30%, rgba(240,171,252,0.38) 52%, rgba(56,189,248,0.16) 74%, transparent 100%)'
          : null,
        fastFoil: isProdigy,
        showSparkles: isProdigy,
        showCrown: false,
      };
  }
}
