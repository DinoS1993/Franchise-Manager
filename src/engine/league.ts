import { getSportConfig } from '../data/sports';
import type {
  ClubIdentity,
  Fixture,
  FranchiseState,
  LeagueTeam,
  PublicClubSnapshot,
  SeasonHonorArchiveEntry,
  SeasonSummary,
  SportDivisionState,
  SportId,
  StandingRow,
  TacticStyle,
} from '../types/game';
import { ageAndDevelopRoster, generateStarterRoster, getLineupAverageRating } from './athlete';
import { buildSeasonHonorArchiveEntry } from './clubDepthPhase2';
import { clamp, createId, createRng, type Rng } from './rng';
import { computeSeasonAwards } from './seasonLifecycle';
import { deriveClubShortCode } from './shortCode';
import { deriveOpponentTacticsForTeam, getFormationPreset } from './tactics';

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

  const tierBase = 58 + (divisionTier - 1) * 4;

  // Pull up to 5 real online player ghost rosters from clubs_public matched near this division's OVR.
  // Any remaining slots (up to 11 rivals) seamlessly backfill with balanced AI clubs so leagues never stall.
  const matchingGhosts: LeagueTeam[] = onlineGhosts
    .filter((g) => {
      if (g.isBot || g.clubName === club.name) return false;
      const meta = g.sportRatings[sportId];
      if (!meta) return false;
      return Math.abs(meta.rating - tierBase) <= 12;
    })
    .sort(
      (a, b) =>
        Math.abs(a.sportRatings[sportId]!.rating - tierBase) -
        Math.abs(b.sportRatings[sportId]!.rating - tierBase)
    )
    .slice(0, 5)
    .map((g) => {
      const meta = g.sportRatings[sportId]!;
      const derived = deriveOpponentTacticsForTeam(sportId, {
        id: `ghost_${sportId}_${g.uid}`,
        name: g.clubName,
        tactic: meta.tactic,
        formation: meta.formation,
        passing: meta.passing,
        pressing: meta.pressing,
        focusZone: meta.focusZone,
        tempo: meta.tempo,
        transition: meta.transition,
      });
      const formName = getFormationPreset(sportId, derived.formation).name;
      return {
        id: `ghost_${sportId}_${g.uid}`,
        name: g.clubName,
        shortCode: g.shortCode,
        isUser: false,
        isOnlineGhost: true,
        rating: meta.rating,
        tactic: meta.tactic,
        formation: derived.formation,
        passing: derived.passing,
        pressing: derived.pressing,
        focusZone: derived.focusZone,
        tempo: derived.tempo,
        transition: derived.transition,
        styleSummary: meta.styleSummary ?? `${formName} · ${derived.transition === 'counter' ? 'Counter' : derived.passing === 'short' ? 'Possession' : 'Balanced'}`,
        clubBonusPct: meta.clubBonusPct,
        traitBonus: meta.traitBonus,
        primaryColor: g.primaryColor,
      };
    });

  // 12-team league = 22 rounds (22-day Monthly Season at 1 League match/day!)
  const extraRivals = [
    'SC Valletta',
    'AC Verona Pro',
    'FK Jadran',
    'Club Deportivo Nova',
    'Olympia Metro',
  ];
  const allAiNames = [...config.aiTeamNames, ...extraRivals];
  const ratingSpread = [-4, -3, -2, -1, -1, 0, 0, 1, 2, 3, 4];
  const neededAi = Math.max(0, 11 - matchingGhosts.length);

  const usedCodes = new Set<string>([
    club.shortCode.toUpperCase(),
    ...matchingGhosts.map((g) => g.shortCode.toUpperCase()),
  ]);

  const aiTeams: LeagueTeam[] = allAiNames.slice(0, neededAi).map((name, idx) => {
    const id = `ai_${sportId}_${idx + 1}`;
    const tactic = AI_TACTICS[(idx + rng.int(0, 2)) % AI_TACTICS.length];
    const derived = deriveOpponentTacticsForTeam(sportId, { id, name, tactic });
    const formName = getFormationPreset(sportId, derived.formation).name;
    const shortCode = deriveClubShortCode(name, usedCodes);
    usedCodes.add(shortCode);
    return {
      id,
      name,
      shortCode,
      isUser: false,
      rating: clamp(tierBase + (ratingSpread[idx] ?? 0) + rng.int(-1, 1), 50, 94),
      tactic,
      formation: derived.formation,
      passing: derived.passing,
      pressing: derived.pressing,
      focusZone: derived.focusZone,
      tempo: derived.tempo,
      transition: derived.transition,
      styleSummary: `${formName} · ${derived.pressing === 'high' ? 'High Press' : derived.transition === 'counter' ? 'Counter' : 'Structured'}`,
      primaryColor: AI_TEAM_COLORS[idx % AI_TEAM_COLORS.length],
    };
  });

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

export interface DivisionTierMeta {
  tier: number;
  name: string;
  shortName: string;
  badgeClass: string;
}

export function getDivisionTierMeta(tier: number): DivisionTierMeta {
  const safeTier = Math.max(1, Math.floor(tier));
  if (safeTier === 1) {
    return {
      tier: 1,
      name: 'Regional League',
      shortName: 'Regional',
      badgeClass: 'border-slate-500/45 bg-slate-500/15 text-slate-200',
    };
  }
  if (safeTier === 2) {
    return {
      tier: 2,
      name: 'National Division',
      shortName: 'National',
      badgeClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
    };
  }
  if (safeTier === 3) {
    return {
      tier: 3,
      name: 'Championship',
      shortName: 'Champ.',
      badgeClass: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
    };
  }
  if (safeTier === 4) {
    return {
      tier: 4,
      name: 'Premier Division',
      shortName: 'Premier',
      badgeClass: 'border-violet-400/50 bg-violet-500/20 text-violet-200',
    };
  }
  if (safeTier === 5) {
    return {
      tier: 5,
      name: 'Continental Super League',
      shortName: 'Super League',
      badgeClass: 'border-amber-400/55 bg-amber-500/20 text-amber-200',
    };
  }
  return {
    tier: safeTier,
    name: `World Masters (Tier ${safeTier})`,
    shortName: `Masters T${safeTier}`,
    badgeClass: 'border-rose-400/60 bg-rose-500/20 text-rose-200',
  };
}

export function getSpecialistRoleLabel(sportId: SportId): string {
  switch (sportId) {
    case 'basketball':
      return 'Clutch Closer';
    case 'volleyball':
    case 'tennis':
      return 'Ace Server';
    case 'ice_hockey':
      return 'Power-Play Sniper';
    case 'water_polo':
      return 'Man-Up Specialist';
    case 'handball':
      return '7m Penalty Taker';
    default:
      return 'Set-Piece & Penalty Taker';
  }
}

export function pickDefaultRivalTeamId(teams: LeagueTeam[], userRating: number): string | undefined {
  const rivals = teams.filter((t) => !t.isUser);
  if (rivals.length === 0) return undefined;
  // Pick the fiercest title challenger closest to (or slightly above) the user's OVR, preferring live ghosts
  const ranked = [...rivals].sort((a, b) => {
    const aScore = Math.abs(a.rating - (userRating + 2)) - (a.isOnlineGhost ? 1.5 : 0);
    const bScore = Math.abs(b.rating - (userRating + 2)) - (b.isOnlineGhost ? 1.5 : 0);
    return aScore - bScore;
  });
  return ranked[0]?.id;
}

export function resolveDivisionRival(division: SportDivisionState): LeagueTeam | null {
  if (division.rivalTeamId) {
    const found = division.teams.find((t) => !t.isUser && t.id === division.rivalTeamId);
    if (found) return found;
  }
  const userRating = getLineupAverageRating(division.roster, division.starterIds);
  const fallbackId = pickDefaultRivalTeamId(division.teams, userRating);
  return division.teams.find((t) => t.id === fallbackId) ?? null;
}

export function resolveDivisionLeadership(division: SportDivisionState): {
  captain: SportDivisionState['roster'][number] | null;
  specialist: SportDivisionState['roster'][number] | null;
  specialistRoleLabel: string;
} {
  const starters = division.roster.filter((a) => division.starterIds.includes(a.id));
  const pool = starters.length > 0 ? starters : division.roster;

  const captain =
    division.roster.find((a) => a.id === division.captainId) ??
    [...pool].sort((a, b) => b.overall + b.age * 0.4 - (a.overall + a.age * 0.4))[0] ??
    null;

  const specialist =
    division.roster.find((a) => a.id === division.specialistId) ??
    [...pool].sort((a, b) => b.attack * 1.2 + b.tacticalIQ * 0.5 - (a.attack * 1.2 + a.tacticalIQ * 0.5))[0] ??
    null;

  return {
    captain,
    specialist,
    specialistRoleLabel: getSpecialistRoleLabel(division.sportId),
  };
}

export function setDivisionLeadership(
  state: FranchiseState,
  sportId: SportId,
  role: 'captain' | 'specialist',
  athleteId: string,
  now: number
): FranchiseState {
  const division = state.sports[sportId];
  if (!division || !division.roster.some((a) => a.id === athleteId)) return state;
  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...division,
        captainId: role === 'captain' ? athleteId : division.captainId,
        specialistId: role === 'specialist' ? athleteId : division.specialistId,
      },
    },
    updatedAt: now,
  };
}

export function createSportDivision(
  sportId: SportId,
  club: ClubIdentity,
  divisionTier = 1,
  rng: Rng = createRng(),
  onlineGhosts: PublicClubSnapshot[] = []
): SportDivisionState {
  const { roster, starterIds } = generateStarterRoster(sportId, (divisionTier - 1) * 2, rng);
  const userRating = getLineupAverageRating(roster, starterIds);
  const teams = createLeagueTeams(sportId, club, divisionTier, userRating, rng, onlineGhosts);
  const fixtures = generateDoubleRoundRobinSchedule(teams, rng);
  const starters = roster.filter((a) => starterIds.includes(a.id));
  const defaultCaptain = [...starters].sort(
    (a, b) => b.overall + b.age * 0.4 - (a.overall + a.age * 0.4)
  )[0];
  const defaultSpecialist = [...starters].sort(
    (a, b) => b.attack * 1.2 + b.tacticalIQ * 0.5 - (a.attack * 1.2 + a.tacticalIQ * 0.5)
  )[0];

  return {
    sportId,
    season: 1,
    divisionTier,
    currentRound: 1,
    tactic: 'balanced',
    roster,
    starterIds,
    captainId: defaultCaptain?.id,
    specialistId: defaultSpecialist?.id,
    rivalTeamId: pickDefaultRivalTeamId(teams, userRating),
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

export interface TeamPlayStyleMeta {
  tactic: TacticStyle;
  label: string;
  shortLabel: string;
  recommendedCounter: TacticStyle;
  description: string;
}

const SPORT_STYLE_FLAVORS: Record<
  'pitch' | 'court' | 'net' | 'ice',
  Record<TacticStyle, string[]>
> = {
  pitch: {
    attacking: ['High Press', 'Wing Blitz', 'Vertical Attack'],
    balanced: ['Possession', 'Fluid Control', 'Midfield Tempo'],
    defensive: ['Low Block', 'Counter-Attack', 'Compact Shell'],
  },
  court: {
    attacking: ['Pace & Space', 'Run & Gun', 'Fast Break'],
    balanced: ['Pick & Roll', 'Motion Offense', 'Two-Way Tempo'],
    defensive: ['Paint Fortress', 'Lockdown D', 'Half-Court Grind'],
  },
  net: {
    attacking: ['Power Serve', 'Net Rush', 'Aggressive Rally'],
    balanced: ['All-Court', 'Tempo Control', 'Balanced Rotation'],
    defensive: ['Wall Defense', 'Counter-Punch', 'Long-Rally Grind'],
  },
  ice: {
    attacking: ['Forecheck Blitz', 'Power Rush', 'High Tempo'],
    balanced: ['Two-Way Flow', 'Puck Control', 'Balanced Lines'],
    defensive: ['Neutral Trap', 'Blue-Line Lock', 'Counter Strike'],
  },
};

export function getTeamPlayStyle(team: LeagueTeam, sportId: SportId): TeamPlayStyleMeta {
  const bucket: 'pitch' | 'court' | 'net' | 'ice' =
    sportId === 'basketball' || sportId === 'handball'
      ? 'court'
      : sportId === 'volleyball' || sportId === 'tennis'
        ? 'net'
        : sportId === 'ice_hockey' || sportId === 'water_polo'
          ? 'ice'
          : 'pitch';

  let hash = 0;
  for (let i = 0; i < team.id.length; i++) {
    hash = (hash * 31 + team.id.charCodeAt(i)) | 0;
  }
  const pool = SPORT_STYLE_FLAVORS[bucket][team.tactic];
  const label = pool[Math.abs(hash) % pool.length];
  const counterMap: Record<TacticStyle, TacticStyle> = {
    attacking: 'defensive',
    balanced: 'attacking',
    defensive: 'balanced',
  };
  const description =
    team.tactic === 'attacking'
      ? 'Pushes numbers forward at high pace; vulnerable to disciplined counters.'
      : team.tactic === 'defensive'
        ? 'Protects deep space and absorbs pressure; best unlocked with balanced patience.'
        : 'Controls rhythm across every zone; disrupt them with aggressive tempo.';

  return {
    tactic: team.tactic,
    label,
    shortLabel:
      team.tactic === 'attacking' ? 'ATT' : team.tactic === 'defensive' ? 'DEF' : 'BAL',
    recommendedCounter: counterMap[team.tactic],
    description,
  };
}

export function computeStandings(division: SportDivisionState): StandingRow[] {
  const config = getSportConfig(division.sportId);
  const map = new Map<string, StandingRow>();
  const liveUserOvr = getLineupAverageRating(division.roster, division.starterIds);
  const formMap = new Map<string, ('W' | 'D' | 'L')[]>();

  for (const team of division.teams) {
    const resolvedTactic = team.isUser
      ? (division.detailedTactics?.mentality ?? division.tactic)
      : team.tactic;
    const style = getTeamPlayStyle({ ...team, tactic: resolvedTactic }, division.sportId);
    formMap.set(team.id, []);
    map.set(team.id, {
      teamId: team.id,
      teamName: team.name,
      shortCode: team.shortCode,
      isUser: team.isUser,
      isOnlineGhost: team.isOnlineGhost,
      primaryColor: team.primaryColor,
      rating: team.isUser ? liveUserOvr : team.rating,
      tactic: resolvedTactic,
      styleLabel: style.label,
      form: [],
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

  const orderedPlayed = division.fixtures
    .filter((f) => f.played && f.homeScore !== undefined && f.awayScore !== undefined)
    .sort((a, b) => a.round - b.round);

  for (const fix of orderedPlayed) {
    const h = map.get(fix.homeTeamId);
    const a = map.get(fix.awayTeamId);
    if (!h || !a) continue;

    const hs = fix.homeScore!;
    const as = fix.awayScore!;

    h.played += 1;
    a.played += 1;
    h.scored += hs;
    h.conceded += as;
    a.scored += as;
    a.conceded += hs;
    h.diff = h.scored - h.conceded;
    a.diff = a.scored - a.conceded;

    if (hs > as) {
      h.won += 1;
      a.lost += 1;
      h.points += config.pointsSystem.win;
      a.points += config.pointsSystem.loss;
      formMap.get(h.teamId)!.push('W');
      formMap.get(a.teamId)!.push('L');
    } else if (hs < as) {
      a.won += 1;
      h.lost += 1;
      a.points += config.pointsSystem.win;
      h.points += config.pointsSystem.loss;
      formMap.get(h.teamId)!.push('L');
      formMap.get(a.teamId)!.push('W');
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += config.pointsSystem.draw;
      a.points += config.pointsSystem.draw;
      formMap.get(h.teamId)!.push('D');
      formMap.get(a.teamId)!.push('D');
    }
  }

  for (const row of map.values()) {
    row.form = (formMap.get(row.teamId) ?? []).slice(-5);
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.diff !== a.diff) return b.diff - a.diff;
    if (b.scored !== a.scored) return b.scored - a.scored;
    return a.teamName.localeCompare(b.teamName);
  });
}

export interface HeadToHeadSummary {
  wins: number;
  draws: number;
  losses: number;
  meetings: { round: number; userIsHome: boolean; userScore: number; oppScore: number }[];
  recentRivalResults: { round: number; opponentName: string; teamScore: number; oppScore: number; outcome: 'W' | 'D' | 'L' }[];
}

export function getHeadToHead(division: SportDivisionState, rivalTeamId: string): HeadToHeadSummary {
  const userTeam = division.teams.find((t) => t.isUser);
  const teamMap = new Map(division.teams.map((t) => [t.id, t]));
  let wins = 0;
  let draws = 0;
  let losses = 0;
  const meetings: HeadToHeadSummary['meetings'] = [];
  const recentRivalResults: HeadToHeadSummary['recentRivalResults'] = [];

  const playedFixtures = division.fixtures
    .filter((f) => f.played && f.homeScore !== undefined && f.awayScore !== undefined)
    .sort((a, b) => a.round - b.round);

  for (const fix of playedFixtures) {
    const hs = fix.homeScore!;
    const as = fix.awayScore!;
    if (
      userTeam &&
      ((fix.homeTeamId === userTeam.id && fix.awayTeamId === rivalTeamId) ||
        (fix.awayTeamId === userTeam.id && fix.homeTeamId === rivalTeamId))
    ) {
      const userIsHome = fix.homeTeamId === userTeam.id;
      const userScore = userIsHome ? hs : as;
      const oppScore = userIsHome ? as : hs;
      if (userScore > oppScore) wins += 1;
      else if (userScore < oppScore) losses += 1;
      else draws += 1;
      meetings.push({ round: fix.round, userIsHome, userScore, oppScore });
    }

    if (fix.homeTeamId === rivalTeamId || fix.awayTeamId === rivalTeamId) {
      const rivalHome = fix.homeTeamId === rivalTeamId;
      const teamScore = rivalHome ? hs : as;
      const oppScore = rivalHome ? as : hs;
      const oppId = rivalHome ? fix.awayTeamId : fix.homeTeamId;
      const outcome: 'W' | 'D' | 'L' =
        teamScore > oppScore ? 'W' : teamScore < oppScore ? 'L' : 'D';
      recentRivalResults.push({
        round: fix.round,
        opponentName: teamMap.get(oppId)?.name ?? 'Rival',
        teamScore,
        oppScore,
        outcome,
      });
    }
  }

  return {
    wins,
    draws,
    losses,
    meetings,
    recentRivalResults: recentRivalResults.slice(-5).reverse(),
  };
}

export interface UpcomingFixtureItem {
  fixtureId: string;
  round: number;
  userIsHome: boolean;
  opponent: LeagueTeam;
  difficulty: 'easy' | 'medium' | 'hard';
}

export function getUpcomingRunIn(
  division: SportDivisionState,
  limit = 5
): UpcomingFixtureItem[] {
  const userTeam = division.teams.find((t) => t.isUser);
  if (!userTeam) return [];
  const teamMap = new Map(division.teams.map((t) => [t.id, t]));
  const userOvr = getLineupAverageRating(division.roster, division.starterIds);

  return division.fixtures
    .filter(
      (f) =>
        !f.played &&
        f.round >= division.currentRound &&
        (f.homeTeamId === userTeam.id || f.awayTeamId === userTeam.id)
    )
    .sort((a, b) => a.round - b.round)
    .slice(0, limit)
    .map((f) => {
      const userIsHome = f.homeTeamId === userTeam.id;
      const opp = teamMap.get(userIsHome ? f.awayTeamId : f.homeTeamId)!;
      const effectiveGap = opp.rating - userOvr + (userIsHome ? -2 : 2);
      const difficulty: 'easy' | 'medium' | 'hard' =
        effectiveGap >= 3 ? 'hard' : effectiveGap <= -3 ? 'easy' : 'medium';
      return {
        fixtureId: f.id,
        round: f.round,
        userIsHome,
        opponent: opp,
        difficulty,
      };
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

  const awards = computeSeasonAwards(division);

  return {
    season: division.season,
    sportId: division.sportId,
    championName: champion?.teamName ?? 'Unknown',
    userRank,
    userPoints: userRow?.points ?? 0,
    prizeMoney,
    prestigeBonus,
    topScorerOrMvp: mvp ? `${mvp.name} (${mvp.overall} OVR)` : 'Squad Effort',
    awards,
    completedAt: now,
  };
}

/**
 * Rolls a completed 22-round (12-team) division into Season N+1:
 * awards prize money & prestige, ages & develops players, returns loanees with growth, and generates fresh fixtures.
 */
export function startNextSeason(
  state: FranchiseState,
  sportId: SportId,
  now: number,
  rng: Rng = createRng(),
  onlineGhosts: PublicClubSnapshot[] = []
): { ok: boolean; reason?: string; state: FranchiseState; honor?: SeasonHonorArchiveEntry } {
  const division = state.sports[sportId];
  if (!division || !division.pendingSeasonSummary) {
    return { ok: false, reason: 'Season is not complete yet.', state };
  }

  const summary = division.pendingSeasonSummary;
  const youthLvl = state.facilities.youth_academy?.level ?? 1;
  const developedRoster = ageAndDevelopRoster(division.roster, youthLvl, rng).map((a) => {
    if (a.onLoan) {
      const loanBoost = rng.int(3, 5);
      const nextAtt = clamp(a.attack + loanBoost, 40, a.potential);
      const nextDef = clamp(a.defense + loanBoost, 40, a.potential);
      const nextPhys = clamp(a.physical + Math.max(2, loanBoost - 1), 40, a.potential);
      const nextIq = clamp(a.tacticalIQ + loanBoost, 40, a.potential);
      const nextOvr = clamp(
        Math.round((nextAtt + nextDef + nextPhys + nextIq) / 4),
        Math.min(a.potential, a.overall + 3),
        a.potential
      );
      const prevCareer = a.careerStats ?? {
        appearances: a.seasonStats?.matches ?? 0,
        goalsOrPoints: a.seasonStats?.goalsOrPoints ?? 0,
        assists: 0,
        trophies: 0,
        seasonsAtClub: 1,
      };
      return {
        ...a,
        attack: nextAtt,
        defense: nextDef,
        physical: nextPhys,
        tacticalIQ: nextIq,
        overall: nextOvr,
        sharpness: clamp((a.sharpness ?? 75) + 8, 50, 100),
        onLoan: false,
        loanClubName: undefined,
        loanReturnSeason: undefined,
        seasonStats: undefined,
        careerStats: {
          ...prevCareer,
          seasonsAtClub: prevCareer.seasonsAtClub + 1,
          trophies: prevCareer.trophies + (summary.userRank === 1 ? 1 : 0),
        },
      };
    }
    const prevCareer = a.careerStats ?? {
      appearances: a.seasonStats?.matches ?? 0,
      goalsOrPoints: a.seasonStats?.goalsOrPoints ?? 0,
      assists: 0,
      trophies: 0,
      seasonsAtClub: 1,
    };
    return {
      ...a,
      injuredMatches: 0,
      injuryLabel: undefined,
      suspendedMatches: 0,
      seasonYellowCards: 0,
      seasonStats: undefined,
      careerStats: {
        ...prevCareer,
        seasonsAtClub: prevCareer.seasonsAtClub + 1,
        trophies: prevCareer.trophies + (summary.userRank === 1 ? 1 : 0),
      },
    };
  });
  const isRelegated = division.divisionTier > 1 && summary.userRank >= division.teams.length - 1;
  const nextTier =
    summary.userRank <= 2
      ? division.divisionTier + 1
      : isRelegated
        ? Math.max(1, division.divisionTier - 1)
        : division.divisionTier;
  const userRating = getLineupAverageRating(developedRoster, division.starterIds);
  const nextTeams = createLeagueTeams(sportId, state.club, nextTier, userRating, rng, onlineGhosts);
  const nextFixtures = generateDoubleRoundRobinSchedule(nextTeams, rng);

  const qualifiedContinental =
    summary.userRank <= 2 || Boolean(division.continentalQualifiedNext) || nextTier >= 2;

  const nextDivision: SportDivisionState = {
    ...division,
    season: division.season + 1,
    divisionTier: nextTier,
    currentRound: 1,
    roster: developedRoster,
    rivalTeamId: pickDefaultRivalTeamId(nextTeams, userRating),
    secretCampsUsed: 0,
    secretCampActive: false,
    mentorshipsUsed: 0,
    teams: nextTeams,
    fixtures: nextFixtures,
    cup: undefined,
    continentalCup: undefined,
    continentalQualified: qualifiedContinental,
    continentalQualifiedNext: false,
    lastMatchResult: null,
    pendingSeasonSummary: null,
    history: [summary, ...division.history].slice(0, 12),
  };

  const honor = buildSeasonHonorArchiveEntry(summary, division.divisionTier, now);
  const nextArchive = [honor, ...(state.seasonHonorsArchive ?? [])].slice(0, 24);
  const nextSeasonNum = division.season + 1;
  const prevCaps = state.storeSeasonCaps;
  const nextStoreSeasonCaps =
    !prevCaps || nextSeasonNum > prevCaps.seasonKey
      ? {
          seasonKey: nextSeasonNum,
          prodigyContractsBought: 0,
          eliteTrialistsBought: 0,
        }
      : prevCaps;

  return {
    ok: true,
    honor,
    state: {
      ...state,
      treasury: state.treasury + summary.prizeMoney,
      prestige: state.prestige + summary.prestigeBonus,
      storeSeasonCaps: nextStoreSeasonCaps,
      seasonHonorsArchive: nextArchive,
      sports: {
        ...state.sports,
        [sportId]: nextDivision,
      },
      updatedAt: now,
    },
  };
}
