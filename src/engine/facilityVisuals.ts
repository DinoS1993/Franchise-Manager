import type { FacilityId, FranchiseState } from '../types/game';
import { FACILITY_ORDER, FACILITY_SPECS } from './facilities';

export type FacilityVisualTier = 0 | 1 | 2 | 3 | 4;

export interface FacilityStageMeta {
  tier: FacilityVisualTier;
  stageName: string;
  tierLabel: string;
  minLevel: number;
  badgeClass: string;
  architecturalNote: string;
}

export const VISUAL_TIER_THRESHOLDS: {
  tier: FacilityVisualTier;
  minLevel: number;
  tierLabel: string;
  badgeClass: string;
}[] = [
  {
    tier: 0,
    minLevel: 0,
    tierLabel: 'Empty Plot',
    badgeClass: 'bg-slate-800/90 text-slate-400 border-slate-700',
  },
  {
    tier: 1,
    minLevel: 1,
    tierLabel: 'Tier I · Local',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  {
    tier: 2,
    minLevel: 4,
    tierLabel: 'Tier II · Pro',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  },
  {
    tier: 3,
    minLevel: 7,
    tierLabel: 'Tier III · Elite',
    badgeClass: 'bg-violet-500/20 text-violet-200 border-violet-400/45',
  },
  {
    tier: 4,
    minLevel: 12,
    tierLabel: 'Tier IV · Iconic',
    badgeClass: 'bg-amber-400/20 text-amber-200 border-amber-300/60',
  },
];

const FACILITY_STAGE_NAMES: Record<
  FacilityId,
  [string, string, string, string, string]
> = {
  stadium: [
    'Cleared Pitch Plot',
    'Municipal Ground',
    'Regional Pro Stadium',
    'Continental Bowl',
    'Iconic World Cathedral',
  ],
  arena: [
    'Arena Foundation Pad',
    'Community Sports Hall',
    'Pro Hardwood Arena',
    'Glass Championship Dome',
    'Iconic Grand Megadome',
  ],
  aquatic_center: [
    'Excavated Pool Site',
    'Open-Air Lap Pool',
    'Covered Natatorium',
    'Olympic Wave Complex',
    'Iconic Aquatic Pavilion',
  ],
  tennis_center: [
    'Clay Court Plot',
    'Club Practice Courts',
    'Regional Racquet Club',
    'Grand Show-Court Bowl',
    'Iconic Slam Center Court',
  ],
  youth_academy: [
    'Training Meadow',
    'Grassroots Clubhouse',
    'Pro Academy Residence',
    'La Masia Glass Campus',
    'Global Wonderkid Citadel',
  ],
  medical_lab: [
    'Physio Field Unit',
    'Club Medical Clinic',
    'Sports Science Wing',
    'Cryo-Tech Performance Lab',
    'Bio-Engineering Citadel',
  ],
  commercial_plaza: [
    'Matchday Merch Stand',
    'Club Fan Shop',
    'Megastore & Fan Zone',
    'Broadcast Plaza & Museum',
    'Iconic Grand Club Boulevard',
  ],
  analytics_hub: [
    'Scouting Video Van',
    'Film Analysis Room',
    'Tactical Radar Tower',
    'Quantum Data Command',
    'Iconic Orbital Strategy Spire',
  ],
};

const TIER_NOTES: [string, string, string, string, string] = [
  'Cleared ground ready for foundation construction.',
  'Entry-level functional venue with club signage.',
  'Expanded stands, glass frontage & upgraded floodlights.',
  'Multi-tier elite architecture with glowing club LED fascia.',
  'Monumental world-class landmark with golden crown & sky beams.',
];

export function getFacilityVisualTier(level: number): FacilityVisualTier {
  if (level <= 0) return 0;
  if (level <= 3) return 1;
  if (level <= 6) return 2;
  if (level <= 11) return 3;
  return 4;
}

export function getFacilityStageMeta(
  facilityId: FacilityId,
  level: number
): FacilityStageMeta {
  const tier = getFacilityVisualTier(level);
  const meta = VISUAL_TIER_THRESHOLDS[tier];
  return {
    tier,
    stageName: FACILITY_STAGE_NAMES[facilityId][tier],
    tierLabel: meta.tierLabel,
    minLevel: meta.minLevel,
    badgeClass: meta.badgeClass,
    architecturalNote: TIER_NOTES[tier],
  };
}

export function getFacilityStageMetaByTier(
  facilityId: FacilityId,
  tier: FacilityVisualTier
): FacilityStageMeta {
  const meta = VISUAL_TIER_THRESHOLDS[tier];
  return {
    tier,
    stageName: FACILITY_STAGE_NAMES[facilityId][tier],
    tierLabel: meta.tierLabel,
    minLevel: meta.minLevel,
    badgeClass: meta.badgeClass,
    architecturalNote: TIER_NOTES[tier],
  };
}

export function getNextVisualTierMilestone(
  facilityId: FacilityId,
  level: number
): { nextTier: FacilityVisualTier; requiredLevel: number; stageName: string } | null {
  const currentTier = getFacilityVisualTier(level);
  if (currentTier >= 4) return null;
  const nextTier = (currentTier + 1) as FacilityVisualTier;
  return {
    nextTier,
    requiredLevel: VISUAL_TIER_THRESHOLDS[nextTier].minLevel,
    stageName: FACILITY_STAGE_NAMES[facilityId][nextTier],
  };
}

export function getCampusOverallEvolution(state: FranchiseState): {
  title: string;
  totalLevels: number;
  maxLevels: number;
  completionPct: number;
  builtCount: number;
} {
  let totalLevels = 0;
  let maxLevels = 0;
  let builtCount = 0;

  for (const fid of FACILITY_ORDER) {
    const spec = FACILITY_SPECS[fid];
    const lvl = state.facilities[fid]?.level ?? 0;
    totalLevels += lvl;
    maxLevels += spec.maxLevel;
    if (lvl > 0) builtCount += 1;
  }

  const completionPct = Math.round((totalLevels / Math.max(1, maxLevels)) * 100);
  const title =
    completionPct >= 75
      ? 'World-Class Sports City'
      : completionPct >= 45
        ? 'Continental Athletics HQ'
        : completionPct >= 20
          ? 'Pro Multi-Sport Park'
          : 'Rising Club Complex';

  return { title, totalLevels, maxLevels, completionPct, builtCount };
}
