import { getSportConfig } from '../../data/sports';
import { FACILITY_SPECS } from '../../engine/facilities';
import { getFacilityStageMeta, type FacilityVisualTier } from '../../engine/facilityVisuals';
import { LEGEND_TROPHY_SPEC, TROPHY_MUSEUM_CATALOG, type TrophyCategory } from '../../engine/trophies';
import type { Athlete, FacilityId, SportId } from '../../types/game';
import { getFacilityProgressionImage } from '../../utils/venueArt';

export interface TrophyCeremonyPayload {
  kind: 'trophy';
  category: TrophyCategory;
  sportId: SportId | 'pvp';
  title: string;
  subtitle: string;
  trophyName: string;
  trophyImageUrl: string;
  accentColor: string;
  season: number;
  captainName?: string;
  scoreline?: string;
}

export interface StarSigningPayload {
  kind: 'signing';
  athlete: Athlete;
  sourceLabel: string;
  feeLabel?: string;
}

export interface FacilityRevealPayload {
  kind: 'facility';
  facilityId: FacilityId;
  facilityName: string;
  newLevel: number;
  maxLevel: number;
  tier: FacilityVisualTier;
  tierLabel: string;
  stageTitle: string;
  capacityLabel: string;
  architecturalFeatures: [string, string, string];
  effectSummary: string;
  prestigeGained: number;
  imageUrl: string;
  fallbackImageUrl: string;
}

export type ActiveCinematic =
  | TrophyCeremonyPayload
  | StarSigningPayload
  | FacilityRevealPayload;

export function buildFacilityRevealPayload(params: {
  facilityId: FacilityId;
  newLevel: number;
  prestigeGained?: number;
}): FacilityRevealPayload {
  const spec = FACILITY_SPECS[params.facilityId];
  const stage = getFacilityStageMeta(params.facilityId, params.newLevel);
  const stageSlug = stage.tier >= 3 ? 'elite' : 'early';

  return {
    kind: 'facility',
    facilityId: params.facilityId,
    facilityName: spec.name,
    newLevel: params.newLevel,
    maxLevel: spec.maxLevel,
    tier: stage.tier,
    tierLabel: stage.tierLabel,
    stageTitle: stage.stageName,
    capacityLabel: stage.capacityLabel,
    architecturalFeatures: stage.architecturalFeatures,
    effectSummary: spec.effectSummary,
    prestigeGained: params.prestigeGained ?? 25,
    imageUrl: `/media/facilities/${params.facilityId}_${stageSlug}.jpg`,
    fallbackImageUrl: getFacilityProgressionImage(params.facilityId, stage.tier),
  };
}

/**
 * Determines whether a newly acquired player warrants the full-screen Star Signing / Wonderkid
 * walkout unveiling video (high-OVR marquee stars, super-talent wonderkids, or special-trait gems).
 */
export function shouldTriggerStarSigningCinematic(athlete: Athlete): boolean {
  if (athlete.overall >= 72) return true;
  if (athlete.potential >= 84) return true;
  if (Boolean(athlete.specialAbility) && athlete.overall >= 68) return true;
  return false;
}

export function getStarAnnouncementTier(athlete: Athlete): {
  tag: string;
  headline: string;
  accentFrom: string;
  accentTo: string;
  borderColor: string;
  glowColor: string;
} {
  if (athlete.overall >= 80 || athlete.potential >= 90) {
    return {
      tag: 'WORLD-CLASS SUPERSTAR',
      headline: 'GALACTICO ARRIVAL',
      accentFrom: '#FBBF24',
      accentTo: '#F97316',
      borderColor: 'border-amber-300/80',
      glowColor: 'rgba(251, 191, 36, 0.55)',
    };
  }
  if (athlete.potential >= 84 && athlete.age <= 21) {
    return {
      tag: 'GENERATIONAL WONDERKID',
      headline: 'SUPER TALENT UNVEILED',
      accentFrom: '#22D3EE',
      accentTo: '#3B82F6',
      borderColor: 'border-cyan-300/80',
      glowColor: 'rgba(34, 211, 238, 0.5)',
    };
  }
  if (athlete.overall >= 74) {
    return {
      tag: 'MARQUEE SIGNING',
      headline: 'NEW CLUB STAR',
      accentFrom: '#A855F7',
      accentTo: '#EC4899',
      borderColor: 'border-violet-300/80',
      glowColor: 'rgba(168, 85, 247, 0.5)',
    };
  }
  return {
    tag: 'ELITE PROSPECT',
    headline: 'HIGH-POTENTIAL SIGNING',
    accentFrom: '#34D399',
    accentTo: '#0EA5E9',
    borderColor: 'border-emerald-300/80',
    glowColor: 'rgba(52, 211, 153, 0.45)',
  };
}

export function buildTrophyCeremonyPayload(params: {
  category: TrophyCategory;
  sportId: SportId | 'pvp';
  season: number;
  tier?: number;
  captainName?: string;
  scoreline?: string;
}): TrophyCeremonyPayload {
  if (params.category === 'legend' || params.sportId === 'pvp') {
    return {
      kind: 'trophy',
      category: 'legend',
      sportId: 'pvp',
      title: 'LEGENDS LEAGUE IMMORTALITY!',
      subtitle: `Season ${params.season} · Global PvP Arena Hall of Legends`,
      trophyName: LEGEND_TROPHY_SPEC.officialName,
      trophyImageUrl: LEGEND_TROPHY_SPEC.imageUrl,
      accentColor: LEGEND_TROPHY_SPEC.accentColor,
      season: params.season,
      captainName: params.captainName,
    };
  }

  const cfg = getSportConfig(params.sportId);
  const specId = `${params.category}_${params.sportId}`;
  const spec =
    TROPHY_MUSEUM_CATALOG.find((s) => s.id === specId) ?? TROPHY_MUSEUM_CATALOG[0];

  const isCup = params.category === 'cup';
  const title = isCup
    ? `${cfg.shortName.toUpperCase()} CUP CHAMPIONS!`
    : `${cfg.shortName.toUpperCase()} LEAGUE CHAMPIONS!`;

  const subtitleParts = [`Season ${params.season}`];
  if (params.tier) subtitleParts.push(`Tier ${params.tier}`);
  if (params.scoreline) subtitleParts.push(`Final ${params.scoreline}`);
  else subtitleParts.push(spec.competitionLabel);

  return {
    kind: 'trophy',
    category: params.category,
    sportId: params.sportId,
    title,
    subtitle: subtitleParts.join(' · '),
    trophyName: spec.officialName,
    trophyImageUrl: spec.imageUrl,
    accentColor: spec.accentColor,
    season: params.season,
    captainName: params.captainName,
    scoreline: params.scoreline,
  };
}
