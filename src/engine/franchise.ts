import { DEFAULT_UNLOCKED_SPORTS, getSportConfig } from '../data/sports';
import type {
  ClubIdentity,
  FranchiseState,
  LeagueTeam,
  MatchResult,
  PublicClubSnapshot,
  SportDivisionState,
  SportId,
  TacticStyle,
} from '../types/game';
import { getLineupAverageRating, trainAthlete } from './athlete';
import {
  ACADEMY_SCOUT_COOLDOWN_MS,
  checkSportUnlock,
  createInitialSponsor,
  generateYouthProspects,
  syncSponsorWithPrestige,
} from './economy';
import { createInitialFacilities, resolveCompletedUpgrades } from './facilities';
import { buildSeasonSummary, createSportDivision, simulateAiScoreline } from './league';
import { simulateMatch } from './matchSimulator';
import { createInitialPvpRecord } from './pvp';
import {
  consumeMatchEnergy,
  createInitialDaily,
  createInitialEnergy,
  createInitialVip,
  recordQuestProgress,
  syncDailyState,
  syncEnergy,
} from './retention';
import { clamp, createRng, type Rng } from './rng';
import { createInitialTransferMarket, generateTransferPool } from './transfers';

export const FRANCHISE_SCHEMA_VERSION = 2;
export const STARTING_TREASURY = 1_800_000;
export const STARTING_TOKENS = 50;
export const STARTING_PRESTIGE = 100;

export interface ClubPreset {
  id: string;
  name: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  tagline: string;
}

export const CLUB_PRESETS: ClubPreset[] = [
  {
    id: 'cataluna',
    name: 'FC Cataluna',
    city: 'Barcelona',
    primaryColor: '#0EA5E9',
    secondaryColor: '#DC2626',
    tagline: 'Mediterranean multi-sport powerhouse',
  },
  {
    id: 'beograd',
    name: 'SK Beograd Crest',
    city: 'Belgrade',
    primaryColor: '#EF4444',
    secondaryColor: '#F8FAFC',
    tagline: 'Relentless Balkan arena & pitch tradition',
  },
  {
    id: 'nordic',
    name: 'Nordic Athletic Union',
    city: 'Stockholm',
    primaryColor: '#10B981',
    secondaryColor: '#F59E0B',
    tagline: 'Modern data-driven sports campus',
  },
];

export interface CreateClubInput {
  name: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
}

function deriveShortCode(name: string): string {
  const parts = name.replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1].slice(0, 2)).toUpperCase();
  }
  return (parts[0] ?? 'FMC').slice(0, 3).toUpperCase();
}

/**
 * Seamlessly upgrades v1 saved franchises (from localStorage or Firestore) to v2
 * with Club Tokens, Match Energy, Daily Quests, VIP, and PvP Record.
 */
export function migrateFranchiseState(
  raw: FranchiseState,
  now: number = Date.now()
): FranchiseState {
  const migrated: FranchiseState = {
    ...raw,
    schemaVersion: FRANCHISE_SCHEMA_VERSION,
    tokens: typeof raw.tokens === 'number' ? raw.tokens : STARTING_TOKENS,
    energy: raw.energy ?? createInitialEnergy(now),
    daily: raw.daily ?? createInitialDaily(now),
    vip: raw.vip ?? createInitialVip(),
    pvp: raw.pvp ?? createInitialPvpRecord(),
    devFastMode: typeof raw.devFastMode === 'boolean' ? raw.devFastMode : false,
  };
  return syncDailyState(syncEnergy(migrated, now), now);
}

export function createNewFranchise(
  input: CreateClubInput,
  now: number = Date.now(),
  rng: Rng = createRng()
): FranchiseState {
  const club: ClubIdentity = {
    name: input.name.trim() || 'Franchise United',
    shortCode: deriveShortCode(input.name.trim() || 'Franchise United'),
    city: input.city.trim() || 'Metro City',
    primaryColor: input.primaryColor || '#0EA5E9',
    secondaryColor: input.secondaryColor || '#F59E0B',
    foundedAt: now,
  };

  const unlockedSports: SportId[] = [...DEFAULT_UNLOCKED_SPORTS];
  const sports: Partial<Record<SportId, SportDivisionState>> = {};

  for (const sportId of unlockedSports) {
    sports[sportId] = createSportDivision(sportId, club, 1, rng);
  }

  const baseState: FranchiseState = {
    schemaVersion: FRANCHISE_SCHEMA_VERSION,
    club,
    treasury: STARTING_TREASURY,
    tokens: STARTING_TOKENS,
    prestige: STARTING_PRESTIGE,
    energy: createInitialEnergy(now),
    daily: createInitialDaily(now),
    vip: createInitialVip(),
    pvp: createInitialPvpRecord(),
    devFastMode: false,
    activeSportId: unlockedSports[0],
    unlockedSports,
    facilities: createInitialFacilities(),
    sponsor: createInitialSponsor(STARTING_PRESTIGE, now),
    sports,
    transferMarket: createInitialTransferMarket(unlockedSports, STARTING_PRESTIGE, now, rng),
    academy: {
      prospects: [],
      nextScoutingAt: now + ACADEMY_SCOUT_COOLDOWN_MS,
      matchesSinceScout: 0,
    },
    totalMatchesPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };

  baseState.academy.prospects = generateYouthProspects(baseState, now, rng);
  return baseState;
}

export function swapLineupPlayers(
  state: FranchiseState,
  sportId: SportId,
  playerAId: string,
  playerBId: string,
  now: number
): FranchiseState {
  if (playerAId === playerBId) return state;
  const division = state.sports[sportId];
  if (!division) return state;

  const aIsStarter = division.starterIds.includes(playerAId);
  const bIsStarter = division.starterIds.includes(playerBId);
  if (aIsStarter === bIsStarter) return state;

  const starterId = aIsStarter ? playerAId : playerBId;
  const benchId = aIsStarter ? playerBId : playerAId;
  const nextStarterIds = division.starterIds.map((id) => (id === starterId ? benchId : id));

  const userRating = getLineupAverageRating(division.roster, nextStarterIds);
  const nextTeams = division.teams.map((t) => (t.isUser ? { ...t, rating: userRating } : t));

  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...division,
        starterIds: nextStarterIds,
        teams: nextTeams,
      },
    },
    updatedAt: now,
  };
}

export function setDivisionTactic(
  state: FranchiseState,
  sportId: SportId,
  tactic: TacticStyle,
  now: number
): FranchiseState {
  const division = state.sports[sportId];
  if (!division) return state;

  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...division,
        tactic,
        teams: division.teams.map((t) => (t.isUser ? { ...t, tactic } : t)),
      },
    },
    updatedAt: now,
  };
}

export function trainDivisionAthlete(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; improvedStats?: string[]; state: FranchiseState } {
  const division = state.sports[sportId];
  if (!division) return { ok: false, reason: 'Sport division not found.', state };

  const athlete = division.roster.find((a) => a.id === athleteId);
  if (!athlete) return { ok: false, reason: 'Athlete not found.', state };

  const medLabLvl = state.facilities.medical_lab?.level ?? 1;
  const res = trainAthlete(athlete, medLabLvl, now, rng);
  if (!res.ok || !res.athlete) {
    return { ok: false, reason: res.reason, state };
  }

  const nextRoster = division.roster.map((a) => (a.id === athleteId ? res.athlete! : a));
  const userRating = getLineupAverageRating(nextRoster, division.starterIds);

  const nextState = recordQuestProgress(
    {
      ...state,
      sports: {
        ...state.sports,
        [sportId]: {
          ...division,
          roster: nextRoster,
          teams: division.teams.map((t) => (t.isUser ? { ...t, rating: userRating } : t)),
        },
      },
      updatedAt: now,
    },
    'train',
    1
  );

  return {
    ok: true,
    improvedStats: res.improvedStats,
    state: nextState,
  };
}

export function unlockSportDivision(
  state: FranchiseState,
  sportId: SportId,
  now: number,
  rng: Rng = createRng(),
  _onlineGhosts: PublicClubSnapshot[] = []
): { ok: boolean; reason?: string; state: FranchiseState } {
  const resolved = resolveCompletedUpgrades(state, now).state;
  const check = checkSportUnlock(resolved, sportId, now);
  if (!check.canUnlock) {
    return { ok: false, reason: check.reasons[0], state: resolved };
  }

  const config = getSportConfig(sportId);
  const newDivision = createSportDivision(sportId, resolved.club, 1, rng);
  const nextUnlocked = [...resolved.unlockedSports, sportId];
  const nextPrestige = resolved.prestige + 25;

  const freshTargets = generateTransferPool([sportId], nextPrestige, now, rng);

  return {
    ok: true,
    state: {
      ...resolved,
      treasury: resolved.treasury - config.unlockRequirements.cost,
      prestige: nextPrestige,
      activeSportId: sportId,
      unlockedSports: nextUnlocked,
      sponsor: syncSponsorWithPrestige(resolved.sponsor, nextPrestige),
      sports: {
        ...resolved.sports,
        [sportId]: newDivision,
      },
      transferMarket: {
        ...resolved.transferMarket,
        targets: [...freshTargets, ...resolved.transferMarket.targets].slice(0, 18),
      },
      updatedAt: now,
    },
  };
}

export interface PreparedLeagueMatch {
  sportId: SportId;
  fixtureId: string;
  season: number;
  round: number;
  homeTeam: LeagueTeam;
  awayTeam: LeagueTeam;
}

/**
 * Validates energy & fixture readiness for launching an interactive 3D League Match.
 */
export function prepareNextLeagueMatch(
  state: FranchiseState,
  sportId: SportId,
  now: number
): { ok: boolean; reason?: string; prepared?: PreparedLeagueMatch; state: FranchiseState } {
  const resolved = resolveCompletedUpgrades(state, now).state;
  const division = resolved.sports[sportId];
  if (!division) {
    return { ok: false, reason: 'Division is not unlocked.', state: resolved };
  }
  if (division.pendingSeasonSummary) {
    return { ok: false, reason: 'Season complete! Start the next season first.', state: resolved };
  }

  const roundFixtures = division.fixtures.filter(
    (f) => f.round === division.currentRound && !f.played
  );
  const userTeam = division.teams.find((t) => t.isUser);
  const userFixture = roundFixtures.find(
    (f) => f.homeTeamId === userTeam?.id || f.awayTeamId === userTeam?.id
  );
  if (!userFixture || !userTeam) {
    return { ok: false, reason: 'No fixture found for current round.', state: resolved };
  }

  const energyCheck = consumeMatchEnergy(resolved, 1, now);
  if (!energyCheck.ok) {
    return { ok: false, reason: energyCheck.reason, state: energyCheck.state };
  }

  const homeTeam = division.teams.find((t) => t.id === userFixture.homeTeamId)!;
  const awayTeam = division.teams.find((t) => t.id === userFixture.awayTeamId)!;

  return {
    ok: true,
    state: energyCheck.state,
    prepared: {
      sportId,
      fixtureId: userFixture.id,
      season: division.season,
      round: division.currentRound,
      homeTeam,
      awayTeam,
    },
  };
}

/**
 * Commits a completed League MatchResult (whether from interactive 3D live coaching or quick sim).
 */
export function commitLeagueMatchResult(
  state: FranchiseState,
  sportId: SportId,
  fixtureId: string,
  matchResult: MatchResult,
  now: number,
  seed?: number
): FranchiseState {
  const division = state.sports[sportId];
  if (!division) return state;

  const rng = createRng(seed ? seed + 7919 : undefined);

  const nextFixtures = division.fixtures.map((fix) => {
    if (fix.id === fixtureId) {
      return {
        ...fix,
        played: true,
        homeScore: matchResult.homeScore,
        awayScore: matchResult.awayScore,
      };
    }
    if (fix.round === division.currentRound && !fix.played) {
      const aiHome = division.teams.find((t) => t.id === fix.homeTeamId)!;
      const aiAway = division.teams.find((t) => t.id === fix.awayTeamId)!;
      const score = simulateAiScoreline(sportId, aiHome, aiAway, rng);
      return {
        ...fix,
        played: true,
        homeScore: score.homeScore,
        awayScore: score.awayScore,
      };
    }
    return fix;
  });

  const medLabLvl = state.facilities.medical_lab?.level ?? 1;
  const userScore = matchResult.userIsHome ? matchResult.homeScore : matchResult.awayScore;
  const oppScore = matchResult.userIsHome ? matchResult.awayScore : matchResult.homeScore;
  const resultMoraleShift = userScore > oppScore ? 4 : userScore === oppScore ? 1 : -3;
  const recoveryBoost = Math.floor(medLabLvl * 0.8);

  const nextRoster = division.roster.map((a) => ({
    ...a,
    morale: clamp(a.morale + resultMoraleShift + recoveryBoost, 40, 100),
  }));

  const maxRound = Math.max(...nextFixtures.map((f) => f.round));
  const seasonCompleted = division.currentRound >= maxRound;

  const updatedDivision: SportDivisionState = {
    ...division,
    currentRound: seasonCompleted ? division.currentRound : division.currentRound + 1,
    roster: nextRoster,
    fixtures: nextFixtures,
    lastMatchResult: matchResult,
    pendingSeasonSummary: null,
  };

  if (seasonCompleted) {
    updatedDivision.pendingSeasonSummary = buildSeasonSummary(updatedDivision, now);
  }

  const nextTreasury = Math.max(0, state.treasury + matchResult.financials.netProfit);
  const nextPrestige = state.prestige + matchResult.financials.prestigeDelta;
  const nextSponsor = {
    ...syncSponsorWithPrestige(state.sponsor, nextPrestige),
    matchesSinceClaim: state.sponsor.matchesSinceClaim + 1,
  };

  const committed: FranchiseState = {
    ...state,
    treasury: nextTreasury,
    prestige: nextPrestige,
    sponsor: nextSponsor,
    sports: {
      ...state.sports,
      [sportId]: updatedDivision,
    },
    academy: {
      ...state.academy,
      matchesSinceScout: state.academy.matchesSinceScout + 1,
    },
    totalMatchesPlayed: state.totalMatchesPlayed + 1,
    updatedAt: now,
  };

  return recordQuestProgress(committed, 'match', 1);
}

/**
 * Pure single-call match play (used by unit tests & quick matchday sim).
 * Bypasses energy check only when ignoreEnergy is passed (for deterministic 14-round unit tests).
 */
export function playNextMatch(
  state: FranchiseState,
  sportId: SportId,
  now: number,
  seed?: number,
  ignoreEnergy = true
): { ok: boolean; reason?: string; match?: MatchResult; state: FranchiseState } {
  const prepState = ignoreEnergy ? { ...state, devFastMode: true } : state;
  const prep = prepareNextLeagueMatch(prepState, sportId, now);
  if (!prep.ok || !prep.prepared) {
    return { ok: false, reason: prep.reason, state };
  }

  const matchResult = simulateMatch({
    state: prep.state,
    sportId,
    mode: 'league',
    season: prep.prepared.season,
    round: prep.prepared.round,
    homeTeam: prep.prepared.homeTeam,
    awayTeam: prep.prepared.awayTeam,
    now,
    seed,
  });

  const nextState = commitLeagueMatchResult(
    ignoreEnergy ? { ...prep.state, devFastMode: state.devFastMode } : prep.state,
    sportId,
    prep.prepared.fixtureId,
    matchResult,
    now,
    seed
  );

  return { ok: true, match: matchResult, state: nextState };
}

export function playFullClubMatchday(
  state: FranchiseState,
  now: number
): { results: MatchResult[]; state: FranchiseState } {
  let working = state;
  const results: MatchResult[] = [];

  for (const sportId of working.unlockedSports) {
    const res = playNextMatch(working, sportId, now, undefined, false);
    if (res.ok && res.match) {
      working = res.state;
      results.push(res.match);
    }
  }

  return { results, state: working };
}
