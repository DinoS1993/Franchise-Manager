import { getSportConfig } from '../data/sports';
import type {
  Athlete,
  DivisionTactics,
  FranchiseState,
  HallOfFameEntry,
  ScoutMission,
  SeasonPassState,
  SponsorContractStyle,
  SportId,
  StaffMemberState,
  StaffRoleId,
  SuppliesInventory,
  TrainingPrepState,
  TransferAuctionItem,
} from '../types/game';
import { generateAthlete } from './athlete';
import { clamp, createId, createRng, type Rng } from './rng';
import { pickDefaultAbilityForPosition } from './tactics';

export const MAX_STAFF_LEVEL = 8;

export interface StaffRoleSpec {
  role: StaffRoleId;
  title: string;
  effect: string;
  baseHireCost: number;
  defaultNames: string[];
}

export const STAFF_ROLE_SPECS: Record<StaffRoleId, StaffRoleSpec> = {
  tactician: {
    role: 'tactician',
    title: 'Head Tactician',
    effect: '+1.5% Tactical Match IQ & Formation Chemistry per level across all sports',
    baseHireCost: 180_000,
    defaultNames: [
      'Vacant',
      'M. Alonso',
      'Z. Obradovic-K',
      'E. Ten-V',
      'C. Ancelotti-R',
      'P. Guardiola-S',
      'J. Klopp-M',
      'G. Popovich-B',
      'A. Ferguson-G',
    ],
  },
  fitness_coach: {
    role: 'fitness_coach',
    title: 'Fitness Director',
    effect: '-20% training stamina drain & faster daily squad condition recovery',
    baseHireCost: 150_000,
    defaultNames: [
      'Vacant',
      'A. Pintus-M',
      'L. Kovac',
      'S. Berg',
      'R. Torres',
      'D. Verheijen',
      'M. Stojkovic',
      'T. Grover-P',
      'Dr. H. Muller-W',
    ],
  },
  chief_scout: {
    role: 'chief_scout',
    title: 'Chief Scout',
    effect: '+3 OVR/POT floor on Regional Scout Missions & Transfer Auctions',
    baseHireCost: 210_000,
    defaultNames: [
      'Vacant',
      'M. Monchi-R',
      'L. Campos-V',
      'S. Mislintat',
      'P. Mitchell',
      'J. Calafat',
      'R. Buford-S',
      'S. Presti-O',
      'M. Edwards-L',
    ],
  },
  commercial_dir: {
    role: 'commercial_dir',
    title: 'Commercial Director',
    effect: '+12% Sponsor payouts & Matchday Ticket Revenue per level',
    baseHireCost: 200_000,
    defaultNames: [
      'Vacant',
      'E. Rossi',
      'H. Lindholm',
      'C. Navarro',
      'M. Petrovic',
      'A. Soriano',
      'F. Perez-M',
      'U. Hoeness-B',
      'J. Laporta-C',
    ],
  },
  youth_dir: {
    role: 'youth_dir',
    title: 'Academy Director',
    effect: '+2 Potential on Youth Academy regens & +20% season XP',
    baseHireCost: 170_000,
    defaultNames: [
      'Vacant',
      'J. Cruyff-N',
      'N. Vujcic-S',
      'R. Rangnick-K',
      'M. Bielsa-L',
      'L. Masia-V',
      'D. Vujosevic-P',
      'A. Wenger-H',
      'C. Clairefontaine',
    ],
  },
};

export const STAFF_ROLES_ORDER: StaffRoleId[] = [
  'tactician',
  'fitness_coach',
  'chief_scout',
  'commercial_dir',
  'youth_dir',
];

export interface ScoutRegionSpec {
  id: string;
  name: string;
  specialty: string;
  preferredRegion: import('../types/game').AthleteRegion;
  cost: number;
  durationMs: number;
  ovrBonus: number;
  potBonus: number;
}

export const SCOUT_REGIONS: ScoutRegionSpec[] = [
  {
    id: 'balkans',
    name: 'Balkans & Adriatic',
    specialty: 'Elite Basketball, Water Polo, Volleyball & Tennis IQ',
    preferredRegion: 'balkans_east',
    cost: 120_000,
    durationMs: 180_000, // 3 min (15s in Dev Fast Mode)
    ovrBonus: 4,
    potBonus: 16,
  },
  {
    id: 'iberia',
    name: 'Iberia & Western Europe',
    specialty: 'Technical Football, Handball & Playmakers',
    preferredRegion: 'western_europe',
    cost: 140_000,
    durationMs: 180_000,
    ovrBonus: 5,
    potBonus: 14,
  },
  {
    id: 'africa',
    name: 'West & North Africa',
    specialty: 'Explosive Athletes, Pace, Physical Dominance & Striker Wonderkids',
    preferredRegion: 'africa',
    cost: 135_000,
    durationMs: 195_000,
    ovrBonus: 4,
    potBonus: 20,
  },
  {
    id: 'asia',
    name: 'East & South Asia',
    specialty: 'High-IQ Midfielders, Agility, Volleyball & Tennis Technicians',
    preferredRegion: 'asia',
    cost: 135_000,
    durationMs: 195_000,
    ovrBonus: 4,
    potBonus: 18,
  },
  {
    id: 'south_america',
    name: 'South America',
    specialty: 'Explosive Wonderkids & Attacking Flair',
    preferredRegion: 'south_america',
    cost: 160_000,
    durationMs: 240_000,
    ovrBonus: 3,
    potBonus: 22,
  },
  {
    id: 'north_america',
    name: 'USA, Canada & Oceania',
    specialty: 'Elite Basketball, Ice Hockey, Athletics & Clutch Shooters',
    preferredRegion: 'north_america',
    cost: 150_000,
    durationMs: 210_000,
    ovrBonus: 5,
    potBonus: 15,
  },
];

export interface DynastyTierInfo {
  tier: number;
  title: string;
  minScore: number;
  nextScore: number | null;
  colorClass: string;
  goalHint: string;
}

export const DYNASTY_TIERS: DynastyTierInfo[] = [
  { tier: 1, title: 'Local Athletic Club', minScore: 0, nextScore: 300, colorClass: 'text-slate-300', goalHint: 'Win early matches & upgrade your starting Campus' },
  { tier: 2, title: 'City Contender', minScore: 300, nextScore: 750, colorClass: 'text-emerald-300', goalHint: 'Unlock your 3rd sport division & climb PvP ELO' },
  { tier: 3, title: 'National Giant', minScore: 750, nextScore: 1500, colorClass: 'text-sky-300', goalHint: 'Win your first 22-Round League Trophy & expand Campus Wings' },
  { tier: 4, title: 'Continental Powerhouse', minScore: 1500, nextScore: 2800, colorClass: 'text-cyan-300', goalHint: 'Unlock 5+ divisions & claim a Multi-Sport Double' },
  { tier: 5, title: 'European Superclub', minScore: 2800, nextScore: 4600, colorClass: 'text-blue-300', goalHint: 'Reach Tier 3+ Leagues & push Campus past Lv.10' },
  { tier: 6, title: 'Global Multi-Sport Empire', minScore: 4600, nextScore: 7200, colorClass: 'text-indigo-300', goalHint: 'Unlock all 8 sports & build Lv.6+ Staff Directors' },
  { tier: 7, title: 'World Dynasty', minScore: 7200, nextScore: 10500, colorClass: 'text-amber-300', goalHint: 'Induct your first Hall of Fame Legends & climb Legends ELO' },
  { tier: 8, title: 'Grand Slam Sovereign', minScore: 10500, nextScore: 15000, colorClass: 'text-orange-300', goalHint: 'Raise Club Legacy Monuments & bank Legends League Trophies' },
  { tier: 9, title: 'Mythic Sporting Citadel', minScore: 15000, nextScore: 20000, colorClass: 'text-rose-300', goalHint: 'Chase the 8-Sport Grand Slam & max Lv.15 Campus' },
  { tier: 10, title: 'Eternal Multi-Sport Pantheon', minScore: 20000, nextScore: null, colorClass: 'text-amber-200', goalHint: 'Eternal Endgame Pinnacle — Defend #1 & Grow Your Immortal Legacy!' },
];

export function computeDynastyScore(state: FranchiseState): number {
  const trophyPts = (state.trophies?.length ?? 0) * 350;
  const sportPts = state.unlockedSports.length * 130;
  const pvpPts = Math.max(0, (state.pvp?.elo ?? 1000) - 900);
  const hofPts = (state.hallOfFame?.length ?? 0) * 450;
  const monumentPts = (state.legacyMonumentLevel ?? 0) * 300;
  const legendTrophyPts = (state.legendTrophies ?? 0) * 2;
  return Math.round(state.prestige * 1.4 + trophyPts + sportPts + pvpPts + hofPts + monumentPts + legendTrophyPts);
}

export function getDynastyRank(state: FranchiseState): {
  score: number;
  current: DynastyTierInfo;
  progressPct: number;
} {
  const score = computeDynastyScore(state);
  let current = DYNASTY_TIERS[0];
  for (const t of DYNASTY_TIERS) {
    if (score >= t.minScore) current = t;
  }
  const progressPct =
    current.nextScore === null
      ? 100
      : clamp(
          Math.round(((score - current.minScore) / (current.nextScore - current.minScore)) * 100),
          0,
          100
        );
  return { score, current, progressPct };
}

export interface SeasonPassTierReward {
  tier: number;
  xpRequired: number;
  freeLabel: string;
  freeCash?: number;
  freeTokens?: number;
  freeRestPacks?: number;
  premiumLabel: string;
  premiumCash?: number;
  premiumTokens?: number;
  premiumPacks?: number;
  premiumStarOvr?: number;
}

export const SEASON_PASS_TIERS: SeasonPassTierReward[] = [
  { tier: 1, xpRequired: 100, freeLabel: '€100k Cash', freeCash: 100_000, premiumLabel: '+40 Tokens & 4 Green Packs', premiumTokens: 40, premiumPacks: 4 },
  { tier: 2, xpRequired: 250, freeLabel: '3 Green Rest Packs', freeRestPacks: 3, premiumLabel: '+€300k Cash', premiumCash: 300_000 },
  { tier: 3, xpRequired: 450, freeLabel: '+15 Club Tokens', freeTokens: 15, premiumLabel: '+60 Tokens & 4 Packs', premiumTokens: 60, premiumPacks: 4 },
  { tier: 4, xpRequired: 700, freeLabel: '€200k Cash', freeCash: 200_000, premiumLabel: '76+ OVR Star Signing', premiumStarOvr: 77 },
  { tier: 5, xpRequired: 1000, freeLabel: '+25 Club Tokens', freeTokens: 25, premiumLabel: '+€500k & +80 Tokens', premiumCash: 500_000, premiumTokens: 80 },
  { tier: 6, xpRequired: 1400, freeLabel: '5 Green Rest Packs', freeRestPacks: 5, premiumLabel: '82+ OVR Elite Superstar', premiumStarOvr: 83 },
];

export function createInitialSupplies(): SuppliesInventory {
  return { restPacks: 6, moralePacks: 4, medicalKits: 2 };
}

export function createInitialStaff(): Record<StaffRoleId, StaffMemberState> {
  const staff = {} as Record<StaffRoleId, StaffMemberState>;
  for (const role of STAFF_ROLES_ORDER) {
    staff[role] = { role, level: 0, name: 'Vacant' };
  }
  return staff;
}

export function createInitialPrep(): TrainingPrepState {
  return {
    attackBonus: 2,
    defenseBonus: 2,
    controlBonus: 2,
    conditionBonus: 2,
    drillsRunToday: 0,
    lastDrillAt: 0,
  };
}

export function createInitialSeasonPass(): SeasonPassState {
  return {
    seasonNumber: 1,
    xp: 60,
    premiumUnlocked: false,
    claimedFreeTiers: [],
    claimedPremiumTiers: [],
  };
}

export function addSeasonPassXp(state: FranchiseState, xpGain: number): FranchiseState {
  const pass = state.seasonPass ?? createInitialSeasonPass();
  const youthDirLvl = state.staff?.youth_dir?.level ?? 0;
  const boosted = Math.round(xpGain * (1 + youthDirLvl * 0.2));
  return {
    ...state,
    seasonPass: {
      ...pass,
      xp: pass.xp + boosted,
    },
  };
}

export function claimSeasonPassReward(
  state: FranchiseState,
  tier: number,
  track: 'free' | 'premium',
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const pass = state.seasonPass ?? createInitialSeasonPass();
  const spec = SEASON_PASS_TIERS.find((t) => t.tier === tier);
  if (!spec) return { ok: false, reason: 'Invalid pass tier.', state };
  if (pass.xp < spec.xpRequired) {
    return { ok: false, reason: `Need ${spec.xpRequired} Season XP.`, state };
  }
  if (track === 'premium' && !pass.premiumUnlocked) {
    return { ok: false, reason: 'Unlock the President’s Road Premium Pass first.', state };
  }
  const claimedList = track === 'free' ? pass.claimedFreeTiers : pass.claimedPremiumTiers;
  if (claimedList.includes(tier)) {
    return { ok: false, reason: 'Already claimed.', state };
  }

  const supplies = { ...(state.supplies ?? createInitialSupplies()) };
  let treasury = state.treasury;
  let tokens = state.tokens;
  const sports = { ...state.sports };
  let summary = '';

  if (track === 'free') {
    if (spec.freeCash) treasury += spec.freeCash;
    if (spec.freeTokens) tokens += spec.freeTokens;
    if (spec.freeRestPacks) supplies.restPacks += spec.freeRestPacks;
    summary = `Claimed Free Tier ${tier}: ${spec.freeLabel}`;
  } else {
    if (spec.premiumCash) treasury += spec.premiumCash;
    if (spec.premiumTokens) tokens += spec.premiumTokens;
    if (spec.premiumPacks) {
      supplies.restPacks += spec.premiumPacks;
      supplies.moralePacks += Math.ceil(spec.premiumPacks / 2);
    }
    if (spec.premiumStarOvr) {
      const sportId = state.activeSportId;
      const div = sports[sportId];
      if (div) {
        const star = generateAthlete({
          sportId,
          targetOverall: spec.premiumStarOvr,
          age: rng.int(21, 26),
          potentialBoost: 8,
          rng,
        });
        star.specialAbility = pickDefaultAbilityForPosition(star.position);
        star.condition = 98;
        sports[sportId] = { ...div, roster: [...div.roster, star] };
        summary = `Star Signing Joined ${getSportConfig(sportId).shortName}: ${star.name} (${star.overall} OVR)!`;
      }
    }
    if (!summary) summary = `Claimed Premium Tier ${tier}: ${spec.premiumLabel}`;
  }

  return {
    ok: true,
    summary,
    state: {
      ...state,
      treasury,
      tokens,
      supplies,
      sports,
      seasonPass: {
        ...pass,
        claimedFreeTiers: track === 'free' ? [...pass.claimedFreeTiers, tier] : pass.claimedFreeTiers,
        claimedPremiumTiers:
          track === 'premium' ? [...pass.claimedPremiumTiers, tier] : pass.claimedPremiumTiers,
      },
      updatedAt: now,
    },
  };
}

export type TrainingDrillType = 'attacking' | 'defensive' | 'tactical' | 'conditioning';

/**
 * Top Eleven-style Daily Team Training Prep:
 * Charges the 4 pre-match bonuses (0% -> 10%) while consuming squad Condition,
 * creating genuine daily preparation strategy between matches.
 */
export function runTeamTrainingDrill(
  state: FranchiseState,
  sportId: SportId,
  drill: TrainingDrillType,
  now: number
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const div = state.sports[sportId];
  if (!div) return { ok: false, reason: 'Division not active.', state };

  const prep = div.prep ?? createInitialPrep();
  const fitnessLvl = state.staff?.fitness_coach?.level ?? 0;
  const drain = Math.max(3, 8 - fitnessLvl);
  const minCond = Math.min(...div.roster.map((a) => a.condition ?? 90));
  if (minCond < 32) {
    return {
      ok: false,
      reason: 'Squad is exhausted! Use Green Rest Packs or a Red Medical Kit before more drills.',
      state,
    };
  }

  const gain = state.vip.active ? 3 : 2;
  const nextPrep: TrainingPrepState = {
    ...prep,
    attackBonus: drill === 'attacking' ? Math.min(10, prep.attackBonus + gain) : prep.attackBonus,
    defenseBonus: drill === 'defensive' ? Math.min(10, prep.defenseBonus + gain) : prep.defenseBonus,
    controlBonus: drill === 'tactical' ? Math.min(10, prep.controlBonus + gain) : prep.controlBonus,
    conditionBonus:
      drill === 'conditioning' ? Math.min(10, prep.conditionBonus + gain) : prep.conditionBonus,
    drillsRunToday: prep.drillsRunToday + 1,
    lastDrillAt: now,
  };

  const nextRoster = div.roster.map((a) => ({
    ...a,
    condition: clamp((a.condition ?? 92) - drain, 20, 100),
    sharpness: clamp((a.sharpness ?? 75) + 4, 40, 100),
  }));

  const updated = addSeasonPassXp(
    {
      ...state,
      sports: {
        ...state.sports,
        [sportId]: {
          ...div,
          prep: nextPrep,
          roster: nextRoster,
        },
      },
      updatedAt: now,
    },
    35
  );

  return {
    ok: true,
    summary: `Team drill complete! +${gain}% ${drill} matchday prep (-${drain}% squad condition, +35 Pass XP).`,
    state: updated,
  };
}

export function applySupplyToAthlete(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string | 'all',
  supply: 'restPacks' | 'moralePacks' | 'medicalKits',
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const div = state.sports[sportId];
  const supplies = { ...(state.supplies ?? createInitialSupplies()) };
  if (!div) return { ok: false, reason: 'Division not found.', state };
  if (supplies[supply] <= 0) {
    return {
      ok: false,
      reason: `Out of ${supply === 'restPacks' ? 'Green Rest Packs' : supply === 'moralePacks' ? 'Blue Morale Packs' : 'Red Medical Kits'}! Earn more via Rewarded Ads or Club Store.`,
      state,
    };
  }

  supplies[supply] -= 1;
  const nextRoster = div.roster.map((a) => {
    if (supply === 'medicalKits' || athleteId === 'all') {
      return {
        ...a,
        condition: clamp((a.condition ?? 85) + 14, 20, 100),
        morale: clamp(a.morale + 10, 30, 100),
      };
    }
    if (a.id !== athleteId) return a;
    if (supply === 'restPacks') {
      return { ...a, condition: clamp((a.condition ?? 80) + 18, 20, 100) };
    }
    return { ...a, morale: clamp(a.morale + 18, 30, 100) };
  });

  return {
    ok: true,
    state: {
      ...state,
      supplies,
      sports: {
        ...state.sports,
        [sportId]: { ...div, roster: nextRoster },
      },
      updatedAt: now,
    },
  };
}

export function unlockAthleteSpecialAbility(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const div = state.sports[sportId];
  if (!div) return { ok: false, reason: 'Division not found.', state };
  const athlete = div.roster.find((a) => a.id === athleteId);
  if (!athlete) return { ok: false, reason: 'Athlete not found.', state };
  if (athlete.specialAbility) {
    return { ok: false, reason: 'Athlete already mastered a Special Ability.', state };
  }
  const tokenCost = 20;
  if (state.tokens < tokenCost) {
    return { ok: false, reason: `Need ${tokenCost} Club Tokens to train a Special Ability.`, state };
  }
  const ability = pickDefaultAbilityForPosition(athlete.position);
  return {
    ok: true,
    state: {
      ...state,
      tokens: state.tokens - tokenCost,
      sports: {
        ...state.sports,
        [sportId]: {
          ...div,
          roster: div.roster.map((a) =>
            a.id === athleteId ? { ...a, specialAbility: ability } : a
          ),
        },
      },
      updatedAt: now,
    },
  };
}

export function updateDivisionDetailedTactics(
  state: FranchiseState,
  sportId: SportId,
  patch: Partial<DivisionTactics>,
  now: number
): FranchiseState {
  const div = state.sports[sportId];
  if (!div) return state;
  const current: DivisionTactics = div.detailedTactics ?? {
    formation: '4-3-3',
    mentality: div.tactic,
    passing: 'mixed',
    pressing: 'medium',
    focusZone: 'balanced',
  };
  const nextDetailed: DivisionTactics = { ...current, ...patch };
  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...div,
        tactic: nextDetailed.mentality,
        detailedTactics: nextDetailed,
        teams: div.teams.map((t) => (t.isUser ? { ...t, tactic: nextDetailed.mentality } : t)),
      },
    },
    updatedAt: now,
  };
}

export function upgradeStaffRole(
  state: FranchiseState,
  role: StaffRoleId,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const staff = { ...(state.staff ?? createInitialStaff()) };
  const current = staff[role] ?? { role, level: 0, name: 'Vacant' };
  const spec = STAFF_ROLE_SPECS[role];
  if (current.level >= MAX_STAFF_LEVEL) {
    return { ok: false, reason: `${spec.title} is already Mythic World-Class (Lv.${MAX_STAFF_LEVEL}).`, state };
  }
  const cost = Math.round((spec.baseHireCost * Math.pow(1.62, current.level)) / 5000) * 5000;
  if (state.treasury < cost) {
    return { ok: false, reason: `Need €${cost.toLocaleString()} to hire/promote ${spec.title}.`, state };
  }
  const nextLvl = current.level + 1;
  staff[role] = {
    role,
    level: nextLvl,
    name: spec.defaultNames[nextLvl] ?? `Director Lv.${nextLvl}`,
  };
  return {
    ok: true,
    state: addSeasonPassXp(
      {
        ...state,
        treasury: state.treasury - cost,
        prestige: state.prestige + 12,
        staff,
        updatedAt: now,
      },
      45
    ),
  };
}

export function setClubTicketPrice(
  state: FranchiseState,
  tier: 'low' | 'standard' | 'premium',
  now: number
): FranchiseState {
  return { ...state, ticketPriceTier: tier, updatedAt: now };
}

export function setSponsorContractStyle(
  state: FranchiseState,
  style: SponsorContractStyle,
  now: number
): FranchiseState {
  const basePayout = state.sponsor.payoutPerClaim;
  const winBonus = style === 'contender' ? 85_000 : style === 'performance' ? 45_000 : 15_000;
  return {
    ...state,
    sponsor: {
      ...state.sponsor,
      contractStyle: style,
      payoutPerClaim: basePayout,
      winBonus,
    },
    updatedAt: now,
  };
}

const RIVAL_BIDDERS = ['Atletico Sol', 'SD Crveni Grad', 'Catalonia MultiSport', 'Isar SC', 'Piraeus AC'];

export function generateLiveAuctions(
  unlockedSports: SportId[],
  prestige: number,
  scoutLevel: number,
  now: number,
  rng: Rng = createRng()
): TransferAuctionItem[] {
  const bonus = Math.min(20, Math.floor(prestige / 65) + scoutLevel * 2);
  const items: TransferAuctionItem[] = [];
  for (let i = 0; i < 4; i++) {
    const sportId = unlockedSports[i % unlockedSports.length];
    const athlete = generateAthlete({
      sportId,
      targetOverall: clamp(64 + bonus + rng.int(1, 7), 60, 91),
      age: rng.int(19, 27),
      potentialBoost: rng.int(8, 18),
      rng,
    });
    if (rng.chance(0.55)) {
      athlete.specialAbility = pickDefaultAbilityForPosition(athlete.position);
    }
    const startBid = Math.round((athlete.marketValue * 0.72) / 5000) * 5000;
    const buyoutPrice = Math.round((athlete.marketValue * 1.35) / 5000) * 5000;
    items.push({
      id: createId('auc', rng),
      athlete,
      currentBid: Math.max(40_000, startBid),
      buyoutPrice: Math.max(100_000, buyoutPrice),
      highestBidder: i % 2 === 0 ? rng.pick(RIVAL_BIDDERS) : 'none',
      endsAt: now + (120 + i * 60) * 1000, // 2m–5m live timed auctions
      bidCount: i % 2 === 0 ? 1 : 0,
    });
  }
  return items;
}

export function placeAuctionBid(
  state: FranchiseState,
  auctionId: string,
  buyout: boolean,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const auctions = state.transferMarket.auctions ?? [];
  const item = auctions.find((a) => a.id === auctionId);
  if (!item) return { ok: false, reason: 'Auction no longer active.', state };
  const div = state.sports[item.athlete.sportId];
  if (!div) return { ok: false, reason: 'Unlock this division first.', state };
  const cfg = getSportConfig(item.athlete.sportId);
  if (div.roster.length >= cfg.maxSquadSize) {
    return { ok: false, reason: `${cfg.shortName} squad cap full.`, state };
  }

  if (buyout) {
    if (state.treasury < item.buyoutPrice) {
      return { ok: false, reason: `Need €${item.buyoutPrice.toLocaleString()} for Instant Buyout.`, state };
    }
    const nextState = addSeasonPassXp(
      {
        ...state,
        treasury: state.treasury - item.buyoutPrice,
        sports: {
          ...state.sports,
          [item.athlete.sportId]: { ...div, roster: [...div.roster, item.athlete] },
        },
        transferMarket: {
          ...state.transferMarket,
          auctions: auctions.filter((a) => a.id !== auctionId),
        },
        updatedAt: now,
      },
      50
    );
    return { ok: true, summary: `Buyout complete! ${item.athlete.name} (${item.athlete.overall} OVR) signed!`, state: nextState };
  }

  const nextBid = item.currentBid + 25_000;
  if (state.treasury < nextBid) {
    return { ok: false, reason: `Need €${nextBid.toLocaleString()} to outbid.`, state };
  }
  const tokenFee = state.vip.active ? 0 : 1;
  if (state.tokens < tokenFee) {
    return { ok: false, reason: 'Need 1 Club Token to place a live auction bid (Free for VIP).', state };
  }

  // Competitive auction tension: rival may counterbid slightly if >20s left
  const rivalCounters = item.endsAt - now > 20_000 && rng.chance(0.28);
  const updatedAuction: TransferAuctionItem = rivalCounters
    ? {
        ...item,
        currentBid: nextBid + 20_000,
        highestBidder: rng.pick(RIVAL_BIDDERS),
        bidCount: item.bidCount + 2,
      }
    : {
        ...item,
        currentBid: nextBid,
        highestBidder: 'user',
        endsAt: Math.max(item.endsAt, now + 15_000),
        bidCount: item.bidCount + 1,
      };

  return {
    ok: true,
    summary: rivalCounters
      ? `Bidding war! ${updatedAuction.highestBidder} countered to €${updatedAuction.currentBid.toLocaleString()}!`
      : `You lead the auction for ${item.athlete.name} at €${nextBid.toLocaleString()}!`,
    state: {
      ...state,
      tokens: state.tokens - tokenFee,
      transferMarket: {
        ...state.transferMarket,
        auctions: auctions.map((a) => (a.id === auctionId ? updatedAuction : a)),
      },
      updatedAt: now,
    },
  };
}

export function resolveExpiredAuctions(
  state: FranchiseState,
  now: number
): { state: FranchiseState; wonNames: string[] } {
  const auctions = state.transferMarket.auctions ?? [];
  const expired = auctions.filter((a) => a.endsAt <= now);
  if (expired.length === 0) return { state, wonNames: [] };

  let treasury = state.treasury;
  const sports = { ...state.sports };
  const wonNames: string[] = [];

  for (const item of expired) {
    if (item.highestBidder === 'user') {
      const div = sports[item.athlete.sportId];
      const cfg = getSportConfig(item.athlete.sportId);
      if (div && div.roster.length < cfg.maxSquadSize && treasury >= item.currentBid) {
        treasury -= item.currentBid;
        sports[item.athlete.sportId] = { ...div, roster: [...div.roster, item.athlete] };
        wonNames.push(`${item.athlete.name} (${item.athlete.overall} OVR)`);
      }
    }
  }

  const remaining = auctions.filter((a) => a.endsAt > now);
  const scoutLvl = state.staff?.chief_scout?.level ?? 0;
  const nextAuctions =
    remaining.length <= 1
      ? [...remaining, ...generateLiveAuctions(state.unlockedSports, state.prestige, scoutLvl, now)]
      : remaining;

  return {
    wonNames,
    state: {
      ...state,
      treasury,
      sports,
      transferMarket: {
        ...state.transferMarket,
        auctions: nextAuctions.slice(0, 5),
      },
      updatedAt: now,
    },
  };
}

export function launchRegionalScoutMission(
  state: FranchiseState,
  regionId: string,
  sportId: SportId,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState } {
  const region = SCOUT_REGIONS.find((r) => r.id === regionId);
  if (!region) return { ok: false, reason: 'Unknown scout region.', state };
  if (state.transferMarket.scoutMission && !state.transferMarket.scoutMission.completed) {
    return { ok: false, reason: 'A scouting assignment is already underway.', state };
  }
  if (state.treasury < region.cost) {
    return { ok: false, reason: `Need €${region.cost.toLocaleString()} to dispatch scouts.`, state };
  }
  const scoutLvl = state.staff?.chief_scout?.level ?? 0;
  const duration = state.devFastMode ? 12_000 : region.durationMs;
  const foundAthlete = generateAthlete({
    sportId,
    targetOverall: clamp(61 + region.ovrBonus + scoutLvl * 2 + rng.int(-1, 5), 58, 92),
    age: rng.int(17, 23),
    potentialBoost: region.potBonus + scoutLvl * 2,
    preferredRegion: region.preferredRegion,
    rng,
  });
  foundAthlete.specialAbility = pickDefaultAbilityForPosition(foundAthlete.position);

  const mission: ScoutMission = {
    id: createId('sc', rng),
    regionName: region.name,
    sportId,
    endsAt: now + duration,
    completed: false,
    foundAthlete,
  };

  return {
    ok: true,
    state: {
      ...state,
      treasury: state.treasury - region.cost,
      transferMarket: {
        ...state.transferMarket,
        scoutMission: mission,
      },
      updatedAt: now,
    },
  };
}

export function claimScoutMissionAthlete(
  state: FranchiseState,
  now: number
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const mission = state.transferMarket.scoutMission;
  if (!mission || !mission.foundAthlete) {
    return { ok: false, reason: 'No completed scout report to claim.', state };
  }
  if (mission.endsAt > now) {
    return { ok: false, reason: 'Scouts are still on assignment.', state };
  }
  const div = state.sports[mission.sportId];
  const cfg = getSportConfig(mission.sportId);
  if (!div || div.roster.length >= cfg.maxSquadSize) {
    return { ok: false, reason: `${cfg.shortName} squad cap full.`, state };
  }

  return {
    ok: true,
    summary: `Scout signing arrived: ${mission.foundAthlete.name} (${mission.foundAthlete.overall}/${mission.foundAthlete.potential} POT)!`,
    state: addSeasonPassXp(
      {
        ...state,
        sports: {
          ...state.sports,
          [mission.sportId]: { ...div, roster: [...div.roster, mission.foundAthlete] },
        },
        transferMarket: {
          ...state.transferMarket,
          scoutMission: null,
        },
        updatedAt: now,
      },
      60
    ),
  };
}

// ---------------------------------------------------------------------------
// POST-MAX ETERNAL ENDGAME (Month 8+ Retention Systems)
// ---------------------------------------------------------------------------

export function getHallOfFameAuraPct(state: FranchiseState): number {
  return Math.min(10, (state.hallOfFame?.length ?? 0) * 1);
}

export function canInductHallOfFame(athlete: Athlete): boolean {
  return athlete.age >= 30 || athlete.overall >= 85;
}

/**
 * Inducts a club veteran or superstar (Age 30+ or 85+ OVR) into the Club Hall of Fame,
 * permanently retiring their jersey number, granting +1% permanent Club Legacy Aura (up to +10%),
 * and awarding +120 Prestige + 150 Season XP.
 */
export function inductIntoHallOfFame(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  now: number
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const div = state.sports[sportId];
  if (!div) return { ok: false, reason: 'Division not active.', state };
  const cfg = getSportConfig(sportId);
  if (div.roster.length <= cfg.starterCount) {
    return {
      ok: false,
      reason: `Sign a replacement first — you need at least ${cfg.starterCount} players in ${cfg.shortName}.`,
      state,
    };
  }
  const athlete = div.roster.find((a) => a.id === athleteId);
  if (!athlete) return { ok: false, reason: 'Athlete not found.', state };
  if (!canInductHallOfFame(athlete)) {
    return {
      ok: false,
      reason: `${athlete.name} must be Age 30+ or reach 85+ OVR before Hall of Fame induction.`,
      state,
    };
  }

  const remainingRoster = div.roster.filter((a) => a.id !== athleteId);
  let nextStarterIds = div.starterIds.filter((id) => id !== athleteId);
  if (nextStarterIds.length < cfg.starterCount) {
    const replacement = remainingRoster
      .filter((a) => !nextStarterIds.includes(a.id))
      .sort((a, b) => b.overall - a.overall)[0];
    if (replacement) nextStarterIds = [...nextStarterIds, replacement.id];
  }

  const entry: HallOfFameEntry = {
    id: `hof_${athlete.id}`,
    athleteId: athlete.id,
    name: athlete.name,
    sportId,
    position: athlete.position,
    jerseyNumber: athlete.jerseyNumber ?? 10,
    peakOverall: athlete.overall,
    retiredAge: athlete.age,
    inductedAt: now,
  };

  const nextHof = [entry, ...(state.hallOfFame ?? [])];
  const nextAura = Math.min(10, nextHof.length);

  return {
    ok: true,
    summary: `#${entry.jerseyNumber} ${entry.name} inducted into Hall of Fame! Permanent Club Aura: +${nextAura}%.`,
    state: addSeasonPassXp(
      {
        ...state,
        prestige: state.prestige + 120,
        hallOfFame: nextHof,
        sports: {
          ...state.sports,
          [sportId]: {
            ...div,
            roster: remainingRoster,
            starterIds: nextStarterIds,
          },
        },
        updatedAt: now,
      },
      150
    ),
  };
}

export function getLegacyMonumentCost(currentLevel: number): number {
  return Math.round((2_500_000 * Math.pow(1.45, currentLevel)) / 50_000) * 50_000;
}

/**
 * Infinite Post-Max Treasury Sink:
 * Once all 8 Campus facilities reach Lv.15 and Staff Lv.8, surplus Euro millions fund
 * Club Legacy Monuments that permanently raise Prestige, Dynasty Score & Leaderboard Star Crowns.
 */
export function buildLegacyMonument(
  state: FranchiseState,
  now: number
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const currentLvl = state.legacyMonumentLevel ?? 0;
  const cost = getLegacyMonumentCost(currentLvl);
  if (state.treasury < cost) {
    return {
      ok: false,
      reason: `Need €${cost.toLocaleString()} treasury to construct Legacy Monument Tier ${currentLvl + 1}.`,
      state,
    };
  }
  const nextLvl = currentLvl + 1;
  return {
    ok: true,
    summary: `Club Legacy Monument raised to Tier ${nextLvl}! (+150 Prestige & +300 Dynasty Score)`,
    state: addSeasonPassXp(
      {
        ...state,
        treasury: state.treasury - cost,
        prestige: state.prestige + 150,
        legacyMonumentLevel: nextLvl,
        updatedAt: now,
      },
      100
    ),
  };
}

/**
 * Clash-of-Clans Legends League style Seasonal Trophy Banking:
 * Players above 1,200 PvP ELO can lock in their excess ELO as permanent All-Time Legend Trophies,
 * earning a cash + Club Token bounty and resetting their seasonal climb back to 1,200 ELO.
 */
export function convertSeasonalLegendTrophies(
  state: FranchiseState,
  now: number
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const currentElo = state.pvp?.elo ?? 1000;
  const excess = currentElo - 1200;
  if (excess < 25) {
    return {
      ok: false,
      reason: 'Reach at least 1,225 Online PvP ELO to bank Seasonal Legend Trophies.',
      state,
    };
  }

  const cashBounty = excess * 1500;
  const tokenBounty = Math.max(10, Math.floor(excess / 8));
  const nextLegendTrophies = (state.legendTrophies ?? 0) + excess;

  return {
    ok: true,
    summary: `Banked +${excess} permanent Legend Trophies! Earned €${cashBounty.toLocaleString()} & +${tokenBounty} Tokens.`,
    state: addSeasonPassXp(
      {
        ...state,
        treasury: state.treasury + cashBounty,
        tokens: state.tokens + tokenBounty,
        prestige: state.prestige + 40,
        legendTrophies: nextLegendTrophies,
        pvp: {
          ...state.pvp,
          elo: 1200,
        },
        updatedAt: now,
      },
      120
    ),
  };
}

export interface EndgameAchievement {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  completed: boolean;
}

export function getEndgameAchievements(state: FranchiseState): EndgameAchievement[] {
  const uniqueTrophySports = new Set((state.trophies ?? []).map((t) => t.sportId)).size;
  const totalTrophies = state.trophies?.length ?? 0;
  const hofCount = state.hallOfFame?.length ?? 0;
  const monumentLvl = state.legacyMonumentLevel ?? 0;
  const legendTrophies = state.legendTrophies ?? 0;
  const dynasty = getDynastyRank(state);

  return [
    {
      id: 'multi_double',
      title: 'Multi-Sport Double',
      description: 'Win League Championships across 2 different sport divisions.',
      current: Math.min(2, uniqueTrophySports),
      target: 2,
      completed: uniqueTrophySports >= 2,
    },
    {
      id: 'quintuple_crown',
      title: 'Quintuple Crown',
      description: 'Lift 5 total League Trophies across your club history.',
      current: Math.min(5, totalTrophies),
      target: 5,
      completed: totalTrophies >= 5,
    },
    {
      id: 'grand_slam_8',
      title: '8-Sport Grand Slam',
      description: 'Win a Championship in all 8 unlocked sports on your Campus.',
      current: Math.min(8, uniqueTrophySports),
      target: 8,
      completed: uniqueTrophySports >= 8,
    },
    {
      id: 'hof_curator',
      title: 'Hall of Fame Curator',
      description: 'Retire jerseys for 5 Club Legends (+5% Permanent Aura).',
      current: Math.min(5, hofCount),
      target: 5,
      completed: hofCount >= 5,
    },
    {
      id: 'legacy_architect',
      title: 'Legacy Architect',
      description: 'Construct Legacy Monument Tier 3+ with endgame treasury.',
      current: Math.min(3, monumentLvl),
      target: 3,
      completed: monumentLvl >= 3,
    },
    {
      id: 'legends_collector',
      title: 'Eternal Legends Sovereign',
      description: 'Bank 500+ All-Time Legend Trophies or reach Dynasty Tier 10.',
      current: Math.min(500, legendTrophies),
      target: 500,
      completed: legendTrophies >= 500 || dynasty.current.tier >= 10,
    },
  ];
}

