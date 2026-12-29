import { getSportConfig } from '../data/sports';
import type {
  Athlete,
  AthletePersonality,
  BoardState,
  DivisionTactics,
  FranchiseState,
  InboxMessage,
  LeagueTeam,
  MatchPrediction,
  SportId,
  SquadRolePromise,
  TacticStyle,
  TeamTalkType,
} from '../types/game';
import { getSubUpgradeLevel } from './facilities';
import { getTeamPlayStyle } from './league';
import { predictMatchProbability } from './matchSimulator';
import { clamp, createId } from './rng';
import {
  buildCounterTacticsForOpponent,
  deriveOpponentTacticsForTeam,
  getFormationPreset,
} from './tactics';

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
  opponentFormationName: string;
  opponentTactics: DivisionTactics;
  recommendedCounterSetup: DivisionTactics;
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
  const opponentTactics = deriveOpponentTacticsForTeam(sportId, opp);
  const opponentFormationName = getFormationPreset(sportId, opponentTactics.formation).name;
  const recommendedCounterSetup = buildCounterTacticsForOpponent(
    sportId,
    opponentTactics,
    div.roster,
    div.starterIds
  );
  const recommendedCounter = styleMeta.recommendedCounter;
  const analyticsLvl = state.facilities.analytics_hub?.level ?? 1;
  const analystStaffLvl = state.staff?.analyst?.level ?? 0;
  const oppVideoLvl = getSubUpgradeLevel(state, 'analytics_hub', 'opp_scouting');
  const depth = analyticsLvl + oppVideoLvl + analystStaffLvl;

  const keyInsight =
    opponentTactics.pressing === 'high'
      ? `${opp.name} run ${opponentFormationName} with High Press (${opponentTactics.passing} passing). Sit compact and unleash Direct Counter transitions to shred them behind the line!`
      : opponentTactics.mentality === 'defensive'
        ? `${opp.name} park ${opponentFormationName} in a Low Block. Stretch them via Wings + Short Possession buildup.`
        : `${opp.name} operate ${opponentFormationName} (${opponentTactics.passing} / ${opponentTactics.focusZone}). Attacking tempo & ${recommendedCounterSetup.pressing} press disrupts their rhythm.`;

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
    opponentStyleLabel: opp.styleSummary ?? styleMeta.label,
    opponentFormationName,
    opponentTactics,
    recommendedCounterSetup,
    userIsHome,
    recommendedCounter,
    keyInsight:
      depth >= 2
        ? `${keyInsight} (Analyst Edge: +${(oppVideoLvl * 1.5 + analystStaffLvl * 0.65).toFixed(1)}% active)`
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
          roster: div.roster.map((a) => {
            if (a.id !== athleteId) return a;
            const nextSat = clamp((a.satisfaction ?? 72) + 9, 15, 100);
            return {
              ...a,
              morale: clamp(a.morale + 7, 30, 100),
              satisfaction: nextSat,
              transferRequested: nextSat >= 56 ? false : a.transferRequested,
              lastPraisedAt: now,
            };
          }),
        },
      },
      updatedAt: now,
    },
  };
}

export interface ContractProposal {
  addSeasons?: number;
  proposedWage?: number;
  rolePromise?: SquadRolePromise;
  releaseClause?: number;
}

export function renewAthleteContract(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  now: number,
  proposal?: ContractProposal
): { ok: boolean; reason?: string; state: FranchiseState } {
  const div = state.sports[sportId];
  if (!div) return { ok: false, reason: 'Division not found.', state };
  const athlete = div.roster.find((a) => a.id === athleteId);
  if (!athlete) return { ok: false, reason: 'Athlete not found.', state };

  const addSeasons = clamp(proposal?.addSeasons ?? 2, 1, 4);
  const nextWage = proposal?.proposedWage ?? athlete.wage;
  const rolePromise = proposal?.rolePromise ?? athlete.contract?.rolePromise ?? (athlete.overall >= 76 ? 'star' : 'starter');
  const minAcceptedWage = Math.round(athlete.wage * (athlete.transferRequested ? 1.12 : 0.92));

  // Realistic contract reaction: stars reject insulting wages or 'prospect' demotions
  if (proposal) {
    if (nextWage < minAcceptedWage) {
      return {
        ok: false,
        reason: `${athlete.name}'s agent rejected the wage — demands at least €${minAcceptedWage.toLocaleString()}/match.`,
        state,
      };
    }
    if (athlete.overall >= 76 && (rolePromise === 'prospect' || rolePromise === 'rotation')) {
      return {
        ok: false,
        reason: `${athlete.name} (${athlete.overall} OVR) insists on a Regular Starter or Star Player promise.`,
        state,
      };
    }
  }

  const fee = Math.max(15_000, Math.round((nextWage * (addSeasons * 3)) / 1000) * 1000);
  if (state.treasury < fee) {
    return { ok: false, reason: `Need €${fee.toLocaleString()} signing bonus to extend contract.`, state };
  }

  const releaseClause =
    proposal?.releaseClause ??
    Math.max(60_000, Math.round((athlete.marketValue * 1.65) / 5000) * 5000);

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
                  wage: nextWage,
                  contractSeasons: Math.min(5, (a.contractSeasons ?? 2) + addSeasons),
                  morale: clamp(a.morale + 10, 30, 100),
                  satisfaction: clamp((a.satisfaction ?? 70) + 18, 25, 100),
                  transferRequested: false,
                  transferListed: false,
                  contract: {
                    rolePromise,
                    releaseClause,
                    signingBonus: fee,
                    goalBonus: Math.round((nextWage * 0.15) / 500) * 500,
                  },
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

export interface PeriodBreakTalkOption {
  id: 'fire_up' | 'calm_control' | 'protect_lead' | 'push_winner' | 'knockout';
  title: string;
  subtitle: string;
  quote: string;
  attackDelta: number;
  defenseDelta: number;
  reaction: string;
  recommended?: boolean;
}

/**
 * Score-contextual Half-Time / Period-Break locker-room speeches.
 * `scoreDiff` is (userScore - opponentScore) at the break.
 */
export function getPeriodBreakTalkOptions(scoreDiff: number): PeriodBreakTalkOption[] {
  if (scoreDiff < 0) {
    return [
      {
        id: 'fire_up',
        title: 'Fire Up Squad',
        subtitle: 'All-out comeback surge',
        quote: '“Not good enough yet — raise the tempo and turn this around!”',
        attackDelta: 5,
        defenseDelta: 0,
        reaction: 'Locker room erupts with determination (+5 Attack)!',
        recommended: true,
      },
      {
        id: 'calm_control',
        title: 'Calm & Compose',
        subtitle: 'Balanced reset',
        quote: '“Keep your heads, trust our patterns, and the equalizer will come.”',
        attackDelta: 3,
        defenseDelta: 2,
        reaction: 'Squad regains poise and focus (+3 Attack, +2 Defense)!',
      },
      {
        id: 'protect_lead',
        title: 'Tighten & Counter',
        subtitle: 'Stop the bleeding first',
        quote: '“Shut the back door first, then punish them on the counter!”',
        attackDelta: 1,
        defenseDelta: 4,
        reaction: 'Defensive unit locks in (+1 Attack, +4 Defense)!',
      },
    ];
  }

  if (scoreDiff > 0) {
    return [
      {
        id: 'protect_lead',
        title: 'Protect the Lead',
        subtitle: 'Compact game management',
        quote: '“Stay disciplined, keep our shape, and give them zero openings.”',
        attackDelta: 0,
        defenseDelta: 5,
        reaction: 'Backline looks impenetrable (+5 Defense)!',
        recommended: true,
      },
      {
        id: 'calm_control',
        title: 'Stay Focused',
        subtitle: 'No complacency',
        quote: '“Strong half — stay sharp, control the tempo, and finish the job.”',
        attackDelta: 2,
        defenseDelta: 3,
        reaction: 'Squad stays composed and sharp (+2 Attack, +3 Defense)!',
      },
      {
        id: 'knockout',
        title: 'Go for Knockout',
        subtitle: 'Kill the match off',
        quote: '“Do not sit back — put them away right out of the tunnel!”',
        attackDelta: 5,
        defenseDelta: 0,
        reaction: 'Forwards surge with killer instinct (+5 Attack)!',
      },
    ];
  }

  return [
    {
      id: 'push_winner',
      title: 'Push for Winner',
      subtitle: 'Seize momentum',
      quote: '“This game is right there for us — step up a gear and take it!”',
      attackDelta: 4,
      defenseDelta: 1,
      reaction: 'Squad charges out hunting the winner (+4 Attack, +1 Defense)!',
      recommended: true,
    },
    {
      id: 'calm_control',
      title: 'Calm & Control',
      subtitle: 'Win the tactical battle',
      quote: '“Patience wins tight matches — dictate the pace and pick your moment.”',
      attackDelta: 2,
      defenseDelta: 3,
      reaction: 'Playmakers settle into rhythm (+2 Attack, +3 Defense)!',
    },
    {
      id: 'protect_lead',
      title: 'Lock Down First',
      subtitle: 'Stay solid at the back',
      quote: '“Keep it tight defensively and force them into mistakes.”',
      attackDelta: 0,
      defenseDelta: 5,
      reaction: 'Defensive shape looks rock-solid (+5 Defense)!',
    },
  ];
}

export function describeSportName(sportId: SportId): string {
  return getSportConfig(sportId).shortName;
}
