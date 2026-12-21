import { getSportConfig } from '../data/sports';
import type {
  Athlete,
  AthletePersonality,
  BoardState,
  FranchiseState,
  InboxMessage,
  LeagueTeam,
  MatchPrediction,
  SportId,
  TacticStyle,
  TeamTalkType,
  TrainingFocus,
} from '../types/game';
import { getSubUpgradeLevel } from './facilities';
import { getTeamPlayStyle } from './league';
import { predictMatchProbability } from './matchSimulator';
import { clamp, createId } from './rng';

const PERSONALITIES: AthletePersonality[] = [
  'Model Professional',
  'Born Leader',
  'Determined',
  'Big-Game Player',
  'Flair Maverick',
  'Team First',
];

const POSITION_ROLES: Record<string, string[]> = {
  GK: ['Sweeper Keeper', 'Shot-Stopper'],
  DEF: ['Ball-Playing Defender', 'No-Nonsense Stopper', 'Wing-Back'],
  MID: ['Deep-Lying Playmaker', 'Box-to-Box Engine', 'Mezzala'],
  FWD: ['Complete Forward', 'Inside Forward', 'Target Poacher'],
  PG: ['Floor General', 'Scoring Guard'],
  SG: ['3&D Perimeter Wing', 'Shot Creator'],
  SF: ['Two-Way Wing', 'Point Forward'],
  PF: ['Stretch Four', 'Power Slasher'],
  C: ['Rim Protector', 'Playmaking Anchor'],
};

export function deterministicPersonality(seedStr: string): AthletePersonality {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) | 0;
  }
  return PERSONALITIES[Math.abs(hash) % PERSONALITIES.length];
}

export function getRolesForPosition(pos: string): string[] {
  return POSITION_ROLES[pos.toUpperCase()] ?? ['Key Specialist', 'Two-Way Starter'];
}

export function createInitialBoard(): BoardState {
  return {
    confidence: 74,
    objectives: [
      {
        id: 'obj_top4',
        title: 'Finish Top 4 in Men’s Football or Basketball',
        rewardCash: 350_000,
        rewardPrestige: 35,
        completed: false,
        claimed: false,
      },
      {
        id: 'obj_subwing',
        title: 'Upgrade any Campus Sub-Department Wing (e.g. Academy Coaching)',
        rewardCash: 220_000,
        rewardPrestige: 25,
        completed: false,
        claimed: false,
      },
      {
        id: 'obj_third_sport',
        title: 'Expand Club: Found a 3rd Sport Division',
        rewardCash: 450_000,
        rewardPrestige: 50,
        completed: false,
        claimed: false,
      },
      {
        id: 'obj_pvp_win',
        title: 'Win 2 Online PvP Arena Matches',
        rewardCash: 280_000,
        rewardPrestige: 30,
        completed: false,
        claimed: false,
      },
    ],
  };
}

export function createInitialInbox(clubName: string, now: number): InboxMessage[] {
  return [
    {
      id: 'msg_welcome',
      category: 'board',
      sender: 'Club Board of Directors',
      subject: `Welcome to ${clubName} — Season 1 Club Vision`,
      body: 'The Board expects disciplined finances, daily training preparation before fixtures, and steady expansion of our multi-sport Campus wings. Check your Objectives panel to earn Board Grants.',
      timestamp: now,
      read: false,
    },
    {
      id: 'msg_scout_intro',
      category: 'scout',
      sender: 'Analytics & Video Department',
      subject: 'Pre-Match Opposition Dossier Ready',
      body: 'Our analysts are tracking your upcoming opponents across Football & Basketball. Upgrade the Tactical Analytics Hub on Campus to unlock deeper counter-tactic insights.',
      timestamp: now - 60_000,
      read: false,
    },
    {
      id: 'msg_academy_intro',
      category: 'transfer',
      sender: 'Youth Academy Director',
      subject: 'Click Youth Academy on Campus to Unlock Sub-Wings',
      body: 'Inside the Youth Academy you can now upgrade Youth Coaching (+starting OVR), Junior Recruitment (+Potential ceiling), and Academy Dorms independently!',
      timestamp: now - 120_000,
      read: false,
    },
  ];
}

export function pushInboxMessage(
  state: FranchiseState,
  msg: Omit<InboxMessage, 'id' | 'read'>
): FranchiseState {
  const existing = state.inbox ?? [];
  const next: InboxMessage = {
    ...msg,
    id: createId('msg'),
    read: false,
  };
  return {
    ...state,
    inbox: [next, ...existing].slice(0, 20),
  };
}

export function markAllInboxRead(state: FranchiseState): FranchiseState {
  if (!state.inbox) return state;
  return {
    ...state,
    inbox: state.inbox.map((m) => ({ ...m, read: true })),
  };
}

export function evaluateBoardObjectives(state: FranchiseState): FranchiseState {
  const board = state.board ?? createInitialBoard();
  const hasAnySubWing = Object.values(state.facilities).some((f) =>
    Object.values(f.subLevels ?? {}).some((lvl) => lvl > 0)
  );
  const hasTop4History = Object.values(state.sports).some((div) =>
    (div?.history ?? []).some((h) => h.userRank <= 4)
  );

  const nextObjectives = board.objectives.map((obj) => {
    if (obj.completed) return obj;
    if (obj.id === 'obj_subwing' && hasAnySubWing) return { ...obj, completed: true };
    if (obj.id === 'obj_third_sport' && state.unlockedSports.length >= 3) return { ...obj, completed: true };
    if (obj.id === 'obj_pvp_win' && (state.pvp?.wins ?? 0) >= 2) return { ...obj, completed: true };
    if (obj.id === 'obj_top4' && hasTop4History) return { ...obj, completed: true };
    return obj;
  });

  return {
    ...state,
    board: {
      ...board,
      objectives: nextObjectives,
    },
  };
}

export function claimBoardObjective(
  state: FranchiseState,
  objectiveId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const evaluated = evaluateBoardObjectives(state);
  const board = evaluated.board ?? createInitialBoard();
  const obj = board.objectives.find((o) => o.id === objectiveId);
  if (!obj) return { ok: false, reason: 'Objective not found.', state };
  if (!obj.completed) return { ok: false, reason: 'Objective not completed yet.', state };
  if (obj.claimed) return { ok: false, reason: 'Already claimed.', state };

  return {
    ok: true,
    state: {
      ...evaluated,
      treasury: evaluated.treasury + obj.rewardCash,
      prestige: evaluated.prestige + obj.rewardPrestige,
      board: {
        confidence: clamp(board.confidence + 6, 10, 100),
        objectives: board.objectives.map((o) =>
          o.id === objectiveId ? { ...o, claimed: true } : o
        ),
      },
      updatedAt: now,
    },
  };
}

export interface OppositionScoutReport {
  opponentTeam: LeagueTeam;
  opponentName: string;
  opponentRating: number;
  opponentTactic: TacticStyle;
  opponentStyleLabel: string;
  userIsHome: boolean;
  recommendedCounter: TacticStyle;
  keyInsight: string;
  scoutDepthLevel: number;
  prediction: MatchPrediction;
}

export function buildOppositionScoutReport(
  state: FranchiseState,
  sportId: SportId
): OppositionScoutReport | null {
  const div = state.sports[sportId];
  if (!div || div.pendingSeasonSummary) return null;
  const userTeam = div.teams.find((t) => t.isUser);
  if (!userTeam) return null;
  const fix = div.fixtures.find(
    (f) =>
      f.round === div.currentRound &&
      !f.played &&
      (f.homeTeamId === userTeam.id || f.awayTeamId === userTeam.id)
  );
  if (!fix) return null;
  const userIsHome = fix.homeTeamId === userTeam.id;
  const oppId = userIsHome ? fix.awayTeamId : fix.homeTeamId;
  const opp = div.teams.find((t) => t.id === oppId);
  if (!opp) return null;

  const styleMeta = getTeamPlayStyle(opp, sportId);
  const recommendedCounter = styleMeta.recommendedCounter;
  const analyticsLvl = state.facilities.analytics_hub?.level ?? 1;
  const oppVideoLvl = getSubUpgradeLevel(state, 'analytics_hub', 'opp_scouting');
  const depth = analyticsLvl + oppVideoLvl;

  const keyInsight =
    opp.tactic === 'attacking'
      ? `${opp.name} play ${styleMeta.label} and leave space in behind. Sit compact (Defensive) and hit on fast transitions.`
      : opp.tactic === 'defensive'
        ? `${opp.name} use ${styleMeta.label}. Use patient Balanced buildup and high possession prep to unlock them.`
        : `${opp.name} rely on ${styleMeta.label}. Attacking mentality disrupts their rhythm early.`;

  const prediction = predictMatchProbability({
    state,
    sportId,
    homeTeam: userIsHome ? userTeam : opp,
    awayTeam: userIsHome ? opp : userTeam,
  });

  return {
    opponentTeam: opp,
    opponentName: opp.name,
    opponentRating: opp.rating,
    opponentTactic: opp.tactic,
    opponentStyleLabel: styleMeta.label,
    userIsHome,
    recommendedCounter,
    keyInsight:
      depth >= 2
        ? `${keyInsight} (Video Scout Bonus: +${(oppVideoLvl * 1.5).toFixed(1)}% matchup edge active)`
        : keyInsight,
    scoutDepthLevel: depth,
    prediction,
  };
}

export const PRAISE_COOLDOWN_MS = 120_000;

export function praiseOrChatAthlete(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const div = state.sports[sportId];
  if (!div) return { ok: false, reason: 'Division not found.', state };
  const athlete = div.roster.find((a) => a.id === athleteId);
  if (!athlete) return { ok: false, reason: 'Athlete not found.', state };
  if (athlete.lastPraisedAt && now - athlete.lastPraisedAt < PRAISE_COOLDOWN_MS) {
    return { ok: false, reason: 'You already spoke 1-on-1 with this player recently.', state };
  }

  return {
    ok: true,
    state: {
      ...state,
      sports: {
        ...state.sports,
        [sportId]: {
          ...div,
          cohesion: clamp((div.cohesion ?? 68) + 1, 30, 100),
          roster: div.roster.map((a) =>
            a.id === athleteId
              ? { ...a, morale: clamp(a.morale + 7, 30, 100), lastPraisedAt: now }
              : a
          ),
        },
      },
      updatedAt: now,
    },
  };
}

export function renewAthleteContract(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const div = state.sports[sportId];
  if (!div) return { ok: false, reason: 'Division not found.', state };
  const athlete = div.roster.find((a) => a.id === athleteId);
  if (!athlete) return { ok: false, reason: 'Athlete not found.', state };
  const fee = Math.max(15_000, Math.round((athlete.wage * 6) / 1000) * 1000);
  if (state.treasury < fee) {
    return { ok: false, reason: `Need €${fee.toLocaleString()} signing bonus to extend contract.`, state };
  }

  return {
    ok: true,
    state: {
      ...state,
      treasury: state.treasury - fee,
      sports: {
        ...state.sports,
        [sportId]: {
          ...div,
          cohesion: clamp((div.cohesion ?? 68) + 2, 30, 100),
          roster: div.roster.map((a) =>
            a.id === athleteId
              ? {
                  ...a,
                  contractSeasons: Math.min(5, (a.contractSeasons ?? 2) + 2),
                  morale: clamp(a.morale + 8, 30, 100),
                }
              : a
          ),
        },
      },
      updatedAt: now,
    },
  };
}

export function updateAthleteFmSettings(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  patch: Partial<Pick<Athlete, 'playerRole' | 'trainingFocus'>>,
  now: number
): FranchiseState {
  const div = state.sports[sportId];
  if (!div) return state;
  return {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...div,
        roster: div.roster.map((a) => (a.id === athleteId ? { ...a, ...patch } : a)),
      },
    },
    updatedAt: now,
  };
}

export interface TeamTalkOption {
  id: TeamTalkType;
  title: string;
  quote: string;
  attackDelta: number;
  defenseDelta: number;
  reaction: string;
}

export const TEAM_TALK_OPTIONS: TeamTalkOption[] = [
  {
    id: 'expect_win',
    title: 'Demand Victory',
    quote: '“We are the stronger club — go out there and dominate from minute one!”',
    attackDelta: 4,
    defenseDelta: 0,
    reaction: 'Squad looks Fired Up (+4 Attack, high tempo)!',
  },
  {
    id: 'for_the_fans',
    title: 'Play for the Badge',
    quote: '“Look at the packed stands — give our supporters a night they never forget!”',
    attackDelta: 2,
    defenseDelta: 2,
    reaction: 'Squad looks Inspired (+2 Attack, +2 Defense)!',
  },
  {
    id: 'stay_disciplined',
    title: 'Tactical Discipline',
    quote: '“Keep our shape tight, trust the gameplan, and punish every mistake.”',
    attackDelta: 0,
    defenseDelta: 4,
    reaction: 'Squad looks Focused & Composed (+4 Defense)!',
  },
  {
    id: 'no_pressure',
    title: 'Take Off Pressure',
    quote: '“Express yourselves freely out there — enjoy the occasion!”',
    attackDelta: 3,
    defenseDelta: 1,
    reaction: 'Young players look Relaxed & Creative (+3 Attack, +1 Defense)!',
  },
];

export function describeSportName(sportId: SportId): string {
  return getSportConfig(sportId).shortName;
}
