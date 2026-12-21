import type {
  DailyQuest,
  DailyState,
  EnergyState,
  FacilityId,
  FranchiseState,
  RewardedAdType,
  StoreSkuId,
  VipState,
} from '../types/game';
import { speedUpFacilityUpgrade } from './facilities';
import { generateTransferPool, MARKET_REFRESH_MS } from './transfers';
import { clamp } from './rng';

export const ENERGY_MAX = 5;
export const ENERGY_REGEN_MS = 15 * 60_000; // 15 min per Match Energy
export const VIP_ENERGY_REGEN_MS = 12 * 60_000; // 12 min with VIP Pass
export const MAX_REWARDED_ADS_PER_DAY = 6;
export const AD_SPEEDUP_MS = 30 * 60_000; // -30 min campus timer per Rewarded Ad

export interface StoreProduct {
  sku: StoreSkuId;
  title: string;
  subtitle: string;
  priceLabel: string;
  badge?: string;
  category: 'tokens' | 'vip' | 'bundles' | 'cosmetics';
  tokenGrant?: number;
  cashGrant?: number;
}

export const STORE_PRODUCTS: StoreProduct[] = [
  {
    sku: 'vip_chairman_monthly',
    title: 'VIP Chairman Pass',
    subtitle: 'Removes banner ads · 2nd Campus Builder slot · Faster Energy regen · +120 Tokens',
    priceLabel: '€4.99 / mo',
    badge: 'Best Value',
    category: 'vip',
    tokenGrant: 120,
  },
  {
    sku: 'tokens_starter',
    title: 'Starter Token Pouch',
    subtitle: '80 Club Tokens for instant speedups, energy refills, and scout refreshes',
    priceLabel: '€0.99',
    category: 'tokens',
    tokenGrant: 80,
  },
  {
    sku: 'tokens_director',
    title: 'Director’s Vault',
    subtitle: '450 Club Tokens (+12% bonus value)',
    priceLabel: '€4.99',
    badge: 'Popular',
    category: 'tokens',
    tokenGrant: 450,
  },
  {
    sku: 'tokens_president',
    title: 'President’s Treasury Chest',
    subtitle: '1,350 Club Tokens (+25% bonus value)',
    priceLabel: '€12.99',
    category: 'tokens',
    tokenGrant: 1350,
  },
  {
    sku: 'bundle_campus_starter',
    title: 'Campus Expansion Bundle',
    subtitle: '+€650,000 Club Treasury + 150 Club Tokens + Full Energy Refill',
    priceLabel: '€2.99',
    badge: 'Starter Deal',
    category: 'bundles',
    tokenGrant: 150,
    cashGrant: 650_000,
  },
  {
    sku: 'pack_energy_medical',
    title: 'Matchday Medical & Stamina Kit',
    subtitle: 'Full 5/5 Match Energy + +12% Morale boost across every unlocked division',
    priceLabel: '25 Tokens',
    category: 'bundles',
  },
  {
    sku: 'theme_champions_gold',
    title: 'Champions Gold Floodlights',
    subtitle: 'Unlock warm golden Champions-night lighting in the 3D Broadcast Stadium',
    priceLabel: '60 Tokens',
    category: 'cosmetics',
  },
  {
    sku: 'theme_cyber_arena',
    title: 'Electric Cyan Night Arena',
    subtitle: 'Unlock crisp cyan-lit modern stadium atmosphere in the 3D Match Engine',
    priceLabel: '60 Tokens',
    category: 'cosmetics',
  },
];

export function getDayKey(now: number): string {
  const d = new Date(now);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate()
  ).padStart(2, '0')}`;
}

export function createInitialEnergy(now: number): EnergyState {
  return {
    current: ENERGY_MAX,
    max: ENERGY_MAX,
    lastRegenAt: now,
  };
}

export function createInitialVip(): VipState {
  return {
    active: false,
    expiresAt: null,
    bannerAdsRemoved: false,
    extraBuilderSlot: false,
    theme: 'classic_night',
  };
}

export function createDailyQuests(dayKey: string): DailyQuest[] {
  return [
    {
      id: `q_match_${dayKey}`,
      title: 'Play 2 Club Fixtures',
      type: 'match',
      target: 2,
      progress: 0,
      rewardCash: 120_000,
      rewardTokens: 10,
      claimed: false,
    },
    {
      id: `q_train_${dayKey}`,
      title: 'Complete 3 Training Drills',
      type: 'train',
      target: 3,
      progress: 0,
      rewardCash: 85_000,
      rewardTokens: 8,
      claimed: false,
    },
    {
      id: `q_pvp_${dayKey}`,
      title: 'Challenge 1 Online PvP Club',
      type: 'pvp',
      target: 1,
      progress: 0,
      rewardCash: 160_000,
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
    maxAdsPerDay: MAX_REWARDED_ADS_PER_DAY,
    quests: createDailyQuests(dayKey),
  };
}

export function syncEnergy(state: FranchiseState, now: number): FranchiseState {
  const energy = state.energy ?? createInitialEnergy(now);
  if (energy.current >= energy.max) {
    return state;
  }
  const interval = state.vip?.active ? VIP_ENERGY_REGEN_MS : ENERGY_REGEN_MS;
  const elapsed = Math.max(0, now - energy.lastRegenAt);
  const gained = Math.floor(elapsed / interval);
  if (gained <= 0) return state;

  const nextCurrent = Math.min(energy.max, energy.current + gained);
  const nextLastRegenAt =
    nextCurrent >= energy.max ? now : energy.lastRegenAt + gained * interval;

  return {
    ...state,
    energy: {
      ...energy,
      current: nextCurrent,
      lastRegenAt: nextLastRegenAt,
    },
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
  if (synced.devFastMode) {
    return { ok: true, state: synced };
  }
  if (synced.energy.current < cost) {
    return {
      ok: false,
      reason: 'Not enough Match Energy! Wait for regen, watch a Rewarded Ad (+2), or refill in Club Store.',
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
  if (state.daily && state.daily.dayKey === today) {
    return state;
  }
  const nextStreak = state.daily ? Math.min(7, state.daily.streak + 1) : 1;
  return {
    ...state,
    daily: {
      dayKey: today,
      streak: nextStreak,
      loginClaimed: false,
      adsWatchedToday: 0,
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
  const cash = 75_000 + (day - 1) * 45_000;
  const tokens = 5 + (day - 1) * 4;

  return {
    ok: true,
    cash,
    tokens,
    state: {
      ...synced,
      treasury: synced.treasury + cash,
      tokens: synced.tokens + tokens,
      daily: {
        ...synced.daily,
        loginClaimed: true,
      },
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
  return {
    ...state,
    daily: {
      ...state.daily,
      quests: nextQuests,
    },
  };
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
      daily: {
        ...state.daily,
        quests: state.daily.quests.map((q) => (q.id === questId ? { ...q, claimed: true } : q)),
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
      reason: `Daily rewarded ad limit reached (${synced.daily.maxAdsPerDay}/${synced.daily.maxAdsPerDay}). Resets tomorrow.`,
      state: synced,
    };
  }

  let working = synced;
  let summary = '';

  switch (rewardType) {
    case 'energy_refill': {
      const nextEnergy = Math.min(working.energy.max + 2, working.energy.current + 2);
      working = {
        ...working,
        energy: { ...working.energy, current: nextEnergy },
      };
      summary = '+2 Match Energy restored!';
      break;
    }
    case 'facility_speedup': {
      if (!targetFacilityId) {
        return { ok: false, reason: 'Select an upgrading facility first.', state: synced };
      }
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
      working = {
        ...working,
        treasury: working.treasury + bonus,
      };
      summary = `2× Sponsor Bonus collected: +€${bonus.toLocaleString()}!`;
      break;
    }
    case 'free_tokens': {
      working = {
        ...working,
        tokens: working.tokens + 8,
      };
      summary = '+8 Club Tokens credited!';
      break;
    }
    case 'free_scout': {
      working = {
        ...working,
        transferMarket: {
          targets: generateTransferPool(working.unlockedSports, working.prestige, now),
          nextRefreshAt: now + MARKET_REFRESH_MS,
        },
      };
      summary = 'Transfer Market refreshed for free!';
      break;
    }
  }

  return {
    ok: true,
    summary,
    state: {
      ...working,
      daily: {
        ...working.daily,
        adsWatchedToday: working.daily.adsWatchedToday + 1,
      },
      updatedAt: now,
    },
  };
}

export function applyStorePurchase(
  state: FranchiseState,
  sku: StoreSkuId,
  now: number
): { ok: boolean; reason?: string; summary?: string; state: FranchiseState } {
  const synced = syncEnergy(state, now);

  switch (sku) {
    case 'vip_chairman_monthly':
      return {
        ok: true,
        summary: 'VIP Chairman Pass activated! Banner ads removed, Builder #2 unlocked, +120 Tokens.',
        state: {
          ...synced,
          tokens: synced.tokens + 120,
          vip: {
            ...synced.vip,
            active: true,
            expiresAt: now + 30 * 24 * 60 * 60_000,
            bannerAdsRemoved: true,
            extraBuilderSlot: true,
          },
          updatedAt: now,
        },
      };

    case 'tokens_starter':
      return {
        ok: true,
        summary: '+80 Club Tokens added to your vault!',
        state: { ...synced, tokens: synced.tokens + 80, updatedAt: now },
      };

    case 'tokens_director':
      return {
        ok: true,
        summary: '+450 Club Tokens added to your vault!',
        state: { ...synced, tokens: synced.tokens + 450, updatedAt: now },
      };

    case 'tokens_president':
      return {
        ok: true,
        summary: '+1,350 Club Tokens added to your vault!',
        state: { ...synced, tokens: synced.tokens + 1350, updatedAt: now },
      };

    case 'bundle_campus_starter':
      return {
        ok: true,
        summary: 'Campus Starter Bundle claimed: +€650k, +150 Tokens & Full Energy!',
        state: {
          ...synced,
          treasury: synced.treasury + 650_000,
          tokens: synced.tokens + 150,
          energy: { ...synced.energy, current: synced.energy.max, lastRegenAt: now },
          updatedAt: now,
        },
      };

    case 'pack_energy_medical': {
      if (synced.tokens < 25) {
        return { ok: false, reason: 'Need 25 Club Tokens.', state: synced };
      }
      const nextSports = { ...synced.sports };
      for (const sportId of synced.unlockedSports) {
        const div = nextSports[sportId];
        if (!div) continue;
        nextSports[sportId] = {
          ...div,
          roster: div.roster.map((a) => ({ ...a, morale: clamp(a.morale + 12, 40, 100) })),
        };
      }
      return {
        ok: true,
        summary: 'Full 5/5 Match Energy & +12% Morale applied across all divisions!',
        state: {
          ...synced,
          tokens: synced.tokens - 25,
          energy: { ...synced.energy, current: synced.energy.max, lastRegenAt: now },
          sports: nextSports,
          updatedAt: now,
        },
      };
    }

    case 'theme_champions_gold':
    case 'theme_cyber_arena': {
      const targetTheme = sku === 'theme_champions_gold' ? 'champions_gold' : 'cyber_arena';
      if (synced.vip.theme === targetTheme) {
        return { ok: false, reason: 'This 3D Stadium Theme is already active.', state: synced };
      }
      if (synced.tokens < 60) {
        return { ok: false, reason: 'Need 60 Club Tokens.', state: synced };
      }
      return {
        ok: true,
        summary: 'New 3D Stadium Lighting Theme equipped!',
        state: {
          ...synced,
          tokens: synced.tokens - 60,
          vip: { ...synced.vip, theme: targetTheme },
          updatedAt: now,
        },
      };
    }
  }
}
