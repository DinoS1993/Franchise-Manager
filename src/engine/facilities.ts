import type { FacilityId, FacilityState, FranchiseState, SportId } from '../types/game';
import { getDoctrineEffects } from './clubDepthPhase2';

export interface FacilitySubUpgradeSpec {
  id: string;
  name: string;
  description: string;
  effectShort: string;
  maxLevel: number;
  baseCost: number;
  requiredParentLevel: number;
}

export interface FacilitySpec {
  id: FacilityId;
  name: string;
  shortName: string;
  description: string;
  servedSports: SportId[] | 'all';
  initialLevel: number;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
  starterDurationSec: number;
  mapPosition: { xPct: number; yPct: number };
  subUpgrades: FacilitySubUpgradeSpec[];
}

export const FACILITY_SPECS: Record<FacilityId, FacilitySpec> = {
  stadium: {
    id: 'stadium',
    name: 'Main Stadium',
    shortName: 'Stadium',
    description: 'Home fortress for Men’s & Women’s Football. Scales matchday capacity, corporate suites & pitch quality.',
    servedSports: ['football', 'womens_football'],
    initialLevel: 1,
    maxLevel: 15,
    baseCost: 220_000,
    costMultiplier: 1.65,
    starterDurationSec: 300,
    mapPosition: { xPct: 24, yPct: 43 },
    subUpgrades: [
      { id: 'vip_boxes', name: 'VIP Corporate Boxes', description: 'Luxury hospitality suites along the halfway line.', effectShort: '+10% Football gate income / lv', maxLevel: 8, baseCost: 110_000, requiredParentLevel: 1 },
      { id: 'hybrid_pitch', name: 'Hybrid Turf & Heating', description: 'Championship-grade pitch reduces wear on legs.', effectShort: '-15% match condition drain / lv', maxLevel: 8, baseCost: 95_000, requiredParentLevel: 1 },
      { id: 'fan_acoustics', name: 'Ultras Stand & Roof Acoustics', description: 'Intimidating home roar boosts players in big games.', effectShort: '+1.5% Home Match Rating / lv', maxLevel: 8, baseCost: 125_000, requiredParentLevel: 2 },
    ],
  },
  arena: {
    id: 'arena',
    name: 'Indoor Multi-Purpose Arena',
    shortName: 'Indoor Arena',
    description: 'Shared venue for Basketball, Volleyball (Lv.2), Handball (Lv.2), and Ice Hockey (Lv.3).',
    servedSports: ['basketball', 'volleyball', 'handball', 'ice_hockey'],
    initialLevel: 1,
    maxLevel: 15,
    baseCost: 240_000,
    costMultiplier: 1.68,
    starterDurationSec: 360,
    mapPosition: { xPct: 50, yPct: 21 },
    subUpgrades: [
      { id: 'pro_hardwood', name: 'Pro Maple Hardwood & Clocks', description: 'Pro-spec maple floor with high-traction polish.', effectShort: '+1.5% Indoor Attack IQ / lv', maxLevel: 8, baseCost: 115_000, requiredParentLevel: 1 },
      { id: 'arena_suites', name: 'Courtside Hospitality Lounge', description: 'Premium courtside seats for sponsors & VIPs.', effectShort: '+10% Indoor ticket revenue / lv', maxLevel: 8, baseCost: 130_000, requiredParentLevel: 1 },
      { id: 'cryo_ice_deck', name: 'Convertible Cryo Ice Deck', description: 'Rapid-freeze surface for Hockey & cold recovery.', effectShort: '+2% Hockey & Arena defense / lv', maxLevel: 8, baseCost: 160_000, requiredParentLevel: 2 },
    ],
  },
  youth_academy: {
    id: 'youth_academy',
    name: 'Youth Academy',
    shortName: 'Academy',
    description: 'Flagship multi-sport development campus. Click inside to upgrade Youth Coaching, Recruitment & Dorms.',
    servedSports: 'all',
    initialLevel: 1,
    maxLevel: 15,
    baseCost: 260_000,
    costMultiplier: 1.65,
    starterDurationSec: 360,
    mapPosition: { xPct: 34, yPct: 77 },
    subUpgrades: [
      { id: 'youth_coaching', name: 'Elite Youth Coaching', description: 'Dedicated U19 coaches across every club sport.', effectShort: '+2 starting OVR on academy regens / lv', maxLevel: 8, baseCost: 105_000, requiredParentLevel: 1 },
      { id: 'junior_recruitment', name: 'Global Junior Recruitment', description: 'Scouts searching schools & academies nationwide.', effectShort: '+3 Potential ceiling on regens / lv', maxLevel: 8, baseCost: 135_000, requiredParentLevel: 1 },
      { id: 'academy_dorms', name: 'Residence & Training Pitches', description: 'Full-board housing accelerates teen development.', effectShort: '+15% faster youth growth & cohesion / lv', maxLevel: 8, baseCost: 120_000, requiredParentLevel: 2 },
    ],
  },
  medical_lab: {
    id: 'medical_lab',
    name: 'Medical & Performance Lab',
    shortName: 'Medical Lab',
    description: 'Sports-science hub boosting stamina recovery, injury resilience, and training breakthroughs.',
    servedSports: 'all',
    initialLevel: 1,
    maxLevel: 15,
    baseCost: 250_000,
    costMultiplier: 1.65,
    starterDurationSec: 360,
    mapPosition: { xPct: 59, yPct: 54 },
    subUpgrades: [
      { id: 'cryo_recovery', name: 'Cryotherapy & Hydro Chambers', description: 'Sub-zero recovery tanks restore legs overnight.', effectShort: '+4% extra squad Condition recovery / lv', maxLevel: 8, baseCost: 100_000, requiredParentLevel: 1 },
      { id: 'sports_psych', name: 'Sports Psychology Wing', description: 'Mental conditioning & clutch composure specialists.', effectShort: '+4% Morale stability after matches / lv', maxLevel: 8, baseCost: 95_000, requiredParentLevel: 1 },
      { id: 'biomechanics', name: 'Biomechanics & GPS Lab', description: 'Tracks sprint load to maximize drill breakthroughs.', effectShort: '+6% double-attribute training chance / lv', maxLevel: 8, baseCost: 140_000, requiredParentLevel: 2 },
    ],
  },
  aquatic_center: {
    id: 'aquatic_center',
    name: 'Aquatic Center',
    shortName: 'Aquatics',
    description: 'Championship aquatic complex. Build to Lv.1 to unlock Men’s Water Polo & aquatic ticket revenue.',
    servedSports: ['water_polo'],
    initialLevel: 0,
    maxLevel: 15,
    baseCost: 380_000,
    costMultiplier: 1.6,
    starterDurationSec: 420,
    mapPosition: { xPct: 78, yPct: 33 },
    subUpgrades: [
      { id: 'hydro_flume', name: 'Hydro Resistance Flume', description: 'High-current swim treadmill for endurance.', effectShort: '+2% Water Polo Physical & Stamina / lv', maxLevel: 8, baseCost: 110_000, requiredParentLevel: 1 },
      { id: 'natatorium_seats', name: 'Championship Natatorium Deck', description: 'Expanded poolside seating for big derbies.', effectShort: '+12% Water Polo gate income / lv', maxLevel: 8, baseCost: 120_000, requiredParentLevel: 1 },
    ],
  },
  tennis_center: {
    id: 'tennis_center',
    name: 'Tennis & Racquet Center',
    shortName: 'Tennis Club',
    description: 'Show-court clay & hard complex. Build to Lv.1 to unlock the Tennis Academy division.',
    servedSports: ['tennis'],
    initialLevel: 0,
    maxLevel: 15,
    baseCost: 420_000,
    costMultiplier: 1.6,
    starterDurationSec: 420,
    mapPosition: { xPct: 77, yPct: 73 },
    subUpgrades: [
      { id: 'serve_radar', name: 'Optical Line & Serve Telemetry', description: 'Ball-tracking analytics sharpen first serves.', effectShort: '+2% Tennis Attack & IQ / lv', maxLevel: 8, baseCost: 115_000, requiredParentLevel: 1 },
      { id: 'clay_courts', name: 'Championship Clay & Show Court', description: 'Premium hospitality court for international ties.', effectShort: '+12% Tennis revenue & Prestige / lv', maxLevel: 8, baseCost: 125_000, requiredParentLevel: 1 },
    ],
  },
  commercial_plaza: {
    id: 'commercial_plaza',
    name: 'Commercial & Fan Plaza',
    shortName: 'Fan Plaza',
    description: 'Club megastore, global broadcast studio & museum. Multiplies sponsorship & club revenue across all sports.',
    servedSports: 'all',
    initialLevel: 1,
    maxLevel: 15,
    baseCost: 230_000,
    costMultiplier: 1.65,
    starterDurationSec: 330,
    mapPosition: { xPct: 14, yPct: 68 },
    subUpgrades: [
      { id: 'club_megastore', name: 'Official Club Megastore', description: 'Jerseys & merchandise sold across all divisions.', effectShort: '+8% matchday commercial revenue / lv', maxLevel: 8, baseCost: 105_000, requiredParentLevel: 1 },
      { id: 'tv_studio', name: 'Club Broadcast & TV Studio', description: 'Streams every sport worldwide to build Prestige.', effectShort: '+2 extra Club Prestige per match / lv', maxLevel: 8, baseCost: 130_000, requiredParentLevel: 1 },
      { id: 'club_museum', name: 'Trophy Museum & Hall of Fame', description: 'Showcases club honours to attract global sponsors.', effectShort: '+10% Sponsor payout value / lv', maxLevel: 8, baseCost: 150_000, requiredParentLevel: 2 },
    ],
  },
  analytics_hub: {
    id: 'analytics_hub',
    name: 'Tactical Analytics Hub',
    shortName: 'Analytics Hub',
    description: 'Pro video scouting & opposition data center. Deepens pre-match scout reports & tactical mastery.',
    servedSports: 'all',
    initialLevel: 1,
    maxLevel: 15,
    baseCost: 240_000,
    costMultiplier: 1.65,
    starterDurationSec: 330,
    mapPosition: { xPct: 46, yPct: 43 },
    subUpgrades: [
      { id: 'opp_scouting', name: 'Opposition Video Scouting', description: 'Uncovers opponent weak spots & exact counter-tactics.', effectShort: '+1.5% Tactical Matchup Edge / lv', maxLevel: 8, baseCost: 100_000, requiredParentLevel: 1 },
      { id: 'set_piece_lab', name: 'Set-Piece & Playbook Lab', description: 'Rehearsed corners, inbound plays & power plays.', effectShort: '+1.5% Attacking Conversion / lv', maxLevel: 8, baseCost: 115_000, requiredParentLevel: 1 },
      { id: 'data_models', name: 'Recruit Data Science AI', description: 'Identifies undervalued wonderkids on auctions.', effectShort: '+2% Squad Cohesion & Scout IQ / lv', maxLevel: 8, baseCost: 135_000, requiredParentLevel: 2 },
    ],
  },
};

export const FACILITY_ORDER: FacilityId[] = [
  'stadium',
  'arena',
  'youth_academy',
  'medical_lab',
  'commercial_plaza',
  'analytics_hub',
  'aquatic_center',
  'tennis_center',
];

export function createInitialFacilities(): Record<FacilityId, FacilityState> {
  const result = {} as Record<FacilityId, FacilityState>;
  for (const id of FACILITY_ORDER) {
    result[id] = {
      id,
      level: FACILITY_SPECS[id].initialLevel,
      upgradeEndsAt: null,
      subLevels: {},
    };
  }
  return result;
}

export function getSubUpgradeLevel(
  state: FranchiseState,
  facilityId: FacilityId,
  subId: string
): number {
  return state.facilities[facilityId]?.subLevels?.[subId] ?? 0;
}

export function getSubUpgradeCost(spec: FacilitySubUpgradeSpec, currentLevel: number): number {
  return Math.round((spec.baseCost * Math.pow(1.55, currentLevel)) / 5000) * 5000;
}

export function upgradeFacilitySubWing(
  state: FranchiseState,
  facilityId: FacilityId,
  subId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState; newLevel?: number } {
  const facSpec = FACILITY_SPECS[facilityId];
  const fac = state.facilities[facilityId];
  if (!facSpec || !fac) return { ok: false, reason: 'Facility not found.', state };
  const subSpec = facSpec.subUpgrades.find((s) => s.id === subId);
  if (!subSpec) return { ok: false, reason: 'Department upgrade not found.', state };

  if (fac.level < subSpec.requiredParentLevel) {
    return {
      ok: false,
      reason: `Requires ${facSpec.shortName} Lv.${subSpec.requiredParentLevel} first.`,
      state,
    };
  }
  const currentLvl = fac.subLevels?.[subId] ?? 0;
  if (currentLvl >= subSpec.maxLevel) {
    return { ok: false, reason: `${subSpec.name} is already at Max Lv.${subSpec.maxLevel}.`, state };
  }
  const cost = getSubUpgradeCost(subSpec, currentLvl);
  if (state.treasury < cost) {
    return { ok: false, reason: `Need €${cost.toLocaleString()} treasury.`, state };
  }

  const nextLvl = currentLvl + 1;
  return {
    ok: true,
    newLevel: nextLvl,
    state: {
      ...state,
      treasury: state.treasury - cost,
      prestige: state.prestige + 8,
      facilities: {
        ...state.facilities,
        [facilityId]: {
          ...fac,
          subLevels: {
            ...(fac.subLevels ?? {}),
            [subId]: nextLvl,
          },
        },
      },
      updatedAt: now,
    },
  };
}

/**
 * 8–12 Month F2P Facility Economy Curve:
 * - Lv.0 -> Lv.6 uses each facility's core multiplier (fast early/mid progression)
 * - Lv.7 -> Lv.15 smoothly tapers to 1.16x per level so full 100% Lv.15 Campus + Sub-Wings + Staff
 *   lands cleanly at ~€700M (~8–12 real months F2P) instead of an unreachable multi-billion cliff.
 */
export function getFacilityUpgradeCost(
  facilityId: FacilityId,
  currentLevel: number,
  costMultiplier = 1.0
): number {
  const spec = FACILITY_SPECS[facilityId];
  const lvl = Math.max(0, currentLevel);
  const raw =
    lvl <= 6
      ? spec.baseCost * Math.pow(spec.costMultiplier, lvl)
      : spec.baseCost * Math.pow(spec.costMultiplier, 6) * Math.pow(1.16, lvl - 6);
  return Math.round((raw * costMultiplier) / 5000) * 5000;
}

/**
 * 8–12 Month F2P Retention Build Curve (Lv.1 -> Lv.15):
 * Lv 1->2: 5–7m | Lv 2->3: 30m | Lv 3->4: 2h | Lv 4->5: 6h | Lv 5->6: 12h
 * Lv 6->7: 18h | Lv 7->9: 24h | Lv 9->11: 36h | Lv 11->13: 48h | Lv 13->15: 72h
 * (Drops to 15s when Dev Fast Test Mode is enabled in Settings.)
 */
export function getFacilityUpgradeDurationMs(
  facilityId: FacilityId,
  currentLevel: number,
  devFastMode = false,
  timerMultiplier = 1.0
): number {
  if (devFastMode) return 15_000;
  const spec = FACILITY_SPECS[facilityId];
  if (currentLevel <= 1) return Math.round(spec.starterDurationSec * 1000 * timerMultiplier);
  const tierSeconds = [
    spec.starterDurationSec,
    1800,
    7200,
    21600,
    43200,
    64800,
    86400,
    86400,
    129600,
    129600,
    172800,
    172800,
    259200,
    259200,
  ];
  return Math.round(tierSeconds[Math.min(tierSeconds.length - 1, currentLevel - 1)] * 1000 * timerMultiplier);
}

export function getFacilityRemainingMs(facility: FacilityState | undefined, now: number): number {
  if (!facility || !facility.upgradeEndsAt) return 0;
  return Math.max(0, facility.upgradeEndsAt - now);
}

export function getInstantFinishTokenCost(remainingMs: number): number {
  if (remainingMs <= 0) return 0;
  const minutes = Math.ceil(remainingMs / 60_000);
  return Math.max(5, Math.min(180, Math.ceil(minutes / 4)));
}

export function getMaxSimultaneousBuilders(state: FranchiseState): number {
  return state.vip?.extraBuilderSlot ? 2 : 1;
}

export function getActiveUpgradeCount(state: FranchiseState, now: number): number {
  return FACILITY_ORDER.filter((id) => getFacilityRemainingMs(state.facilities[id], now) > 0).length;
}

export function getVenueBaseCapacity(facilityId: FacilityId, level: number): number {
  if (level <= 0) return 0;
  switch (facilityId) {
    case 'stadium':
      return 8_500 + level * 6_500;
    case 'arena':
      return 3_200 + level * 2_400;
    case 'aquatic_center':
      return 1_600 + level * 1_100;
    case 'tennis_center':
      return 2_400 + level * 1_800;
    default:
      return 0;
  }
}

export function getVenueTicketMultiplier(level: number): number {
  return level <= 0 ? 0.5 : 1 + (level - 1) * 0.38;
}

export function getFacilityEffectLabel(facilityId: FacilityId, level: number): string {
  switch (facilityId) {
    case 'stadium':
      return `${getVenueBaseCapacity('stadium', level).toLocaleString()} seats · ${(getVenueTicketMultiplier(level) * 100).toFixed(0)}% tickets`;
    case 'arena': {
      const unlocks =
        level >= 3
          ? 'All indoor + Ice Deck'
          : level >= 2
            ? 'Volleyball & Handball ready'
            : 'Basketball ready (Lv.2 unlocks VB/HB)';
      return `${getVenueBaseCapacity('arena', level).toLocaleString()} seats · ${unlocks}`;
    }
    case 'aquatic_center':
      return level === 0
        ? 'Not built (Lv.1 unlocks Water Polo)'
        : `${getVenueBaseCapacity('aquatic_center', level).toLocaleString()} seats · Water Polo unlocked`;
    case 'tennis_center':
      return level === 0
        ? 'Not built (Lv.1 unlocks Tennis Academy)'
        : `${getVenueBaseCapacity('tennis_center', level).toLocaleString()} seats · Tennis Academy unlocked`;
    case 'youth_academy':
      return `Prospect POT up to ${Math.min(95, 74 + level * 3)} · 3 Sub-Departments inside`;
    case 'medical_lab':
      return `+${4 + level * 2} morale recovery · 3 Sports-Science Wings inside`;
    case 'commercial_plaza':
      return `+${level * 8}% Commercial & Broadcast multiplier across all sports`;
    case 'analytics_hub':
      return `Opposition Scout Depth Lv.${level} · +${(level * 1.2).toFixed(1)}% Tactical Matchup IQ`;
  }
}

export interface UpgradeActionResult {
  ok: boolean;
  reason?: string;
  state: FranchiseState;
  cost?: number;
  durationMs?: number;
}

export function startFacilityUpgrade(
  state: FranchiseState,
  facilityId: FacilityId,
  now: number
): UpgradeActionResult {
  const resolved = resolveCompletedUpgrades(state, now).state;
  const facility = resolved.facilities[facilityId];
  const spec = FACILITY_SPECS[facilityId];

  if (!facility || !spec) {
    return { ok: false, reason: 'Unknown facility.', state: resolved };
  }
  if (facility.upgradeEndsAt !== null && facility.upgradeEndsAt > now) {
    return { ok: false, reason: `${spec.name} is already under construction.`, state: resolved };
  }
  if (facility.level >= spec.maxLevel) {
    return { ok: false, reason: `${spec.name} is already at maximum level.`, state: resolved };
  }

  const maxBuilders = getMaxSimultaneousBuilders(resolved);
  const activeBuilders = getActiveUpgradeCount(resolved, now);
  if (activeBuilders >= maxBuilders) {
    return {
      ok: false,
      reason:
        maxBuilders === 1
          ? 'Campus Builder busy! Wait, speed up via Ad/Tokens, or unlock Builder #2 with VIP Pass.'
          : 'All Campus Builders are currently busy.',
      state: resolved,
    };
  }

  const doctrineFx = getDoctrineEffects(resolved.doctrine);
  const cost = getFacilityUpgradeCost(facilityId, facility.level, doctrineFx.campusCostMul);
  if (resolved.treasury < cost) {
    return { ok: false, reason: `Insufficient treasury. Need €${cost.toLocaleString()}.`, state: resolved };
  }

  const durationMs = getFacilityUpgradeDurationMs(
    facilityId,
    facility.level,
    resolved.devFastMode,
    doctrineFx.campusTimerMul
  );
  return {
    ok: true,
    cost,
    durationMs,
    state: {
      ...resolved,
      treasury: resolved.treasury - cost,
      facilities: {
        ...resolved.facilities,
        [facilityId]: {
          ...facility,
          upgradeEndsAt: now + durationMs,
        },
      },
      updatedAt: now,
    },
  };
}

export function speedUpFacilityUpgrade(
  state: FranchiseState,
  facilityId: FacilityId,
  reduceMs: number,
  tokenCost: number,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState; completedNow?: boolean } {
  const facility = state.facilities[facilityId];
  if (!facility || !facility.upgradeEndsAt || facility.upgradeEndsAt <= now) {
    return { ok: false, reason: 'No active construction on this facility.', state };
  }
  if (tokenCost > 0 && state.tokens < tokenCost) {
    return { ok: false, reason: `Need ${tokenCost} Club Tokens.`, state };
  }

  const nextEndsAt = Math.max(now, facility.upgradeEndsAt - reduceMs);
  const updated: FranchiseState = {
    ...state,
    tokens: state.tokens - tokenCost,
    facilities: {
      ...state.facilities,
      [facilityId]: {
        ...facility,
        upgradeEndsAt: nextEndsAt,
      },
    },
    updatedAt: now,
  };

  const resolved = resolveCompletedUpgrades(updated, now);
  return {
    ok: true,
    state: resolved.state,
    completedNow: resolved.completed.includes(facilityId),
  };
}

export function resolveCompletedUpgrades(
  state: FranchiseState,
  now: number
): { state: FranchiseState; completed: FacilityId[] } {
  const completed: FacilityId[] = [];
  let changed = false;
  const nextFacilities = { ...state.facilities };

  for (const id of FACILITY_ORDER) {
    const facility = state.facilities[id];
    if (facility && facility.upgradeEndsAt !== null && facility.upgradeEndsAt <= now) {
      nextFacilities[id] = {
        ...facility,
        level: Math.min(FACILITY_SPECS[id].maxLevel, facility.level + 1),
        upgradeEndsAt: null,
      };
      completed.push(id);
      changed = true;
    }
  }

  if (!changed) return { state, completed };

  return {
    completed,
    state: {
      ...state,
      prestige: state.prestige + completed.length * 15,
      facilities: nextFacilities,
      updatedAt: now,
    },
  };
}
