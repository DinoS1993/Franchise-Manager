import { getSportConfig } from '../data/sports';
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
import { generateAthlete } from './athlete';
import { createInitialSeasonPass, createInitialSupplies } from './clubOps';
import { speedUpFacilityUpgrade } from './facilities';
import { clamp, createRng } from './rng';
import { pickDefaultAbilityForPosition } from './tactics';
import { generateTransferPool, MARKET_REFRESH_MS } from './transfers';

export const ENERGY_MAX = 5;
export const ENERGY_REGEN_MS = 15 * 60_000;
export const VIP_ENERGY_REGEN_MS = 12 * 60_000;
export const MAX_REWARDED_ADS_PER_DAY = 8;
export const MAX_ENERGY_AD_REFILLS_PER_DAY = 3;
export const AD_SPEEDUP_MS = 30 * 60_000;

export interface StoreProduct {
  sku: StoreSkuId;
  title: string;
  subtitle: string;
  priceLabel: string;
  badge?: string;
  category: 'vip' | 'boosters' | 'tokens' | 'cosmetics';
  tokenGrant?: number;
  cashGrant?: number;
}

export const STORE_PRODUCTS: StoreProduct[] = [
  {
    sku: 'season_pass_premium',
    title: 'President’s Road — Premium Season Pass',
    subtitle: 'Unlocks all Premium Pass tiers: Cosmetic Crest Frames, Academy Scout Tickets, €800k Cash, 180 Tokens & 8 Rest Packs',
    priceLabel: '€7.99 / season',
    badge: 'Season Rewards',
    category: 'vip',
  },
  {
    sku: 'vip_chairman_monthly',
    title: 'VIP Manager Convenience Pass',
    subtitle: 'Ad-free reward claims · 2nd Campus Builder · Extra tactical preset slots & cosmetic stadium banners — zero stat inflation',
    priceLabel: '€4.99 / mo',
    badge: 'Best Value',
    category: 'vip',
    tokenGrant: 120,
  },
  {
    sku: 'club_identity_cosmetics',
    title: 'Club Identity & Cosmetics Pack',
    subtitle: 'Exclusive 3D stadium lighting themes, custom kit patterns, prestige crest frames & animated arena banners',
    priceLabel: '€3.99',
    badge: 'Cosmetic Pack',
    category: 'cosmetics',
  },
  {
    sku: 'academy_scout_tickets',
    title: 'Academy Scout Ticket Bundle',
    subtitle: '3 league-tier-capped Youth Academy scout tries matching your current division OVR tier (also earnable free via Quests)',
    priceLabel: '€2.99',
    badge: 'Fair Youth Scout',
    category: 'boosters',
  },
  {
    sku: 'supplies_mega_kit',
    title: 'Pro Conditioning & Morale Trunk',
    subtitle: '15 Green Rest Packs + 12 Blue Morale Packs + 6 Full-Squad Red Medical Kits',
    priceLabel: '€3.99',
    badge: 'Pro Manager Kit',
    category: 'boosters',
  },
  {
    sku: 'bundle_campus_starter',
    title: 'Campus Expansion War Chest',
    subtitle: '+€1,200,000 Club Treasury + 200 Club Tokens + Full Match Energy Refill',
    priceLabel: '€4.99',
    badge: 'Starter Deal',
    category: 'boosters',
    tokenGrant: 200,
    cashGrant: 1_200_000,
  },
  {
    sku: 'tokens_starter',
    title: 'Starter Token Pouch',
    subtitle: '100 Club Tokens for live auctions, Special Abilities, and instant construction',
    priceLabel: '€0.99',
    category: 'tokens',
    tokenGrant: 100,
  },
  {
    sku: 'tokens_director',
    title: 'Director’s Vault',
    subtitle: '550 Club Tokens (+15% bonus value)',
    priceLabel: '€4.99',
    badge: 'Popular',
    category: 'tokens',
    tokenGrant: 550,
  },
  {
    sku: 'tokens_president',
    title: 'President’s Sovereign Chest',
    subtitle: '1,650 Club Tokens (+35% bonus value)',
    priceLabel: '€12.99',
    category: 'tokens',
    tokenGrant: 1650,
  },
  {
    sku: 'pack_energy_medical',
    title: 'Matchday Medical & Stamina Kit',
    subtitle: 'Full 5/5 Match Energy + 4 Green Rest Packs + +12% Squad Morale across all sports',
    priceLabel: '25 Tokens',
    category: 'boosters',
  },
  {
    sku: 'theme_champions_gold',
    title: 'Champions Gold 3D Floodlights',
    subtitle: 'Warm golden Champions-night lighting in the 3D Broadcast Stadium',
    priceLabel: '60 Tokens',
    category: 'cosmetics',
  },
  {
    sku: 'theme_cyber_arena',
    title: 'Electric Cyan 3D Night Arena',
    subtitle: 'Crisp cyan-lit modern stadium atmosphere in the 3D Match Engine',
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
  return { current: ENERGY_MAX, max: ENERGY_MAX, lastRegenAt: now };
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
      reason: 'Not enough Match Energy! Watch a Rewarded Ad (+2) or refill in Club Store.',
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
      reason: `Daily rewarded ad limit reached (${synced.daily.maxAdsPerDay}/${synced.daily.maxAdsPerDay}).`,
      state: synced,
    };
  }

  let working = synced;
  let summary = '';

  switch (rewardType) {
    case 'energy_refill': {
      const energyAdsToday = working.daily.energyAdsWatchedToday ?? 0;
      if (energyAdsToday >= MAX_ENERGY_AD_REFILLS_PER_DAY) {
        return {
          ok: false,
          reason: `Daily energy refill ad cap reached (${MAX_ENERGY_AD_REFILLS_PER_DAY}/${MAX_ENERGY_AD_REFILLS_PER_DAY}) to keep competition fair.`,
          state: synced,
        };
      }
      working = {
        ...working,
        energy: { ...working.energy, current: Math.min(working.energy.max + 2, working.energy.current + 2) },
      };
      summary = `+2 Match Energy restored! (${energyAdsToday + 1}/${MAX_ENERGY_AD_REFILLS_PER_DAY} daily energy refills)`;
      break;
    }
    case 'rest_pack_bundle': {
      const supplies = { ...(working.supplies ?? createInitialSupplies()) };
      supplies.restPacks += 3;
      supplies.moralePacks += 2;
      working = { ...working, supplies };
      summary = '+3 Green Rest Packs & +2 Blue Morale Packs credited!';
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
      summary = `2× Sponsor Bonus collected: +€${bonus.toLocaleString()}!`;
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
  const supplies = { ...(synced.supplies ?? createInitialSupplies()) };
  const rng = createRng();

  switch (sku) {
    case 'season_pass_premium': {
      const pass = synced.seasonPass ?? createInitialSeasonPass();
      if (pass.premiumUnlocked) {
        return { ok: false, reason: 'Premium Season Pass is already active!', state: synced };
      }
      return {
        ok: true,
        summary: 'President’s Road Premium Pass unlocked! Claim your exclusive star & cash rewards!',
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
          'VIP Manager Convenience Pass activated! Ad-free rewards, 2nd Builder, extra tactical slots & +120 Tokens.',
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
          'Club Identity & Cosmetics Pack unlocked! Champions Gold 3D lighting, custom kit patterns & prestige crest frames equipped.',
        state: {
          ...synced,
          vip: {
            ...synced.vip,
            cosmeticsUnlocked: true,
            theme: synced.vip.theme === 'classic_night' ? 'champions_gold' : synced.vip.theme,
          },
          updatedAt: now,
        },
      };

    case 'academy_scout_tickets': {
      const sportId = synced.activeSportId;
      const div = synced.sports[sportId];
      const cfg = getSportConfig(sportId);
      const rosterAvg =
        div && div.roster.length > 0
          ? Math.round(div.roster.reduce((sum, a) => sum + a.overall, 0) / div.roster.length)
          : 58;
      // Strictly league-tier-capped OVR so youth scouting stays 100% Fair-F2P
      const tierCeiling = clamp(rosterAvg + 2, 54, 72);
      const tierFloor = clamp(rosterAvg - 5, 48, tierCeiling - 2);
      const newProspects = Array.from({ length: 3 }, () =>
        generateAthlete({
          sportId,
          targetOverall: rng.int(tierFloor, tierCeiling),
          age: rng.int(17, 19),
          potentialBoost: rng.int(8, 14),
          rng,
        })
      );
      const mergedProspects = [...newProspects, ...(synced.academy?.prospects ?? [])].slice(0, 8);
      return {
        ok: true,
        summary: `3 ${cfg.shortName} Youth Prospects scouted (${tierFloor}–${tierCeiling} OVR tier-capped) and sent to your Youth Academy!`,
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
        summary: 'Added 15 Green Rest Packs, 12 Blue Morale Packs & 6 Red Medical Kits!',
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
        summary: '+550 Club Tokens added!',
        state: { ...synced, tokens: synced.tokens + 550, updatedAt: now },
      };

    case 'tokens_president':
      return {
        ok: true,
        summary: '+1,650 Club Tokens added!',
        state: { ...synced, tokens: synced.tokens + 1650, updatedAt: now },
      };

    case 'bundle_campus_starter':
      return {
        ok: true,
        summary: 'War Chest claimed: +€1.2M Treasury, +200 Tokens & Full Energy!',
        state: {
          ...synced,
          treasury: synced.treasury + 1_200_000,
          tokens: synced.tokens + 200,
          energy: { ...synced.energy, current: synced.energy.max, lastRegenAt: now },
          updatedAt: now,
        },
      };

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
        summary: 'Full 5/5 Energy, +4 Green Packs & +12% Squad Condition/Morale applied!',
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
    case 'theme_cyber_arena': {
      const targetTheme = sku === 'theme_champions_gold' ? 'champions_gold' : 'cyber_arena';
      if (synced.vip.theme === targetTheme) {
        return { ok: false, reason: 'This 3D Stadium Theme is already active.', state: synced };
      }
      if (synced.tokens < 60) return { ok: false, reason: 'Need 60 Club Tokens.', state: synced };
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
