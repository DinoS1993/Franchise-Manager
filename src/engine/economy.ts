import { getSportConfig } from '../data/sports';
import type {
  FranchiseState,
  MatchFinancials,
  SponsorBrandId,
  SponsorClause,
  SponsorOffer,
  SponsorState,
  SportId,
  YouthProspect,
} from '../types/game';
import { generateAthlete } from './athlete';
import { getDoctrineEffects } from './clubDepthPhase2';
import { getTotalStaffMatchWage } from './clubOps';
import {
  FACILITY_SPECS,
  getVenueBaseCapacity,
  getVenueTicketMultiplier,
  resolveCompletedUpgrades,
} from './facilities';
import { clamp, createId, createRng, type Rng } from './rng';

export interface SponsorTier {
  tierIndex: number;
  brandId: SponsorBrandId;
  name: string;
  minPrestige: number;
  payoutPerClaim: number;
  tagline: string;
}

export const SPONSOR_TIERS: SponsorTier[] = [
  {
    tierIndex: 0,
    brandId: 'metrosport',
    name: 'MetroSport Apparel',
    minPrestige: 0,
    payoutPerClaim: 95_000,
    tagline: 'Founding kit & campus signage partner',
  },
  {
    tierIndex: 1,
    brandId: 'adriatel',
    name: 'AdriaTel Fiber',
    minPrestige: 180,
    payoutPerClaim: 165_000,
    tagline: 'Regional broadcast & arena naming partner',
  },
  {
    tierIndex: 2,
    brandId: 'veloce',
    name: 'Veloce Mobility',
    minPrestige: 340,
    payoutPerClaim: 260_000,
    tagline: 'Multi-sport sleeve & travel sponsor',
  },
  {
    tierIndex: 3,
    brandId: 'euroairways',
    name: 'EuroAirways',
    minPrestige: 540,
    payoutPerClaim: 390_000,
    tagline: 'Continental jersey front partner',
  },
  {
    tierIndex: 4,
    brandId: 'helios',
    name: 'Helios FinTech',
    minPrestige: 780,
    payoutPerClaim: 560_000,
    tagline: 'Global multi-division principal sponsor',
  },
  {
    tierIndex: 5,
    brandId: 'omniglobal',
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
    brandId: tier.brandId,
    name: tier.name,
    tagline: tier.tagline,
    contractStyle: 'steady',
    basePerMatch: 12_000,
    payoutPerClaim: tier.payoutPerClaim,
    winBonus: 15_000,
    durationMatches: 10,
    matchesRemaining: 10,
    clauses: [
      { id: 'cl_init_win', kind: 'win_bonus', label: 'Win Bonus (+€15k / win)', amount: 15_000 },
      { id: 'cl_init_streak', kind: 'win_streak_3', label: '3-Win Streak Bonus (+€45k)', amount: 45_000 },
    ],
    nextClaimAt: now + 30_000, // First bonus available quickly so players feel the loop
    matchesSinceClaim: 0,
    matchesRequired: SPONSOR_MATCHES_REQUIRED,
  };
}

/**
 * Generates 3 competing multi-clause sponsor proposals tailored to club prestige & Commercial Director level.
 */
export function generateSponsorOffers(
  prestige: number,
  commercialLvl = 0,
  rng: Rng = createRng()
): SponsorOffer[] {
  const tier = getEligibleSponsorTier(prestige);
  const commMul = 1 + commercialLvl * 0.12;
  const round5k = (v: number) => Math.max(10_000, Math.round((v * commMul) / 5000) * 5000);

  const brandPool: { brandId: SponsorBrandId; name: string; tagline: string }[] = [
    { brandId: tier.brandId, name: tier.name, tagline: tier.tagline },
    {
      brandId: 'voltrix',
      name: 'Voltrix Energy',
      tagline: 'High-octane performance & win-streak incentives',
    },
    {
      brandId: 'kronos',
      name: 'Kronos Watchworks',
      tagline: 'Luxury championship prestige & silverware clauses',
    },
  ];

  // 1. Steady Safe Deal (guaranteed base + upfront cash, low risk)
  const steadyPayout = round5k(tier.payoutPerClaim * 1.04);
  const steadyClauses: SponsorClause[] = [
    {
      id: createId('cl', rng),
      kind: 'win_bonus',
      label: `Match Win Bonus (+€${Math.round(round5k(tier.payoutPerClaim * 0.16) / 1000)}k)`,
      amount: round5k(tier.payoutPerClaim * 0.16),
    },
    {
      id: createId('cl', rng),
      kind: 'clean_sheet',
      label: `Shutout / Lockdown Bonus (+€${Math.round(round5k(tier.payoutPerClaim * 0.18) / 1000)}k)`,
      amount: round5k(tier.payoutPerClaim * 0.18),
    },
  ];

  // 2. Performance Escalator Deal (Voltrix — big streak & clean sheet payouts)
  const perfPayout = round5k(tier.payoutPerClaim * 0.96);
  const perfWin = round5k(tier.payoutPerClaim * 0.3);
  const perfClauses: SponsorClause[] = [
    {
      id: createId('cl', rng),
      kind: 'win_bonus',
      label: `Victory Bonus (+€${Math.round(perfWin / 1000)}k / win)`,
      amount: perfWin,
    },
    {
      id: createId('cl', rng),
      kind: 'win_streak_3',
      label: `3-Match Win Streak (+€${Math.round(round5k(tier.payoutPerClaim * 0.55) / 1000)}k)`,
      amount: round5k(tier.payoutPerClaim * 0.55),
    },
    {
      id: createId('cl', rng),
      kind: 'clean_sheet',
      label: `Defensive Shutout (+€${Math.round(round5k(tier.payoutPerClaim * 0.25) / 1000)}k)`,
      amount: round5k(tier.payoutPerClaim * 0.25),
    },
  ];

  // 3. Contender High-Stakes Deal (Kronos — massive upfront & top-3/cup clauses, penalty for relegation)
  const contPayout = round5k(tier.payoutPerClaim * 1.12);
  const contWin = round5k(tier.payoutPerClaim * 0.42);
  const contClauses: SponsorClause[] = [
    {
      id: createId('cl', rng),
      kind: 'win_bonus',
      label: `Elite Win Bonus (+€${Math.round(contWin / 1000)}k / win)`,
      amount: contWin,
    },
    {
      id: createId('cl', rng),
      kind: 'top_3_finish',
      label: `Top-3 Season Finish (+€${Math.round(round5k(tier.payoutPerClaim * 1.6) / 1000)}k)`,
      amount: round5k(tier.payoutPerClaim * 1.6),
    },
    {
      id: createId('cl', rng),
      kind: 'cup_finalist',
      label: `Cup Finalist Bonus (+€${Math.round(round5k(tier.payoutPerClaim * 1.2) / 1000)}k)`,
      amount: round5k(tier.payoutPerClaim * 1.2),
    },
    {
      id: createId('cl', rng),
      kind: 'bottom_2_penalty',
      label: `Bottom-2 Penalty (-€${Math.round(round5k(tier.payoutPerClaim * 0.5) / 1000)}k)`,
      amount: -round5k(tier.payoutPerClaim * 0.5),
    },
  ];

  return [
    {
      id: createId('spo_std', rng),
      brandId: brandPool[0].brandId,
      name: brandPool[0].name,
      tagline: brandPool[0].tagline,
      tierIndex: tier.tierIndex,
      contractStyle: 'steady',
      signingBonus: round5k(tier.payoutPerClaim * 0.45),
      basePerMatch: round5k(tier.payoutPerClaim * 0.14),
      payoutPerClaim: steadyPayout,
      winBonus: steadyClauses[0].amount,
      durationMatches: 12,
      clauses: steadyClauses,
    },
    {
      id: createId('spo_prf', rng),
      brandId: brandPool[1].brandId,
      name: brandPool[1].name,
      tagline: brandPool[1].tagline,
      tierIndex: tier.tierIndex,
      contractStyle: 'performance',
      signingBonus: round5k(tier.payoutPerClaim * 0.35),
      basePerMatch: round5k(tier.payoutPerClaim * 0.1),
      payoutPerClaim: perfPayout,
      winBonus: perfWin,
      durationMatches: 10,
      clauses: perfClauses,
    },
    {
      id: createId('spo_cnt', rng),
      brandId: brandPool[2].brandId,
      name: brandPool[2].name,
      tagline: brandPool[2].tagline,
      tierIndex: tier.tierIndex,
      contractStyle: 'contender',
      signingBonus: round5k(tier.payoutPerClaim * 0.7),
      basePerMatch: round5k(tier.payoutPerClaim * 0.08),
      payoutPerClaim: contPayout,
      winBonus: contWin,
      durationMatches: 8,
      clauses: contClauses,
    },
  ];
}

export function signSponsorOffer(
  state: FranchiseState,
  offerId: string,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; signingBonus?: number; state: FranchiseState } {
  const offers = state.sponsorOffers ?? [];
  const offer = offers.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, reason: 'Sponsor proposal is no longer available.', state };
  }

  const nextSponsor: SponsorState = {
    tierIndex: offer.tierIndex,
    brandId: offer.brandId,
    name: offer.name,
    tagline: offer.tagline,
    contractStyle: offer.contractStyle,
    signingBonus: offer.signingBonus,
    basePerMatch: offer.basePerMatch,
    payoutPerClaim: offer.payoutPerClaim,
    winBonus: offer.winBonus,
    durationMatches: offer.durationMatches,
    matchesRemaining: offer.durationMatches,
    clauses: offer.clauses,
    nextClaimAt: now + SPONSOR_COOLDOWN_MS,
    matchesSinceClaim: 0,
    matchesRequired: SPONSOR_MATCHES_REQUIRED,
  };

  const commercialLvl = state.staff?.commercial_dir?.level ?? 0;
  return {
    ok: true,
    signingBonus: offer.signingBonus,
    state: {
      ...state,
      treasury: state.treasury + offer.signingBonus,
      club: state.club.kits
        ? {
            ...state.club,
            kits: {
              ...state.club.kits,
              sponsorText: offer.name.toUpperCase().slice(0, 18),
            },
          }
        : state.club,
      sponsor: nextSponsor,
      sponsorOffers: generateSponsorOffers(state.prestige, commercialLvl, rng),
      updatedAt: now,
    },
  };
}

/**
 * Evaluates active sponsor matchday clauses (base match fee, 3-win streak, clean sheet / lockdown).
 */
export function evaluateSponsorMatchClauses(
  sponsor: SponsorState,
  outcome: 'win' | 'draw' | 'loss',
  oppScore: number,
  sportId: SportId,
  newWinStreak: number
): { bonusCash: number; triggeredLabels: string[]; nextSponsor: SponsorState } {
  let bonusCash = sponsor.basePerMatch ?? 0;
  const triggeredLabels: string[] = [];
  const isCleanSheet =
    sportId === 'football' || sportId === 'womens_football' || sportId === 'ice_hockey'
      ? oppScore === 0
      : sportId === 'water_polo'
        ? oppScore <= 5
        : sportId === 'handball'
          ? oppScore <= 22
          : sportId === 'basketball'
            ? oppScore <= 74
            : outcome === 'win' && oppScore === 0;

  const nextClauses = (sponsor.clauses ?? []).map((cl) => {
    if (cl.kind === 'win_streak_3' && outcome === 'win' && newWinStreak > 0 && newWinStreak % 3 === 0) {
      bonusCash += cl.amount;
      triggeredLabels.push(`${sponsor.name}: 3-Win Streak +€${Math.round(cl.amount / 1000)}k`);
      return { ...cl, triggeredCount: (cl.triggeredCount ?? 0) + 1 };
    }
    if (cl.kind === 'clean_sheet' && outcome === 'win' && isCleanSheet) {
      bonusCash += cl.amount;
      triggeredLabels.push(`${sponsor.name}: Shutout Clause +€${Math.round(cl.amount / 1000)}k`);
      return { ...cl, triggeredCount: (cl.triggeredCount ?? 0) + 1 };
    }
    return cl;
  });

  const nextRemaining =
    sponsor.matchesRemaining !== undefined ? Math.max(0, sponsor.matchesRemaining - 1) : undefined;

  return {
    bonusCash,
    triggeredLabels,
    nextSponsor: {
      ...sponsor,
      clauses: nextClauses.length > 0 ? nextClauses : sponsor.clauses,
      matchesRemaining: nextRemaining,
    },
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
    brandId: sponsor.brandId ?? eligible.brandId,
    name: sponsor.matchesRemaining && sponsor.matchesRemaining > 0 ? sponsor.name : eligible.name,
    payoutPerClaim: Math.max(sponsor.payoutPerClaim, eligible.payoutPerClaim),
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

  const doctrineFx = getDoctrineEffects(state.doctrine);
  const amount = Math.round((syncedSponsor.payoutPerClaim * doctrineFx.sponsorBaseMul) / 500) * 500;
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
  const doctrineFx = getDoctrineEffects(state.doctrine);
  const commercialMod = (1 + commercialLvl * 0.12) * doctrineFx.hospitalityTicketMul;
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
  const sponsorBaseCash = state.sponsor.basePerMatch ?? 0;
  const ticketIncome =
    Math.round((rawRevenue * winGateBonus) / 500) * 500 + sponsorWinCash + sponsorBaseCash;

  const playerWages = (division?.roster ?? []).reduce(
    (sum, a) => sum + (a.onLoan ? 0 : a.wage),
    0
  );
  const staffWages = getTotalStaffMatchWage(state.staff);
  const wageCost = playerWages + staffWages;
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

/**
 * Annual End-of-Season Academy Class Intake for a completed sport division.
 * Scales OVR/POT to the club's Youth Academy level and yields 3 homegrown graduates
 * (or 4 when President's Doctrine "Master Complex" is unlocked). Free to promote!
 */
export function generateAnnualAcademyIntakeForSport(
  state: FranchiseState,
  sportId: SportId,
  now: number,
  rng: Rng = createRng()
): YouthProspect[] {
  const academyLvl = state.facilities.youth_academy?.level ?? 1;
  const coachingWing = state.facilities.youth_academy?.subLevels?.youth_coaching ?? 0;
  const recruitWing = state.facilities.youth_academy?.subLevels?.junior_recruitment ?? 0;
  const youthDirLvl = state.staff?.youth_dir?.level ?? 0;
  const doctrineFx = getDoctrineEffects(state.doctrine);
  const count = 3 + doctrineFx.extraAcademyProspects;
  const prospects: YouthProspect[] = [];

  for (let i = 0; i < count; i++) {
    const isStarGrad = i === 0;
    const targetOverall = clamp(
      52 + academyLvl * 2 + coachingWing * 2 + (isStarGrad ? 4 : rng.int(-1, 2)),
      50,
      82
    );
    const potentialBoost = clamp(
      20 + academyLvl * 2 + recruitWing * 3 + youthDirLvl * 2 + (isStarGrad ? 4 : rng.int(0, 5)),
      18,
      38
    );
    const athlete = generateAthlete({
      sportId,
      targetOverall,
      age: rng.int(17, 19),
      potentialBoost,
      rng,
    });
    prospects.push({
      id: createId('intake', rng),
      athlete,
      scoutedAt: now,
      signingFee: 0, // Homegrown annual intake graduates join free!
    });
  }
  return prospects;
}

export function promoteAnnualIntakeProspect(
  state: FranchiseState,
  prospect: YouthProspect,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const division = state.sports[prospect.athlete.sportId];
  if (!division) {
    return { ok: false, reason: 'Sport division is not active.', state };
  }
  const config = getSportConfig(prospect.athlete.sportId);
  if (division.roster.length >= config.maxSquadSize) {
    return {
      ok: false,
      reason: `${config.shortName} squad is full (${config.maxSquadSize}/${config.maxSquadSize}). Release or sell a player first.`,
      state,
    };
  }
  if (division.roster.some((a) => a.id === prospect.athlete.id)) {
    return { ok: false, reason: 'Graduate already promoted.', state };
  }

  return {
    ok: true,
    state: {
      ...state,
      sports: {
        ...state.sports,
        [prospect.athlete.sportId]: {
          ...division,
          roster: [...division.roster, prospect.athlete],
        },
      },
      updatedAt: now,
    },
  };
}
