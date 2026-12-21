import { getSportConfig } from '../data/sports';
import type {
  ClubIdentity,
  Fixture,
  FranchiseState,
  LeagueTeam,
  PublicClubSnapshot,
  SeasonSummary,
  SportDivisionState,
  SportId,
  StandingRow,
  TacticStyle,
} from '../types/game';
import { ageAndDevelopRoster, generateStarterRoster, getLineupAverageRating } from './athlete';
import { clamp, createId, createRng, type Rng } from './rng';

const AI_TEAM_COLORS = [
  '#EF4444',
  '#F59E0B',
  '#10B981',
  '#3B82F6',
  '#EC4899',
  '#06B6D4',
  '#84CC16',
];

const AI_TACTICS: TacticStyle[] = ['attacking', 'balanced', 'defensive'];

function makeShortCode(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1].slice(0, 2)).toUpperCase();
  }
  return name.slice(0, 3).toUpperCase();
}

export function createLeagueTeams(
  sportId: SportId,
  club: ClubIdentity,
  divisionTier: number,
  userRating: number,
  rng: Rng = createRng(),
  onlineGhosts: PublicClubSnapshot[] = []
): LeagueTeam[] {
  const config = getSportConfig(sportId);
  const userTeam: LeagueTeam = {
    id: `user_${sportId}`,
    name: club.name,
    shortCode: club.shortCode,
    isUser: true,
    rating: userRating,
    tactic: 'balanced',
    primaryColor: club.primaryColor,
  };

  // Pull up to 5 real online player ghost rosters from clubs_public if available
  const matchingGhosts: LeagueTeam[] = onlineGhosts
    .filter((g) => !g.isBot && g.clubName !== club.name && g.sportRatings[sportId])
    .slice(0, 5)
    .map((g) => ({
      id: `ghost_${sportId}_${g.uid}`,
      name: g.clubName,
      shortCode: g.shortCode,
      isUser: false,
      isOnlineGhost: true,
      rating: g.sportRatings[sportId]!.rating,
      tactic: g.sportRatings[sportId]!.tactic,
      primaryColor: g.primaryColor,
    }));

  // 12-team league = 22 rounds (22-day Monthly Season at 1 League match/day!)
  const extraRivals = [
    'SC Valletta',
    'AC Verona Pro',
    'FK Jadran',
    'Club Deportivo Nova',
    'Olympia Metro',
  ];
  const allAiNames = [...config.aiTeamNames, ...extraRivals];
  const tierBase = 58 + (divisionTier - 1) * 4;
  const ratingSpread = [-4, -3, -2, -1, -1, 0, 0, 1, 2, 3, 4];
  const neededAi = Math.max(0, 11 - matchingGhosts.length);

  const aiTeams: LeagueTeam[] = allAiNames.slice(0, neededAi).map((name, idx) => ({
    id: `ai_${sportId}_${idx + 1}`,
    name,
    shortCode: makeShortCode(name),
    isUser: false,
    rating: clamp(tierBase + (ratingSpread[idx] ?? 0) + rng.int(-1, 1), 50, 94),
    tactic: AI_TACTICS[(idx + rng.int(0, 2)) % AI_TACTICS.length],
    primaryColor: AI_TEAM_COLORS[idx % AI_TEAM_COLORS.length],
  }));

  return [userTeam, ...matchingGhosts, ...aiTeams];
}

/**
 * Generates a balanced 12-team double round-robin schedule (22 rounds: 11 home, 11 away).
 */
export function generateDoubleRoundRobinSchedule(
  teams: LeagueTeam[],
  rng: Rng = createRng()
): Fixture[] {
  const teamIds = teams.map((t) => t.id);
  const n = teamIds.length;
  const half = n / 2;
  const rotating = teamIds.slice(1);
  const fixed = teamIds[0];

  const firstLeg: Fixture[] = [];

  for (let round = 1; round <= n - 1; round++) {
    const order = [fixed, ...rotating];
    for (let i = 0; i < half; i++) {
      const t1 = order[i];
      const t2 = order[n - 1 - i];
      const swapHome = (round + i) % 2 === 0;
      firstLeg.push({
        id: createId(`fix_r${round}`, rng),
        round,
        homeTeamId: swapHome ? t1 : t2,
        awayTeamId: swapHome ? t2 : t1,
        played: false,
      });
    }
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  const secondLeg: Fixture[] = firstLeg.map((f) => ({
    id: createId(`fix_r${f.round + (n - 1)}`, rng),
    round: f.round + (n - 1),
    homeTeamId: f.awayTeamId,
    awayTeamId: f.homeTeamId,
    played: false,
  }));

  return [...firstLeg, ...secondLeg];
}

export function createSportDivision(
  sportId: SportId,
  club: ClubIdentity,
  divisionTier = 1,
  rng: Rng = createRng()
): SportDivisionState {
  const { roster, starterIds } = generateStarterRoster(sportId, (divisionTier - 1) * 2, rng);
  const userRating = getLineupAverageRating(roster, starterIds);
  const teams = createLeagueTeams(sportId, club, divisionTier, userRating, rng);
  const fixtures = generateDoubleRoundRobinSchedule(teams, rng);

  return {
    sportId,
    season: 1,
    divisionTier,
    currentRound: 1,
    tactic: 'balanced',
    roster,
    starterIds,
    teams,
    fixtures,
    lastMatchResult: null,
    pendingSeasonSummary: null,
    history: [],
  };
}

export function simulateAiScoreline(
  sportId: SportId,
  home: LeagueTeam,
  away: LeagueTeam,
  rng: Rng
): { homeScore: number; awayScore: number } {
  const config = getSportConfig(sportId);
  const diff = (home.rating - away.rating + 2) * 0.04;

  if (config.matchFormat === 'sets') {
    const homeWin = rng.chance(clamp(0.5 + diff, 0.25, 0.75));
    const loserSets = rng.pick([0, 1, 1, 2]);
    return homeWin ? { homeScore: 3, awayScore: loserSets } : { homeScore: loserSets, awayScore: 3 };
  }

  if (config.matchFormat === 'club_tie') {
    const homeWin = rng.chance(clamp(0.5 + diff, 0.25, 0.75));
    const winnerRubbers = rng.pick([3, 4, 3, 5]);
    const loserRubbers = 5 - winnerRubbers;
    return homeWin
      ? { homeScore: winnerRubbers, awayScore: loserRubbers }
      : { homeScore: loserRubbers, awayScore: winnerRubbers };
  }

  // Timed periods sports
  let homeScore = 0;
  let awayScore = 0;
  if (config.id === 'basketball') {
    homeScore = clamp(Math.round(78 + diff * 18 + rng.int(-12, 12)), 58, 112);
    awayScore = clamp(Math.round(75 - diff * 18 + rng.int(-12, 12)), 56, 110);
  } else if (config.id === 'handball') {
    homeScore = clamp(Math.round(28 + diff * 6 + rng.int(-5, 5)), 19, 39);
    awayScore = clamp(Math.round(27 - diff * 6 + rng.int(-5, 5)), 18, 38);
  } else if (config.id === 'water_polo') {
    homeScore = clamp(Math.round(10 + diff * 4 + rng.int(-3, 3)), 5, 17);
    awayScore = clamp(Math.round(9 - diff * 4 + rng.int(-3, 3)), 4, 16);
  } else if (config.id === 'ice_hockey') {
    homeScore = clamp(Math.round(3 + diff * 2 + rng.int(-2, 2)), 0, 7);
    awayScore = clamp(Math.round(2.5 - diff * 2 + rng.int(-2, 2)), 0, 7);
  } else {
    // Football / Women's Football
    homeScore = clamp(Math.round(1.5 + diff * 1.4 + rng.int(-1, 2)), 0, 5);
    awayScore = clamp(Math.round(1.1 - diff * 1.4 + rng.int(-1, 2)), 0, 4);
  }

  if (!config.allowDraws && homeScore === awayScore) {
    if (rng.chance(clamp(0.5 + diff, 0.35, 0.65))) homeScore += 1;
    else awayScore += 1;
  }

  return { homeScore, awayScore };
}

export function computeStandings(division: SportDivisionState): StandingRow[] {
  const config = getSportConfig(division.sportId);
  const map = new Map<string, StandingRow>();

  for (const team of division.teams) {
    map.set(team.id, {
      teamId: team.id,
      teamName: team.name,
      shortCode: team.shortCode,
      isUser: team.isUser,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      scored: 0,
      conceded: 0,
      diff: 0,
      points: 0,
    });
  }

  for (const fix of division.fixtures) {
    if (!fix.played || fix.homeScore === undefined || fix.awayScore === undefined) continue;
    const h = map.get(fix.homeTeamId);
    const a = map.get(fix.awayTeamId);
    if (!h || !a) continue;

    h.played += 1;
    a.played += 1;
    h.scored += fix.homeScore;
    h.conceded += fix.awayScore;
    a.scored += fix.awayScore;
    a.conceded += fix.homeScore;
    h.diff = h.scored - h.conceded;
    a.diff = a.scored - a.conceded;

    if (fix.homeScore > fix.awayScore) {
      h.won += 1;
      a.lost += 1;
      h.points += config.pointsSystem.win;
      a.points += config.pointsSystem.loss;
    } else if (fix.homeScore < fix.awayScore) {
      a.won += 1;
      h.lost += 1;
      a.points += config.pointsSystem.win;
      h.points += config.pointsSystem.loss;
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += config.pointsSystem.draw;
      a.points += config.pointsSystem.draw;
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.diff !== a.diff) return b.diff - a.diff;
    if (b.scored !== a.scored) return b.scored - a.scored;
    return a.teamName.localeCompare(b.teamName);
  });
}

export function buildSeasonSummary(division: SportDivisionState, now: number): SeasonSummary {
  const standings = computeStandings(division);
  const champion = standings[0];
  const userIdx = standings.findIndex((s) => s.isUser);
  const userRank = userIdx >= 0 ? userIdx + 1 : standings.length || 12;
  const userRow = standings[userIdx];

  const prizeTable = [
    750_000, 520_000, 390_000, 300_000, 240_000, 195_000,
    160_000, 130_000, 105_000, 85_000, 70_000, 55_000,
  ];
  const prestigeTable = [110, 75, 55, 42, 32, 24, 18, 14, 10, 8, 6, 4];

  const tierMultiplier = 1 + (division.divisionTier - 1) * 0.25;
  const prizeMoney = Math.round(((prizeTable[userRank - 1] ?? 55_000) * tierMultiplier) / 5000) * 5000;
  const prestigeBonus = prestigeTable[userRank - 1] ?? 4;

  const mvp = [...division.roster].sort((a, b) => b.overall - a.overall)[0];

  return {
    season: division.season,
    sportId: division.sportId,
    championName: champion?.teamName ?? 'Unknown',
    userRank,
    userPoints: userRow?.points ?? 0,
    prizeMoney,
    prestigeBonus,
    topScorerOrMvp: mvp ? `${mvp.name} (${mvp.overall} OVR)` : 'Squad Effort',
    completedAt: now,
  };
}

/**
 * Rolls a completed 22-round (12-team) division into Season N+1:
 * awards prize money & prestige, ages & develops players, and generates fresh fixtures.
 */
export function startNextSeason(
  state: FranchiseState,
  sportId: SportId,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState } {
  const division = state.sports[sportId];
  if (!division || !division.pendingSeasonSummary) {
    return { ok: false, reason: 'Season is not complete yet.', state };
  }

  const summary = division.pendingSeasonSummary;
  const youthLvl = state.facilities.youth_academy?.level ?? 1;
  const developedRoster = ageAndDevelopRoster(division.roster, youthLvl, rng);
  const nextTier = summary.userRank <= 2 ? division.divisionTier + 1 : division.divisionTier;
  const userRating = getLineupAverageRating(developedRoster, division.starterIds);
  const nextTeams = createLeagueTeams(sportId, state.club, nextTier, userRating, rng);
  const nextFixtures = generateDoubleRoundRobinSchedule(nextTeams, rng);

  const nextDivision: SportDivisionState = {
    ...division,
    season: division.season + 1,
    divisionTier: nextTier,
    currentRound: 1,
    roster: developedRoster,
    teams: nextTeams,
    fixtures: nextFixtures,
    lastMatchResult: null,
    pendingSeasonSummary: null,
    history: [summary, ...division.history].slice(0, 12),
  };

  return {
    ok: true,
    state: {
      ...state,
      treasury: state.treasury + summary.prizeMoney,
      prestige: state.prestige + summary.prestigeBonus,
      sports: {
        ...state.sports,
        [sportId]: nextDivision,
      },
      updatedAt: now,
    },
  };
}
