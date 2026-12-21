import { getSportConfig } from '../data/sports';
import type {
  ClubRecords,
  FranchiseState,
  MatchResult,
  SeasonAwards,
  SportDivisionState,
  SportId,
} from '../types/game';
import { pushInboxMessage } from './fmSystems';
import { clamp, createRng, type Rng } from './rng';
import { SPECIAL_ABILITY_META } from './tactics';

export const MAX_SECRET_CAMPS_PER_SEASON = 3;
export const SECRET_CAMP_CASH_COST = 75_000;
export const SECRET_CAMP_TOKEN_COST = 5;

export const MENTORSHIP_CASH_COST = 60_000;
export const MAX_MENTORSHIPS_PER_SEASON = 1;

export const MAX_ACTIVE_LOANS_PER_DIVISION = 2;

const LOAN_PARTNER_CLUBS = [
  'FC Lugano Youth',
  'AD Alcorcon Pro',
  'KV Kortrijk Dev',
  'FK Radnicki Academy',
  'SC Heerenveen II',
  'AC Perugia Next',
  'CD Tondela Athletic',
];

export function createInitialClubRecords(): ClubRecords {
  return {
    biggestWinMargin: 0,
    biggestWinSummary: 'No official win recorded yet',
    currentWinStreak: 0,
    longestWinStreak: 0,
    highestMatchRating: 0,
    highestMatchRatingSummary: 'No match ratings recorded yet',
    totalWins: 0,
    totalGoalsOrPoints: 0,
  };
}

export function updateClubRecordsFromMatch(
  state: FranchiseState,
  match: MatchResult
): ClubRecords {
  const prev = state.clubRecords ?? createInitialClubRecords();
  const userScore = match.userIsHome ? match.homeScore : match.awayScore;
  const oppScore = match.userIsHome ? match.awayScore : match.homeScore;
  const oppName = match.userIsHome ? match.awayTeamName : match.homeTeamName;
  const margin = userScore - oppScore;
  const won = margin > 0;
  const cfg = getSportConfig(match.sportId);

  const currentWinStreak = won ? prev.currentWinStreak + 1 : 0;
  const longestWinStreak = Math.max(prev.longestWinStreak, currentWinStreak);

  let biggestWinMargin = prev.biggestWinMargin;
  let biggestWinSummary = prev.biggestWinSummary;
  if (won && margin > prev.biggestWinMargin) {
    biggestWinMargin = margin;
    biggestWinSummary = `${userScore}–${oppScore} vs ${oppName} (${cfg.shortName})`;
  }

  let highestMatchRating = prev.highestMatchRating;
  let highestMatchRatingSummary = prev.highestMatchRatingSummary;
  const topRated = (match.playerRatings ?? [])[0];
  if (topRated && topRated.rating > highestMatchRating) {
    highestMatchRating = topRated.rating;
    highestMatchRatingSummary = `${topRated.name} (${topRated.rating.toFixed(1)} · ${cfg.shortName})`;
  }

  return {
    biggestWinMargin,
    biggestWinSummary,
    currentWinStreak,
    longestWinStreak,
    highestMatchRating,
    highestMatchRatingSummary,
    totalWins: prev.totalWins + (won ? 1 : 0),
    totalGoalsOrPoints: prev.totalGoalsOrPoints + userScore,
  };
}

export function computeSeasonAwards(division: SportDivisionState): SeasonAwards {
  const cfg = getSportConfig(division.sportId);
  const unit =
    cfg.id === 'basketball'
      ? 'pts'
      : cfg.matchFormat === 'sets'
        ? 'pts'
        : cfg.matchFormat === 'club_tie'
          ? 'rubbers'
          : 'goals';

  const roster = division.roster;
  const withMatches = roster.filter((a) => (a.seasonStats?.matches ?? 0) > 0);
  const pool = withMatches.length > 0 ? withMatches : roster;

  const avgRating = (a: (typeof roster)[number]) => {
    const st = a.seasonStats;
    if (!st || st.matches <= 0) return 6.0 + (a.overall - 60) * 0.04;
    return st.ratingSum / st.matches;
  };

  const mvpPlayer = [...pool].sort((a, b) => avgRating(b) - avgRating(a))[0];
  const topScorerPlayer = [...pool].sort(
    (a, b) =>
      (b.seasonStats?.goalsOrPoints ?? 0) - (a.seasonStats?.goalsOrPoints ?? 0) ||
      b.attack - a.attack
  )[0];

  const youthPool = pool.filter((a) => a.age <= 22);
  const youngStarPlayer = [...(youthPool.length > 0 ? youthPool : pool)].sort(
    (a, b) => avgRating(b) - avgRating(a) || b.potential - a.potential
  )[0];

  const defPlayer = [...pool].sort(
    (a, b) =>
      (b.seasonStats?.stops ?? 0) - (a.seasonStats?.stops ?? 0) ||
      b.defense - a.defense
  )[0];

  return {
    mvp: {
      name: mvpPlayer?.name ?? 'Squad Effort',
      statLine: mvpPlayer
        ? `${avgRating(mvpPlayer).toFixed(2)} Avg · ${mvpPlayer.seasonStats?.motm ?? 0} MOTM`
        : 'Team Award',
    },
    topScorer: {
      name: topScorerPlayer?.name ?? 'Squad Effort',
      statLine: topScorerPlayer
        ? `${topScorerPlayer.seasonStats?.goalsOrPoints ?? 0} ${unit} (${topScorerPlayer.position})`
        : '—',
    },
    youngStar: {
      name: youngStarPlayer?.name ?? 'Academy Talent',
      statLine: youngStarPlayer
        ? `Age ${youngStarPlayer.age} · ${youngStarPlayer.overall} OVR (${youngStarPlayer.potential} POT)`
        : '—',
    },
    defensiveWall: {
      name: defPlayer?.name ?? 'Backline Unit',
      statLine: defPlayer
        ? `${defPlayer.seasonStats?.stops ?? 0} Key Stops · ${defPlayer.defense} DEF`
        : '—',
    },
  };
}

/**
 * OSM-style Secret Training Camp: up to 3x per season per division.
 * Arms a +5% ATT / +5% DEF / +4% CTRL matchday surge for your next official fixture.
 */
export function activateSecretTrainingCamp(
  state: FranchiseState,
  sportId: SportId,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const division = state.sports[sportId];
  if (!division) return { ok: false, reason: 'Sport division not found.', state };
  if (division.secretCampActive) {
    return { ok: false, reason: 'Secret Training Camp is already active for your next match!', state };
  }
  const used = division.secretCampsUsed ?? 0;
  if (used >= MAX_SECRET_CAMPS_PER_SEASON) {
    return {
      ok: false,
      reason: `All ${MAX_SECRET_CAMPS_PER_SEASON} Secret Training Camps used this season.`,
      state,
    };
  }
  if (state.treasury < SECRET_CAMP_CASH_COST) {
    return {
      ok: false,
      reason: `Need €${SECRET_CAMP_CASH_COST.toLocaleString()} for a Secret Training Camp.`,
      state,
    };
  }
  if ((state.tokens ?? 0) < SECRET_CAMP_TOKEN_COST) {
    return {
      ok: false,
      reason: `Need ${SECRET_CAMP_TOKEN_COST} Club Tokens to book a Secret Training Camp.`,
      state,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      treasury: state.treasury - SECRET_CAMP_CASH_COST,
      tokens: (state.tokens ?? 0) - SECRET_CAMP_TOKEN_COST,
      sports: {
        ...state.sports,
        [sportId]: {
          ...division,
          secretCampActive: true,
          secretCampsUsed: used + 1,
        },
      },
      updatedAt: now,
    },
  };
}

/**
 * Veteran-to-Youth Mentorship: pairs an experienced mentor (Age 27+ or OVR 72+) with a specialAbility
 * to pass their signature trait and +2 OVR / +3 POT growth to a young prospect (Age <= 22).
 */
export function runVeteranMentorship(
  state: FranchiseState,
  sportId: SportId,
  mentorId: string,
  menteeId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState; traitLabel?: string } {
  const division = state.sports[sportId];
  if (!division) return { ok: false, reason: 'Sport division not found.', state };
  if (mentorId === menteeId) {
    return { ok: false, reason: 'Select two different athletes.', state };
  }
  const used = division.mentorshipsUsed ?? 0;
  if (used >= MAX_MENTORSHIPS_PER_SEASON) {
    return {
      ok: false,
      reason: 'Mentorship slot already used in this division for the current season.',
      state,
    };
  }
  if (state.treasury < MENTORSHIP_CASH_COST) {
    return {
      ok: false,
      reason: `Need €${MENTORSHIP_CASH_COST.toLocaleString()} for the Mentorship Program.`,
      state,
    };
  }

  const mentor = division.roster.find((a) => a.id === mentorId && !a.onLoan);
  const mentee = division.roster.find((a) => a.id === menteeId && !a.onLoan);
  if (!mentor || !mentee) {
    return { ok: false, reason: 'Both mentor and prospect must be active in the squad.', state };
  }
  if (!mentor.specialAbility) {
    return { ok: false, reason: `${mentor.name} needs a Special Ability trait to pass down.`, state };
  }
  if (mentor.age < 26 && mentor.overall < 70) {
    return { ok: false, reason: 'Mentor must be Age 26+ or 70+ OVR.', state };
  }
  if (mentee.age > 23) {
    return { ok: false, reason: 'Mentee must be a young prospect (Age 23 or under).', state };
  }

  const passedAbility = mentor.specialAbility;
  const nextRoster = division.roster.map((a) => {
    if (a.id !== mentee.id) return a;
    const nextPot = clamp(a.potential + 3, a.overall + 2, 99);
    const nextAtt = clamp(a.attack + 2, 40, 99);
    const nextDef = clamp(a.defense + 2, 40, 99);
    const nextIq = clamp(a.tacticalIQ + 3, 40, 99);
    const nextOvr = clamp(
      Math.round((nextAtt + nextDef + a.physical + nextIq) / 4),
      a.overall + 1,
      nextPot
    );
    return {
      ...a,
      attack: nextAtt,
      defense: nextDef,
      tacticalIQ: nextIq,
      overall: nextOvr,
      potential: nextPot,
      specialAbility: passedAbility,
      morale: clamp(a.morale + 10, 40, 100),
    };
  });

  const traitLabel = SPECIAL_ABILITY_META[passedAbility].label;
  let nextState: FranchiseState = {
    ...state,
    treasury: state.treasury - MENTORSHIP_CASH_COST,
    sports: {
      ...state.sports,
      [sportId]: {
        ...division,
        roster: nextRoster,
        mentorshipsUsed: used + 1,
      },
    },
    updatedAt: now,
  };

  nextState = pushInboxMessage(nextState, {
    category: 'scout',
    sender: 'Academy Director',
    subject: `Mentorship Breakthrough: ${mentee.name}`,
    body: `${mentor.name} mentored ${mentee.name}, passing down the "${traitLabel}" trait plus +2 OVR / +3 Potential growth!`,
    timestamp: now,
  });

  return { ok: true, state: nextState, traitLabel };
}

/**
 * Sends a bench player on a Season Development Loan (waives wages until next season,
 * returns at Season N+1 with +3..+5 OVR growth!).
 */
export function sendAthleteOnSeasonLoan(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState; loanClub?: string } {
  const division = state.sports[sportId];
  if (!division) return { ok: false, reason: 'Division not found.', state };
  if (division.starterIds.includes(athleteId)) {
    return { ok: false, reason: 'Move this player to the bench before sending them on loan.', state };
  }
  const activeLoans = division.roster.filter((a) => a.onLoan).length;
  if (activeLoans >= MAX_ACTIVE_LOANS_PER_DIVISION) {
    return {
      ok: false,
      reason: `Max ${MAX_ACTIVE_LOANS_PER_DIVISION} players out on loan per division.`,
      state,
    };
  }
  const target = division.roster.find((a) => a.id === athleteId);
  if (!target) return { ok: false, reason: 'Athlete not found.', state };
  if (target.onLoan) return { ok: false, reason: `${target.name} is already on loan.`, state };

  const loanClub = rng.pick(LOAN_PARTNER_CLUBS);
  const nextRoster = division.roster.map((a) =>
    a.id === athleteId
      ? {
          ...a,
          onLoan: true,
          loanClubName: loanClub,
          loanReturnSeason: division.season + 1,
        }
      : a
  );

  return {
    ok: true,
    loanClub,
    state: {
      ...state,
      sports: {
        ...state.sports,
        [sportId]: {
          ...division,
          roster: nextRoster,
        },
      },
      updatedAt: now,
    },
  };
}

export function recallLoanedAthlete(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const division = state.sports[sportId];
  if (!division) return { ok: false, reason: 'Division not found.', state };
  const target = division.roster.find((a) => a.id === athleteId && a.onLoan);
  if (!target) return { ok: false, reason: 'Athlete is not currently on loan.', state };

  return {
    ok: true,
    state: {
      ...state,
      sports: {
        ...state.sports,
        [sportId]: {
          ...division,
          roster: division.roster.map((a) =>
            a.id === athleteId
              ? { ...a, onLoan: false, loanClubName: undefined, loanReturnSeason: undefined }
              : a
          ),
        },
      },
      updatedAt: now,
    },
  };
}

/**
 * Transfer Negotiations (Counter-Offers) on Direct Market targets:
 * - 'cash_discount': push for 12% lower transfer fee (0 tokens)
 * - 'cash_plus_tokens': offer 3 Club Tokens to unlock a 20% fee discount
 */
export function negotiateTransferTarget(
  state: FranchiseState,
  targetId: string,
  offerType: 'cash_discount' | 'cash_plus_tokens',
  now: number,
  rng: Rng = createRng()
): {
  ok: boolean;
  accepted: boolean;
  reason?: string;
  newPrice?: number;
  state: FranchiseState;
} {
  const target = state.transferMarket.targets.find((t) => t.id === targetId);
  if (!target) return { ok: false, accepted: false, reason: 'Target no longer available.', state };
  if (target.isFreeAgent || target.price <= 0) {
    return { ok: false, accepted: false, reason: 'Free agents already have €0 transfer fee.', state };
  }
  if (target.negotiated) {
    return { ok: false, accepted: false, reason: 'Already negotiated with this club.', state };
  }

  const tokenCost = offerType === 'cash_plus_tokens' ? 3 : 0;
  if (tokenCost > 0 && (state.tokens ?? 0) < tokenCost) {
    return {
      ok: false,
      accepted: false,
      reason: `Need ${tokenCost} Club Tokens for a Cash + Token negotiation.`,
      state,
    };
  }

  const chiefScoutLvl = state.staff?.chief_scout?.level ?? 0;
  const prestigeEdge = Math.min(0.18, state.prestige / 2500);
  const baseChance = offerType === 'cash_plus_tokens' ? 0.72 : 0.48;
  const acceptProb = clamp(baseChance + chiefScoutLvl * 0.03 + prestigeEdge, 0.35, 0.94);
  const accepted = rng.chance(acceptProb);

  const discountMult = offerType === 'cash_plus_tokens' ? 0.8 : 0.88;
  const newPrice = accepted
    ? Math.max(25_000, Math.round((target.price * discountMult) / 5000) * 5000)
    : target.price;

  const nextTargets = state.transferMarket.targets.map((t) =>
    t.id === targetId
      ? {
          ...t,
          originalPrice: t.originalPrice ?? t.price,
          price: newPrice,
          negotiated: true,
        }
      : t
  );

  return {
    ok: true,
    accepted,
    newPrice,
    state: {
      ...state,
      tokens: Math.max(0, (state.tokens ?? 0) - tokenCost),
      transferMarket: {
        ...state.transferMarket,
        targets: nextTargets,
      },
      updatedAt: now,
    },
  };
}
