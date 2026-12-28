import type { FranchiseState, PublicClubSnapshot } from '../types/game';
import { getDynastyRank } from './clubOps';
import { getCampusOverallEvolution } from './facilityVisuals';
import { isCupTrophyEntry } from './trophies';

export type AchievementCategory =
  | 'matches'
  | 'trophies'
  | 'campus'
  | 'squad'
  | 'dynasty';

export type AchievementRarityTier =
  | 'Common'
  | 'Uncommon'
  | 'Rare'
  | 'Epic'
  | 'Mythic';

export interface CareerAchievementSpec {
  id: string;
  category: AchievementCategory;
  title: string;
  description: string;
  target: number;
  rewardCash: number;
  rewardTokens: number;
  rewardPrestige: number;
  /**
   * Community prior completion % (0–100) used for smooth empirical-Bayes blending
   * when fewer than 10 live Firestore clubs have synced yet.
   */
  baselinePct: number;
  evaluateCurrent: (state: FranchiseState) => number;
}

export interface EvaluatedAchievement {
  id: string;
  category: AchievementCategory;
  title: string;
  description: string;
  current: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  rewardCash: number;
  rewardTokens: number;
  rewardPrestige: number;
  /** Percentage of clubs who have unlocked this achievement (0.1 – 100.0) */
  globalPct: number;
  rarity: AchievementRarityTier;
  rarityBadgeClass: string;
  liveUnlockedCount: number;
  liveSampleSize: number;
  isBlended: boolean;
}

export interface AchievementRarityMeta {
  liveClubsCount: number;
  isBlended: boolean;
  unlockedCount: number;
  claimedCount: number;
  claimableCount: number;
  totalCount: number;
}

function getMaxDivisionTier(state: FranchiseState): number {
  let maxTier = 1;
  for (const div of Object.values(state.sports)) {
    if (div && div.divisionTier > maxTier) {
      maxTier = div.divisionTier;
    }
  }
  return maxTier;
}

function getMaxAthleteOverall(state: FranchiseState): number {
  let maxOvr = 0;
  for (const div of Object.values(state.sports)) {
    if (!div) continue;
    for (const athlete of div.roster) {
      if (athlete.overall > maxOvr) maxOvr = athlete.overall;
    }
  }
  return maxOvr;
}

export const CAREER_ACHIEVEMENTS: CareerAchievementSpec[] = [
  // Matches & Glory
  {
    id: 'first_kickoff',
    category: 'matches',
    title: 'Opening Whistle',
    description: 'Manage your very first official match in any sport.',
    target: 1,
    rewardCash: 45_000,
    rewardTokens: 5,
    rewardPrestige: 10,
    baselinePct: 93.4,
    evaluateCurrent: (s) => Math.min(1, s.totalMatchesPlayed ?? 0),
  },
  {
    id: 'seasoned_gaffer',
    category: 'matches',
    title: 'Matchday Veteran',
    description: 'Manage 25 official matches across your franchise.',
    target: 25,
    rewardCash: 120_000,
    rewardTokens: 15,
    rewardPrestige: 20,
    baselinePct: 54.2,
    evaluateCurrent: (s) => Math.min(25, s.totalMatchesPlayed ?? 0),
  },
  {
    id: 'centurion_boss',
    category: 'matches',
    title: 'Centurion Manager',
    description: 'Reach 100 official matches managed across all sports.',
    target: 100,
    rewardCash: 350_000,
    rewardTokens: 35,
    rewardPrestige: 50,
    baselinePct: 17.6,
    evaluateCurrent: (s) => Math.min(100, s.totalMatchesPlayed ?? 0),
  },

  // Trophies & Cups
  {
    id: 'first_silverware',
    category: 'trophies',
    title: 'Cabinet Opener',
    description: 'Win your first League Championship or Division Knockout Cup.',
    target: 1,
    rewardCash: 150_000,
    rewardTokens: 20,
    rewardPrestige: 25,
    baselinePct: 41.8,
    evaluateCurrent: (s) => Math.min(1, s.trophies?.length ?? 0),
  },
  {
    id: 'cup_specialist',
    category: 'trophies',
    title: 'Knockout Specialist',
    description: 'Lift an 8-team Division Knockout Cup trophy in any sport.',
    target: 1,
    rewardCash: 180_000,
    rewardTokens: 20,
    rewardPrestige: 30,
    baselinePct: 33.5,
    evaluateCurrent: (s) =>
      Math.min(1, (s.trophies ?? []).filter((t) => isCupTrophyEntry(t)).length),
  },
  {
    id: 'promoted_tier2',
    category: 'trophies',
    title: 'Upward Mobility',
    description: 'Earn promotion to Division Tier 2 or higher in any sport.',
    target: 2,
    rewardCash: 200_000,
    rewardTokens: 25,
    rewardPrestige: 35,
    baselinePct: 28.4,
    evaluateCurrent: (s) => Math.min(2, getMaxDivisionTier(s)),
  },
  {
    id: 'multi_double',
    category: 'trophies',
    title: 'Multi-Sport Double',
    description: 'Win trophies across 2 different sport divisions.',
    target: 2,
    rewardCash: 280_000,
    rewardTokens: 30,
    rewardPrestige: 50,
    baselinePct: 15.9,
    evaluateCurrent: (s) =>
      Math.min(2, new Set((s.trophies ?? []).map((t) => t.sportId)).size),
  },
  {
    id: 'quintuple_crown',
    category: 'trophies',
    title: 'Quintuple Crown',
    description: 'Lift 5 total League or Cup trophies across club history.',
    target: 5,
    rewardCash: 450_000,
    rewardTokens: 45,
    rewardPrestige: 80,
    baselinePct: 7.8,
    evaluateCurrent: (s) => Math.min(5, s.trophies?.length ?? 0),
  },
  {
    id: 'grand_slam_8',
    category: 'trophies',
    title: 'All-Division Crown',
    description: 'Win silverware in all 8 unlocked divisions on your Campus.',
    target: 8,
    rewardCash: 1_200_000,
    rewardTokens: 100,
    rewardPrestige: 200,
    baselinePct: 0.9,
    evaluateCurrent: (s) =>
      Math.min(8, new Set((s.trophies ?? []).map((t) => t.sportId)).size),
  },

  // Campus & Empire
  {
    id: 'campus_stage2',
    category: 'campus',
    title: 'Pro Multi-Sport Park',
    description: 'Evolve your Campus to Stage II (14+ total facility levels).',
    target: 14,
    rewardCash: 120_000,
    rewardTokens: 15,
    rewardPrestige: 20,
    baselinePct: 51.5,
    evaluateCurrent: (s) => Math.min(14, getCampusOverallEvolution(s).totalLevels),
  },
  {
    id: 'campus_stage3',
    category: 'campus',
    title: 'Continental Athletics HQ',
    description: 'Evolve your Campus to Stage III (36+ total facility levels).',
    target: 36,
    rewardCash: 320_000,
    rewardTokens: 35,
    rewardPrestige: 55,
    baselinePct: 14.2,
    evaluateCurrent: (s) => Math.min(36, getCampusOverallEvolution(s).totalLevels),
  },
  {
    id: 'campus_stage4',
    category: 'campus',
    title: 'World-Class Sports City',
    description: 'Evolve your Campus to Stage IV (70+ total facility levels).',
    target: 70,
    rewardCash: 850_000,
    rewardTokens: 80,
    rewardPrestige: 150,
    baselinePct: 2.3,
    evaluateCurrent: (s) => Math.min(70, getCampusOverallEvolution(s).totalLevels),
  },
  {
    id: 'multi_sport_expander',
    category: 'campus',
    title: 'Omni-Sport Expansion',
    description: 'Unlock 4 or more sport divisions under one franchise.',
    target: 4,
    rewardCash: 220_000,
    rewardTokens: 25,
    rewardPrestige: 40,
    baselinePct: 36.1,
    evaluateCurrent: (s) => Math.min(4, s.unlockedSports.length),
  },

  // Squad & Academy
  {
    id: 'elite_star_75',
    category: 'squad',
    title: 'Galactico Signing',
    description: 'Have an athlete rated 75+ OVR in any active squad.',
    target: 75,
    rewardCash: 180_000,
    rewardTokens: 20,
    rewardPrestige: 30,
    baselinePct: 29.6,
    evaluateCurrent: (s) => Math.min(75, getMaxAthleteOverall(s)),
  },
  {
    id: 'superstar_85',
    category: 'squad',
    title: 'World-Class Icon',
    description: 'Develop or sign a generational 85+ OVR superstar.',
    target: 85,
    rewardCash: 500_000,
    rewardTokens: 50,
    rewardPrestige: 90,
    baselinePct: 5.4,
    evaluateCurrent: (s) => Math.min(85, getMaxAthleteOverall(s)),
  },

  // PvP & Dynasty
  {
    id: 'pvp_gold',
    category: 'dynasty',
    title: 'Arena Contender',
    description: 'Climb to Gold League (1,150+ PvP ELO) in the PvP Arena.',
    target: 1150,
    rewardCash: 200_000,
    rewardTokens: 25,
    rewardPrestige: 35,
    baselinePct: 22.8,
    evaluateCurrent: (s) => Math.min(1150, s.pvp?.elo ?? 1000),
  },
  {
    id: 'hof_curator',
    category: 'dynasty',
    title: 'Hall of Fame Curator',
    description: 'Retire jerseys for 5 Club Legends (+5% Permanent Aura).',
    target: 5,
    rewardCash: 600_000,
    rewardTokens: 60,
    rewardPrestige: 110,
    baselinePct: 4.1,
    evaluateCurrent: (s) => Math.min(5, s.hallOfFame?.length ?? 0),
  },
  {
    id: 'legends_collector',
    category: 'dynasty',
    title: 'Eternal Legends Sovereign',
    description: 'Bank 500+ All-Time Legend Trophies or reach Dynasty Tier 10.',
    target: 500,
    rewardCash: 1_500_000,
    rewardTokens: 120,
    rewardPrestige: 250,
    baselinePct: 0.6,
    evaluateCurrent: (s) => {
      const dynasty = getDynastyRank(s);
      if (dynasty.current.tier >= 10) return 500;
      return Math.min(500, s.legendTrophies ?? 0);
    },
  },
];

export function getUnlockedAchievementIds(state: FranchiseState): string[] {
  return CAREER_ACHIEVEMENTS.filter(
    (spec) => spec.evaluateCurrent(state) >= spec.target
  ).map((spec) => spec.id);
}

export function classifyAchievementRarity(pct: number): {
  rarity: AchievementRarityTier;
  badgeClass: string;
} {
  if (pct < 3) {
    return {
      rarity: 'Mythic',
      badgeClass: 'border-rose-400/55 bg-rose-500/20 text-rose-200',
    };
  }
  if (pct < 10) {
    return {
      rarity: 'Epic',
      badgeClass: 'border-amber-400/55 bg-amber-500/20 text-amber-200',
    };
  }
  if (pct < 25) {
    return {
      rarity: 'Rare',
      badgeClass: 'border-violet-400/50 bg-violet-500/20 text-violet-200',
    };
  }
  if (pct < 50) {
    return {
      rarity: 'Uncommon',
      badgeClass: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
    };
  }
  return {
    rarity: 'Common',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  };
}

/**
 * Computes all 18 Career Achievements along with Global Player Completion %.
 * Spark ($0) architecture: reads ONLY the already-fetched clubs_public snapshots
 * (zero extra Firestore reads). Uses pure live percentages once 10+ real clubs
 * exist in clubs_public, and smooth empirical-Bayes blending before that.
 */
export function computeAchievementsWithRarity(
  state: FranchiseState,
  onlineClubs: PublicClubSnapshot[] = [],
  currentUid?: string
): { items: EvaluatedAchievement[]; meta: AchievementRarityMeta } {
  const selfUnlockedSet = new Set(getUnlockedAchievementIds(state));
  const claimedSet = new Set(state.claimedAchievementIds ?? []);

  // Deduplicate real online players from clubs_public (excluding bots & current user)
  const realPeers = onlineClubs.filter(
    (c) => !c.isBot && c.uid !== currentUid && Array.isArray(c.unlockedAchievementIds)
  );
  const liveSampleSize = 1 + realPeers.length;
  const isBlended = liveSampleSize < 10;
  const priorWeight = isBlended ? 12 : 0;

  const items: EvaluatedAchievement[] = CAREER_ACHIEVEMENTS.map((spec) => {
    const current = spec.evaluateCurrent(state);
    const completed = current >= spec.target;
    const claimed = claimedSet.has(spec.id);

    let liveUnlockedCount = selfUnlockedSet.has(spec.id) ? 1 : 0;
    for (const peer of realPeers) {
      if (peer.unlockedAchievementIds?.includes(spec.id)) {
        liveUnlockedCount += 1;
      }
    }

    const rawRatio = isBlended
      ? (liveUnlockedCount + (priorWeight * spec.baselinePct) / 100) /
        (liveSampleSize + priorWeight)
      : liveUnlockedCount / Math.max(1, liveSampleSize);

    const globalPct = Math.max(0.1, Math.min(100, Math.round(rawRatio * 1000) / 10));
    const { rarity, badgeClass } = classifyAchievementRarity(globalPct);

    return {
      id: spec.id,
      category: spec.category,
      title: spec.title,
      description: spec.description,
      current,
      target: spec.target,
      completed,
      claimed,
      rewardCash: spec.rewardCash,
      rewardTokens: spec.rewardTokens,
      rewardPrestige: spec.rewardPrestige,
      globalPct,
      rarity,
      rarityBadgeClass: badgeClass,
      liveUnlockedCount,
      liveSampleSize,
      isBlended,
    };
  });

  const unlockedCount = items.filter((a) => a.completed).length;
  const claimedCount = items.filter((a) => a.claimed).length;
  const claimableCount = items.filter((a) => a.completed && !a.claimed).length;

  return {
    items,
    meta: {
      liveClubsCount: liveSampleSize,
      isBlended,
      unlockedCount,
      claimedCount,
      claimableCount,
      totalCount: items.length,
    },
  };
}

export function claimAchievementReward(
  state: FranchiseState,
  achievementId: string,
  now: number
): {
  ok: boolean;
  reason?: string;
  state: FranchiseState;
  spec?: CareerAchievementSpec;
} {
  const spec = CAREER_ACHIEVEMENTS.find((a) => a.id === achievementId);
  if (!spec) {
    return { ok: false, reason: 'Achievement not found.', state };
  }
  const claimed = state.claimedAchievementIds ?? [];
  if (claimed.includes(achievementId)) {
    return { ok: false, reason: 'Achievement reward already claimed.', state };
  }
  if (spec.evaluateCurrent(state) < spec.target) {
    return { ok: false, reason: 'Achievement requirements not yet met.', state };
  }

  return {
    ok: true,
    spec,
    state: {
      ...state,
      treasury: state.treasury + spec.rewardCash,
      tokens: (state.tokens ?? 0) + spec.rewardTokens,
      prestige: state.prestige + spec.rewardPrestige,
      claimedAchievementIds: [...claimed, achievementId],
      updatedAt: now,
    },
  };
}
