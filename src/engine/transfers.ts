import { getSportConfig } from '../data/sports';
import type { FranchiseState, SportId, TransferMarketState, TransferTarget } from '../types/game';
import { generateAthlete } from './athlete';
import { clamp, createId, createRng, type Rng } from './rng';

export const MARKET_REFRESH_MS = 5 * 60_000; // 5 minutes
export const MANUAL_REFRESH_COST = 25_000;

export function generateTransferPool(
  unlockedSports: SportId[],
  prestige: number,
  now: number,
  rng: Rng = createRng()
): TransferTarget[] {
  const targets: TransferTarget[] = [];
  const prestigeBonus = Math.min(18, Math.floor(prestige / 75));
  const perSport = unlockedSports.length <= 2 ? 4 : unlockedSports.length <= 4 ? 3 : 2;

  for (const sportId of unlockedSports) {
    for (let i = 0; i < perSport; i++) {
      const isFreeAgent = i === 0;
      const isMarquee = i === perSport - 1;
      const baseOvr = isFreeAgent
        ? 56 + prestigeBonus + rng.int(-3, 4)
        : isMarquee
          ? 64 + prestigeBonus + rng.int(0, 6)
          : 59 + prestigeBonus + rng.int(-2, 5);

      const athlete = generateAthlete({
        sportId,
        targetOverall: clamp(baseOvr, 50, 88),
        age: isMarquee ? rng.int(20, 27) : rng.int(18, 31),
        rng,
      });

      const price = isFreeAgent
        ? Math.round((athlete.marketValue * 0.22) / 5000) * 5000
        : Math.round((athlete.marketValue * rng.int(95, 115)) / 100 / 5000) * 5000;

      targets.push({
        id: createId('mkt', rng),
        athlete,
        price: Math.max(15_000, price),
        isFreeAgent,
        listedAt: now,
      });
    }
  }

  return targets;
}

export function createInitialTransferMarket(
  unlockedSports: SportId[],
  prestige: number,
  now: number,
  rng: Rng = createRng()
): TransferMarketState {
  return {
    targets: generateTransferPool(unlockedSports, prestige, now, rng),
    nextRefreshAt: now + MARKET_REFRESH_MS,
  };
}

export function refreshTransferMarketIfDue(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng()
): FranchiseState {
  if (now < state.transferMarket.nextRefreshAt) {
    return state;
  }
  return {
    ...state,
    transferMarket: {
      targets: generateTransferPool(state.unlockedSports, state.prestige, now, rng),
      nextRefreshAt: now + MARKET_REFRESH_MS,
    },
    updatedAt: now,
  };
}

export function forceRefreshTransferMarket(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState } {
  if (state.treasury < MANUAL_REFRESH_COST) {
    return {
      ok: false,
      reason: `Need €${MANUAL_REFRESH_COST.toLocaleString()} for an expedited scout refresh.`,
      state,
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      treasury: state.treasury - MANUAL_REFRESH_COST,
      transferMarket: {
        targets: generateTransferPool(state.unlockedSports, state.prestige, now, rng),
        nextRefreshAt: now + MARKET_REFRESH_MS,
      },
      updatedAt: now,
    },
  };
}

export interface TransferActionResult {
  ok: boolean;
  reason?: string;
  state: FranchiseState;
}

/**
 * Atomic transfer purchase with full sport, budget, and squad-cap validation.
 */
export function buyTransferTarget(
  state: FranchiseState,
  targetId: string,
  now: number
): TransferActionResult {
  const target = state.transferMarket.targets.find((t) => t.id === targetId);
  if (!target) {
    return { ok: false, reason: 'Transfer target is no longer listed.', state };
  }

  const sportId = target.athlete.sportId;
  if (!state.unlockedSports.includes(sportId) || !state.sports[sportId]) {
    return { ok: false, reason: 'You must unlock this sport division before signing its athletes.', state };
  }

  const division = state.sports[sportId]!;
  const config = getSportConfig(sportId);

  if (division.roster.length >= config.maxSquadSize) {
    return {
      ok: false,
      reason: `${config.shortName} squad cap reached (${config.maxSquadSize}/${config.maxSquadSize}). Sell or release a player first.`,
      state,
    };
  }

  if (state.treasury < target.price) {
    return {
      ok: false,
      reason: `Insufficient treasury. Need €${target.price.toLocaleString()}.`,
      state,
    };
  }

  const nextDivision = {
    ...division,
    roster: [...division.roster, target.athlete],
  };

  return {
    ok: true,
    state: {
      ...state,
      treasury: state.treasury - target.price,
      sports: {
        ...state.sports,
        [sportId]: nextDivision,
      },
      transferMarket: {
        ...state.transferMarket,
        targets: state.transferMarket.targets.filter((t) => t.id !== targetId),
      },
      updatedAt: now,
    },
  };
}

export function sellOrReleaseAthlete(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  mode: 'sell' | 'release',
  now: number
): { ok: boolean; reason?: string; proceeds?: number; state: FranchiseState } {
  const division = state.sports[sportId];
  if (!division) {
    return { ok: false, reason: 'Sport division not found.', state };
  }

  const config = getSportConfig(sportId);
  const athlete = division.roster.find((a) => a.id === athleteId);
  if (!athlete) {
    return { ok: false, reason: 'Athlete not found on this roster.', state };
  }

  if (division.roster.length <= config.starterCount) {
    return {
      ok: false,
      reason: `Cannot drop below ${config.starterCount} players needed to field a ${config.shortName} lineup.`,
      state,
    };
  }

  const remainingRoster = division.roster.filter((a) => a.id !== athleteId);
  let nextStarterIds = division.starterIds.filter((id) => id !== athleteId);

  if (nextStarterIds.length < config.starterCount) {
    const benchCandidates = remainingRoster
      .filter((a) => !nextStarterIds.includes(a.id))
      .sort((a, b) => {
        const samePosA = a.position === athlete.position ? 1 : 0;
        const samePosB = b.position === athlete.position ? 1 : 0;
        if (samePosA !== samePosB) return samePosB - samePosA;
        return b.overall - a.overall;
      });
    if (benchCandidates[0]) {
      nextStarterIds = [...nextStarterIds, benchCandidates[0].id];
    }
  }

  const proceeds = mode === 'sell' ? Math.round((athlete.marketValue * 0.7) / 1000) * 1000 : 0;

  return {
    ok: true,
    proceeds,
    state: {
      ...state,
      treasury: state.treasury + proceeds,
      sports: {
        ...state.sports,
        [sportId]: {
          ...division,
          roster: remainingRoster,
          starterIds: nextStarterIds,
        },
      },
      updatedAt: now,
    },
  };
}
