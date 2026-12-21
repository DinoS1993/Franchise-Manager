import { getSportConfig } from '../data/sports';
import type {
  FranchiseState,
  LeagueTeam,
  MatchResult,
  OmniShowdownLeg,
  OmniShowdownState,
  PublicClubSnapshot,
  SportId,
} from '../types/game';
import { getLineupAverageRating } from './athlete';
import { addSeasonPassXp } from './clubOps';
import { simulateMatch } from './matchSimulator';
import { snapshotToLeagueTeam } from './pvp';
import { recordQuestProgress } from './retention';
import { clamp, createId, createRng, type Rng } from './rng';

export const OMNI_SHOWDOWN_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12h free cadence (instant in devFastMode)

export function getOmniShowdownCooldownMs(state: FranchiseState, now: number): number {
  if (state.devFastMode) return 0;
  if (!state.lastOmniShowdownAt) return 0;
  return Math.max(0, state.lastOmniShowdownAt + OMNI_SHOWDOWN_COOLDOWN_MS - now);
}

function buildOpponentForSport(
  opponent: PublicClubSnapshot,
  sportId: SportId,
  fallbackOvr: number
): LeagueTeam {
  if (opponent.sportRatings[sportId]) {
    return snapshotToLeagueTeam(opponent, sportId);
  }
  const knownRatings = Object.values(opponent.sportRatings)
    .map((m) => m?.rating)
    .filter((v): v is number => typeof v === 'number');
  const avgOpp =
    knownRatings.length > 0
      ? Math.round(knownRatings.reduce((s, v) => s + v, 0) / knownRatings.length)
      : fallbackOvr;

  return {
    id: `pvp_${opponent.uid}_${sportId}`,
    name: opponent.clubName,
    shortCode: opponent.shortCode,
    isUser: false,
    isOnlineGhost: !opponent.isBot,
    rating: clamp(avgOpp, 52, 92),
    tactic: 'balanced',
    primaryColor: opponent.primaryColor,
  };
}

/**
 * Starts a Best-of-3 (1–3 unlocked sports) or Best-of-5 (4+ unlocked sports)
 * Multi-Sport Club vs. Club Showdown against any clubs_public rival.
 */
export function startOmniShowdown(
  state: FranchiseState,
  opponent: PublicClubSnapshot,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState } {
  if (state.activeOmniShowdown && state.activeOmniShowdown.status === 'in_progress') {
    return {
      ok: false,
      reason: 'Finish your active Omni-Sport Showdown before starting a new series.',
      state,
    };
  }

  const waitMs = getOmniShowdownCooldownMs(state, now);
  if (waitMs > 0) {
    return {
      ok: false,
      reason: 'Next free Omni-Sport Showdown is still on cooldown.',
      state,
    };
  }

  const userSports = state.unlockedSports.filter((sid) => Boolean(state.sports[sid]));
  if (userSports.length === 0) {
    return { ok: false, reason: 'Unlock at least one sport division first.', state };
  }

  const bestOf: 3 | 5 = userSports.length >= 4 ? 5 : 3;

  // Prefer sports unlocked by BOTH clubs first, then fill with user's remaining sports
  const shared = userSports.filter((sid) => Boolean(opponent.sportRatings[sid]));
  const rest = userSports.filter((sid) => !opponent.sportRatings[sid]);
  const orderedSports: SportId[] = [...shared, ...rest];

  // If user has fewer sports than bestOf (e.g. 2 starting sports in a Bo3), repeat flagship sports for the decider
  const legSports: SportId[] = [];
  for (let i = 0; i < bestOf; i++) {
    legSports.push(orderedSports[i % orderedSports.length]);
  }

  const legs: OmniShowdownLeg[] = legSports.map((sportId, idx) => {
    const div = state.sports[sportId]!;
    const userRating = getLineupAverageRating(div.roster, div.starterIds);
    const oppTeam = buildOpponentForSport(opponent, sportId, userRating);
    return {
      legNumber: idx + 1,
      sportId,
      userRating,
      oppRating: oppTeam.rating,
      played: false,
    };
  });

  const showdown: OmniShowdownState = {
    id: createId('omni', rng),
    opponentUid: opponent.uid,
    opponentName: opponent.clubName,
    opponentShortCode: opponent.shortCode,
    opponentColor: opponent.primaryColor,
    opponentCity: opponent.city,
    bestOf,
    legs,
    userWins: 0,
    oppWins: 0,
    status: 'in_progress',
    startedAt: now,
  };

  return {
    ok: true,
    state: {
      ...state,
      activeOmniShowdown: showdown,
      updatedAt: now,
    },
  };
}

/**
 * Simulates the next unplayed leg of the active Omni-Sport Showdown using the full matchSimulator.
 * Once a club reaches ceil(bestOf / 2) wins, concludes the series and awards balanced prizes.
 */
export function playNextOmniShowdownLeg(
  state: FranchiseState,
  opponent: PublicClubSnapshot,
  now: number,
  seed?: number
): {
  ok: boolean;
  reason?: string;
  state: FranchiseState;
  legMatch?: MatchResult;
  completedSeries?: boolean;
} {
  const showdown = state.activeOmniShowdown;
  if (!showdown || showdown.status !== 'in_progress') {
    return { ok: false, reason: 'No active Omni-Sport Showdown in progress.', state };
  }

  const nextIdx = showdown.legs.findIndex((l) => !l.played);
  if (nextIdx < 0) {
    return { ok: false, reason: 'All legs in this series are complete.', state };
  }

  const leg = showdown.legs[nextIdx];
  const div = state.sports[leg.sportId];
  if (!div) {
    return { ok: false, reason: `Division ${leg.sportId} unavailable.`, state };
  }

  const userTeam = div.teams.find((t) => t.isUser)!;
  const oppTeam = buildOpponentForSport(opponent, leg.sportId, leg.userRating);
  const userIsHome = leg.legNumber % 2 === 1;

  const legMatch = simulateMatch({
    state,
    sportId: leg.sportId,
    mode: 'pvp',
    season: div.season,
    round: leg.legNumber,
    homeTeam: userIsHome ? userTeam : oppTeam,
    awayTeam: userIsHome ? oppTeam : userTeam,
    now,
    seed: seed !== undefined ? seed + leg.legNumber * 131 : undefined,
    allowDrawsOverride: false,
  });

  const userScore = userIsHome ? legMatch.homeScore : legMatch.awayScore;
  const oppScore = userIsHome ? legMatch.awayScore : legMatch.homeScore;
  const userWonLeg = userScore >= oppScore;
  const cfg = getSportConfig(leg.sportId);

  const updatedLegs = showdown.legs.map((item, idx) =>
    idx === nextIdx
      ? {
          ...item,
          played: true,
          userScore,
          oppScore,
          winner: (userWonLeg ? 'user' : 'opponent') as 'user' | 'opponent',
          summary: `${cfg.shortName}: ${state.club.shortCode} ${userScore}–${oppScore} ${showdown.opponentShortCode}`,
        }
      : item
  );

  const userWins = showdown.userWins + (userWonLeg ? 1 : 0);
  const oppWins = showdown.oppWins + (userWonLeg ? 0 : 1);
  const winsNeeded = Math.ceil(showdown.bestOf / 2);
  const seriesWon = userWins >= winsNeeded;
  const seriesLost = oppWins >= winsNeeded;
  const completedSeries = seriesWon || seriesLost;

  if (!completedSeries) {
    return {
      ok: true,
      legMatch,
      completedSeries: false,
      state: {
        ...state,
        activeOmniShowdown: {
          ...showdown,
          legs: updatedLegs,
          userWins,
          oppWins,
        },
        updatedAt: now,
      },
    };
  }

  // Balanced 8–12 month F2P series payout (focus on Prestige, ELO, Tokens & Pass XP)
  const rewardCash = seriesWon ? (showdown.bestOf === 5 ? 240_000 : 150_000) : 45_000;
  const rewardTokens = seriesWon ? (showdown.bestOf === 5 ? 16 : 10) : 2;
  const rewardPrestige = seriesWon ? (showdown.bestOf === 5 ? 48 : 30) : 5;
  const eloDelta = seriesWon ? 20 : -8;
  const passXp = seriesWon ? 120 : 45;

  const finishedShowdown: OmniShowdownState = {
    ...showdown,
    legs: updatedLegs,
    userWins,
    oppWins,
    status: seriesWon ? 'won' : 'lost',
    completedAt: now,
    rewardCash,
    rewardTokens,
    rewardPrestige,
    eloDelta,
  };

  let nextState: FranchiseState = {
    ...state,
    treasury: state.treasury + rewardCash,
    tokens: (state.tokens ?? 0) + rewardTokens,
    prestige: state.prestige + rewardPrestige,
    pvp: {
      ...state.pvp,
      elo: Math.max(600, (state.pvp?.elo ?? 1000) + eloDelta),
      wins: (state.pvp?.wins ?? 0) + (seriesWon ? 1 : 0),
      losses: (state.pvp?.losses ?? 0) + (seriesWon ? 0 : 1),
    },
    activeOmniShowdown: finishedShowdown,
    lastOmniShowdownAt: now,
    omniShowdownsWon: (state.omniShowdownsWon ?? 0) + (seriesWon ? 1 : 0),
    updatedAt: now,
  };

  nextState = addSeasonPassXp(recordQuestProgress(nextState, 'pvp', 1), passXp);

  return {
    ok: true,
    legMatch,
    completedSeries: true,
    state: nextState,
  };
}

export function playFullOmniShowdown(
  state: FranchiseState,
  opponent: PublicClubSnapshot,
  now: number,
  seed?: number
): { ok: boolean; reason?: string; state: FranchiseState; lastMatch?: MatchResult } {
  let current = state;
  let lastMatch: MatchResult | undefined;
  for (let step = 0; step < 5; step++) {
    if (!current.activeOmniShowdown || current.activeOmniShowdown.status !== 'in_progress') {
      break;
    }
    const res = playNextOmniShowdownLeg(
      current,
      opponent,
      now + step * 100,
      seed !== undefined ? seed + step * 997 : undefined
    );
    if (!res.ok) return { ok: false, reason: res.reason, state: current };
    current = res.state;
    lastMatch = res.legMatch;
    if (res.completedSeries) break;
  }
  return { ok: true, state: current, lastMatch };
}

export function clearFinishedOmniShowdown(state: FranchiseState): FranchiseState {
  if (!state.activeOmniShowdown || state.activeOmniShowdown.status === 'in_progress') {
    return state;
  }
  return {
    ...state,
    activeOmniShowdown: null,
  };
}
