import type {
  FranchiseState,
  LeagueTeam,
  MatchResult,
  PublicClubSnapshot,
  PvpRecord,
  SportId,
} from '../types/game';
import { getUnlockedAchievementIds } from './achievements';
import { getLineupAverageRating } from './athlete';
import { syncSponsorWithPrestige } from './economy';
import { computeDivisionPublicBonuses } from './matchSimulator';
import { recordQuestProgress } from './retention';
import { deriveSmartTeamTactics } from './tactics';

export function createInitialPvpRecord(): PvpRecord {
  return {
    elo: 1000,
    wins: 0,
    draws: 0,
    losses: 0,
    history: [],
  };
}

export function buildPublicClubSnapshot(uid: string, state: FranchiseState): PublicClubSnapshot {
  const sportRatings: PublicClubSnapshot['sportRatings'] = {};
  for (const sportId of state.unlockedSports) {
    const div = state.sports[sportId];
    if (!div) continue;
    const star = [...div.roster].sort((a, b) => b.overall - a.overall)[0];
    const smart = deriveSmartTeamTactics(sportId, div.roster, div.starterIds);
    const dt = div.detailedTactics ?? smart.tactics;
    const starterPool = div.roster.filter((a) => div.starterIds.includes(a.id));
    const avgCondition =
      starterPool.length > 0
        ? Math.round(
            starterPool.reduce((sum, a) => sum + (a.condition ?? 90), 0) / starterPool.length
          )
        : 90;
    const publicBonuses = computeDivisionPublicBonuses(state, sportId);
    sportRatings[sportId] = {
      rating: getLineupAverageRating(div.roster, div.starterIds),
      tactic: dt.mentality ?? div.tactic,
      starPlayer: star ? `${star.name} (${star.overall})` : 'Squad Captain',
      formation: dt.formation,
      passing: dt.passing,
      pressing: dt.pressing,
      focusZone: dt.focusZone,
      tempo: dt.tempo ?? smart.tactics.tempo,
      transition: dt.transition ?? smart.tactics.transition,
      styleSummary: smart.styleSummary,
      avgCondition,
      clubBonusPct: publicBonuses.clubBonusPct,
      traitBonus: publicBonuses.traitBonus,
      snapshotLockedAt: state.updatedAt || Date.now(),
    };
  }

  return {
    uid,
    clubName: state.club.name,
    shortCode: state.club.shortCode,
    city: state.club.city,
    primaryColor: state.club.primaryColor,
    secondaryColor: state.club.secondaryColor,
    prestige: state.prestige,
    pvpElo: state.pvp?.elo ?? 1000,
    trophiesCount: state.trophies?.length ?? 0,
    unlockedAchievementIds: getUnlockedAchievementIds(state),
    unlockedSports: [...state.unlockedSports],
    sportRatings,
    isBot: false,
    updatedAt: state.updatedAt,
  };
}

/**
 * Curated global online rival profiles used to populate the PvP Arena & Leaderboard
 * alongside real Firestore managers from clubs_public/{uid}.
 */
export const SEED_ONLINE_CLUBS: PublicClubSnapshot[] = [
  {
    uid: 'bot_valen_multisport',
    clubName: 'Valen MultiSport',
    shortCode: 'VAL',
    city: 'Valen',
    primaryColor: '#2563EB',
    secondaryColor: '#DC2626',
    prestige: 420,
    pvpElo: 1185,
    unlockedSports: ['football', 'basketball', 'womens_football', 'handball', 'water_polo'],
    sportRatings: {
      football: { rating: 64, tactic: 'attacking', starPlayer: 'A. Soler (71)' },
      basketball: { rating: 65, tactic: 'balanced', starPlayer: 'D. Roldan (72)' },
      womens_football: { rating: 66, tactic: 'attacking', starPlayer: 'C. Valero (73)' },
      handball: { rating: 64, tactic: 'attacking', starPlayer: 'R. Montalvo (70)' },
      water_polo: { rating: 62, tactic: 'balanced', starPlayer: 'H. Cisneros (68)' },
    },
    isBot: true,
    updatedAt: 1700000000000,
  },
  {
    uid: 'bot_belgrade_pro',
    clubName: 'SD Crveni Grad',
    shortCode: 'CRV',
    city: 'Belgrade',
    primaryColor: '#EF4444',
    secondaryColor: '#F8FAFC',
    prestige: 380,
    pvpElo: 1140,
    unlockedSports: ['football', 'basketball', 'volleyball', 'water_polo', 'tennis'],
    sportRatings: {
      football: { rating: 61, tactic: 'balanced', starPlayer: 'M. Kovac (68)' },
      basketball: { rating: 64, tactic: 'defensive', starPlayer: 'N. Radovic (70)' },
      volleyball: { rating: 63, tactic: 'attacking', starPlayer: 'U. Savic (69)' },
      water_polo: { rating: 65, tactic: 'defensive', starPlayer: 'D. Bojovic (72)' },
      tennis: { rating: 64, tactic: 'balanced', starPlayer: 'V. Todorov (71)' },
    },
    isBot: true,
    updatedAt: 1700000000000,
  },
  {
    uid: 'bot_piraeus_athens',
    clubName: 'Piraeus Athletic',
    shortCode: 'PIR',
    city: 'Athens',
    primaryColor: '#DC2626',
    secondaryColor: '#F59E0B',
    prestige: 310,
    pvpElo: 1090,
    unlockedSports: ['football', 'basketball', 'volleyball', 'water_polo'],
    sportRatings: {
      football: { rating: 60, tactic: 'balanced', starPlayer: 'K. Stavros (67)' },
      basketball: { rating: 63, tactic: 'balanced', starPlayer: 'S. Karamanis (71)' },
      volleyball: { rating: 61, tactic: 'balanced', starPlayer: 'M. Laskaris (66)' },
      water_polo: { rating: 62, tactic: 'attacking', starPlayer: 'G. Halikis (69)' },
    },
    isBot: true,
    updatedAt: 1700000000000,
  },
  {
    uid: 'bot_munich_all',
    clubName: 'Isar Sports Club',
    shortCode: 'ISA',
    city: 'Munich',
    primaryColor: '#B91C1C',
    secondaryColor: '#0EA5E9',
    prestige: 270,
    pvpElo: 1065,
    unlockedSports: ['football', 'basketball', 'womens_football', 'ice_hockey'],
    sportRatings: {
      football: { rating: 62, tactic: 'attacking', starPlayer: 'J. Lindner (68)' },
      basketball: { rating: 60, tactic: 'balanced', starPlayer: 'A. Seidel (66)' },
      womens_football: { rating: 61, tactic: 'balanced', starPlayer: 'K. Hartmann (67)' },
      ice_hockey: { rating: 63, tactic: 'attacking', starPlayer: 'L. Breuer (69)' },
    },
    isBot: true,
    updatedAt: 1700000000000,
  },
  {
    uid: 'bot_adriatic_split',
    clubName: 'Adriatic Club Union',
    shortCode: 'ADR',
    city: 'Split',
    primaryColor: '#0284C7',
    secondaryColor: '#F8FAFC',
    prestige: 195,
    pvpElo: 1020,
    unlockedSports: ['football', 'basketball', 'handball', 'water_polo'],
    sportRatings: {
      football: { rating: 58, tactic: 'defensive', starPlayer: 'L. Kolar (65)' },
      basketball: { rating: 59, tactic: 'attacking', starPlayer: 'M. Brkic (66)' },
      handball: { rating: 61, tactic: 'balanced', starPlayer: 'L. Grgic (67)' },
      water_polo: { rating: 60, tactic: 'balanced', starPlayer: 'I. Delic (66)' },
    },
    isBot: true,
    updatedAt: 1700000000000,
  },
  {
    uid: 'bot_nordic_ice',
    clubName: 'Stockholm Arena FC',
    shortCode: 'STK',
    city: 'Stockholm',
    primaryColor: '#10B981',
    secondaryColor: '#FACC15',
    prestige: 155,
    pvpElo: 985,
    unlockedSports: ['football', 'basketball', 'ice_hockey', 'tennis'],
    sportRatings: {
      football: { rating: 57, tactic: 'balanced', starPlayer: 'E. Lindholm (64)' },
      basketball: { rating: 57, tactic: 'balanced', starPlayer: 'P. Blomqvist (63)' },
      ice_hockey: { rating: 62, tactic: 'defensive', starPlayer: 'W. Soderberg (68)' },
      tennis: { rating: 60, tactic: 'attacking', starPlayer: 'M. Hedlund (66)' },
    },
    isBot: true,
    updatedAt: 1700000000000,
  },
];

export interface ClubPowerTierInfo {
  tier: string;
  minOvr: number;
  maxOvr: number;
}

export function getClubPowerTier(ovr: number): ClubPowerTierInfo {
  if (ovr >= 82) return { tier: 'Elite Tier (82+ OVR)', minOvr: 82, maxOvr: 99 };
  if (ovr >= 72) return { tier: 'Pro Tier (72–81 OVR)', minOvr: 72, maxOvr: 81 };
  if (ovr >= 63) return { tier: 'Contender Tier (63–71 OVR)', minOvr: 63, maxOvr: 71 };
  return { tier: 'Rookie Tier (≤62 OVR)', minOvr: 40, maxOvr: 62 };
}

/**
 * Fair F2P PvP Matchmaking: filters opponents strictly by Club Power Rating proximity
 * (±12 OVR band around user's active division rating), falling back gently only if fewer than 3 exist.
 */
export function filterFairPvpOpponents(
  clubs: PublicClubSnapshot[],
  sportId: SportId,
  userOvr: number
): PublicClubSnapshot[] {
  const eligible = clubs.filter((c) => Boolean(c.sportRatings[sportId]));
  const strict = eligible.filter((c) => {
    const oppOvr = c.sportRatings[sportId]?.rating ?? 60;
    return Math.abs(oppOvr - userOvr) <= 12;
  });
  if (strict.length >= 3) {
    return strict.sort(
      (a, b) =>
        Math.abs((a.sportRatings[sportId]?.rating ?? 60) - userOvr) -
        Math.abs((b.sportRatings[sportId]?.rating ?? 60) - userOvr)
    );
  }
  return [...eligible].sort(
    (a, b) =>
      Math.abs((a.sportRatings[sportId]?.rating ?? 60) - userOvr) -
      Math.abs((b.sportRatings[sportId]?.rating ?? 60) - userOvr)
  );
}

export function snapshotToLeagueTeam(
  snapshot: PublicClubSnapshot,
  sportId: SportId
): LeagueTeam {
  const sportMeta = snapshot.sportRatings[sportId];
  return {
    id: `pvp_${snapshot.uid}`,
    name: snapshot.clubName,
    shortCode: snapshot.shortCode,
    isUser: false,
    isOnlineGhost: !snapshot.isBot,
    rating: sportMeta?.rating ?? 59,
    tactic: sportMeta?.tactic ?? 'balanced',
    formation: sportMeta?.formation,
    passing: sportMeta?.passing,
    pressing: sportMeta?.pressing,
    focusZone: sportMeta?.focusZone,
    tempo: sportMeta?.tempo,
    transition: sportMeta?.transition,
    styleSummary: sportMeta?.styleSummary,
    clubBonusPct: sportMeta?.clubBonusPct,
    traitBonus: sportMeta?.traitBonus,
    primaryColor: snapshot.primaryColor,
  };
}

export function calculateEloDelta(
  myElo: number,
  oppElo: number,
  outcome: 'win' | 'draw' | 'loss'
): number {
  const expected = 1 / (1 + Math.pow(10, (oppElo - myElo) / 400));
  const actual = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
  return Math.round(28 * (actual - expected));
}

export function applyPvpMatchResult(
  state: FranchiseState,
  opponent: PublicClubSnapshot,
  matchResult: MatchResult,
  now: number
): FranchiseState {
  const userScore = matchResult.userIsHome ? matchResult.homeScore : matchResult.awayScore;
  const oppScore = matchResult.userIsHome ? matchResult.awayScore : matchResult.homeScore;
  const outcome: 'win' | 'draw' | 'loss' =
    userScore > oppScore ? 'win' : userScore === oppScore ? 'draw' : 'loss';

  const eloDelta = calculateEloDelta(state.pvp.elo, opponent.pvpElo, outcome);
  const nextElo = Math.max(400, state.pvp.elo + eloDelta);

  const bonusCash = outcome === 'win' ? 140_000 : outcome === 'draw' ? 75_000 : 35_000;
  const bonusPrestige = outcome === 'win' ? 22 : outcome === 'draw' ? 10 : 4;
  const bonusTokens = outcome === 'win' ? 4 : 1;

  const logEntry = {
    id: matchResult.id,
    sportId: matchResult.sportId,
    opponentUid: opponent.uid,
    opponentName: opponent.clubName,
    userScore,
    oppScore,
    eloDelta,
    playedAt: now,
  };

  const nextPrestige = state.prestige + bonusPrestige;
  const updated: FranchiseState = {
    ...state,
    treasury: Math.max(0, state.treasury + bonusCash),
    tokens: state.tokens + bonusTokens,
    prestige: nextPrestige,
    sponsor: syncSponsorWithPrestige(state.sponsor, nextPrestige),
    pvp: {
      elo: nextElo,
      wins: state.pvp.wins + (outcome === 'win' ? 1 : 0),
      draws: state.pvp.draws + (outcome === 'draw' ? 1 : 0),
      losses: state.pvp.losses + (outcome === 'loss' ? 1 : 0),
      claimedRankIds: state.pvp.claimedRankIds ?? [],
      history: [logEntry, ...state.pvp.history].slice(0, 15),
    },
    totalMatchesPlayed: state.totalMatchesPlayed + 1,
    updatedAt: now,
  };

  return recordQuestProgress(recordQuestProgress(updated, 'pvp', 1), 'match', 1);
}

export interface PvpRankTier {
  id: string;
  name: string;
  minElo: number;
  accentClass: string;
  rewardCash: number;
  rewardTokens: number;
  rewardPrestige: number;
}

export const PVP_RANK_TIERS: PvpRankTier[] = [
  {
    id: 'bronze',
    name: 'Bronze League',
    minElo: 0,
    accentClass: 'text-orange-300 bg-orange-500/15 border-orange-500/35',
    rewardCash: 0,
    rewardTokens: 0,
    rewardPrestige: 0,
  },
  {
    id: 'silver',
    name: 'Silver League',
    minElo: 1050,
    accentClass: 'text-slate-200 bg-slate-400/20 border-slate-400/40',
    rewardCash: 120_000,
    rewardTokens: 15,
    rewardPrestige: 25,
  },
  {
    id: 'gold',
    name: 'Gold League',
    minElo: 1150,
    accentClass: 'text-amber-300 bg-amber-500/20 border-amber-400/45',
    rewardCash: 250_000,
    rewardTokens: 25,
    rewardPrestige: 45,
  },
  {
    id: 'platinum',
    name: 'Platinum League',
    minElo: 1275,
    accentClass: 'text-cyan-300 bg-cyan-500/20 border-cyan-400/45',
    rewardCash: 420_000,
    rewardTokens: 40,
    rewardPrestige: 75,
  },
  {
    id: 'elite',
    name: 'Elite Division',
    minElo: 1425,
    accentClass: 'text-emerald-300 bg-emerald-500/20 border-emerald-400/45',
    rewardCash: 650_000,
    rewardTokens: 60,
    rewardPrestige: 120,
  },
  {
    id: 'champions',
    name: 'Champions Division',
    minElo: 1600,
    accentClass: 'text-yellow-200 bg-yellow-400/25 border-yellow-300/60',
    rewardCash: 1_000_000,
    rewardTokens: 100,
    rewardPrestige: 200,
  },
];

export function getPvpRankProgress(elo: number): {
  current: PvpRankTier;
  next: PvpRankTier | null;
  progressPct: number;
} {
  let current = PVP_RANK_TIERS[0];
  let next: PvpRankTier | null = null;
  for (let i = 0; i < PVP_RANK_TIERS.length; i++) {
    if (elo >= PVP_RANK_TIERS[i].minElo) {
      current = PVP_RANK_TIERS[i];
      next = PVP_RANK_TIERS[i + 1] ?? null;
    }
  }
  const progressPct = next
    ? Math.max(
        0,
        Math.min(100, Math.round(((elo - current.minElo) / Math.max(1, next.minElo - current.minElo)) * 100))
      )
    : 100;
  return { current, next, progressPct };
}

export function claimPvpRankReward(
  state: FranchiseState,
  rankId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState; tier?: PvpRankTier } {
  const tier = PVP_RANK_TIERS.find((t) => t.id === rankId);
  if (!tier || tier.minElo === 0) {
    return { ok: false, reason: 'No milestone reward for this rank.', state };
  }
  if (state.pvp.elo < tier.minElo) {
    return { ok: false, reason: `Reach ${tier.minElo} ELO to unlock ${tier.name} reward.`, state };
  }
  const claimed = state.pvp.claimedRankIds ?? [];
  if (claimed.includes(rankId)) {
    return { ok: false, reason: 'Rank reward already claimed.', state };
  }

  const nextPrestige = state.prestige + tier.rewardPrestige;
  return {
    ok: true,
    tier,
    state: {
      ...state,
      treasury: state.treasury + tier.rewardCash,
      tokens: state.tokens + tier.rewardTokens,
      prestige: nextPrestige,
      sponsor: syncSponsorWithPrestige(state.sponsor, nextPrestige),
      pvp: {
        ...state.pvp,
        claimedRankIds: [...claimed, rankId],
      },
      updatedAt: now,
    },
  };
}

export function findClubByCodeOrName(
  clubs: PublicClubSnapshot[],
  queryStr: string
): PublicClubSnapshot | null {
  const q = queryStr.trim().toLowerCase();
  if (!q) return null;
  return (
    clubs.find((c) => c.uid.toLowerCase() === q) ??
    clubs.find((c) => c.uid.toLowerCase().startsWith(q)) ??
    clubs.find((c) => c.shortCode.toLowerCase() === q) ??
    clubs.find((c) => c.clubName.toLowerCase().includes(q)) ??
    null
  );
}
