import type { FacilityId, FacilityState, FranchiseState, SportId } from '../types/game';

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
  starterDurationSec: number; // 5m retention baseline (or 15s in Dev Fast Mode)
  mapPosition: { xPct: number; yPct: number }; // Anchored on campus_aerial.jpg
}

export const FACILITY_SPECS: Record<FacilityId, FacilitySpec> = {
  stadium: {
    id: 'stadium',
    name: 'Main Stadium',
    shortName: 'Stadium',
    description: 'Home fortress for Men’s & Women’s Football. Scales matchday ticket income & attendance.',
    servedSports: ['football', 'womens_football'],
    initialLevel: 1,
    maxLevel: 10,
    baseCost: 220_000,
    costMultiplier: 1.65,
    starterDurationSec: 300, // 5 min starter retention timer
    mapPosition: { xPct: 24, yPct: 43 },
  },
  arena: {
    id: 'arena',
    name: 'Indoor Multi-Purpose Arena',
    shortName: 'Indoor Arena',
    description: 'Shared venue for Basketball, Volleyball (Lv.2), Handball (Lv.2), and Ice Hockey (Lv.3).',
    servedSports: ['basketball', 'volleyball', 'handball', 'ice_hockey'],
    initialLevel: 1,
    maxLevel: 10,
    baseCost: 240_000,
    costMultiplier: 1.68,
    starterDurationSec: 360, // 6 min
    mapPosition: { xPct: 50, yPct: 21 },
  },
  aquatic_center: {
    id: 'aquatic_center',
    name: 'Aquatic Center',
    shortName: 'Aquatics',
    description: 'Olympic pool complex. Build to Lv.1 to unlock Men’s Water Polo & aquatic ticket revenue.',
    servedSports: ['water_polo'],
    initialLevel: 0,
    maxLevel: 10,
    baseCost: 380_000,
    costMultiplier: 1.6,
    starterDurationSec: 420, // 7 min
    mapPosition: { xPct: 78, yPct: 33 },
  },
  tennis_center: {
    id: 'tennis_center',
    name: 'Tennis & Racquet Center',
    shortName: 'Tennis Club',
    description: 'Show-court clay & hard complex. Build to Lv.1 to unlock the Tennis Academy division.',
    servedSports: ['tennis'],
    initialLevel: 0,
    maxLevel: 10,
    baseCost: 420_000,
    costMultiplier: 1.6,
    starterDurationSec: 420, // 7 min
    mapPosition: { xPct: 77, yPct: 73 },
  },
  youth_academy: {
    id: 'youth_academy',
    name: 'Youth Academy',
    shortName: 'Academy',
    description: 'Scouts high-potential teenage regens across every unlocked sport and accelerates youth growth.',
    servedSports: 'all',
    initialLevel: 1,
    maxLevel: 10,
    baseCost: 260_000,
    costMultiplier: 1.65,
    starterDurationSec: 360, // 6 min
    mapPosition: { xPct: 34, yPct: 77 },
  },
  medical_lab: {
    id: 'medical_lab',
    name: 'Medical & Performance Lab',
    shortName: 'Medical Lab',
    description: 'Boosts post-match morale recovery and increases attribute gains from player training.',
    servedSports: 'all',
    initialLevel: 1,
    maxLevel: 10,
    baseCost: 250_000,
    costMultiplier: 1.65,
    starterDurationSec: 360, // 6 min
    mapPosition: { xPct: 59, yPct: 54 },
  },
};

export const FACILITY_ORDER: FacilityId[] = [
  'stadium',
  'arena',
  'youth_academy',
  'medical_lab',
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
    };
  }
  return result;
}

export function getFacilityUpgradeCost(facilityId: FacilityId, currentLevel: number): number {
  const spec = FACILITY_SPECS[facilityId];
  const raw = spec.baseCost * Math.pow(spec.costMultiplier, Math.max(0, currentLevel));
  return Math.round(raw / 5000) * 5000;
}

/**
 * Retention-paced escalating timers:
 * Lv 0->1 / 1->2: 5–7 min | Lv 2->3: ~30 min | Lv 3->4: ~2h | Lv 4->5: ~6h | Lv 5+: 12–24h.
 * When devFastMode is toggled on in Settings, drops to 15s for rapid testing.
 */
export function getFacilityUpgradeDurationMs(
  facilityId: FacilityId,
  currentLevel: number,
  devFastMode = false
): number {
  if (devFastMode) return 15_000;
  const spec = FACILITY_SPECS[facilityId];
  if (currentLevel <= 1) {
    return spec.starterDurationSec * 1000;
  }
  const tierSeconds = [spec.starterDurationSec, 1800, 7200, 21600, 43200, 64800, 86400];
  const idx = Math.min(tierSeconds.length - 1, currentLevel - 1);
  return tierSeconds[idx] * 1000;
}

export function getFacilityRemainingMs(facility: FacilityState, now: number): number {
  if (!facility.upgradeEndsAt) return 0;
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
      return `Prospect POT up to ${Math.min(95, 74 + level * 3)} · Scout Lv.${level}`;
    case 'medical_lab':
      return `+${4 + level * 2} post-match morale · +${level * 5}% double-stat training`;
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

  const cost = getFacilityUpgradeCost(facilityId, facility.level);
  if (resolved.treasury < cost) {
    return { ok: false, reason: `Insufficient treasury. Need €${cost.toLocaleString()}.`, state: resolved };
  }

  const durationMs = getFacilityUpgradeDurationMs(facilityId, facility.level, resolved.devFastMode);
  const nextState: FranchiseState = {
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
  };

  return { ok: true, state: nextState, cost, durationMs };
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

  if (!changed) {
    return { state, completed };
  }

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
