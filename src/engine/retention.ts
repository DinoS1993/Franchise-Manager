import { getSportConfig } from '../data/sports';
import type {
  Athlete,
  DailyQuest,
  DailyState,
  EnergyState,
  FacilityId,
  FranchiseState,
  RewardedAdType,
  SportId,
  StadiumThemeId,
  StoreSeasonCaps,
  StoreSkuId,
  VipState,
} from '../types/game';
import { generateAthlete } from './athlete';
import {
  createDivisionYouthProspects,
  createInitialSeasonPass,
  createInitialSupplies,
  generateHighPotContractAthlete,
  getDynastyRank,
} from './clubOps';
import { speedUpFacilityUpgrade } from './facilities';
import { clamp, createRng, type Rng } from './rng';
import { pickDefaultAbilityForPosition } from './tactics';
import { generateTransferPool, MARKET_REFRESH_MS } from './transfers';

export const ENERGY_MAX = 5;
export const ENERGY_REGEN_MS = 15 * 60_000;
export const VIP_ENERGY_REGEN_MS = 12 * 60_000;
export const MAX_REWARDED_ADS_PER_DAY = 8;
export const MAX_AD_CLAIMS_PER_CARD = 2;
export const MAX_ENERGY_AD_REFILLS_PER_DAY = 2;
export const AD_SPEEDUP_MS = 30 * 60_000;
export const CAMPUS_RUSH_24H_MS = 24 * 60 * 60_000;

export const PRODIGY_CONTRACT_SEASON_CAP = 1;
export const ELITE_TRIALIST_SEASON_CAP = 2;

export interface DailyAdMilestoneSpec {
  threshold: 2 | 5 | 8;
  label: string;
  rewardKind: 'recovery_kits' | 'tokens' | 'scout_ticket';
  amount: number;
}

export const DAILY_AD_MILESTONES: DailyAdMilestoneSpec[] = [
  { threshold: 2, label: '2× Recovery Kits', rewardKind: 'recovery_kits', amount: 2 },
  { threshold: 5, label: '+15 Club Tokens', rewardKind: 'tokens', amount: 15 },
  { threshold: 8, label: '1× Academy Scout Ticket', rewardKind: 'scout_ticket', amount: 1 },
];

export interface StoreProduct {
  sku: StoreSkuId;
  title: string;
  subtitle: string;
  priceLabel: string;
  currency: 'eur' | 'tokens';
  tokenCost?: number;
  badge?: string;
  category: 'vip' | 'boosters' | 'tokens' | 'cosmetics' | 'prospects';
  tokenGrant?: number;
  cashGrant?: number;
  seasonCap?: number;
  requiresSportChoice?: boolean;
  isCosmeticToggle?: boolean;
}

export const TOKEN_BOUTIQUE_SKUS = new Set<StoreSkuId>([
  'elite_youth_trialist',
  'pack_energy_medical',
  'theme_champions_gold',
  'theme_cyber_arena',
  'theme_sunset_derby',
  'cosmetic_obsidian_pedestal',
  'cosmetic_heritage_pinstripe',
]);

export function isTokenCurrencySku(sku: StoreSkuId): boolean {
  return TOKEN_BOUTIQUE_SKUS.has(sku);
}

export function getCampusWarChestTreasury(state: FranchiseState): number {
  const dynastyTier = Math.max(1, getDynastyRank(state).current.tier);
  return 1_200_000 * dynastyTier;
}

export function getActiveSeasonKey(state: FranchiseState): number {
  const divisionSeasons = Object.values(state.sports).map((d) => d?.season ?? 1);
  return Math.max(1, state.seasonPass?.seasonNumber ?? 1, ...divisionSeasons);
}

export function getNormalizedSeasonCaps(state: FranchiseState): StoreSeasonCaps {
  const seasonKey = getActiveSeasonKey(state);
  const existing = state.storeSeasonCaps;
  if (!existing || existing.seasonKey < seasonKey) {
    return {
      seasonKey,
      prodigyContractsBought: 0,
      eliteTrialistsBought: 0,
    };
  }
  return existing;
}

export function getRemainingSeasonOfferClaims(
  state: FranchiseState,
  sku: 'prodigy_academy_contract' | 'elite_youth_trialist'
): { remaining: number; limit: number; bought: number } {
  const caps = getNormalizedSeasonCaps(state);
  if (sku === 'prodigy_academy_contract') {
    const bought = caps.prodigyContractsBought;
    return {
      remaining: Math.max(0, PRODIGY_CONTRACT_SEASON_CAP - bought),
      limit: PRODIGY_CONTRACT_SEASON_CAP,
      bought,
    };
  }
  const bought = caps.eliteTrialistsBought;
  return {
    remaining: Math.max(0, ELITE_TRIALIST_SEASON_CAP - bought),
    limit: ELITE_TRIALIST_SEASON_CAP,
    bought,
  };
}

export const STORE_PRODUCTS: StoreProduct[] = [
  // === CLUB STORE (Play Billing — EUR) ===
  {
    sku: 'season_pass_premium',
    title: 'President’s Road — Premium Season Pass',
    subtitle:
      'Unlocks all 12 Premium tiers: Prestige Crest Frame, 3× Academy Scout Tickets, 2× High-POT U19 Contracts, €1.0M Cash, 300 Tokens & 12× Recovery Kits',
    priceLabel: '€7.99 / season',
    currency: 'eur',
    badge: 'Season Rewards',
    category: 'vip',
  },
  {
    sku: 'vip_chairman_monthly',
    title: 'VIP Manager Convenience Pass',
    subtitle:
      'Ad-free instant reward claims · 2nd Campus Builder · Extra tactical preset slots & cosmetic stadium banners',
    priceLabel: '€4.99 / mo',
    currency: 'eur',
    badge: 'Best Value',
    category: 'vip',
    tokenGrant: 120,
  },
  {
    sku: 'prodigy_academy_contract',
    title: 'Prodigy Academy Contract',
    subtitle:
      '1× U19 prospect for your chosen sport at your current division OVR, guaranteed 86–92 POT & 1 Athlete Trait.',
    priceLabel: '€4.99',
    currency: 'eur',
    badge: '1 / SEASON',
    category: 'prospects',
    seasonCap: PRODIGY_CONTRACT_SEASON_CAP,
    requiresSportChoice: true,
  },
  {
    sku: 'club_identity_cosmetics',
    title: 'Club Identity & Cosmetics Pack',
    subtitle:
      'Exclusive Custom Kit Patterns, Prestige Crest Frames & Animated Arena Banners (separate from Token Boutique 3D lighting themes)',
    priceLabel: '€3.99',
    currency: 'eur',
    badge: 'One-Time',
    category: 'cosmetics',
  },
  {
    sku: 'academy_scout_tickets',
    title: 'Academy Scout Ticket Bundle',
    subtitle: '3 Youth Academy Scout Reports matched to your current division',
    priceLabel: '€2.99',
    currency: 'eur',
    badge: 'Youth Academy',
    category: 'boosters',
  },
  {
    sku: 'supplies_mega_kit',
    title: 'Pro Conditioning & Morale Trunk',
    subtitle: '15 Recovery Kits + 12 Morale Boosts + 6 Full-Squad Med-Lab Packs',
    priceLabel: '€3.99',
    currency: 'eur',
    badge: 'Pro Manager Kit',
    category: 'boosters',
  },
  {
    sku: 'bundle_campus_starter',
    title: 'Campus Expansion War Chest',
    subtitle: '€1.2M × Dynasty Tier Treasury + 200 Club Tokens + 1× 24h Campus Rush + Full Match Energy',
    priceLabel: '€4.99',
    currency: 'eur',
    badge: 'Dynasty Scaling',
    category: 'boosters',
    tokenGrant: 200,
    cashGrant: 1_200_000,
  },
  {
    sku: 'tokens_starter',
    title: 'Starter Token Pouch',
    subtitle: '100 Club Tokens for Athlete Traits, live auctions, and Campus upgrades',
    priceLabel: '€0.99',
    currency: 'eur',
    category: 'tokens',
    tokenGrant: 100,
  },
  {
    sku: 'tokens_director',
    title: 'Director’s Vault',
    subtitle: '580 Club Tokens (+15% bonus value)',
    priceLabel: '€4.99',
    currency: 'eur',
    badge: 'Popular',
    category: 'tokens',
    tokenGrant: 580,
  },
  {
    sku: 'tokens_president',
    title: 'President’s Sovereign Chest',
    subtitle: '1,775 Club Tokens (+35% bonus value)',
    priceLabel: '€12.99',
    currency: 'eur',
    badge: '+35% Value',
    category: 'tokens',
    tokenGrant: 1775,
  },

  // === TOKEN BOUTIQUE (Club Tokens — Free-Currency Sinks) ===
  {
    sku: 'elite_youth_trialist',
    title: 'Elite Youth Trialist',
    subtitle:
      'Sign a U19 prospect for your chosen sport at your current division OVR, guaranteed 86–92 POT & 1 Athlete Trait.',
    priceLabel: '300 Tokens',
    currency: 'tokens',
    tokenCost: 300,
    badge: '2 / SEASON',
    category: 'prospects',
    seasonCap: ELITE_TRIALIST_SEASON_CAP,
    requiresSportChoice: true,
  },
  {
    sku: 'pack_energy_medical',
    title: 'Matchday Medical & Stamina Kit',
    subtitle: 'Full 5/5 Match Energy + 4 Recovery Kits + +12% Squad Morale across all sports',
    priceLabel: '25 Tokens',
    currency: 'tokens',
    tokenCost: 25,
    category: 'boosters',
  },
  {
    sku: 'theme_champions_gold',
    title: 'Champions Gold 3D Floodlights',
    subtitle: 'Warm golden championship-night lighting in the 3D Broadcast Stadium',
    priceLabel: '60 Tokens',
    currency: 'tokens',
    tokenCost: 60,
    category: 'cosmetics',
    isCosmeticToggle: true,
  },
  {
    sku: 'theme_cyber_arena',
    title: 'Electric Cyan 3D Night Arena',
    subtitle: 'Crisp cyan-lit modern stadium atmosphere in the 3D Match Engine',
    priceLabel: '60 Tokens',
    currency: 'tokens',
    tokenCost: 60,
    category: 'cosmetics',
    isCosmeticToggle: true,
  },
  {
    sku: 'theme_sunset_derby',
    title: 'Sunset Derby 3D Lighting',
    subtitle: 'Amber golden-hour sunset floodlights across all outdoor 3D venues',
    priceLabel: '75 Tokens',
    currency: 'tokens',
    tokenCost: 75,
    badge: 'New',
    category: 'cosmetics',
    isCosmeticToggle: true,
  },
  {
    sku: 'cosmetic_obsidian_pedestal',
    title: 'Obsidian Gold Trophy Pedestal',
    subtitle: 'Polished obsidian-and-gold exhibition plinth in your 3D Trophy Museum',
    priceLabel: '90 Tokens',
    currency: 'tokens',
    tokenCost: 90,
    badge: 'Museum',
    category: 'cosmetics',
    isCosmeticToggle: true,
  },
  {
    sku: 'cosmetic_heritage_pinstripe',
    title: 'Heritage Pinstripe Kit Pattern',
    subtitle: 'Tailored heritage pinstripe kit styling equipped across your home matchdays',
    priceLabel: '120 Tokens',
    currency: 'tokens',
    tokenCost: 120,
    badge: 'Kit Style',
    category: 'cosmetics',
    isCosmeticToggle: true,
  },
];

export function getDayKey(now: number): string {
  const d = new Date(now);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
}

export function createInitialEnergy(now: number): EnergyState {
  return { current: ENERGY_MAX, max: ENERGY_MAX, lastRegenAt: now };
}

export function createInitialVip(): VipState {
  return {
    active: false,
    expiresAt: null,
    bannerAdsRemoved: false,
    extraBuilderSlot: false,
    theme: 'classic_night',
    ownedCosmetics: [],
    crestFrame: 'default',
    trophyPedestal: 'default',
    heritagePinstripeEquipped: false,
  };
}

export function createDailyQuests(dayKey: string): DailyQuest[] {
  return [
    {
      id: `q_match_${dayKey}`,
      title: 'Play 2 Club or Scrimmage Matches',
      type: 'match',
      target: 2,
      progress: 0,
      rewardCash: 140_000,
      rewardTokens: 12,
      claimed: false,
    },
    {
      id: `q_train_${dayKey}`,
      title: 'Run 3 Training Drills or Sessions',
      type: 'train',
      target: 3,
      progress: 0,
      rewardCash: 95_000,
      rewardTokens: 10,
      claimed: false,
    },
    {
      id: `q_pvp_${dayKey}`,
      title: 'Challenge 1 Online PvP Club',
      type: 'pvp',
      target: 1,
      progress: 0,
      rewardCash: 180_000,
      rewardTokens: 15,
      claimed: false,
    },
  ];
}

export function createInitialDaily(now: number): DailyState {
  const dayKey = getDayKey(now);
  return {
    dayKey,
    streak: 1,
    loginClaimed: false,
    adsWatchedToday: 0,
    energyAdsWatchedToday: 0,
    adCardClaimsToday: {},
    claimedAdMilestones: [],
    maxAdsPerDay: MAX_REWARDED_ADS_PER_DAY,
    quests: createDailyQuests(dayKey),
  };
}

export function syncEnergy(state: FranchiseState, now: number): FranchiseState {
  const energy = state.energy ?? createInitialEnergy(now);
  if (energy.current >= energy.max) return state;
  const interval = state.vip?.active ? VIP_ENERGY_REGEN_MS : ENERGY_REGEN_MS;
  const elapsed = Math.max(0, now - energy.lastRegenAt);
  const gained = Math.floor(elapsed / interval);
  if (gained <= 0) return state;

  const nextCurrent = Math.min(energy.max, energy.current + gained);
  const nextLastRegenAt =
    nextCurrent >= energy.max ? now : energy.lastRegenAt + gained * interval;

  return {
    ...state,
    energy: { ...energy, current: nextCurrent, lastRegenAt: nextLastRegenAt },
  };
}

export function getNextEnergyMs(state: FranchiseState, now: number): number {
  const energy = state.energy;
  if (!energy || energy.current >= energy.max) return 0;
  const interval = state.vip?.active ? VIP_ENERGY_REGEN_MS : ENERGY_REGEN_MS;
  return Math.max(0, energy.lastRegenAt + interval - now);
}

export function consumeMatchEnergy(
  state: FranchiseState,
  cost: number,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const synced = syncEnergy(state, now);
  if (synced.devFastMode) return { ok: true, state: synced };
  if (synced.energy.current < cost) {
    return {
      ok: false,
      reason: 'Not enough Match Energy! Watch a Rewarded Broadcast (+2) or refill in Club Store.',
      state: synced,
    };
  }
  const wasFull = synced.energy.current >= synced.energy.max;
  return {
    ok: true,
    state: {
      ...synced,
      energy: {
        ...synced.energy,
        current: synced.energy.current - cost,
        lastRegenAt: wasFull ? now : synced.energy.lastRegenAt,
      },
      updatedAt: now,
    },
  };
}

export function syncDailyState(state: FranchiseState, now: number): FranchiseState {
  const today = getDayKey(now);
  if (state.daily && state.daily.dayKey === today) return state;
  const nextStreak = state.daily ? Math.min(7, state.daily.streak + 1) : 1;
  return {
    ...state,
    daily: {
      dayKey: today,
      streak: nextStreak,
      loginClaimed: false,
      adsWatchedToday: 0,
      energyAdsWatchedToday: 0,
      adCardClaimsToday: {},
      claimedAdMilestones: [],
      maxAdsPerDay: MAX_REWARDED_ADS_PER_DAY,
      quests: createDailyQuests(today),
    },
  };
}

export function claimDailyLoginReward(
  state: FranchiseState,
  now: number
): { ok: boolean; reason?: string; cash?: number; tokens?: number; state: FranchiseState } {
  const synced = syncDailyState(state, now);
  if (synced.daily.loginClaimed) {
    return { ok: false, reason: 'Today’s login bonus has already been claimed.', state: synced };
  }
  const day = clamp(synced.daily.streak, 1, 7);
  const cash = 85_000 + (day - 1) * 50_000;
  const tokens = 6 + (day - 1) * 4;
  const supplies = { ...(synced.supplies ?? createInitialSupplies()) };
  supplies.restPacks += 2;
  supplies.moralePacks += 1;

  return {
    ok: true,
    cash,
    tokens,
    state: {
      ...synced,
      treasury: synced.treasury + cash,
      tokens: synced.tokens + tokens,
      supplies,
      daily: { ...synced.daily, loginClaimed: true },
      updatedAt: now,
    },
  };
}

export function recordQuestProgress(
  state: FranchiseState,
  type: DailyQuest['type'],
  delta = 1
): FranchiseState {
  if (!state.daily) return state;
  let changed = false;
  const nextQuests = state.daily.quests.map((q) => {
    if (q.type !== type || q.claimed || q.progress >= q.target) return q;
    changed = true;
    return { ...q, progress: Math.min(q.target, q.progress + delta) };
  });
  if (!changed) return state;
  return { ...state, daily: { ...state.daily, quests: nextQuests } };
}

export function claimDailyQuest(
  state: FranchiseState,
  questId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState; quest?: DailyQuest } {
  const quest = state.daily.quests.find((q) => q.id === questId);
  if (!quest) return { ok: false, reason: 'Quest not found.', state };
  if (quest.claimed) return { ok: false, reason: 'Already claimed.', state };
  if (quest.progress < quest.target) return { ok: false, reason: 'Quest not yet complete.', state };

  return {
    ok: true,
    quest,
    state: {
      ...state,
      treasury: state.treasury + quest.rewardCash,
      tokens: state.tokens + quest.rewardTokens,
      seasonPass: {
        ...(state.seasonPass ?? createInitialSeasonPass()),
        xp: (state.seasonPass?.xp ?? 0) + 80,
      },
      daily: {
        ...state.daily,
        quests: state.daily.quests.map((q) => (q.id === questId ? { ...q, claimed: true } : q)),
      },
      updatedAt: now,
    },
  };
}

const PER_CARD_CAPPED_AD_TYPES = new Set<RewardedAdType>([
  'rest_pack_bundle',
  'energy_refill',
  'free_tokens',
  'sponsor_double',
  'free_scout',
]);

export function getAdCardClaimsToday(state: FranchiseState, rewardType: RewardedAdType): number {
  const fromMap = state.daily.adCardClaimsToday?.[rewardType];
  if (typeof fromMap === 'number') return fromMap;
  if (rewardType === 'energy_refill') return state.daily.energyAdsWatchedToday ?? 0;
  return 0;
}

export function getAdCardRemainingClaims(state: FranchiseState, rewardType: RewardedAdType): number {
  const globalLeft = Math.max(0, state.daily.maxAdsPerDay - state.daily.adsWatchedToday);
  if (!PER_CARD_CAPPED_AD_TYPES.has(rewardType)) return globalLeft;
  const cardLeft = Math.max(0, MAX_AD_CLAIMS_PER_CARD - getAdCardClaimsToday(state, rewardType));
  return Math.min(globalLeft, cardLeft);
}

export function claimDailyAdMilestone(
  state: FranchiseState,
  threshold: 2 | 5 | 8,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const synced = syncDailyState(state, now);
  const spec = DAILY_AD_MILESTONES.find((m) => m.threshold === threshold);
  if (!spec) return { ok: false, reason: 'Invalid broadcast milestone.', state: synced };
  const claimed = synced.daily.claimedAdMilestones ?? [];
  if (claimed.includes(threshold)) {
    return { ok: false, reason: 'Milestone already claimed today.', state: synced };
  }
  if (synced.daily.adsWatchedToday < threshold) {
    return {
      ok: false,
      reason: `Claim ${threshold - synced.daily.adsWatchedToday} more daily broadcast(s) to unlock ${spec.label}.`,
      state: synced,
    };
  }

  const supplies = { ...(synced.supplies ?? createInitialSupplies()) };
  let tokens = synced.tokens;
  let academy = synced.academy;

  if (spec.rewardKind === 'recovery_kits') {
    supplies.restPacks += spec.amount;
  } else if (spec.rewardKind === 'tokens') {
    tokens += spec.amount;
  } else if (spec.rewardKind === 'scout_ticket') {
    const added = createDivisionYouthProspects(synced, synced.activeSportId, spec.amount, now, rng);
    academy = {
      ...(academy ?? { prospects: [], nextScoutingAt: now, matchesSinceScout: 0 }),
      prospects: [...added, ...(academy?.prospects ?? [])].slice(0, 8),
    };
  }

  return {
    ok: true,
    summary: `Daily Broadcast Milestone (${threshold}/8): ${spec.label} claimed!`,
    state: {
      ...synced,
      tokens,
      supplies,
      academy,
      daily: {
        ...synced.daily,
        claimedAdMilestones: [...claimed, threshold],
      },
      updatedAt: now,
    },
  };
}

export function applyRewardedAdGrant(
  state: FranchiseState,
  rewardType: RewardedAdType,
  now: number,
  targetFacilityId?: FacilityId
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const synced = syncDailyState(syncEnergy(state, now), now);
  if (synced.daily.adsWatchedToday >= synced.daily.maxAdsPerDay) {
    return {
      ok: false,
      reason: `Daily rewarded broadcast limit reached (${synced.daily.maxAdsPerDay}/${synced.daily.maxAdsPerDay}).`,
      state: synced,
    };
  }

  const cardClaims = getAdCardClaimsToday(synced, rewardType);
  if (PER_CARD_CAPPED_AD_TYPES.has(rewardType) && cardClaims >= MAX_AD_CLAIMS_PER_CARD) {
    return {
      ok: false,
      reason: `Daily limit reached for this reward (${MAX_AD_CLAIMS_PER_CARD}/${MAX_AD_CLAIMS_PER_CARD}). Resets tomorrow!`,
      state: synced,
    };
  }

  let working = synced;
  let summary = '';

  switch (rewardType) {
    case 'energy_refill': {
      working = {
        ...working,
        energy: { ...working.energy, current: Math.min(working.energy.max + 2, working.energy.current + 2) },
      };
      summary = `+2 Match Energy restored! (${cardClaims + 1}/${MAX_AD_CLAIMS_PER_CARD} today)`;
      break;
    }
    case 'rest_pack_bundle': {
      const supplies = { ...(working.supplies ?? createInitialSupplies()) };
      supplies.restPacks += 3;
      supplies.moralePacks += 2;
      working = { ...working, supplies };
      summary = '+3 Recovery Kits & +2 Morale Boosts credited!';
      break;
    }
    case 'facility_speedup': {
      if (!targetFacilityId) return { ok: false, reason: 'Select an upgrading facility first.', state: synced };
      const res = speedUpFacilityUpgrade(working, targetFacilityId, AD_SPEEDUP_MS, 0, now);
      if (!res.ok) return { ok: false, reason: res.reason, state: synced };
      working = res.state;
      summary = res.completedNow
        ? 'Facility construction finished immediately!'
        : 'Construction timer reduced by 30 minutes!';
      break;
    }
    case 'sponsor_double': {
      const bonus = working.sponsor.payoutPerClaim;
      working = { ...working, treasury: working.treasury + bonus };
      summary = `Sponsor Broadcast Bonus collected: +€${bonus.toLocaleString()}!`;
      break;
    }
    case 'free_tokens': {
      working = { ...working, tokens: working.tokens + 8 };
      summary = '+8 Club Tokens credited!';
      break;
    }
    case 'free_scout': {
      working = {
        ...working,
        transferMarket: {
          ...working.transferMarket,
          targets: generateTransferPool(working.unlockedSports, working.prestige, now),
          nextRefreshAt: now + MARKET_REFRESH_MS,
        },
      };
      summary = 'Transfer Market refreshed for free!';
      break;
    }
  }

  const nextCardClaims: Partial<Record<RewardedAdType, number>> = {
    ...(working.daily.adCardClaimsToday ?? {}),
    [rewardType]: cardClaims + 1,
  };

  return {
    ok: true,
    summary,
    state: {
      ...working,
      daily: {
        ...working.daily,
        adsWatchedToday: working.daily.adsWatchedToday + 1,
        energyAdsWatchedToday:
          (working.daily.energyAdsWatchedToday ?? 0) + (rewardType === 'energy_refill' ? 1 : 0),
        adCardClaimsToday: nextCardClaims,
      },
      updatedAt: now,
    },
  };
}

const COSMETIC_THEME_MAP: Partial<Record<StoreSkuId, { theme: StadiumThemeId; cost: number; label: string }>> = {
  theme_champions_gold: { theme: 'champions_gold', cost: 60, label: 'Champions Gold 3D Floodlights' },
  theme_cyber_arena: { theme: 'cyber_arena', cost: 60, label: 'Electric Cyan 3D Night Arena' },
  theme_sunset_derby: { theme: 'sunset_derby', cost: 75, label: 'Sunset Derby 3D Lighting' },
};

export function isCosmeticOwned(state: FranchiseState, sku: StoreSkuId): boolean {
  const owned = state.vip.ownedCosmetics ?? [];
  if (owned.includes(sku)) return true;
  if (sku === 'theme_champions_gold') return state.vip.theme === 'champions_gold';
  if (sku === 'theme_cyber_arena') return state.vip.theme === 'cyber_arena';
  if (sku === 'theme_sunset_derby') return state.vip.theme === 'sunset_derby';
  if (sku === 'cosmetic_obsidian_pedestal') return state.vip.trophyPedestal === 'obsidian_gold';
  if (sku === 'cosmetic_heritage_pinstripe') return Boolean(state.vip.heritagePinstripeEquipped);
  return false;
}

export function isCosmeticEquipped(state: FranchiseState, sku: StoreSkuId): boolean {
  if (sku === 'theme_champions_gold') return state.vip.theme === 'champions_gold';
  if (sku === 'theme_cyber_arena') return state.vip.theme === 'cyber_arena';
  if (sku === 'theme_sunset_derby') return state.vip.theme === 'sunset_derby';
  if (sku === 'cosmetic_obsidian_pedestal') return state.vip.trophyPedestal === 'obsidian_gold';
  if (sku === 'cosmetic_heritage_pinstripe') return Boolean(state.vip.heritagePinstripeEquipped);
  return false;
}

export function applyStorePurchase(
  state: FranchiseState,
  sku: StoreSkuId,
  now: number,
  chosenSportId?: SportId,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; summary?: string; signedAthlete?: Athlete; state: FranchiseState } {
  const synced = syncEnergy(state, now);
  const supplies = { ...(synced.supplies ?? createInitialSupplies()) };

  switch (sku) {
    case 'season_pass_premium': {
      const pass = synced.seasonPass ?? createInitialSeasonPass();
      if (pass.premiumUnlocked) {
        return { ok: false, reason: 'Premium Season Pass is already active!', state: synced };
      }
      return {
        ok: true,
        summary: 'President’s Road Premium Pass unlocked! Claim your 12-tier rewards & High-POT contracts!',
        state: {
          ...synced,
          seasonPass: { ...pass, premiumUnlocked: true, xp: pass.xp + 120 },
          updatedAt: now,
        },
      };
    }

    case 'vip_chairman_monthly':
      return {
        ok: true,
        summary:
          'VIP Manager Convenience Pass activated! Instant ad-free claims, 2nd Builder, extra tactical slots & +120 Tokens.',
        state: {
          ...synced,
          tokens: synced.tokens + 120,
          vip: {
            ...synced.vip,
            active: true,
            expiresAt: now + 30 * 24 * 60 * 60_000,
            bannerAdsRemoved: true,
            extraBuilderSlot: true,
            extraTacticalSlots: 3,
          },
          updatedAt: now,
        },
      };

    case 'club_identity_cosmetics':
      if (synced.vip.cosmeticsUnlocked) {
        return {
          ok: false,
          reason: 'Club Identity & Cosmetics Pack is already unlocked!',
          state: synced,
        };
      }
      return {
        ok: true,
        summary:
          'Club Identity & Cosmetics Pack unlocked! Custom Kit Patterns, Prestige Crest Frames & Animated Arena Banners active.',
        state: {
          ...synced,
          vip: {
            ...synced.vip,
            cosmeticsUnlocked: true,
            crestFrame: 'prestige_gold',
          },
          updatedAt: now,
        },
      };

    case 'academy_scout_tickets': {
      const sportId = chosenSportId && synced.sports[chosenSportId] ? chosenSportId : synced.activeSportId;
      const cfg = getSportConfig(sportId);
      const newProspects = createDivisionYouthProspects(synced, sportId, 3, now, rng);
      const mergedProspects = [...newProspects, ...(synced.academy?.prospects ?? [])].slice(0, 8);
      return {
        ok: true,
        summary: `3 ${cfg.shortName} Youth Academy Scout Reports added to your Youth Academy!`,
        state: {
          ...synced,
          academy: {
            ...(synced.academy ?? { prospects: [], nextScoutingAt: now, matchesSinceScout: 0 }),
            prospects: mergedProspects,
          },
          updatedAt: now,
        },
      };
    }

    case 'prodigy_academy_contract': {
      const caps = getNormalizedSeasonCaps(synced);
      if (caps.prodigyContractsBought >= PRODIGY_CONTRACT_SEASON_CAP) {
        return {
          ok: false,
          reason: 'Prodigy Academy Contract already claimed this season (resets next season).',
          state: synced,
        };
      }
      const sportId = chosenSportId && synced.sports[chosenSportId] ? chosenSportId : synced.activeSportId;
      const div = synced.sports[sportId];
      const cfg = getSportConfig(sportId);
      if (!div) return { ok: false, reason: 'Selected division is not unlocked.', state: synced };
      if (div.roster.length >= cfg.maxSquadSize) {
        return {
          ok: false,
          reason: `${cfg.shortName} squad cap full (${div.roster.length}/${cfg.maxSquadSize}). Free 1 slot first.`,
          state: synced,
        };
      }
      const prospect = generateHighPotContractAthlete(
        synced,
        sportId,
        { potMin: 86, potMax: 92, guaranteeTrait: true },
        rng
      );
      return {
        ok: true,
        signedAthlete: prospect,
        summary: `PRODIGY SIGNED! ${prospect.name} (U19 · ${prospect.overall} OVR / ${prospect.potential} POT) joined ${cfg.shortName}!`,
        state: {
          ...synced,
          prestige: synced.prestige + 15,
          storeSeasonCaps: {
            ...caps,
            prodigyContractsBought: caps.prodigyContractsBought + 1,
          },
          sports: { ...synced.sports, [sportId]: { ...div, roster: [...div.roster, prospect] } },
          updatedAt: now,
        },
      };
    }

    case 'elite_youth_trialist': {
      const caps = getNormalizedSeasonCaps(synced);
      if (caps.eliteTrialistsBought >= ELITE_TRIALIST_SEASON_CAP) {
        return {
          ok: false,
          reason: 'Season cap reached for Elite Youth Trialist (2/2 claimed this season).',
          state: synced,
        };
      }
      if (synced.tokens < 300) {
        return { ok: false, reason: 'Need 300 Club Tokens.', state: synced };
      }
      const sportId = chosenSportId && synced.sports[chosenSportId] ? chosenSportId : synced.activeSportId;
      const div = synced.sports[sportId];
      const cfg = getSportConfig(sportId);
      if (!div) return { ok: false, reason: 'Selected division is not unlocked.', state: synced };
      if (div.roster.length >= cfg.maxSquadSize) {
        return {
          ok: false,
          reason: `${cfg.shortName} squad cap full (${div.roster.length}/${cfg.maxSquadSize}). Free 1 slot first.`,
          state: synced,
        };
      }
      const prospect = generateHighPotContractAthlete(
        synced,
        sportId,
        { potMin: 86, potMax: 92, guaranteeTrait: true },
        rng
      );
      return {
        ok: true,
        signedAthlete: prospect,
        summary: `ELITE TRIALIST SIGNED! ${prospect.name} (U19 · ${prospect.overall} OVR / ${prospect.potential} POT) joined ${cfg.shortName}!`,
        state: {
          ...synced,
          tokens: synced.tokens - 300,
          prestige: synced.prestige + 15,
          storeSeasonCaps: {
            ...caps,
            eliteTrialistsBought: caps.eliteTrialistsBought + 1,
          },
          sports: { ...synced.sports, [sportId]: { ...div, roster: [...div.roster, prospect] } },
          updatedAt: now,
        },
      };
    }

    case 'star_signing_pack': {
      const sportId = synced.activeSportId;
      const div = synced.sports[sportId];
      const cfg = getSportConfig(sportId);
      if (!div || div.roster.length >= cfg.maxSquadSize) {
        return { ok: false, reason: `${cfg.shortName} squad cap full. Free 1 slot first.`, state: synced };
      }
      const star = generateAthlete({
        sportId,
        targetOverall: rng.int(80, 85),
        age: rng.int(22, 26),
        potentialBoost: rng.int(4, 9),
        rng,
      });
      star.specialAbility = pickDefaultAbilityForPosition(star.position);
      star.condition = 100;
      star.morale = 95;
      return {
        ok: true,
        signedAthlete: star,
        summary: `ELITE SIGNING! ${star.name} (${star.overall} OVR, ${star.position}) joined ${cfg.shortName}!`,
        state: {
          ...synced,
          prestige: synced.prestige + 30,
          sports: { ...synced.sports, [sportId]: { ...div, roster: [...div.roster, star] } },
          updatedAt: now,
        },
      };
    }

    case 'wonderkid_pack': {
      const sportId = synced.activeSportId;
      const div = synced.sports[sportId];
      const cfg = getSportConfig(sportId);
      if (!div || div.roster.length >= cfg.maxSquadSize) {
        return { ok: false, reason: `${cfg.shortName} squad cap full. Free 1 slot first.`, state: synced };
      }
      const kid = generateAthlete({
        sportId,
        targetOverall: rng.int(68, 73),
        age: 18,
        potentialBoost: rng.int(22, 26),
        rng,
      });
      kid.specialAbility = pickDefaultAbilityForPosition(kid.position);
      kid.condition = 100;
      return {
        ok: true,
        signedAthlete: kid,
        summary: `WONDERKID SIGNED! ${kid.name} (Age 18, ${kid.overall} OVR / ${kid.potential} POT) joined ${cfg.shortName}!`,
        state: {
          ...synced,
          prestige: synced.prestige + 20,
          sports: { ...synced.sports, [sportId]: { ...div, roster: [...div.roster, kid] } },
          updatedAt: now,
        },
      };
    }

    case 'supplies_mega_kit':
      supplies.restPacks += 15;
      supplies.moralePacks += 12;
      supplies.medicalKits += 6;
      return {
        ok: true,
        summary: 'Added 15 Recovery Kits, 12 Morale Boosts & 6 Med-Lab Packs!',
        state: { ...synced, supplies, updatedAt: now },
      };

    case 'tokens_starter':
      return {
        ok: true,
        summary: '+100 Club Tokens added!',
        state: { ...synced, tokens: synced.tokens + 100, updatedAt: now },
      };

    case 'tokens_director':
      return {
        ok: true,
        summary: '+580 Club Tokens added (+15% bonus value)!',
        state: { ...synced, tokens: synced.tokens + 580, updatedAt: now },
      };

    case 'tokens_president':
      return {
        ok: true,
        summary: '+1,775 Club Tokens added (+35% bonus value)!',
        state: { ...synced, tokens: synced.tokens + 1775, updatedAt: now },
      };

    case 'bundle_campus_starter': {
      const cashGrant = getCampusWarChestTreasury(synced);
      const dynastyTier = Math.max(1, getDynastyRank(synced).current.tier);
      // Apply 24h Campus Rush to active upgrading facility, or bank a 24h Rush charge if none active
      const activeUpgrades = (Object.keys(synced.facilities) as FacilityId[]).filter(
        (fid) => Boolean(synced.facilities[fid]?.upgradeEndsAt)
      );
      let working = synced;
      let rushNote = '+1× 24h Campus Rush banked';
      if (activeUpgrades.length > 0) {
        const rushed = speedUpFacilityUpgrade(working, activeUpgrades[0], CAMPUS_RUSH_24H_MS, 0, now);
        if (rushed.ok) {
          working = rushed.state;
          rushNote = rushed.completedNow
            ? 'Active Campus upgrade completed instantly (24h Rush)!'
            : '24h shaved off active Campus upgrade!';
        }
      } else {
        working = { ...working, campusRushCharges: (working.campusRushCharges ?? 0) + 1 };
      }
      return {
        ok: true,
        summary: `War Chest (Dynasty Tier ${dynastyTier}): +€${(cashGrant / 1_000_000).toFixed(1)}M Treasury, +200 Tokens, Full Energy & ${rushNote}`,
        state: {
          ...working,
          treasury: working.treasury + cashGrant,
          tokens: working.tokens + 200,
          energy: { ...working.energy, current: working.energy.max, lastRegenAt: now },
          updatedAt: now,
        },
      };
    }

    case 'pack_energy_medical': {
      if (synced.tokens < 25) return { ok: false, reason: 'Need 25 Club Tokens.', state: synced };
      supplies.restPacks += 4;
      const nextSports = { ...synced.sports };
      for (const sportId of synced.unlockedSports) {
        const div = nextSports[sportId];
        if (!div) continue;
        nextSports[sportId] = {
          ...div,
          roster: div.roster.map((a) => ({
            ...a,
            morale: clamp(a.morale + 12, 40, 100),
            condition: clamp((a.condition ?? 85) + 12, 30, 100),
          })),
        };
      }
      return {
        ok: true,
        summary: 'Full 5/5 Energy, +4 Recovery Kits & +12% Squad Condition/Morale applied!',
        state: {
          ...synced,
          tokens: synced.tokens - 25,
          supplies,
          energy: { ...synced.energy, current: synced.energy.max, lastRegenAt: now },
          sports: nextSports,
          updatedAt: now,
        },
      };
    }

    case 'theme_champions_gold':
    case 'theme_cyber_arena':
    case 'theme_sunset_derby': {
      const cfg = COSMETIC_THEME_MAP[sku]!;
      const alreadyOwned = isCosmeticOwned(synced, sku);
      const alreadyEquipped = synced.vip.theme === cfg.theme;

      if (alreadyOwned) {
        const nextTheme: StadiumThemeId = alreadyEquipped ? 'classic_night' : cfg.theme;
        return {
          ok: true,
          summary: alreadyEquipped
            ? 'Switched back to Classic Night 3D Lighting.'
            : `${cfg.label} equipped!`,
          state: {
            ...synced,
            vip: {
              ...synced.vip,
              theme: nextTheme,
              ownedCosmetics: Array.from(new Set([...(synced.vip.ownedCosmetics ?? []), sku])),
            },
            updatedAt: now,
          },
        };
      }

      if (synced.tokens < cfg.cost) {
        return { ok: false, reason: `Need ${cfg.cost} Club Tokens.`, state: synced };
      }
      return {
        ok: true,
        summary: `${cfg.label} unlocked and equipped!`,
        state: {
          ...synced,
          tokens: synced.tokens - cfg.cost,
          vip: {
            ...synced.vip,
            theme: cfg.theme,
            ownedCosmetics: Array.from(new Set([...(synced.vip.ownedCosmetics ?? []), sku])),
          },
          updatedAt: now,
        },
      };
    }

    case 'cosmetic_obsidian_pedestal': {
      const alreadyOwned = isCosmeticOwned(synced, sku);
      const alreadyEquipped = synced.vip.trophyPedestal === 'obsidian_gold';
      if (alreadyOwned) {
        const nextPedestal = alreadyEquipped ? 'default' : 'obsidian_gold';
        return {
          ok: true,
          summary: alreadyEquipped
            ? 'Switched back to Standard Trophy Pedestal.'
            : 'Obsidian Gold Trophy Pedestal equipped in your 3D Museum!',
          state: {
            ...synced,
            vip: {
              ...synced.vip,
              trophyPedestal: nextPedestal,
              ownedCosmetics: Array.from(new Set([...(synced.vip.ownedCosmetics ?? []), sku])),
            },
            updatedAt: now,
          },
        };
      }
      if (synced.tokens < 90) return { ok: false, reason: 'Need 90 Club Tokens.', state: synced };
      return {
        ok: true,
        summary: 'Obsidian Gold Trophy Pedestal unlocked & equipped in your 3D Museum!',
        state: {
          ...synced,
          tokens: synced.tokens - 90,
          vip: {
            ...synced.vip,
            trophyPedestal: 'obsidian_gold',
            ownedCosmetics: Array.from(new Set([...(synced.vip.ownedCosmetics ?? []), sku])),
          },
          updatedAt: now,
        },
      };
    }

    case 'cosmetic_heritage_pinstripe': {
      const alreadyOwned = isCosmeticOwned(synced, sku);
      const alreadyEquipped = Boolean(synced.vip.heritagePinstripeEquipped);
      const applyKitPattern = (equip: boolean) => {
        if (!synced.club.kits) return synced.club;
        return {
          ...synced.club,
          kits: {
            ...synced.club.kits,
            home: {
              ...synced.club.kits.home,
              pattern: equip ? ('stripes' as const) : ('solid' as const),
            },
          },
        };
      };
      if (alreadyOwned) {
        const nextEquipped = !alreadyEquipped;
        return {
          ok: true,
          summary: nextEquipped
            ? 'Heritage Pinstripe Kit Pattern equipped!'
            : 'Heritage Pinstripe Kit Pattern unequipped.',
          state: {
            ...synced,
            club: applyKitPattern(nextEquipped),
            vip: {
              ...synced.vip,
              heritagePinstripeEquipped: nextEquipped,
              ownedCosmetics: Array.from(new Set([...(synced.vip.ownedCosmetics ?? []), sku])),
            },
            updatedAt: now,
          },
        };
      }
      if (synced.tokens < 120) return { ok: false, reason: 'Need 120 Club Tokens.', state: synced };
      return {
        ok: true,
        summary: 'Heritage Pinstripe Kit Pattern unlocked & equipped!',
        state: {
          ...synced,
          tokens: synced.tokens - 120,
          club: applyKitPattern(true),
          vip: {
            ...synced.vip,
            heritagePinstripeEquipped: true,
            ownedCosmetics: Array.from(new Set([...(synced.vip.ownedCosmetics ?? []), sku])),
          },
          updatedAt: now,
        },
      };
    }
  }
}
