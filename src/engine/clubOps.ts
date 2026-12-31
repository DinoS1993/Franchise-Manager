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
  StaffCandidate,
  StaffMemberState,
  StaffRoleId,
  SuppliesInventory,
  TrainingPrepState,
  TransferAuctionItem,
  YouthProspect,
} from '../types/game';
import { generateAthlete, getLineupAverageRating } from './athlete';
import { assignTraitsForAthlete } from './clubDepthPhase2';
import { getEffectiveAthleteStats } from './playerDepth';
import { clamp, createId, createRng, type Rng } from './rng';
import {
  alignStarterIdsToFormation,
  buildCounterTacticsForOpponent,
  deriveOpponentTacticsForTeam,
  deriveSmartTeamTactics,
  isAthleteUnavailable,
  pickDefaultAbilityForPosition,
} from './tactics';

export const MAX_STAFF_LEVEL = 8;

export interface StaffRoleSpec {
  role: StaffRoleId;
  title: string;
  effect: string;
  baseHireCost: number;
  baseWagePerMatch: number;
  specialties: string[];
  defaultNames: string[];
}

export const STAFF_ROLE_SPECS: Record<StaffRoleId, StaffRoleSpec> = {
  head_coach: {
    role: 'head_coach',
    title: 'Head Coach (Auto-Manage)',
    effect: 'Unlocks Division Auto-Manage (auto-lineup, fatigue rotation & smart tactics) + locker room happiness',
    baseHireCost: 190_000,
    baseWagePerMatch: 5_500,
    specialties: ['Squad Rotation', 'Counter-Attacking', 'Youth Integration', 'Man-Management'],
    defaultNames: [
      'Vacant',
      'D. Morales',
      'S. Bellini',
      'A. Mendoza',
      'U. Herrero',
      'L. Salgado',
      'M. Ibarra',
      'C. Ferretti',
      'Z. Kostic',
    ],
  },
  tactician: {
    role: 'tactician',
    title: 'Tactical Coach',
    effect: '+1.5% Tactical Match IQ & Formation Chemistry per level across all sports',
    baseHireCost: 180_000,
    baseWagePerMatch: 4_500,
    specialties: ['Set-Piece Architect', 'High-Press Triggers', 'Defensive Shape', 'Mid-Game Adaptor'],
    defaultNames: [
      'Vacant',
      'M. Valdes',
      'Z. Radic',
      'E. Vermeer',
      'C. Santoro',
      'P. Casanova',
      'J. Becker',
      'G. Mercer',
      'A. MacLeod',
    ],
  },
  fitness_coach: {
    role: 'fitness_coach',
    title: 'Fitness Coach',
    effect: '-20% training stamina drain & faster match-to-match condition recovery',
    baseHireCost: 150_000,
    baseWagePerMatch: 3_500,
    specialties: ['Peak Stamina', 'Explosive Speed', 'Load Management', 'Late-Game Engine'],
    defaultNames: [
      'Vacant',
      'A. Rinaldi',
      'L. Horvat',
      'S. Bergstrom',
      'R. Serrano',
      'D. Vos',
      'M. Ilic',
      'T. Halvorsen',
      'Dr. H. Weber',
    ],
  },
  medical_coach: {
    role: 'medical_coach',
    title: 'Medical Director',
    effect: '+4% post-match condition recovery per level & cuts in-match knock/injury risk',
    baseHireCost: 160_000,
    baseWagePerMatch: 3_800,
    specialties: ['Cryotherapy Rehab', 'Injury Prevention', 'Physio Recovery', 'Sports Medicine'],
    defaultNames: [
      'Vacant',
      'Dr. M. Novak',
      'Dr. E. Costa',
      'Dr. K. Takahashi',
      'Dr. A. Savic',
      'Dr. R. Ferrer',
      'Dr. L. Lind',
      'Dr. S. Kemp',
      'Dr. H. Brenner',
    ],
  },
  chief_scout: {
    role: 'chief_scout',
    title: 'Chief Scout',
    effect: '+3 OVR/POT floor on Regional Scout Missions, Transfer Market & Auctions',
    baseHireCost: 210_000,
    baseWagePerMatch: 4_200,
    specialties: ['Wonderkid Hunter', 'South America Wire', 'Balkan Gems', 'Bargain Finder'],
    defaultNames: [
      'Vacant',
      'M. Delgado',
      'L. Ferreira',
      'S. Hartmann',
      'P. Gallagher',
      'J. Cordero',
      'R. Donovan',
      'S. Callahan',
      'M. Whitaker',
    ],
  },
  analyst: {
    role: 'analyst',
    title: 'Performance Analyst',
    effect: 'Reveals Rival formation & playstyle + adds up to +4% counter-tactic edge',
    baseHireCost: 165_000,
    baseWagePerMatch: 3_600,
    specialties: ['Rival Video Intel', 'xG Shot Modeling', 'Press-Trap Mapping', 'Live Telemetry'],
    defaultNames: [
      'Vacant',
      'T. Lindqvist',
      'I. Fraser',
      'M. Jovanovic',
      'L. Dawson',
      'C. Vogt',
      'S. Sorensen',
      'W. Albers',
      'B. Holloway',
    ],
  },
  commercial_dir: {
    role: 'commercial_dir',
    title: 'Commercial Director',
    effect: '+12% Sponsor payouts, clause bonuses & Matchday Ticket Revenue per level',
    baseHireCost: 200_000,
    baseWagePerMatch: 4_000,
    specialties: ['Global Sponsorships', 'Matchday Hospitality', 'Shirt Rights', 'Brand Deals'],
    defaultNames: [
      'Vacant',
      'E. Rossi',
      'H. Lindholm',
      'C. Navarro',
      'M. Petrovic',
      'A. Estevez',
      'F. Montoya',
      'U. Baumann',
      'J. Soler',
    ],
  },
  youth_dir: {
    role: 'youth_dir',
    title: 'Academy Director',
    effect: '+2 Potential on Youth Academy regens & +20% Season Pass XP',
    baseHireCost: 170_000,
    baseWagePerMatch: 3_400,
    specialties: ['Golden Generation', 'Technical Academy', 'Mentorship Pipelines', 'Pro Pathway'],
    defaultNames: [
      'Vacant',
      'J. De Vries',
      'N. Babic',
      'R. Brandt',
      'M. Ibarra',
      'L. Ribera',
      'D. Knezevic',
      'A. Moreau',
      'C. Delacroix',
    ],
  },
};

export const STAFF_ROLES_ORDER: StaffRoleId[] = [
  'head_coach',
  'tactician',
  'fitness_coach',
  'medical_coach',
  'chief_scout',
  'analyst',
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
  { tier: 6, title: 'Global Multi-Sport Empire', minScore: 4600, nextScore: 7200, colorClass: 'text-indigo-300', goalHint: 'Unlock all 8 divisions & build Lv.6+ Staff Directors' },
  { tier: 7, title: 'World Dynasty', minScore: 7200, nextScore: 10500, colorClass: 'text-amber-300', goalHint: 'Induct your first Hall of Fame Legends & climb Legends ELO' },
  { tier: 8, title: 'All-Division Sovereign', minScore: 10500, nextScore: 15000, colorClass: 'text-orange-300', goalHint: 'Raise Club Legacy Monuments & bank Legends League Trophies' },
  { tier: 9, title: 'Mythic Sporting Citadel', minScore: 15000, nextScore: 20000, colorClass: 'text-rose-300', goalHint: 'Chase the All-Division Crown & max Lv.15 Campus' },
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

export interface HighPotContractSpec {
  label: string;
  potMin: number;
  potMax: number;
  guaranteeTrait: boolean;
}

export interface SeasonPassTierReward {
  tier: number;
  xpRequired: number;
  freeLabel: string;
  freeCash?: number;
  freeTokens?: number;
  freeRestPacks?: number;
  freeMoralePacks?: number;
  freeScoutTickets?: number;
  freeBanner?: boolean;
  premiumLabel: string;
  premiumCash?: number;
  premiumTokens?: number;
  premiumRestPacks?: number;
  premiumMoralePacks?: number;
  premiumMedicalKits?: number;
  premiumScoutTickets?: number;
  premiumCrestFrame?: boolean;
  premiumProspectContract?: HighPotContractSpec;
}

export const SEASON_PASS_MAX_XP = 4_500;
export const SEASON_PASS_BONUS_VAULT_STEP_XP = 500;

export const SEASON_PASS_TIERS: SeasonPassTierReward[] = [
  {
    tier: 1,
    xpRequired: 100,
    freeLabel: '€100k Cash',
    freeCash: 100_000,
    premiumLabel: '+30 Tokens & 3 Recovery Kits',
    premiumTokens: 30,
    premiumRestPacks: 3,
  },
  {
    tier: 2,
    xpRequired: 250,
    freeLabel: '3× Recovery Kits',
    freeRestPacks: 3,
    premiumLabel: '+€250k Cash',
    premiumCash: 250_000,
  },
  {
    tier: 3,
    xpRequired: 450,
    freeLabel: '+15 Club Tokens',
    freeTokens: 15,
    premiumLabel: '+45 Tokens & 2 Morale Boosts',
    premiumTokens: 45,
    premiumMoralePacks: 2,
  },
  {
    tier: 4,
    xpRequired: 700,
    freeLabel: '2× Morale Boosts',
    freeMoralePacks: 2,
    premiumLabel: '1× Academy Scout Ticket',
    premiumScoutTickets: 1,
  },
  {
    tier: 5,
    xpRequired: 1000,
    freeLabel: '€200k Cash',
    freeCash: 200_000,
    premiumLabel: '+€350k & 2 Med-Lab Packs',
    premiumCash: 350_000,
    premiumMedicalKits: 2,
  },
  {
    tier: 6,
    xpRequired: 1400,
    freeLabel: '4× Recovery Kits',
    freeRestPacks: 4,
    premiumLabel: 'Rising Prospect (U19 · 84–88 POT)',
    premiumProspectContract: {
      label: 'Rising Prospect Contract',
      potMin: 84,
      potMax: 88,
      guaranteeTrait: false,
    },
  },
  {
    tier: 7,
    xpRequired: 1850,
    freeLabel: '+20 Club Tokens',
    freeTokens: 20,
    premiumLabel: '+60 Tokens & 4 Recovery Kits',
    premiumTokens: 60,
    premiumRestPacks: 4,
  },
  {
    tier: 8,
    xpRequired: 2350,
    freeLabel: '€300k Cash',
    freeCash: 300_000,
    premiumLabel: '2× Academy Scout Tickets',
    premiumScoutTickets: 2,
  },
  {
    tier: 9,
    xpRequired: 2900,
    freeLabel: '3× Morale Boosts',
    freeMoralePacks: 3,
    premiumLabel: 'Prestige Crest Frame & +€400k',
    premiumCrestFrame: true,
    premiumCash: 400_000,
  },
  {
    tier: 10,
    xpRequired: 3450,
    freeLabel: '+25 Club Tokens',
    freeTokens: 25,
    premiumLabel: '+75 Tokens & 3 Med-Lab Packs',
    premiumTokens: 75,
    premiumMedicalKits: 3,
  },
  {
    tier: 11,
    xpRequired: 4000,
    freeLabel: '5× Recovery Kits & €350k',
    freeRestPacks: 5,
    freeCash: 350_000,
    premiumLabel: '+90 Tokens & 5 Recovery Kits',
    premiumTokens: 90,
    premiumRestPacks: 5,
  },
  {
    tier: 12,
    xpRequired: 4500,
    freeLabel: '1× Academy Scout Ticket & Club Banner',
    freeScoutTickets: 1,
    freeBanner: true,
    premiumLabel: 'Generational Wonderkid (88–94 POT + Trait)',
    premiumProspectContract: {
      label: 'Generational Wonderkid Contract',
      potMin: 88,
      potMax: 94,
      guaranteeTrait: true,
    },
  },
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
    bonusVaultsClaimed: 0,
    prestigeCrestUnlocked: false,
    seasonBannerUnlocked: false,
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

/**
 * Generates `count` YouthProspect reports scaled cleanly to the target division's current OVR.
 */
export function createDivisionYouthProspects(
  state: FranchiseState,
  sportId: SportId,
  count: number,
  now: number,
  rng: Rng = createRng()
): YouthProspect[] {
  const div = state.sports[sportId];
  const rosterAvg =
    div && div.roster.length > 0
      ? Math.round(div.roster.reduce((sum, a) => sum + a.overall, 0) / div.roster.length)
      : 58;
  const tierCeiling = clamp(rosterAvg + 2, 54, 76);
  const tierFloor = clamp(rosterAvg - 4, 48, tierCeiling - 2);
  return Array.from({ length: Math.max(1, count) }, () => {
    const athlete = generateAthlete({
      sportId,
      targetOverall: rng.int(tierFloor, tierCeiling),
      age: rng.int(17, 19),
      potentialBoost: rng.int(12, 18),
      rng,
    });
    return {
      id: createId('pros', rng),
      athlete,
      scoutedAt: now,
      signingFee: Math.round((athlete.marketValue * 0.2) / 1000) * 1000,
    };
  });
}

/**
 * Generates a U19 High-POT contract athlete whose starting OVR matches the chosen division's
 * current average rating (preventing pay-to-win instant OVR spikes) with a guaranteed POT range
 * and optional guaranteed Athlete Trait.
 */
export function generateHighPotContractAthlete(
  state: FranchiseState,
  sportId: SportId,
  opts: { potMin: number; potMax: number; guaranteeTrait?: boolean },
  rng: Rng = createRng()
): Athlete {
  const div = state.sports[sportId];
  const rosterAvg =
    div && div.roster.length > 0
      ? Math.round(div.roster.reduce((sum, a) => sum + a.overall, 0) / div.roster.length)
      : 58;
  const targetOverall = clamp(rosterAvg + rng.int(-2, 1), 50, 82);
  const rolledPot = clamp(rng.int(opts.potMin, opts.potMax), Math.min(95, targetOverall + 6), 95);
  const athlete = generateAthlete({
    sportId,
    targetOverall,
    age: rng.int(17, 19),
    potentialBoost: Math.max(6, rolledPot - targetOverall),
    rng,
  });
  athlete.potential = rolledPot;
  athlete.condition = 100;
  athlete.morale = 94;
  athlete.satisfaction = 92;
  if (athlete.contract) {
    athlete.contract = { ...athlete.contract, rolePromise: 'prospect' };
  }
  const traits = assignTraitsForAthlete(athlete, rng);
  if (opts.guaranteeTrait && traits.length === 0) {
    athlete.traits = ['big_match_temperament'];
  } else if (traits.length > 0) {
    athlete.traits = traits;
  }
  return athlete;
}

export interface SeasonPassBonusVaultInfo {
  unlockedCount: number;
  claimedCount: number;
  availableCount: number;
  nextVaultXp: number;
  progressInStep: number;
  stepXp: number;
  nextRewardLabel: string;
}

const BONUS_VAULT_REWARDS = [
  { kind: 'cash' as const, label: '+€150k Cash', amount: 150_000 },
  { kind: 'rest' as const, label: '2× Recovery Kits', amount: 2 },
  { kind: 'tokens' as const, label: '+10 Club Tokens', amount: 10 },
];

export function getSeasonPassBonusVaultInfo(pass: SeasonPassState): SeasonPassBonusVaultInfo {
  const overflowXp = Math.max(0, pass.xp - SEASON_PASS_MAX_XP);
  const unlockedCount = Math.floor(overflowXp / SEASON_PASS_BONUS_VAULT_STEP_XP);
  const claimedCount = pass.bonusVaultsClaimed ?? 0;
  const availableCount = Math.max(0, unlockedCount - claimedCount);
  const nextVaultIndex = claimedCount;
  const nextVaultXp = SEASON_PASS_MAX_XP + (nextVaultIndex + 1) * SEASON_PASS_BONUS_VAULT_STEP_XP;
  const progressInStep =
    pass.xp < SEASON_PASS_MAX_XP
      ? 0
      : availableCount > 0
        ? SEASON_PASS_BONUS_VAULT_STEP_XP
        : overflowXp % SEASON_PASS_BONUS_VAULT_STEP_XP;
  const nextRewardLabel = BONUS_VAULT_REWARDS[nextVaultIndex % BONUS_VAULT_REWARDS.length].label;
  return {
    unlockedCount,
    claimedCount,
    availableCount,
    nextVaultXp,
    progressInStep,
    stepXp: SEASON_PASS_BONUS_VAULT_STEP_XP,
    nextRewardLabel,
  };
}

export function claimSeasonPassBonusVault(
  state: FranchiseState,
  now: number
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const pass = state.seasonPass ?? createInitialSeasonPass();
  const info = getSeasonPassBonusVaultInfo(pass);
  if (info.availableCount <= 0) {
    return {
      ok: false,
      reason: `Reach ${info.nextVaultXp.toLocaleString()} XP to unlock the next Bonus Vault.`,
      state,
    };
  }
  const reward = BONUS_VAULT_REWARDS[info.claimedCount % BONUS_VAULT_REWARDS.length];
  const supplies = { ...(state.supplies ?? createInitialSupplies()) };
  let treasury = state.treasury;
  let tokens = state.tokens;
  if (reward.kind === 'cash') treasury += reward.amount;
  if (reward.kind === 'rest') supplies.restPacks += reward.amount;
  if (reward.kind === 'tokens') tokens += reward.amount;

  return {
    ok: true,
    summary: `Bonus Vault #${info.claimedCount + 1} claimed: ${reward.label}!`,
    state: {
      ...state,
      treasury,
      tokens,
      supplies,
      seasonPass: {
        ...pass,
        bonusVaultsClaimed: info.claimedCount + 1,
      },
      updatedAt: now,
    },
  };
}

export function claimSeasonPassReward(
  state: FranchiseState,
  tier: number,
  track: 'free' | 'premium',
  now: number,
  rng: Rng = createRng(),
  chosenSportId?: SportId
): { ok: boolean; reason?: string; summary?: string; signedAthlete?: Athlete; state: FranchiseState } {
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
  let academy = state.academy;
  let vip = state.vip;
  let prestigeCrestUnlocked = pass.prestigeCrestUnlocked ?? false;
  let seasonBannerUnlocked = pass.seasonBannerUnlocked ?? false;
  let signedAthlete: Athlete | undefined;
  let summary = '';

  const targetSportId =
    chosenSportId && state.sports[chosenSportId] ? chosenSportId : state.activeSportId;

  if (track === 'free') {
    if (spec.freeCash) treasury += spec.freeCash;
    if (spec.freeTokens) tokens += spec.freeTokens;
    if (spec.freeRestPacks) supplies.restPacks += spec.freeRestPacks;
    if (spec.freeMoralePacks) supplies.moralePacks += spec.freeMoralePacks;
    if (spec.freeScoutTickets) {
      const added = createDivisionYouthProspects(state, targetSportId, spec.freeScoutTickets, now, rng);
      academy = {
        ...(academy ?? { prospects: [], nextScoutingAt: now, matchesSinceScout: 0 }),
        prospects: [...added, ...(academy?.prospects ?? [])].slice(0, 8),
      };
    }
    if (spec.freeBanner) {
      seasonBannerUnlocked = true;
    }
    summary = `Claimed Free Tier ${tier}: ${spec.freeLabel}`;
  } else {
    if (spec.premiumCash) treasury += spec.premiumCash;
    if (spec.premiumTokens) tokens += spec.premiumTokens;
    if (spec.premiumRestPacks) supplies.restPacks += spec.premiumRestPacks;
    if (spec.premiumMoralePacks) supplies.moralePacks += spec.premiumMoralePacks;
    if (spec.premiumMedicalKits) supplies.medicalKits += spec.premiumMedicalKits;
    if (spec.premiumScoutTickets) {
      const added = createDivisionYouthProspects(state, targetSportId, spec.premiumScoutTickets, now, rng);
      academy = {
        ...(academy ?? { prospects: [], nextScoutingAt: now, matchesSinceScout: 0 }),
        prospects: [...added, ...(academy?.prospects ?? [])].slice(0, 8),
      };
    }
    if (spec.premiumCrestFrame) {
      prestigeCrestUnlocked = true;
      vip = { ...vip, crestFrame: 'prestige_gold' };
    }
    if (spec.premiumProspectContract) {
      const div = sports[targetSportId];
      const cfg = getSportConfig(targetSportId);
      if (!div) {
        return { ok: false, reason: 'Selected division is not unlocked.', state };
      }
      if (div.roster.length >= cfg.maxSquadSize) {
        return {
          ok: false,
          reason: `${cfg.shortName} squad cap full (${div.roster.length}/${cfg.maxSquadSize}). Free 1 slot first.`,
          state,
        };
      }
      const prospect = generateHighPotContractAthlete(state, targetSportId, spec.premiumProspectContract, rng);
      sports[targetSportId] = { ...div, roster: [...div.roster, prospect] };
      signedAthlete = prospect;
      summary = `${spec.premiumProspectContract.label} signed for ${cfg.shortName}: ${prospect.name} (U19 · ${prospect.overall} OVR / ${prospect.potential} POT)!`;
    }
    if (!summary) summary = `Claimed Premium Tier ${tier}: ${spec.premiumLabel}`;
  }

  return {
    ok: true,
    summary,
    signedAthlete,
    state: {
      ...state,
      treasury,
      tokens,
      supplies,
      academy,
      vip,
      sports,
      seasonPass: {
        ...pass,
        prestigeCrestUnlocked,
        seasonBannerUnlocked,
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
 * Daily Team Training Prep:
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
      reason: 'Squad is exhausted! Use Recovery Kits or a Med-Lab Pack before more drills.',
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
      reason: `Out of ${supply === 'restPacks' ? 'Recovery Kits' : supply === 'moralePacks' ? 'Morale Boosts' : 'Med-Lab Packs'}! Earn more via Rewarded Broadcasts or Club Store.`,
      state,
    };
  }

  supplies[supply] -= 1;
  const nextRoster = div.roster.map((a) => {
    if (supply === 'medicalKits' && (athleteId === 'all' || a.id === athleteId)) {
      return {
        ...a,
        injuredMatches: 0,
        injuryLabel: undefined,
        condition: clamp((a.condition ?? 85) + 14, 20, 100),
        morale: clamp(a.morale + 10, 30, 100),
      };
    }
    if (athleteId === 'all') {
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
  const formationChanged = Boolean(patch.formation && patch.formation !== current.formation);
  const nextStarterIds = formationChanged
    ? alignStarterIdsToFormation(sportId, div.roster, div.starterIds, nextDetailed.formation)
    : div.starterIds;
  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...div,
        starterIds: nextStarterIds,
        tactic: nextDetailed.mentality,
        detailedTactics: nextDetailed,
        teams: div.teams.map((t) => (t.isUser ? { ...t, tactic: nextDetailed.mentality } : t)),
      },
    },
    updatedAt: now,
  };
}

export function computeStaffWagePerMatch(role: StaffRoleId, level: number): number {
  if (level <= 0) return 0;
  const spec = STAFF_ROLE_SPECS[role];
  return Math.round((spec.baseWagePerMatch * Math.pow(1.42, level - 1)) / 500) * 500;
}

export function getTotalStaffMatchWage(
  staff: Partial<Record<StaffRoleId, StaffMemberState>> | undefined
): number {
  if (!staff) return 0;
  let total = 0;
  for (const role of STAFF_ROLES_ORDER) {
    const m = staff[role];
    if (!m || m.level <= 0) continue;
    total += m.wagePerMatch ?? computeStaffWagePerMatch(role, m.level);
  }
  return total;
}

export function upgradeStaffRole(
  state: FranchiseState,
  role: StaffRoleId,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const staff = { ...createInitialStaff(), ...(state.staff ?? {}) };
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
    stars: Math.min(5, Math.max(1, Math.ceil((nextLvl / MAX_STAFF_LEVEL) * 5))),
    wagePerMatch: computeStaffWagePerMatch(role, nextLvl),
    specialty: spec.specialties[(nextLvl - 1) % spec.specialties.length],
    contractSeasons: 3,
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

const STAFF_MARKET_FIRST = [
  'Marko', 'Carlos', 'Elena', 'Stefan', 'Lukas', 'Matteo', 'Kenji', 'Claire',
  'Dragan', 'Rafael', 'Soren', 'Nadia', 'Hector', 'Tomas', 'Milan', 'Fabio',
];
const STAFF_MARKET_LAST = [
  'Kovacevic', 'Mendoza', 'Vidal', 'Lindholm', 'Rossi', 'Nakamura', 'Mercier', 'Popovic',
  'Alvarez', 'Bauer', 'Stojanovic', 'Moretti', 'Silva', 'Vargas', 'Novak', 'Jovic',
];
const STAFF_COUNTRIES = ['RS', 'ES', 'IT', 'DE', 'FR', 'BR', 'AR', 'JP', 'GB', 'NL', 'HR', 'US'];

/**
 * Generates a hireable staff candidate market scaled to club prestige.
 * Better specialists cost higher signing fees and ongoing per-match salaries.
 */
export function generateStaffMarket(
  prestige: number,
  rng: Rng = createRng()
): StaffCandidate[] {
  const prestigeTier = clamp(Math.floor(prestige / 220), 0, 5);
  const candidates: StaffCandidate[] = [];

  for (const role of STAFF_ROLES_ORDER) {
    const spec = STAFF_ROLE_SPECS[role];
    const minLvl = clamp(1 + Math.floor(prestigeTier * 0.6), 1, 5);
    const maxLvl = clamp(2 + prestigeTier + 1, 2, MAX_STAFF_LEVEL);
    const level = rng.int(minLvl, maxLvl);
    const stars = Math.min(5, Math.max(1, Math.ceil((level / MAX_STAFF_LEVEL) * 5)));
    const hireFee = Math.round((spec.baseHireCost * Math.pow(1.48, level - 1) * rng.int(90, 112)) / 100 / 5000) * 5000;
    const wagePerMatch = computeStaffWagePerMatch(role, level);
    const name = `${rng.pick(STAFF_MARKET_FIRST)} ${rng.pick(STAFF_MARKET_LAST)}`;

    candidates.push({
      id: createId(`stf_${role.slice(0, 3)}`, rng),
      role,
      name,
      nationality: rng.pick(STAFF_COUNTRIES),
      stars,
      level,
      hireFee: Math.max(45_000, hireFee),
      wagePerMatch,
      specialty: rng.pick(spec.specialties),
    });
  }

  return candidates;
}

export function hireStaffCandidate(
  state: FranchiseState,
  candidateId: string,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState } {
  const market = state.staffMarket ?? [];
  const candidate = market.find((c) => c.id === candidateId);
  if (!candidate) {
    return { ok: false, reason: 'Staff candidate is no longer available.', state };
  }
  if (state.treasury < candidate.hireFee) {
    return {
      ok: false,
      reason: `Need €${candidate.hireFee.toLocaleString()} signing fee to hire ${candidate.name}.`,
      state,
    };
  }

  const staff = { ...createInitialStaff(), ...(state.staff ?? {}) };
  staff[candidate.role] = {
    role: candidate.role,
    level: candidate.level,
    name: candidate.name,
    stars: candidate.stars,
    wagePerMatch: candidate.wagePerMatch,
    specialty: candidate.specialty,
    nationality: candidate.nationality,
    contractSeasons: 3,
  };

  const remaining = market.filter((c) => c.id !== candidateId);
  const nextMarket = remaining.length >= 4 ? remaining : generateStaffMarket(state.prestige, rng);

  return {
    ok: true,
    state: addSeasonPassXp(
      {
        ...state,
        treasury: state.treasury - candidate.hireFee,
        prestige: state.prestige + 10 + candidate.stars * 4,
        staff,
        staffMarket: nextMarket,
        updatedAt: now,
      },
      45
    ),
  };
}

export function fireStaffRole(
  state: FranchiseState,
  role: StaffRoleId,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const staff = { ...createInitialStaff(), ...(state.staff ?? {}) };
  const current = staff[role];
  if (!current || current.level <= 0) {
    return { ok: false, reason: 'Position is already vacant.', state };
  }
  staff[role] = { role, level: 0, name: 'Vacant', stars: 0, wagePerMatch: 0 };

  // If Head Coach and Tactician are both gone, disable division Auto-Manage safely
  const nextSports = { ...state.sports };
  if (role === 'head_coach' && (staff.tactician?.level ?? 0) <= 0) {
    for (const sid of state.unlockedSports) {
      const div = nextSports[sid];
      if (div?.detailedTactics?.autoManage) {
        nextSports[sid] = {
          ...div,
          detailedTactics: { ...div.detailedTactics, autoManage: false },
        };
      }
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      staff,
      sports: nextSports,
      updatedAt: now,
    },
  };
}

export function refreshStaffMarket(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState } {
  const fee = 15_000;
  if (state.treasury < fee) {
    return { ok: false, reason: `Need €${fee.toLocaleString()} to scout new staff candidates.`, state };
  }
  return {
    ok: true,
    state: {
      ...state,
      treasury: state.treasury - fee,
      staffMarket: generateStaffMarket(state.prestige, rng),
      updatedAt: now,
    },
  };
}

/**
 * Automated Coach Lineup & Tactic Picker: picks healthiest, best in-form starters per position
 * and adapts formation/tactics to the squad + next opponent when Division Auto-Manage is ON.
 * Manual managers retain a slight tactical mastery ceiling over Auto-Manage!
 */
export function applyCoachAutoManagePrep(
  state: FranchiseState,
  sportId: SportId,
  now: number
): FranchiseState {
  const div = state.sports[sportId];
  if (!div || !div.detailedTactics?.autoManage) return state;

  const config = getSportConfig(sportId);
  const fullyAvailable = div.roster.filter((a) => !isAthleteUnavailable(a));
  const nonLoaned = div.roster.filter((a) => !a.onLoan);
  const available = fullyAvailable.length >= config.starterCount ? fullyAvailable : nonLoaned;
  if (available.length < config.starterCount) return state;

  // Score each player by Form-adjusted OVR + Condition weight so tired players rotate cleanly
  const scoreForStart = (a: Athlete) => {
    const eff = getEffectiveAthleteStats(a).effectiveOverall;
    const cond = a.condition ?? 90;
    const fatiguePenalty = cond < 65 ? -9 : cond < 78 ? -3 : 0;
    return eff + fatiguePenalty;
  };

  const chosenIds: string[] = [];
  const used = new Set<string>();

  for (const posSpec of config.positions) {
    const posCandidates = available
      .filter((a) => a.position === posSpec.code && !used.has(a.id))
      .sort((a, b) => scoreForStart(b) - scoreForStart(a));
    for (let i = 0; i < posSpec.starterSlots && i < posCandidates.length; i++) {
      chosenIds.push(posCandidates[i].id);
      used.add(posCandidates[i].id);
    }
  }

  // Fill any remaining starter slots with highest-scoring remaining healthy players
  if (chosenIds.length < config.starterCount) {
    const extras = available
      .filter((a) => !used.has(a.id))
      .sort((a, b) => scoreForStart(b) - scoreForStart(a));
    for (const ex of extras) {
      if (chosenIds.length >= config.starterCount) break;
      chosenIds.push(ex.id);
      used.add(ex.id);
    }
  }

  // Pick smart tactics: high-level Head Coach counters next opponent; entry coach fits squad profile
  const coachLvl = Math.max(state.staff?.head_coach?.level ?? 0, state.staff?.tactician?.level ?? 0);
  const userTeam = div.teams.find((t) => t.isUser);
  const nextFix = div.fixtures.find(
    (f) =>
      f.round === div.currentRound &&
      !f.played &&
      userTeam &&
      (f.homeTeamId === userTeam.id || f.awayTeamId === userTeam.id)
  );
  const oppId = nextFix && userTeam ? (nextFix.homeTeamId === userTeam.id ? nextFix.awayTeamId : nextFix.homeTeamId) : null;
  const oppTeam = oppId ? div.teams.find((t) => t.id === oppId) : undefined;

  let nextDetailed: DivisionTactics;
  if (oppTeam && coachLvl >= 2) {
    const oppTac = deriveOpponentTacticsForTeam(sportId, oppTeam);
    nextDetailed = {
      ...buildCounterTacticsForOpponent(sportId, oppTac, div.roster, chosenIds),
      autoManage: true,
    };
  } else {
    nextDetailed = {
      ...deriveSmartTeamTactics(sportId, div.roster, chosenIds).tactics,
      autoManage: true,
    };
  }

  const alignedIds = alignStarterIdsToFormation(sportId, div.roster, chosenIds, nextDetailed.formation);
  const nextRating = getLineupAverageRating(div.roster, alignedIds);
  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...div,
        starterIds: alignedIds,
        tactic: nextDetailed.mentality,
        detailedTactics: nextDetailed,
        teams: div.teams.map((t) =>
          t.isUser ? { ...t, rating: nextRating, tactic: nextDetailed.mentality } : t
        ),
      },
    },
    updatedAt: now,
  };
}

export function toggleDivisionAutoManage(
  state: FranchiseState,
  sportId: SportId,
  enabled: boolean,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const div = state.sports[sportId];
  if (!div) return { ok: false, reason: 'Division not found.', state };

  const coachLvl = Math.max(state.staff?.head_coach?.level ?? 0, state.staff?.tactician?.level ?? 0);
  if (enabled && coachLvl <= 0) {
    return {
      ok: false,
      reason: 'Hire a Head Coach (or Tactical Coach) in Club HQ → Staff to unlock Auto-Manage.',
      state,
    };
  }

  const baseTactics = div.detailedTactics ?? deriveSmartTeamTactics(sportId, div.roster, div.starterIds).tactics;
  const updated: FranchiseState = {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...div,
        detailedTactics: {
          ...baseTactics,
          autoManage: enabled,
        },
      },
    },
    updatedAt: now,
  };

  return {
    ok: true,
    state: enabled ? applyCoachAutoManagePrep(updated, sportId, now) : updated,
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

const RIVAL_BIDDERS = ['Solara United', 'SD Crveni Grad', 'Valen MultiSport', 'Isar SC', 'Piraeus AC'];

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
  let nextStarterIds = div.starterIds;
  if (div.starterIds.includes(athleteId)) {
    const replacement = remainingRoster
      .filter((a) => !div.starterIds.includes(a.id) && !a.onLoan)
      .sort(
        (a, b) =>
          (b.position === athlete.position ? 1 : 0) - (a.position === athlete.position ? 1 : 0) ||
          b.overall - a.overall
      )[0];
    nextStarterIds = replacement
      ? div.starterIds.map((id) => (id === athleteId ? replacement.id : id))
      : div.starterIds.filter((id) => id !== athleteId);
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
      title: 'All-Division Crown',
      description: 'Win a Championship in all 8 unlocked divisions on your Campus.',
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

