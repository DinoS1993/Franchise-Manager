import { getSportConfig } from '../data/sports';
import type {
  CupMatch,
  CupStage,
  DivisionCupState,
  FranchiseState,
  LeagueTeam,
  MatchResult,
  SportDivisionState,
  SportId,
} from '../types/game';
import { addSeasonPassXp } from './clubOps';
import { applyMatchToSupporterPulse, getActiveDirectiveEffects } from './clubCulture';
import {
  advanceDivisionUnitSync,
  getDoctrineEffects,
  recordRivalryMatch,
} from './clubDepthPhase2';
import { createInitialBoard, evaluateBoardObjectives, pushInboxMessage } from './fmSystems';
import { simulateAiScoreline } from './league';
import { consumeMatchEnergy, recordQuestProgress } from './retention';
import { clamp, createId, createRng, type Rng } from './rng';
import { deriveClubShortCode } from './shortCode';
import { applyPostMatchAvailability } from './tactics';

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) || 1337;
}

export function createDivisionCup(
  division: SportDivisionState,
  rng?: Rng
): DivisionCupState {
  const localRng = rng ?? createRng(hashSeed(`cup_${division.sportId}_s${division.season}`));
  const config = getSportConfig(division.sportId);
  const userTeam = division.teams.find((t) => t.isUser) ?? division.teams[0];
  const others = division.teams.filter((t) => t.id !== userTeam.id);

  // Pick 7 rivals deterministically and shuffle for varied cup brackets each season
  const shuffled = [...others];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = localRng.int(0, i);
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const participants = [userTeam, ...shuffled.slice(0, 7)];
  // Pad safely if a custom test division ever has fewer than 8 teams
  while (participants.length < 8) {
    participants.push(division.teams[participants.length % division.teams.length]);
  }

  const qfMatches: CupMatch[] = [0, 1, 2, 3].map((slot) => ({
    id: `cup_${division.sportId}_s${division.season}_qf${slot}`,
    stage: 'quarterfinal',
    slot,
    homeTeamId: participants[slot * 2].id,
    awayTeamId: participants[slot * 2 + 1].id,
    played: false,
  }));

  const sfMatches: CupMatch[] = [0, 1].map((slot) => ({
    id: `cup_${division.sportId}_s${division.season}_sf${slot}`,
    stage: 'semifinal',
    slot,
    homeTeamId: null,
    awayTeamId: null,
    played: false,
  }));

  const finalMatch: CupMatch = {
    id: `cup_${division.sportId}_s${division.season}_final`,
    stage: 'final',
    slot: 0,
    homeTeamId: null,
    awayTeamId: null,
    played: false,
  };

  return {
    season: division.season,
    name: `${config.shortName} Cup`,
    stage: 'quarterfinal',
    matches: [...qfMatches, ...sfMatches, finalMatch],
    userEliminated: false,
    rewardClaimed: false,
  };
}

export function ensureDivisionCup(division: SportDivisionState): DivisionCupState {
  if (division.cup && division.cup.season === division.season) {
    return division.cup;
  }
  return createDivisionCup(division);
}

export function getUserActiveCupMatch(division: SportDivisionState): {
  cup: DivisionCupState;
  match: CupMatch;
  homeTeam: LeagueTeam;
  awayTeam: LeagueTeam;
} | null {
  const cup = ensureDivisionCup(division);
  if (cup.stage === 'complete' || cup.userEliminated) return null;
  const userTeam = division.teams.find((t) => t.isUser);
  if (!userTeam) return null;

  const match = cup.matches.find(
    (m) =>
      m.stage === cup.stage &&
      !m.played &&
      (m.homeTeamId === userTeam.id || m.awayTeamId === userTeam.id)
  );
  if (!match || !match.homeTeamId || !match.awayTeamId) return null;
  const homeTeam = division.teams.find((t) => t.id === match.homeTeamId);
  const awayTeam = division.teams.find((t) => t.id === match.awayTeamId);
  if (!homeTeam || !awayTeam) return null;

  return { cup, match, homeTeam, awayTeam };
}

export interface PreparedCupMatch {
  sportId: SportId;
  cupMatchId: string;
  stage: 'quarterfinal' | 'semifinal' | 'final';
  season: number;
  homeTeam: LeagueTeam;
  awayTeam: LeagueTeam;
}

export function prepareCupMatch(
  state: FranchiseState,
  sportId: SportId,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState; prepared?: PreparedCupMatch } {
  const division = state.sports[sportId];
  if (!division) return { ok: false, reason: 'Division not unlocked.', state };

  const active = getUserActiveCupMatch(division);
  if (!active) {
    return { ok: false, reason: 'No active Cup tie available this season.', state };
  }

  const energyCheck = consumeMatchEnergy(state, 1, now);
  if (!energyCheck.ok) {
    return { ok: false, reason: energyCheck.reason, state: energyCheck.state };
  }

  const nextState: FranchiseState = {
    ...energyCheck.state,
    sports: {
      ...energyCheck.state.sports,
      [sportId]: {
        ...division,
        cup: active.cup,
      },
    },
    updatedAt: now,
  };

  return {
    ok: true,
    state: nextState,
    prepared: {
      sportId,
      cupMatchId: active.match.id,
      stage: active.match.stage,
      season: division.season,
      homeTeam: active.homeTeam,
      awayTeam: active.awayTeam,
    },
  };
}

function simulateKnockoutAiMatch(
  sportId: SportId,
  home: LeagueTeam,
  away: LeagueTeam,
  rng: Rng
): { homeScore: number; awayScore: number; winnerTeamId: string } {
  let { homeScore, awayScore } = simulateAiScoreline(sportId, home, away, rng);
  if (homeScore === awayScore) {
    const homeEdge = clamp(0.5 + (home.rating - away.rating) * 0.02, 0.35, 0.65);
    if (rng.chance(homeEdge)) homeScore += 1;
    else awayScore += 1;
  }
  return {
    homeScore,
    awayScore,
    winnerTeamId: homeScore > awayScore ? home.id : away.id,
  };
}

function populateNextStageMatches(matches: CupMatch[], completedStage: 'quarterfinal' | 'semifinal'): CupMatch[] {
  const winners = matches
    .filter((m) => m.stage === completedStage)
    .sort((a, b) => a.slot - b.slot)
    .map((m) => m.winnerTeamId ?? m.homeTeamId);

  const nextStage: 'semifinal' | 'final' = completedStage === 'quarterfinal' ? 'semifinal' : 'final';
  return matches.map((m) => {
    if (m.stage !== nextStage) return m;
    return {
      ...m,
      homeTeamId: winners[m.slot * 2] ?? null,
      awayTeamId: winners[m.slot * 2 + 1] ?? null,
    };
  });
}

function resolveRemainingAiStages(
  sportId: SportId,
  teams: LeagueTeam[],
  matches: CupMatch[],
  startStage: 'semifinal' | 'final',
  rng: Rng
): { matches: CupMatch[]; championTeamId: string; championName: string } {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  let working = matches;

  const stages: ('semifinal' | 'final')[] =
    startStage === 'semifinal' ? ['semifinal', 'final'] : ['final'];

  for (const st of stages) {
    working = working.map((m) => {
      if (m.stage !== st || m.played || !m.homeTeamId || !m.awayTeamId) return m;
      const h = teamMap.get(m.homeTeamId)!;
      const a = teamMap.get(m.awayTeamId)!;
      const res = simulateKnockoutAiMatch(sportId, h, a, rng);
      return {
        ...m,
        played: true,
        homeScore: res.homeScore,
        awayScore: res.awayScore,
        winnerTeamId: res.winnerTeamId,
      };
    });
    if (st === 'semifinal') {
      working = populateNextStageMatches(working, 'semifinal');
    }
  }

  const finalM = working.find((m) => m.stage === 'final')!;
  const championTeamId = finalM.winnerTeamId ?? finalM.homeTeamId ?? teams[0].id;
  const championName = teamMap.get(championTeamId)?.name ?? 'Cup Champion';
  return { matches: working, championTeamId, championName };
}

const CONTINENTAL_CLUB_POOL: {
  name: string;
  shortCode: string;
  primaryColor: string;
  tactic: 'attacking' | 'balanced' | 'defensive';
}[] = [
  { name: 'Nordic Crown SC', shortCode: 'NCR', primaryColor: '#0284C7', tactic: 'balanced' },
  { name: 'Iberia Sol CF', shortCode: 'IBS', primaryColor: '#EA580C', tactic: 'attacking' },
  { name: 'Alpine Valor AC', shortCode: 'ALV', primaryColor: '#DC2626', tactic: 'defensive' },
  { name: 'Adriatic Star BC', shortCode: 'ADS', primaryColor: '#2563EB', tactic: 'attacking' },
  { name: 'Danube Royal Club', shortCode: 'DRC', primaryColor: '#7C3AED', tactic: 'balanced' },
  { name: 'Baltic Union SK', shortCode: 'BUS', primaryColor: '#059669', tactic: 'defensive' },
  { name: 'Rhine Athletic SV', shortCode: 'RAS', primaryColor: '#D97706', tactic: 'attacking' },
  { name: 'Aegean Crest AO', shortCode: 'AGC', primaryColor: '#0891B2', tactic: 'balanced' },
  { name: 'Apennine Forge AS', shortCode: 'APF', primaryColor: '#991B1B', tactic: 'defensive' },
  { name: 'Vistula Knights KS', shortCode: 'VKS', primaryColor: '#4F46E5', tactic: 'balanced' },
  { name: 'Atlantic Peak FC', shortCode: 'ATP', primaryColor: '#0D9488', tactic: 'attacking' },
  { name: 'Bohemia Gold SK', shortCode: 'BGS', primaryColor: '#CA8A04', tactic: 'balanced' },
];

export function isContinentalQualified(division: SportDivisionState): boolean {
  return Boolean(division.continentalQualified || division.divisionTier >= 2);
}

export function createContinentalCup(
  division: SportDivisionState,
  rng?: Rng
): DivisionCupState {
  const localRng = rng ?? createRng(hashSeed(`cont_${division.sportId}_s${division.season}`));
  const config = getSportConfig(division.sportId);
  const userTeam = division.teams.find((t) => t.isUser) ?? division.teams[0];

  const pool = [...CONTINENTAL_CLUB_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = localRng.int(0, i);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const rivals: LeagueTeam[] = pool.slice(0, 7).map((tpl, idx) => ({
    id: `cont_${division.sportId}_s${division.season}_t${idx}`,
    name: tpl.name,
    shortCode: tpl.shortCode,
    isUser: false,
    rating: clamp(userTeam.rating + localRng.int(2, 6), 58, 96),
    tactic: tpl.tactic,
    primaryColor: tpl.primaryColor,
  }));

  const participants = [userTeam, ...rivals];
  const qfMatches: CupMatch[] = [0, 1, 2, 3].map((slot) => ({
    id: `cont_${division.sportId}_s${division.season}_qf${slot}`,
    stage: 'quarterfinal',
    slot,
    homeTeamId: participants[slot * 2].id,
    awayTeamId: participants[slot * 2 + 1].id,
    played: false,
  }));

  const sfMatches: CupMatch[] = [0, 1].map((slot) => ({
    id: `cont_${division.sportId}_s${division.season}_sf${slot}`,
    stage: 'semifinal',
    slot,
    homeTeamId: null,
    awayTeamId: null,
    played: false,
  }));

  const finalMatch: CupMatch = {
    id: `cont_${division.sportId}_s${division.season}_final`,
    stage: 'final',
    slot: 0,
    homeTeamId: null,
    awayTeamId: null,
    played: false,
  };

  return {
    season: division.season,
    name: `${config.shortName} Continental Champions Cup`,
    stage: 'quarterfinal',
    matches: [...qfMatches, ...sfMatches, finalMatch],
    userEliminated: false,
    rewardClaimed: false,
    isContinental: true,
    participants,
  };
}

export function ensureContinentalCup(division: SportDivisionState): DivisionCupState | null {
  if (!isContinentalQualified(division)) return null;
  if (division.continentalCup && division.continentalCup.season === division.season) {
    return division.continentalCup;
  }
  return createContinentalCup(division);
}

export function getUserActiveContinentalMatch(division: SportDivisionState): {
  cup: DivisionCupState;
  match: CupMatch;
  homeTeam: LeagueTeam;
  awayTeam: LeagueTeam;
} | null {
  const cup = ensureContinentalCup(division);
  if (!cup || cup.stage === 'complete' || cup.userEliminated) return null;
  const participants = cup.participants ?? division.teams;
  const userTeam = participants.find((t) => t.isUser) ?? division.teams.find((t) => t.isUser);
  if (!userTeam) return null;

  const match = cup.matches.find(
    (m) =>
      m.stage === cup.stage &&
      !m.played &&
      (m.homeTeamId === userTeam.id || m.awayTeamId === userTeam.id)
  );
  if (!match || !match.homeTeamId || !match.awayTeamId) return null;
  const homeTeam = participants.find((t) => t.id === match.homeTeamId);
  const awayTeam = participants.find((t) => t.id === match.awayTeamId);
  if (!homeTeam || !awayTeam) return null;

  return { cup, match, homeTeam, awayTeam };
}

export function prepareContinentalCupMatch(
  state: FranchiseState,
  sportId: SportId,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState; prepared?: PreparedCupMatch } {
  const division = state.sports[sportId];
  if (!division) return { ok: false, reason: 'Division not unlocked.', state };

  const active = getUserActiveContinentalMatch(division);
  if (!active) {
    return {
      ok: false,
      reason: 'Finish Top 2 in your League or win the Division Cup to qualify for the Continental Champions Cup.',
      state,
    };
  }

  const energyCheck = consumeMatchEnergy(state, 1, now);
  if (!energyCheck.ok) {
    return { ok: false, reason: energyCheck.reason, state: energyCheck.state };
  }

  const nextState: FranchiseState = {
    ...energyCheck.state,
    sports: {
      ...energyCheck.state.sports,
      [sportId]: {
        ...division,
        continentalCup: active.cup,
      },
    },
    updatedAt: now,
  };

  return {
    ok: true,
    state: nextState,
    prepared: {
      sportId,
      cupMatchId: active.match.id,
      stage: active.match.stage,
      season: division.season,
      homeTeam: active.homeTeam,
      awayTeam: active.awayTeam,
    },
  };
}

function commitTournamentMatchInternal(
  state: FranchiseState,
  sportId: SportId,
  cupMatchId: string,
  matchResult: MatchResult,
  now: number,
  isContinental: boolean,
  seed?: number
): FranchiseState {
  const division = state.sports[sportId];
  if (!division) return state;

  const cup = isContinental ? ensureContinentalCup(division) : ensureDivisionCup(division);
  if (!cup) return state;
  const targetMatch = cup.matches.find((m) => m.id === cupMatchId);
  if (!targetMatch || targetMatch.played) return state;

  const rng = createRng(seed ? seed + (isContinental ? 6113 : 3571) : undefined);
  const participants = cup.participants ?? division.teams;
  const teamMap = new Map(participants.map((t) => [t.id, t]));
  const userTeam = participants.find((t) => t.isUser) ?? division.teams.find((t) => t.isUser)!;

  // Guarantee a knockout winner even if a caller passed a drawn score
  let finalHome = matchResult.homeScore;
  let finalAway = matchResult.awayScore;
  if (finalHome === finalAway) {
    if (matchResult.userIsHome) finalHome += 1;
    else finalAway += 1;
  }
  const userMatchWinnerId = finalHome > finalAway ? targetMatch.homeTeamId! : targetMatch.awayTeamId!;
  const userWon = userMatchWinnerId === userTeam.id;

  // Update the current stage: user's match + AI ties in the same stage
  let nextMatches = cup.matches.map((m) => {
    if (m.id === cupMatchId) {
      return {
        ...m,
        played: true,
        homeScore: finalHome,
        awayScore: finalAway,
        winnerTeamId: userMatchWinnerId,
      };
    }
    if (m.stage === targetMatch.stage && !m.played && m.homeTeamId && m.awayTeamId) {
      const h = teamMap.get(m.homeTeamId)!;
      const a = teamMap.get(m.awayTeamId)!;
      const res = simulateKnockoutAiMatch(sportId, h, a, rng);
      return {
        ...m,
        played: true,
        homeScore: res.homeScore,
        awayScore: res.awayScore,
        winnerTeamId: res.winnerTeamId,
      };
    }
    return m;
  });

  let nextStage: CupStage = cup.stage;
  let championTeamId: string | undefined = cup.championTeamId;
  let championName: string | undefined = cup.championName;
  let userEliminated = cup.userEliminated || !userWon;

  if (targetMatch.stage === 'quarterfinal') {
    nextMatches = populateNextStageMatches(nextMatches, 'quarterfinal');
    if (userWon) {
      nextStage = 'semifinal';
    } else {
      const done = resolveRemainingAiStages(sportId, participants, nextMatches, 'semifinal', rng);
      nextMatches = done.matches;
      championTeamId = done.championTeamId;
      championName = done.championName;
      nextStage = 'complete';
    }
  } else if (targetMatch.stage === 'semifinal') {
    nextMatches = populateNextStageMatches(nextMatches, 'semifinal');
    if (userWon) {
      nextStage = 'final';
    } else {
      const done = resolveRemainingAiStages(sportId, participants, nextMatches, 'final', rng);
      nextMatches = done.matches;
      championTeamId = done.championTeamId;
      championName = done.championName;
      nextStage = 'complete';
    }
  } else {
    // Final completed
    nextStage = 'complete';
    championTeamId = userMatchWinnerId;
    championName = teamMap.get(userMatchWinnerId)?.name ?? 'Champion';
    userEliminated = !userWon;
  }

  const nextCup: DivisionCupState = {
    ...cup,
    stage: nextStage,
    matches: nextMatches,
    championTeamId,
    championName,
    userEliminated,
    rewardClaimed: nextStage === 'complete',
  };

  // Rewards & Trophy Room (Continental Champions Cup pays ~2.5x–3x domestic cup!)
  const tierMult = 1 + (division.divisionTier - 1) * 0.25;
  const contMult = isContinental ? 2.6 : 1;
  const cupPrize =
    userWon && targetMatch.stage === 'final'
      ? Math.round((320_000 * tierMult * contMult) / 5000) * 5000
      : userWon && targetMatch.stage === 'semifinal'
        ? Math.round((110_000 * tierMult * contMult) / 5000) * 5000
        : userWon
          ? Math.round((60_000 * tierMult * contMult) / 5000) * 5000
          : 0;
  const cupPrestige = isContinental
    ? userWon && targetMatch.stage === 'final'
      ? 140
      : userWon
        ? 35
        : 6
    : userWon && targetMatch.stage === 'final'
      ? 45
      : userWon
        ? 12
        : 2;
  const passXp = isContinental
    ? userWon && targetMatch.stage === 'final'
      ? 240
      : 100
    : userWon && targetMatch.stage === 'final'
      ? 140
      : 65;

  let nextTrophies = state.trophies ?? [];
  const config = getSportConfig(sportId);
  const wonDomesticFinal = !isContinental && userWon && targetMatch.stage === 'final';
  if (userWon && targetMatch.stage === 'final') {
    nextTrophies = [
      {
        id: createId('trp', rng),
        title: isContinental
          ? `${config.shortName} Continental Champions Cup`
          : `${config.shortName} Cup Winner`,
        sportId,
        kind: 'cup',
        tier: division.divisionTier,
        season: division.season,
        wonAt: now,
      },
      ...nextTrophies,
    ];
  }

  // Update stamina, morale, athlete seasonStats, and multi-match injuries/suspensions
  const directiveFx = getActiveDirectiveEffects(state, sportId);
  const medLabLvl = state.facilities.medical_lab?.level ?? 1;
  const medCoachLvl = state.staff?.medical_coach?.level ?? 0;
  const ratingMap = new Map(
    (matchResult.playerRatings ?? []).map((r) => [r.athleteId, r])
  );
  const nextRoster = division.roster.map((a) => {
    const pr = ratingMap.get(a.id);
    const played = division.starterIds.includes(a.id) || Boolean(pr);
    const rawCondDelta = played ? (a.specialAbility === 'iron_lungs' ? -6 : -10) : 5;
    const condDelta = played
      ? Math.min(-2, rawCondDelta + Math.round(directiveFx.extraConditionRecovery * 0.5))
      : rawCondDelta + directiveFx.extraConditionRecovery;
    const prevStats = a.seasonStats ?? { matches: 0, goalsOrPoints: 0, stops: 0, ratingSum: 0, motm: 0 };
    return {
      ...a,
      morale: clamp(a.morale + (userWon ? 4 : -2), 40, 100),
      condition: clamp((a.condition ?? 90) + condDelta, 25, 100),
      seasonStats: pr
        ? {
            matches: prevStats.matches + 1,
            goalsOrPoints: prevStats.goalsOrPoints + pr.goalsOrPoints,
            stops: prevStats.stops + pr.stops,
            ratingSum: Math.round((prevStats.ratingSum + pr.rating) * 10) / 10,
            motm: prevStats.motm + (pr.isMotm ? 1 : 0),
          }
        : a.seasonStats,
    };
  });

  const avail = applyPostMatchAvailability(
    nextRoster,
    division.starterIds,
    matchResult,
    medLabLvl,
    medCoachLvl,
    rng
  );

  const board = state.board ?? createInitialBoard();
  const nextBoard = {
    ...board,
    confidence: clamp(board.confidence + (userWon ? (targetMatch.stage === 'final' ? 6 : 2) : -2), 15, 100),
  };

  const pulseRes = applyMatchToSupporterPulse(state, {
    sportId,
    outcome: userWon ? 'win' : 'loss',
    userIsHome: matchResult.userIsHome,
    isDerby: matchResult.isDerby,
    isCupWin: userWon,
    newWinStreak: userWon ? (state.clubRecords?.currentWinStreak ?? 0) + 1 : 0,
    now,
  });

  const doctrineFx = getDoctrineEffects(state.doctrine);
  const nextUnitSync = advanceDivisionUnitSync(division, doctrineFx.unitSyncGrowthMul);
  const oppTeam = matchResult.userIsHome
    ? participants.find((t) => t.name === matchResult.awayTeamName)
    : participants.find((t) => t.name === matchResult.homeTeamName);
  const oppName = matchResult.userIsHome ? matchResult.awayTeamName : matchResult.homeTeamName;
  const nextRivalryLedger = recordRivalryMatch(state, {
    opponentName: oppName,
    opponentShortCode: oppTeam?.shortCode ?? deriveClubShortCode(oppName),
    opponentColor: oppTeam?.primaryColor ?? '#64748B',
    sportId,
    userScore: matchResult.userIsHome ? finalHome : finalAway,
    oppScore: matchResult.userIsHome ? finalAway : finalHome,
    now,
  });

  const committed: FranchiseState = {
    ...state,
    treasury: Math.max(0, state.treasury + matchResult.financials.netProfit + cupPrize),
    prestige: state.prestige + matchResult.financials.prestigeDelta + cupPrestige,
    trophies: nextTrophies,
    board: nextBoard,
    supporterPulse: pulseRes.pulse,
    rivalryLedger: nextRivalryLedger,
    sports: {
      ...state.sports,
      [sportId]: {
        ...division,
        cohesion: clamp((division.cohesion ?? 68) + directiveFx.extraCohesionGain, 30, 100),
        unitSync: nextUnitSync,
        roster: avail.roster,
        starterIds: avail.starterIds,
        cup: isContinental ? division.cup : nextCup,
        continentalCup: isContinental ? nextCup : division.continentalCup,
        continentalQualifiedNext: wonDomesticFinal
          ? true
          : division.continentalQualifiedNext,
        lastMatchResult: matchResult,
      },
    },
    totalMatchesPlayed: state.totalMatchesPlayed + 1,
    updatedAt: now,
  };

  const stageLabel =
    targetMatch.stage === 'quarterfinal'
      ? 'Quarterfinal'
      : targetMatch.stage === 'semifinal'
        ? 'Semifinal'
        : isContinental
          ? 'Continental Final'
          : 'Cup Final';

  const surgeNote = pulseRes.triggeredSurge
    ? ' · 24h Society Surge triggered across all other club divisions!'
    : '';
  const qualNote = wonDomesticFinal
    ? ' · Continental Champions Cup qualification secured for next season!'
    : '';

  let withInbox = pushInboxMessage(committed, {
    category: 'match',
    sender: `${cup.name} Committee`,
    subject:
      userWon && targetMatch.stage === 'final'
        ? `CHAMPIONS! ${state.club.name} lift the ${cup.name}!`
        : `${cup.name} ${stageLabel}: ${matchResult.homeTeamName} ${finalHome}–${finalAway} ${matchResult.awayTeamName}`,
    body: userWon
      ? `Advancing in the ${cup.name}! Prize bonus: €${cupPrize.toLocaleString()} · +${cupPrestige} Prestige${qualNote}${surgeNote}`
      : `Knocked out of the ${cup.name}. ${championName ?? 'A rival club'} went on to lift the trophy.`,
    timestamp: now,
  });

  for (const alertBody of avail.alerts.slice(0, 2)) {
    withInbox = pushInboxMessage(withInbox, {
      category: 'match',
      sender: `${config.shortName} Medical & Discipline`,
      subject: alertBody.startsWith('Medical') ? 'Squad Injury Report' : 'Disciplinary Suspension',
      body: alertBody,
      timestamp: now,
    });
  }

  return evaluateBoardObjectives(addSeasonPassXp(recordQuestProgress(withInbox, 'match', 1), passXp));
}

export function commitCupMatchResult(
  state: FranchiseState,
  sportId: SportId,
  cupMatchId: string,
  matchResult: MatchResult,
  now: number,
  seed?: number
): FranchiseState {
  return commitTournamentMatchInternal(state, sportId, cupMatchId, matchResult, now, false, seed);
}

export function commitContinentalCupMatchResult(
  state: FranchiseState,
  sportId: SportId,
  cupMatchId: string,
  matchResult: MatchResult,
  now: number,
  seed?: number
): FranchiseState {
  return commitTournamentMatchInternal(state, sportId, cupMatchId, matchResult, now, true, seed);
}
