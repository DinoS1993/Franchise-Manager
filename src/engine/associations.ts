import type {
  AssociationDivision,
  AssociationMember,
  ClubAssociation,
  FranchiseState,
  LeagueTeam,
  MatchResult,
  PublicClubSnapshot,
  SportId,
} from '../types/game';
import { addSeasonPassXp } from './clubOps';
import { simulateMatch } from './matchSimulator';
import { SEED_ONLINE_CLUBS } from './pvp';
import { recordQuestProgress } from './retention';
import { clamp, createId, createRng, type Rng } from './rng';

export const MAX_ASSOCIATION_MEMBERS = 6;
export const ASSOCIATION_WEEKLY_MATCH_LIMIT = 3;

export const ASSOCIATION_DIVISIONS: AssociationDivision[] = [
  'Bronze',
  'Silver',
  'Gold',
  'Platinum',
  'Diamond',
];

export interface AssociationChestSpec {
  tier: 1 | 2 | 3;
  label: string;
  pointsRequired: number;
  rewardCash: number;
  rewardTokens: number;
  rewardPrestige: number;
}

export const ASSOCIATION_WEEKLY_CHESTS: AssociationChestSpec[] = [
  {
    tier: 1,
    label: 'Bronze Chest',
    pointsRequired: 50,
    rewardCash: 65_000,
    rewardTokens: 8,
    rewardPrestige: 15,
  },
  {
    tier: 2,
    label: 'Silver Chest',
    pointsRequired: 120,
    rewardCash: 135_000,
    rewardTokens: 14,
    rewardPrestige: 30,
  },
  {
    tier: 3,
    label: 'Gold Chest',
    pointsRequired: 220,
    rewardCash: 220_000,
    rewardTokens: 22,
    rewardPrestige: 50,
  },
];

export interface AssociationLadderRow {
  id: string;
  name: string;
  tag: string;
  division: AssociationDivision;
  points: number;
  isUserAssociation: boolean;
}

export function getAssociationWeekKey(now: number): string {
  const d = new Date(now);
  const startOfYear = Date.UTC(d.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((d.getTime() - startOfYear) / 86_400_000) + 1;
  const week = Math.max(1, Math.min(53, Math.ceil(dayOfYear / 7)));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function getDivisionBadgeClass(div: AssociationDivision): string {
  switch (div) {
    case 'Diamond':
      return 'border-cyan-300/60 bg-cyan-400/20 text-cyan-200';
    case 'Platinum':
      return 'border-violet-400/55 bg-violet-500/20 text-violet-200';
    case 'Gold':
      return 'border-amber-400/55 bg-amber-500/20 text-amber-200';
    case 'Silver':
      return 'border-slate-300/45 bg-slate-400/20 text-slate-200';
    default:
      return 'border-orange-400/45 bg-orange-500/15 text-orange-200';
  }
}

function getNextDivision(current: AssociationDivision): AssociationDivision {
  const idx = ASSOCIATION_DIVISIONS.indexOf(current);
  if (idx < 0 || idx >= ASSOCIATION_DIVISIONS.length - 1) return current;
  return ASSOCIATION_DIVISIONS[idx + 1];
}

function buildMemberFromState(state: FranchiseState, uid: string, now: number): AssociationMember {
  return {
    uid,
    clubName: state.club.name,
    shortCode: state.club.shortCode,
    primaryColor: state.club.primaryColor,
    pvpElo: state.pvp?.elo ?? 1000,
    prestige: state.prestige,
    weeklyPoints: 0,
    matchesPlayedThisWeek: 0,
    isBot: false,
    joinedAt: now,
  };
}

export function syncAssociationWeek(assoc: ClubAssociation, now: number): ClubAssociation {
  const weekKey = getAssociationWeekKey(now);
  if (assoc.seasonWeekKey === weekKey) return assoc;

  const promoted = assoc.weeklyPoints >= 180;
  return {
    ...assoc,
    division: promoted ? getNextDivision(assoc.division) : assoc.division,
    tournamentWins: assoc.tournamentWins + (promoted ? 1 : 0),
    seasonWeekKey: weekKey,
    weeklyPoints: 0,
    members: assoc.members.map((m) => ({
      ...m,
      weeklyPoints: 0,
      matchesPlayedThisWeek: 0,
    })),
    updatedAt: now,
  };
}

export function createClubAssociation(
  state: FranchiseState,
  uid: string,
  name: string,
  tag: string,
  emblemColor: string,
  now: number,
  rng: Rng = createRng()
): ClubAssociation {
  const cleanName = name.trim() || `${state.club.city} Sporting Alliance`;
  const cleanTag =
    tag
      .trim()
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 4) || state.club.shortCode.slice(0, 3);
  const codeNum = rng.int(100, 999);
  const code = `${cleanTag.slice(0, 3).padEnd(3, 'X')}-${codeNum}`;

  return {
    id: createId('assoc', rng),
    code,
    name: cleanName,
    tag: cleanTag,
    emblemColor: emblemColor || state.club.primaryColor,
    founderUid: uid,
    division: 'Bronze',
    seasonWeekKey: getAssociationWeekKey(now),
    weeklyPoints: 0,
    tournamentWins: 0,
    members: [buildMemberFromState(state, uid, now)],
    createdAt: now,
    updatedAt: now,
  };
}

export function joinClubAssociation(
  assoc: ClubAssociation,
  state: FranchiseState,
  uid: string,
  now: number
): { ok: boolean; reason?: string; association: ClubAssociation } {
  const synced = syncAssociationWeek(assoc, now);
  const existingIdx = synced.members.findIndex((m) => m.uid === uid);
  if (existingIdx >= 0) {
    const updatedMembers = synced.members.map((m, i) =>
      i === existingIdx
        ? {
            ...m,
            clubName: state.club.name,
            shortCode: state.club.shortCode,
            primaryColor: state.club.primaryColor,
            pvpElo: state.pvp?.elo ?? 1000,
            prestige: state.prestige,
          }
        : m
    );
    return {
      ok: true,
      association: { ...synced, members: updatedMembers, updatedAt: now },
    };
  }

  // If full, replace a bot partner slot if one exists so real friends can always join!
  if (synced.members.length >= MAX_ASSOCIATION_MEMBERS) {
    const botIdx = synced.members.findIndex((m) => m.isBot);
    if (botIdx < 0) {
      return {
        ok: false,
        reason: `Association is full (${MAX_ASSOCIATION_MEMBERS}/${MAX_ASSOCIATION_MEMBERS} managers).`,
        association: synced,
      };
    }
    const nextMembers = synced.members.filter((_, idx) => idx !== botIdx);
    nextMembers.push(buildMemberFromState(state, uid, now));
    return {
      ok: true,
      association: { ...synced, members: nextMembers, updatedAt: now },
    };
  }

  return {
    ok: true,
    association: {
      ...synced,
      members: [...synced.members, buildMemberFromState(state, uid, now)],
      updatedAt: now,
    },
  };
}

export function recruitPartnerClubIntoAssociation(
  assoc: ClubAssociation,
  onlineClubs: PublicClubSnapshot[],
  now: number
): { ok: boolean; reason?: string; association: ClubAssociation; recruitedName?: string } {
  const synced = syncAssociationWeek(assoc, now);
  if (synced.members.length >= MAX_ASSOCIATION_MEMBERS) {
    return {
      ok: false,
      reason: `Association already has ${MAX_ASSOCIATION_MEMBERS}/${MAX_ASSOCIATION_MEMBERS} clubs.`,
      association: synced,
    };
  }

  const existingUids = new Set(synced.members.map((m) => m.uid));
  const candidates = [...SEED_ONLINE_CLUBS, ...onlineClubs.filter((c) => c.isBot)].filter(
    (c) => !existingUids.has(c.uid)
  );
  const pick = candidates[0];
  if (!pick) {
    return { ok: false, reason: 'No partner clubs available to recruit right now.', association: synced };
  }

  const partner: AssociationMember = {
    uid: pick.uid,
    clubName: pick.clubName,
    shortCode: pick.shortCode,
    primaryColor: pick.primaryColor,
    pvpElo: pick.pvpElo,
    prestige: pick.prestige,
    weeklyPoints: 0,
    matchesPlayedThisWeek: 0,
    isBot: true,
    joinedAt: now,
  };

  return {
    ok: true,
    recruitedName: pick.clubName,
    association: {
      ...synced,
      members: [...synced.members, partner],
      updatedAt: now,
    },
  };
}

export function leaveClubAssociation(
  assoc: ClubAssociation,
  uid: string,
  now: number
): { association: ClubAssociation | null } {
  const remaining = assoc.members.filter((m) => m.uid !== uid);
  const remainingHumans = remaining.filter((m) => !m.isBot);
  if (remainingHumans.length === 0) {
    return { association: null };
  }
  return {
    association: {
      ...assoc,
      founderUid: assoc.founderUid === uid ? remainingHumans[0].uid : assoc.founderUid,
      members: remaining,
      updatedAt: now,
    },
  };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) || 1337;
}

export function buildAssociationGroupLadder(assoc: ClubAssociation): AssociationLadderRow[] {
  const divIdx = Math.max(0, ASSOCIATION_DIVISIONS.indexOf(assoc.division));
  const rng = createRng(hashSeed(`${assoc.id}_${assoc.seasonWeekKey}`));
  const rivalNames = [
    { name: 'Balkan Superclubs', tag: 'BLK' },
    { name: 'Iberia Omni Guild', tag: 'IBR' },
    { name: 'Nordic Arena Union', tag: 'NRD' },
    { name: 'Alpine Athletics Syndicate', tag: 'ALP' },
    { name: 'Mediterra Champions', tag: 'MED' },
  ];

  const basePts = 55 + divIdx * 32;
  const rivals: AssociationLadderRow[] = rivalNames.slice(0, 3).map((r, i) => ({
    id: `rival_assoc_${i + 1}`,
    name: r.name,
    tag: r.tag,
    division: assoc.division,
    points: basePts + rng.int(-15, 55) + i * 18,
    isUserAssociation: false,
  }));

  const userRow: AssociationLadderRow = {
    id: assoc.id,
    name: assoc.name,
    tag: assoc.tag,
    division: assoc.division,
    points: assoc.weeklyPoints,
    isUserAssociation: true,
  };

  return [userRow, ...rivals].sort((a, b) => b.points - a.points);
}

/**
 * Plays an async Weekly Association Tournament tie for the user's club in the chosen sport.
 * Awards Association Points (+30 W / +15 D / +8 L) and triggers partner co-op contributions.
 */
export function playAssociationTournamentMatch(
  state: FranchiseState,
  assoc: ClubAssociation,
  uid: string,
  sportId: SportId,
  now: number,
  seed?: number
): {
  ok: boolean;
  reason?: string;
  state: FranchiseState;
  association: ClubAssociation;
  match?: MatchResult;
  pointsEarned?: number;
  partnerBonusPoints?: number;
} {
  const synced = syncAssociationWeek(assoc, now);
  const member = synced.members.find((m) => m.uid === uid);
  if (!member) {
    return {
      ok: false,
      reason: 'Join this Association before playing tournament matches.',
      state,
      association: synced,
    };
  }

  if (!state.devFastMode && member.matchesPlayedThisWeek >= ASSOCIATION_WEEKLY_MATCH_LIMIT) {
    return {
      ok: false,
      reason: `Weekly limit reached (${ASSOCIATION_WEEKLY_MATCH_LIMIT}/${ASSOCIATION_WEEKLY_MATCH_LIMIT} tournament ties this week).`,
      state,
      association: synced,
    };
  }

  const division = state.sports[sportId];
  if (!division) {
    return { ok: false, reason: 'Sport division is locked.', state, association: synced };
  }

  const rng = createRng(seed ?? now);
  const divIdx = Math.max(0, ASSOCIATION_DIVISIONS.indexOf(synced.division));
  const userTeam = division.teams.find((t) => t.isUser)!;
  const oppNames = [
    'Atletico Syndicate',
    'BC Northern Crown',
    'Olympia Guild United',
    'SC Valletta Elite',
    'Metropolis Union',
  ];
  const rivalClub: LeagueTeam = {
    id: `assoc_opp_${divIdx}_${rng.int(1, 999)}`,
    name: rng.pick(oppNames),
    shortCode: 'ASG',
    isUser: false,
    rating: clamp(60 + divIdx * 5 + rng.int(-3, 3), 54, 92),
    tactic: rng.pick(['attacking', 'balanced', 'defensive']),
    primaryColor: '#8B5CF6',
  };

  const match = simulateMatch({
    state,
    sportId,
    mode: 'pvp',
    season: division.season,
    round: member.matchesPlayedThisWeek + 1,
    homeTeam: userTeam,
    awayTeam: rivalClub,
    now,
    seed,
  });

  const userWon = match.homeScore > match.awayScore;
  const drew = match.homeScore === match.awayScore;
  const pointsEarned = userWon ? 30 : drew ? 15 : 8;

  // Partner clubs contribute co-op points on your tournament matchday
  let partnerBonusPoints = 0;
  const nextMembers = synced.members.map((m) => {
    if (m.uid === uid) {
      return {
        ...m,
        clubName: state.club.name,
        shortCode: state.club.shortCode,
        pvpElo: state.pvp?.elo ?? 1000,
        prestige: state.prestige,
        weeklyPoints: m.weeklyPoints + pointsEarned,
        matchesPlayedThisWeek: m.matchesPlayedThisWeek + 1,
      };
    }
    if (m.isBot && m.matchesPlayedThisWeek < ASSOCIATION_WEEKLY_MATCH_LIMIT) {
      const botPts = rng.pick([15, 22, 30]);
      partnerBonusPoints += botPts;
      return {
        ...m,
        weeklyPoints: m.weeklyPoints + botPts,
        matchesPlayedThisWeek: m.matchesPlayedThisWeek + 1,
      };
    }
    return m;
  });

  const totalWeeklyPoints = nextMembers.reduce((sum, m) => sum + m.weeklyPoints, 0);
  const nextAssoc: ClubAssociation = {
    ...synced,
    weeklyPoints: totalWeeklyPoints,
    members: nextMembers,
    updatedAt: now,
  };

  const matchCash = userWon ? 45_000 : drew ? 25_000 : 12_000;
  const matchPrestige = userWon ? 8 : drew ? 3 : 1;

  let nextState: FranchiseState = {
    ...state,
    treasury: state.treasury + matchCash,
    prestige: state.prestige + matchPrestige,
    totalMatchesPlayed: (state.totalMatchesPlayed ?? 0) + 1,
    updatedAt: now,
  };
  nextState = addSeasonPassXp(recordQuestProgress(nextState, 'pvp', 1), userWon ? 60 : 30);

  return {
    ok: true,
    state: nextState,
    association: nextAssoc,
    match,
    pointsEarned,
    partnerBonusPoints,
  };
}

export function claimAssociationWeeklyChest(
  state: FranchiseState,
  assoc: ClubAssociation,
  tier: 1 | 2 | 3,
  now: number
): {
  ok: boolean;
  reason?: string;
  state: FranchiseState;
  chest?: AssociationChestSpec;
} {
  const synced = syncAssociationWeek(assoc, now);
  const chest = ASSOCIATION_WEEKLY_CHESTS.find((c) => c.tier === tier);
  if (!chest) {
    return { ok: false, reason: 'Chest tier not found.', state };
  }
  if (synced.weeklyPoints < chest.pointsRequired) {
    return {
      ok: false,
      reason: `Association needs ${chest.pointsRequired} weekly points (${synced.weeklyPoints}/${chest.pointsRequired}).`,
      state,
    };
  }

  const sameWeek = state.associationWeekKey === synced.seasonWeekKey;
  const claimedThisWeek = sameWeek ? (state.associationClaimedChests ?? []) : [];
  if (claimedThisWeek.includes(tier)) {
    return { ok: false, reason: `${chest.label} already claimed this week.`, state };
  }

  return {
    ok: true,
    chest,
    state: {
      ...state,
      treasury: state.treasury + chest.rewardCash,
      tokens: (state.tokens ?? 0) + chest.rewardTokens,
      prestige: state.prestige + chest.rewardPrestige,
      associationWeekKey: synced.seasonWeekKey,
      associationClaimedChests: [...claimedThisWeek, tier],
      updatedAt: now,
    },
  };
}
