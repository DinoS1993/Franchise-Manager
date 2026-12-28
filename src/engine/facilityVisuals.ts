import type { FacilityId, FranchiseState } from '../types/game';
import { FACILITY_ORDER, FACILITY_SPECS } from './facilities';

export type FacilityVisualTier = 0 | 1 | 2 | 3 | 4;

export interface FacilityStageMeta {
  tier: FacilityVisualTier;
  roman: string;
  stageName: string;
  tierLabel: string;
  minLevel: number;
  badgeClass: string;
  capacityLabel: string;
  architecturalFeatures: [string, string, string];
  architecturalNote: string;
}

export interface MapFootprintZone {
  wPct: number;
  hPct: number;
}

/**
 * Exact feathered elliptical footprint size (% of 16:9 aerial map) for each building on campus_aerial.jpg.
 * Used for blueprint unbuilt masking (Lv.0) and progressive architectural floodlight glows (Tier II–IV).
 */
export const FACILITY_MAP_ZONES: Record<FacilityId, MapFootprintZone> = {
  stadium: { wPct: 34, hPct: 38 },
  arena: { wPct: 24, hPct: 26 },
  aquatic_center: { wPct: 28, hPct: 30 },
  medical_lab: { wPct: 22, hPct: 28 },
  youth_academy: { wPct: 26, hPct: 26 },
  tennis_center: { wPct: 24, hPct: 26 },
  commercial_plaza: { wPct: 16, hPct: 20 },
  analytics_hub: { wPct: 14, hPct: 18 },
};

export const VISUAL_TIER_THRESHOLDS: {
  tier: FacilityVisualTier;
  roman: string;
  minLevel: number;
  tierLabel: string;
  badgeClass: string;
}[] = [
  {
    tier: 0,
    roman: '0',
    minLevel: 0,
    tierLabel: 'Empty Plot',
    badgeClass: 'bg-slate-800/90 text-slate-400 border-slate-700',
  },
  {
    tier: 1,
    roman: 'I',
    minLevel: 1,
    tierLabel: 'Tier I · Local',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  {
    tier: 2,
    roman: 'II',
    minLevel: 4,
    tierLabel: 'Tier II · Pro',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  },
  {
    tier: 3,
    roman: 'III',
    minLevel: 7,
    tierLabel: 'Tier III · Elite',
    badgeClass: 'bg-violet-500/20 text-violet-200 border-violet-400/45',
  },
  {
    tier: 4,
    roman: 'IV',
    minLevel: 12,
    tierLabel: 'Tier IV · Iconic',
    badgeClass: 'bg-amber-400/20 text-amber-200 border-amber-300/60',
  },
];

interface StageDetail {
  name: string;
  capacity: string;
  features: [string, string, string];
}

const FACILITY_STAGE_DETAILS: Record<
  FacilityId,
  [StageDetail, StageDetail, StageDetail, StageDetail, StageDetail]
> = {
  stadium: [
    { name: 'Cleared Pitch Plot', capacity: '0 Seats', features: ['Surveyed Turf Ground', 'Perimeter Fencing', 'Utility Hookups'] },
    { name: 'Municipal Ground', capacity: '9,500 Seats', features: ['Open Touchline Bleachers', 'Natural Grass Pitch', '4 Basic Light Poles'] },
    { name: 'Regional Pro Stadium', capacity: '26,000 Seats', features: ['Covered Twin Grandstands', 'Pro Broadcast Floodlights', 'Digital Scoreboard'] },
    { name: 'Continental Bowl', capacity: '54,000 Seats', features: ['360° Multi-Tier Bowl', 'Club LED Perimeter Ribbon', 'Press & VIP Concourse'] },
    { name: 'Iconic World Cathedral', capacity: '88,000 Seats', features: ['Illuminated Cantilevered Roof', 'Golden Championship Skyboxes', 'Skyline Spotlight Beams'] },
  ],
  arena: [
    { name: 'Arena Foundation Pad', capacity: '0 Seats', features: ['Graded Concrete Pad', 'Steel Blueprint Grid', 'Access Roadway'] },
    { name: 'Community Sports Hall', capacity: '2,800 Seats', features: ['Standard Hardwood Floor', 'Retractable Bleachers', 'Club Entrance Lobby'] },
    { name: 'Pro Hardwood Arena', capacity: '7,500 Seats', features: ['Vaulted Acoustic Roof', 'Courtside Press Row', 'Pro Shot-Clock Rig'] },
    { name: 'Glass Championship Dome', capacity: '14,500 Seats', features: ['Center-Hung 4K Jumbotron', 'Illuminated Glass Atrium', 'Convertible Multi-Sport Deck'] },
    { name: 'Iconic Grand Megadome', capacity: '22,000 Seats', features: ['Sculptural Illuminated Dome', 'VIP Courtside Lounges', 'World Finals Broadcast Suite'] },
  ],
  aquatic_center: [
    { name: 'Excavated Pool Site', capacity: 'Unbuilt', features: ['Excavated Basin', 'Filtration Conduit', 'Construction Fence'] },
    { name: 'Open-Air Lap Pool', capacity: '6 Lanes · 1,200 Seats', features: ['25m Competition Pool', 'Starter Diving Blocks', 'Outdoor Deck'] },
    { name: 'Covered Natatorium', capacity: '8 Lanes · 3,500 Seats', features: ['Glass Skylight Enclosure', '10m Diving Tower', 'Heated Thermal Water'] },
    { name: 'Championship Wave Complex', capacity: '10 Lanes · 7,500 Seats', features: ['Arched Ribbed Glass Vault', 'Underwater Timing Cameras', 'Warm-Up Recovery Pool'] },
    { name: 'Iconic Aquatic Pavilion', capacity: 'Championship · 12,000 Seats', features: ['Sculptural Illuminated Wave Roof', 'Championship Water Polo Arena', 'VIP Deck Hospitality'] },
  ],
  tennis_center: [
    { name: 'Clay Court Plot', capacity: 'Unbuilt', features: ['Leveled Terracotta Lot', 'Drainage Grid', 'Site Boundary'] },
    { name: 'Club Practice Courts', capacity: '2 Clay Courts', features: ['Red Clay Surfaces', 'Chain-Link Enclosures', 'Players Bench Shelter'] },
    { name: 'Regional Racquet Club', capacity: '4 Courts · 2,400 Seats', features: ['Clubhouse & Pro Shop', 'Blue Hard Show Court', 'Side Bleacher Stand'] },
    { name: 'Grand Show-Court Bowl', capacity: '6 Courts · 7,000 Seats', features: ['Sunken Show-Court Bowl', 'Optical Line Telemetry Rig', 'Evening Match Floodlights'] },
    { name: 'Iconic Major Center Court', capacity: '8 Courts · 15,000 Seats', features: ['Retractable Center Court Roof', 'Royal Players Box', 'Major Open Broadcast Suite'] },
  ],
  youth_academy: [
    { name: 'Training Meadow', capacity: 'Open Field', features: ['Unmarked Grass Field', 'Equipment Shed', 'Practice Cones'] },
    { name: 'Grassroots Clubhouse', capacity: '1 Pitch · 16 Beds', features: ['Junior Changing Rooms', '1 Grass Training Pitch', 'Coach Chalkboard Room'] },
    { name: 'Pro Academy Residence', capacity: '2 Pitches · 36 Beds', features: ['Multi-Story Dorm Wing', '2 Floodlit Pitches', 'Study & Nutrition Hall'] },
    { name: 'Elite Academy Glass Campus', capacity: '4 Pitches · 64 Beds', features: ['Modern Glass Residence', 'Position-Specific Drills Zone', 'Tactical Video Theatre'] },
    { name: 'Global Wonderkid Citadel', capacity: '6 Pitches + Dome', features: ['All-Weather Indoor Dome', 'International Scouting Hub', 'Hall of Graduates Plaza'] },
  ],
  medical_lab: [
    { name: 'Physio Field Unit', capacity: 'Basic First Aid', features: ['Treatment Tables', 'Ice Baths', 'Mobile Kit'] },
    { name: 'Club Medical Clinic', capacity: '4 Recovery Bays', features: ['Physiotherapy Suite', 'Massage & Rehab Room', 'Fitness Testing Zone'] },
    { name: 'Sports Science Wing', capacity: '10 Recovery Bays', features: ['Hydrotherapy Pool', 'VO2 Max Treadmill Lab', 'Nutrition Kitchen'] },
    { name: 'Cryo-Tech Performance Lab', capacity: '20 Recovery Bays', features: ['Sub-Zero Cryo Chambers', '3D Motion-Capture Track', 'Sports Psychology Wing'] },
    { name: 'Bio-Engineering Citadel', capacity: 'Elite Med HQ', features: ['Hyperbaric Oxygen Pods', 'Rooftop Medevac Helipad', 'AI Injury Prevention Core'] },
  ],
  commercial_plaza: [
    { name: 'Matchday Merch Stand', capacity: '1 Kiosk', features: ['Pop-Up Jersey Tent', 'Ticket Booth', 'Club Banner'] },
    { name: 'Club Fan Shop', capacity: 'Local Store', features: ['Official Kit Boutique', 'Matchday Cafe', 'Supporter Square'] },
    { name: 'Megastore & Fan Zone', capacity: '2-Story Mall', features: ['Flagship Club Megastore', 'Outdoor Giant Match Screen', 'Sponsor Promenade'] },
    { name: 'Broadcast Plaza & Museum', capacity: 'Media Complex', features: ['In-House TV Studio', 'Club Trophy Museum', 'Illuminated Fan Fountain'] },
    { name: 'Iconic Grand Club Boulevard', capacity: 'Global Destination', features: ['Golden Hall of Fame Dome', 'Global Broadcast Tower', '5-Star Sponsor Pavilion'] },
  ],
  analytics_hub: [
    { name: 'Scouting Video Van', capacity: '1 Analyst', features: ['Touchline Camcorder', 'Laptop Clips', 'Basic Match Notes'] },
    { name: 'Film Analysis Room', capacity: '4 Analysts', features: ['Tactical Video Wall', 'Match Replay Archive', 'Rooftop Feed Dish'] },
    { name: 'Tactical Radar Tower', capacity: '10 Analysts', features: ['Live Opponent Telemetry', 'Set-Piece Modeling Desk', 'Dual Satellite Uplink'] },
    { name: 'Quantum Data Command', capacity: '24 Analysts', features: ['360° Holographic War Room', 'Global Scout Database', 'Real-Time Win Odds Engine'] },
    { name: 'Iconic Orbital Strategy Spire', capacity: 'Global Command', features: ['Predictive AI Match Lab', 'Worldwide Live Scout Feed', 'Illuminated Strategy Spire'] },
  ],
};

const TIER_NOTES: [string, string, string, string, string] = [
  'Undeveloped plot ready for foundation work.',
  'Entry-level club infrastructure with essential matchday utility.',
  'Upgraded pro architecture with stronger club revenue & performance bonuses.',
  'Elite continental complex glowing with full evening floodlights & LED accents.',
  'Iconic world-class championship landmark shining with golden prestige.',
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
  return getFacilityStageMetaByTier(facilityId, tier);
}

export function getFacilityStageMetaByTier(
  facilityId: FacilityId,
  tier: FacilityVisualTier
): FacilityStageMeta {
  const meta = VISUAL_TIER_THRESHOLDS[tier];
  const detail = FACILITY_STAGE_DETAILS[facilityId][tier];
  return {
    tier,
    roman: meta.roman,
    stageName: detail.name,
    tierLabel: meta.tierLabel,
    minLevel: meta.minLevel,
    badgeClass: meta.badgeClass,
    capacityLabel: detail.capacity,
    architecturalFeatures: detail.features,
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
    stageName: FACILITY_STAGE_DETAILS[facilityId][nextTier].name,
  };
}

export type CampusStageNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface CampusEvolutionStageSpec {
  stage: CampusStageNumber;
  roman: string;
  title: string;
  minTotalLevels: number;
  imageUrl: string;
  tagline: string;
}

export const CAMPUS_EVOLUTION_STAGES: CampusEvolutionStageSpec[] = [
  {
    stage: 1,
    roman: 'I',
    title: 'Rising Club Complex',
    minTotalLevels: 0,
    imageUrl: '/assets/campus_stage1.jpg',
    tagline: 'Municipal pitch, brick sports hall & cleared expansion plots',
  },
  {
    stage: 2,
    roman: 'II',
    title: 'Early Expansion',
    minTotalLevels: 10,
    imageUrl: '/assets/campus_stage1b.jpg',
    tagline: 'First covered grandstand, open-air lap pool & red clay courts',
  },
  {
    stage: 3,
    roman: 'III',
    title: 'Developing Multi-Sport Club',
    minTotalLevels: 22,
    imageUrl: '/assets/campus_stage2a.jpg',
    tagline: 'Twin covered stands, mid-size indoor arena & skylight pool',
  },
  {
    stage: 4,
    roman: 'IV',
    title: 'Pro Multi-Sport Park',
    minTotalLevels: 36,
    imageUrl: '/assets/campus_stage2.jpg',
    tagline: 'Regional multi-tier stadium, glass natatorium & pro campus wings',
  },
  {
    stage: 5,
    roman: 'V',
    title: 'Continental Athletics HQ',
    minTotalLevels: 56,
    imageUrl: '/assets/campus_aerial.jpg',
    tagline: 'Full elliptical stadium bowl & flagship glass performance HQ',
  },
  {
    stage: 6,
    roman: 'VI',
    title: 'World-Class Sports City',
    minTotalLevels: 80,
    imageUrl: '/assets/campus_stage4.jpg',
    tagline: 'Golden LED mega-stadium, iconic megadome & indoor academy bubble',
  },
];

export function getCampusStageByNumber(stage: CampusStageNumber): CampusEvolutionStageSpec {
  return CAMPUS_EVOLUTION_STAGES[stage - 1] ?? CAMPUS_EVOLUTION_STAGES[0];
}

export function getCampusOverallEvolution(state: FranchiseState): {
  stage: CampusStageNumber;
  roman: string;
  title: string;
  imageUrl: string;
  tagline: string;
  totalLevels: number;
  maxLevels: number;
  completionPct: number;
  builtCount: number;
  nextStage: CampusEvolutionStageSpec | null;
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
  let active = CAMPUS_EVOLUTION_STAGES[0];
  let nextStage: CampusEvolutionStageSpec | null = null;
  for (let i = 0; i < CAMPUS_EVOLUTION_STAGES.length; i++) {
    if (totalLevels >= CAMPUS_EVOLUTION_STAGES[i].minTotalLevels) {
      active = CAMPUS_EVOLUTION_STAGES[i];
      nextStage = CAMPUS_EVOLUTION_STAGES[i + 1] ?? null;
    }
  }

  return {
    stage: active.stage,
    roman: active.roman,
    title: active.title,
    imageUrl: active.imageUrl,
    tagline: active.tagline,
    totalLevels,
    maxLevels,
    completionPct,
    builtCount,
    nextStage,
  };
}
