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
          'border-amber-300/90 shadow-[0_0_24px_rgba(251,191,36,0.42),inset_0_1px_0_rgba(254,240,138,0.6)]',
        accentHex: '#FDE047',
        secondaryHex: '#F59E0B',
        ovrTextClass:
          'bg-gradient-to-b from-amber-100 via-amber-300 to-orange-400 bg-clip-text text-transparent',
        tierBadgeClass:
          'border-amber-300/80 bg-gradient-to-r from-amber-400/30 to-orange-500/25 text-amber-100',
        portraitRingClass:
          'ring-2 ring-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.55)]',
        foilGradient:
          'linear-gradient(90deg, transparent 0%, rgba(254,240,138,0.12) 25%, rgba(251,191,36,0.48) 50%, rgba(255,255,255,0.45) 56%, rgba(249,115,22,0.18) 76%, transparent 100%)',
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
          'linear-gradient(148deg, #0b3354 0%, #10193d 45%, #070d1e 80%, #16244d 100%)',
        patternBg:
          'repeating-linear-gradient(125deg, rgba(56,189,248,0.09) 0px, rgba(56,189,248,0.09) 1.5px, transparent 1.5px, transparent 9px)',
        borderClass:
          'border-cyan-300/85 shadow-[0_0_20px_rgba(34,211,238,0.36),inset_0_1px_0_rgba(165,243,252,0.55)]',
        accentHex: '#38BDF8',
        secondaryHex: '#A78BFA',
        ovrTextClass:
          'bg-gradient-to-b from-cyan-100 via-sky-300 to-indigo-300 bg-clip-text text-transparent',
        tierBadgeClass:
          'border-cyan-300/70 bg-gradient-to-r from-cyan-500/25 to-indigo-500/25 text-cyan-100',
        portraitRingClass:
          'ring-2 ring-cyan-300/95 shadow-[0_0_14px_rgba(34,211,238,0.42)]',
        foilGradient:
          'linear-gradient(90deg, transparent 0%, rgba(56,189,248,0.15) 26%, rgba(165,243,252,0.44) 48%, rgba(167,139,250,0.36) 62%, transparent 100%)',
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
          'linear-gradient(148deg, #07382b 0%, #071e1e 48%, #07101c 86%, #0a2d24 100%)',
        patternBg:
          'repeating-linear-gradient(135deg, rgba(52,211,153,0.07) 0px, rgba(52,211,153,0.07) 2px, transparent 2px, transparent 11px)',
        borderClass:
          'border-emerald-400/75 shadow-[0_0_16px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(110,231,183,0.45)]',
        accentHex: '#34D399',
        secondaryHex: '#2DD4BF',
        ovrTextClass:
          'bg-gradient-to-b from-emerald-100 via-emerald-300 to-teal-400 bg-clip-text text-transparent',
        tierBadgeClass: 'border-emerald-400/65 bg-emerald-500/20 text-emerald-100',
        portraitRingClass:
          'ring-[1.5px] ring-emerald-400/90 shadow-[0_0_11px_rgba(16,185,129,0.3)]',
        foilGradient:
          'linear-gradient(90deg, transparent 0%, rgba(52,211,153,0.14) 30%, rgba(167,243,208,0.36) 52%, rgba(45,212,191,0.14) 74%, transparent 100%)',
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
          'linear-gradient(148deg, #3a2a0b 0%, #1c160a 46%, #0a101d 88%, #281e0a 100%)',
        patternBg:
          'linear-gradient(135deg, rgba(250,204,21,0.06) 0%, transparent 55%, rgba(245,158,11,0.07) 100%)',
        borderClass:
          'border-amber-400/65 shadow-[0_0_13px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(253,230,138,0.4)]',
        accentHex: '#FBBF24',
        secondaryHex: '#D97706',
        ovrTextClass:
          'bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent',
        tierBadgeClass: 'border-amber-400/55 bg-amber-500/20 text-amber-200',
        portraitRingClass:
          'ring-[1.5px] ring-amber-400/80 shadow-[0_0_9px_rgba(245,158,11,0.25)]',
        foilGradient: isProdigy
          ? 'linear-gradient(90deg, transparent 0%, rgba(192,132,252,0.16) 28%, rgba(253,224,71,0.34) 52%, rgba(168,85,247,0.22) 72%, transparent 100%)'
          : 'linear-gradient(90deg, transparent 0%, rgba(253,224,71,0.12) 32%, rgba(254,240,138,0.3) 50%, rgba(245,158,11,0.1) 70%, transparent 100%)',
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
          ? 'linear-gradient(148deg, #27224a 0%, #161d30 50%, #090f1d 100%)'
          : 'linear-gradient(148deg, #283548 0%, #131c2c 50%, #090f1b 100%)',
        patternBg:
          'linear-gradient(135deg, rgba(226,232,240,0.06) 0%, transparent 52%, rgba(148,163,184,0.05) 100%)',
        borderClass: isProdigy
          ? 'border-fuchsia-400/65 shadow-[0_0_14px_rgba(192,132,252,0.26),inset_0_1px_0_rgba(232,121,249,0.4)]'
          : 'border-slate-300/45 shadow-[inset_0_1px_0_rgba(226,232,240,0.32)]',
        accentHex: isProdigy ? '#E879F9' : '#CBD5E1',
        secondaryHex: isProdigy ? '#818CF8' : '#94A3B8',
        ovrTextClass: 'text-slate-100',
        tierBadgeClass: 'border-slate-400/45 bg-slate-400/15 text-slate-200',
        portraitRingClass: isProdigy
          ? 'ring-[1.5px] ring-fuchsia-400/80 shadow-[0_0_10px_rgba(192,132,252,0.32)]'
          : 'ring-1 ring-slate-300/65',
        foilGradient: isProdigy
          ? 'linear-gradient(90deg, transparent 0%, rgba(192,132,252,0.16) 30%, rgba(240,171,252,0.36) 52%, rgba(56,189,248,0.16) 74%, transparent 100%)'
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
          ? 'linear-gradient(148deg, #321d3d 0%, #1c1422 50%, #0a0f1c 100%)'
          : 'linear-gradient(148deg, #362216 0%, #1a120d 50%, #0a0e18 100%)',
        patternBg:
          'linear-gradient(135deg, rgba(217,119,6,0.06) 0%, transparent 55%, rgba(180,83,9,0.05) 100%)',
        borderClass: isProdigy
          ? 'border-fuchsia-400/60 shadow-[0_0_12px_rgba(192,132,252,0.24)]'
          : 'border-orange-400/40 shadow-[inset_0_1px_0_rgba(251,146,60,0.28)]',
        accentHex: isProdigy ? '#E879F9' : '#D97706',
        secondaryHex: isProdigy ? '#818CF8' : '#9A3412',
        ovrTextClass: 'text-orange-200',
        tierBadgeClass: 'border-orange-500/45 bg-orange-700/25 text-orange-200',
        portraitRingClass: isProdigy
          ? 'ring-[1.5px] ring-fuchsia-400/80 shadow-[0_0_9px_rgba(192,132,252,0.28)]'
          : 'ring-1 ring-orange-500/55',
        foilGradient: isProdigy
          ? 'linear-gradient(90deg, transparent 0%, rgba(192,132,252,0.16) 30%, rgba(240,171,252,0.34) 52%, rgba(56,189,248,0.14) 74%, transparent 100%)'
          : null,
        fastFoil: isProdigy,
        showSparkles: isProdigy,
        showCrown: false,
      };
  }
}
