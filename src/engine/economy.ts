import { getSportConfig } from '../data/sports';
import type {
  FranchiseState,
  MatchFinancials,
  SponsorState,
  SportId,
  YouthProspect,
} from '../types/game';
import { generateAthlete } from './athlete';
import {
  FACILITY_SPECS,
  getVenueBaseCapacity,
  getVenueTicketMultiplier,
  resolveCompletedUpgrades,
} from './facilities';
import { clamp, createId, createRng, type Rng } from './rng';

export interface SponsorTier {
  tierIndex: number;
  name: string;
  minPrestige: number;
  payoutPerClaim: number;
  tagline: string;
}

export const SPONSOR_TIERS: SponsorTier[] = [
  {
    tierIndex: 0,
    name: 'MetroSport Apparel',
    minPrestige: 0,
    payoutPerClaim: 95_000,
    tagline: 'Founding kit & campus signage partner',
  },
  {
    tierIndex: 1,
    name: 'AdriaTel Fiber',
    minPrestige: 180,
    payoutPerClaim: 165_000,
    tagline: 'Regional broadcast & arena naming partner',
  },
  {
    tierIndex: 2,
    name: 'Veloce Mobility',
    minPrestige: 340,
    payoutPerClaim: 260_000,
    tagline: 'Multi-sport sleeve & travel sponsor',
  },
  {
    tierIndex: 3,
    name: 'EuroAirways',
    minPrestige: 540,
    payoutPerClaim: 390_000,
    tagline: 'Continental jersey front partner',
  },
  {
    tierIndex: 4,
    name: 'Helios FinTech',
    minPrestige: 780,
    payoutPerClaim: 560_000,
    tagline: 'Global multi-division principal sponsor',
  },
  {
    tierIndex: 5,
    name: 'OmniGlobal Prime',
    minPrestige: 1100,
    payoutPerClaim: 820_000,
    tagline: 'World-class multi-sport dynasty alliance',
  },
];

export const SPONSOR_COOLDOWN_MS = 90_000; // 90s hybrid real-time timer
export const SPONSOR_MATCHES_REQUIRED = 2; // OR claimable every 2 matches
export const ACADEMY_SCOUT_COOLDOWN_MS = 120_000; // 2 min hybrid scout timer
export const ACADEMY_MATCHES_REQUIRED = 3; // OR every 3 matches

export function getEligibleSponsorTier(prestige: number): SponsorTier {
  let best = SPONSOR_TIERS[0];
  for (const tier of SPONSOR_TIERS) {
    if (prestige >= tier.minPrestige) {
      best = tier;
    }
  }
  return best;
}

export function createInitialSponsor(prestige: number, now: number): SponsorState {
  const tier = getEligibleSponsorTier(prestige);
  return {
    tierIndex: tier.tierIndex,
    name: tier.name,
    payoutPerClaim: tier.payoutPerClaim,
    nextClaimAt: now + 30_000, // First bonus available quickly so players feel the loop
    matchesSinceClaim: 0,
    matchesRequired: SPONSOR_MATCHES_REQUIRED,
  };
}

export function syncSponsorWithPrestige(sponsor: SponsorState, prestige: number): SponsorState {
  const eligible = getEligibleSponsorTier(prestige);
  if (eligible.tierIndex <= sponsor.tierIndex) {
    return sponsor;
  }
  return {
    ...sponsor,
    tierIndex: eligible.tierIndex,
    name: eligible.name,
    payoutPerClaim: eligible.payoutPerClaim,
  };
}

export function canClaimSponsor(sponsor: SponsorState, now: number): boolean {
  return now >= sponsor.nextClaimAt || sponsor.matchesSinceClaim >= sponsor.matchesRequired;
}

export function claimSponsorPayout(
  state: FranchiseState,
  now: number
): { ok: boolean; reason?: string; amount?: number; state: FranchiseState } {
  const syncedSponsor = syncSponsorWithPrestige(state.sponsor, state.prestige);
  if (!canClaimSponsor(syncedSponsor, now)) {
    return { ok: false, reason: 'Sponsor payout is not ready yet.', state };
  }

  const amount = syncedSponsor.payoutPerClaim;
  const nextState: FranchiseState = {
    ...state,
    treasury: state.treasury + amount,
    sponsor: {
      ...syncedSponsor,
      nextClaimAt: now + SPONSOR_COOLDOWN_MS,
      matchesSinceClaim: 0,
    },
    updatedAt: now,
  };

  return { ok: true, amount, state: nextState };
}

export function calculateMatchFinancials(
  state: FranchiseState,
  sportId: SportId,
  isHome: boolean,
  outcome: 'win' | 'draw' | 'loss',
  opponentRating: number
): MatchFinancials {
  const config = getSportConfig(sportId);
  const division = state.sports[sportId];
  const venue = state.facilities[config.venueFacilityId];
  const venueLevel = Math.max(1, venue?.level ?? 1);

  const baseCapacity = getVenueBaseCapacity(config.venueFacilityId, venueLevel);
  const priceTier = state.ticketPriceTier ?? 'standard';
  const fillMod = priceTier === 'low' ? 0.14 : priceTier === 'premium' ? -0.14 : 0;
  const priceMod = priceTier === 'low' ? 0.8 : priceTier === 'premium' ? 1.28 : 1.0;

  const prestigeFill = clamp(
    0.58 + state.prestige / 1400 + (opponentRating - 55) * 0.008 + fillMod,
    0.45,
    0.99
  );
  const attendance = Math.round(baseCapacity * prestigeFill);

  const ticketMultiplier = getVenueTicketMultiplier(venueLevel);
  const commercialLvl = state.staff?.commercial_dir?.level ?? 0;
  const commercialMod = 1 + commercialLvl * 0.12;
  const baseTicketPrice =
    (config.venueFacilityId === 'stadium'
      ? 16
      : config.venueFacilityId === 'arena'
        ? 22
        : 24) * priceMod;

  // Home earns full ticket gate; Away earns 35% TV/broadcast pool share
  const rawRevenue =
    attendance * baseTicketPrice * ticketMultiplier * commercialMod * (isHome ? 1 : 0.35);
  const winGateBonus = outcome === 'win' ? 1.12 : outcome === 'draw' ? 1.03 : 0.94;
  const sponsorWinCash = outcome === 'win' ? (state.sponsor.winBonus ?? 0) : 0;
  const ticketIncome =
    Math.round((rawRevenue * winGateBonus) / 500) * 500 + sponsorWinCash;

  const wageCost = (division?.roster ?? []).reduce(
    (sum, a) => sum + (a.onLoan ? 0 : a.wage),
    0
  );
  const netProfit = ticketIncome - wageCost;

  const prestigeDelta =
    outcome === 'win'
      ? 14 + Math.max(0, Math.round((opponentRating - 58) * 0.5))
      : outcome === 'draw'
        ? 5
        : 2; // Competing still builds modest brand awareness

  return {
    ticketIncome,
    wageCost,
    netProfit,
    prestigeDelta,
    attendance,
  };
}

export interface UnlockCheck {
  canUnlock: boolean;
  reasons: string[];
}

export function checkSportUnlock(state: FranchiseState, sportId: SportId, now: number): UnlockCheck {
  const resolved = resolveCompletedUpgrades(state, now).state;
  const config = getSportConfig(sportId);
  const reasons: string[] = [];

  if (resolved.unlockedSports.includes(sportId)) {
    return { canUnlock: false, reasons: ['Already unlocked'] };
  }

  const req = config.unlockRequirements;
  if (resolved.prestige < req.prestige) {
    reasons.push(`Need ${req.prestige} Club Prestige (have ${resolved.prestige})`);
  }
  if (resolved.treasury < req.cost) {
    reasons.push(`Need €${req.cost.toLocaleString()} treasury`);
  }
  if (req.facilityId && req.facilityLevel) {
    const currentLvl = resolved.facilities[req.facilityId]?.level ?? 0;
    if (currentLvl < req.facilityLevel) {
      reasons.push(
        `Requires ${FACILITY_SPECS[req.facilityId].name} Lv.${req.facilityLevel} (currently Lv.${currentLvl})`
      );
    }
  }

  return { canUnlock: reasons.length === 0, reasons };
}

export function canScoutAcademy(state: FranchiseState, now: number): boolean {
  return (
    now >= state.academy.nextScoutingAt ||
    state.academy.matchesSinceScout >= ACADEMY_MATCHES_REQUIRED
  );
}

export function generateYouthProspects(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng()
): YouthProspect[] {
  const academyLvl = state.facilities.youth_academy?.level ?? 1;
  const coachingWing = state.facilities.youth_academy?.subLevels?.youth_coaching ?? 0;
  const recruitWing = state.facilities.youth_academy?.subLevels?.junior_recruitment ?? 0;
  const dormsWing = state.facilities.youth_academy?.subLevels?.academy_dorms ?? 0;
  const count = Math.min(4, (state.unlockedSports.length >= 4 ? 3 : 2) + (dormsWing >= 2 ? 1 : 0));
  const prospects: YouthProspect[] = [];

  for (let i = 0; i < count; i++) {
    const sportId = rng.pick(state.unlockedSports);
    const targetOverall = clamp(50 + academyLvl * 2 + coachingWing * 2 + rng.int(-2, 3), 48, 79);
    const potentialBoost = clamp(18 + academyLvl * 2 + recruitWing * 3 + rng.int(0, 6), 16, 38);
    const athlete = generateAthlete({
      sportId,
      targetOverall,
      age: rng.int(17, 19),
      potentialBoost,
      rng,
    });
    prospects.push({
      id: createId('pros', rng),
      athlete,
      scoutedAt: now,
      signingFee: Math.round((athlete.marketValue * 0.25) / 1000) * 1000,
    });
  }
  return prospects;
}

export function scoutYouthAcademy(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState } {
  if (!canScoutAcademy(state, now)) {
    return { ok: false, reason: 'Youth scouts are still compiling their report.', state };
  }
  const prospects = generateYouthProspects(state, now, rng);
  return {
    ok: true,
    state: {
      ...state,
      academy: {
        prospects,
        nextScoutingAt: now + ACADEMY_SCOUT_COOLDOWN_MS,
        matchesSinceScout: 0,
      },
      updatedAt: now,
    },
  };
}

export function promoteYouthProspect(
  state: FranchiseState,
  prospectId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const prospect = state.academy.prospects.find((p) => p.id === prospectId);
  if (!prospect) {
    return { ok: false, reason: 'Prospect is no longer available.', state };
  }
  const division = state.sports[prospect.athlete.sportId];
  if (!division) {
    return { ok: false, reason: 'Sport division is not active.', state };
  }
  const config = getSportConfig(prospect.athlete.sportId);
  if (division.roster.length >= config.maxSquadSize) {
    return {
      ok: false,
      reason: `${config.shortName} squad is full (${config.maxSquadSize}/${config.maxSquadSize}).`,
      state,
    };
  }
  if (state.treasury < prospect.signingFee) {
    return {
      ok: false,
      reason: `Need €${prospect.signingFee.toLocaleString()} to sign academy contract.`,
      state,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      treasury: state.treasury - prospect.signingFee,
      sports: {
        ...state.sports,
        [prospect.athlete.sportId]: {
          ...division,
          roster: [...division.roster, prospect.athlete],
        },
      },
      academy: {
        ...state.academy,
        prospects: state.academy.prospects.filter((p) => p.id !== prospectId),
      },
      updatedAt: now,
    },
  };
}
