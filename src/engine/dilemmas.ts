import { getSportConfig } from '../data/sports';
import type {
  FranchiseState,
  ManagerDilemma,
  ManagerDilemmaChoice,
} from '../types/game';
import { createInitialBoard, pushInboxMessage } from './fmSystems';
import { resolveDivisionLeadership, resolveDivisionRival } from './league';
import { clamp, createId, createRng, type Rng } from './rng';

interface DilemmaContext {
  clubName: string;
  city: string;
  sportName: string;
  captainName: string;
  rivalName: string;
}

interface DilemmaTemplate {
  templateId: string;
  category: ManagerDilemma['category'];
  speaker: (ctx: DilemmaContext) => string;
  speakerRole: string;
  headline: (ctx: DilemmaContext) => string;
  prompt: (ctx: DilemmaContext) => string;
  choices: (ctx: DilemmaContext) => [ManagerDilemmaChoice, ManagerDilemmaChoice, ManagerDilemmaChoice];
}

const DILEMMA_TEMPLATES: DilemmaTemplate[] = [
  {
    templateId: 'opening_press_conf',
    category: 'press',
    speaker: () => 'Elena Markovic',
    speakerRole: 'Chief Sports Correspondent',
    headline: (c) => `Press Conference: ${c.clubName}'s ${c.sportName} Ambitions`,
    prompt: (c) =>
      `"Coach, fans across ${c.city} are buzzing ahead of your upcoming ${c.sportName} clash. Are you openly targeting promotion and silverware this season?"`,
    choices: (c) => [
      {
        id: 'bold',
        label: '"We fear nobody — we are hunting the title."',
        tone: 'bold',
        previewEffect: '+4% Next-Match ATT · +12 Prestige · -2 Board',
        prestigeDelta: 12,
        boardConfidenceDelta: -2,
        matchBuff: { label: 'Title Statement (+4% ATT)', attackBonusPct: 4, defenseBonusPct: 0 },
        outcomeNote: `Your fearless quote dominated ${c.city} back pages and fired up the attackers.`,
      },
      {
        id: 'diplomatic',
        label: '"One match at a time — trust our squad cohesion."',
        tone: 'diplomatic',
        previewEffect: '+4 Squad Morale · +4 Board Confidence',
        moraleDelta: 4,
        boardConfidenceDelta: 4,
        outcomeNote: 'Measured leadership impressed the Board and kept the dressing room grounded.',
      },
      {
        id: 'pragmatic',
        label: 'Grant post-presser VIP broadcast interview',
        tone: 'pragmatic',
        previewEffect: '+€45k Broadcast Fee · +5 Prestige · -2 Morale',
        cashDelta: 45_000,
        prestigeDelta: 5,
        moraleDelta: -2,
        outcomeNote: 'The network wired a €45k broadcast bonus, though the players wanted a shorter media day.',
      },
    ],
  },
  {
    templateId: 'derby_mind_games',
    category: 'derby',
    speaker: (c) => `${c.rivalName} Head Coach`,
    speakerRole: 'Division Derby Rival',
    headline: (c) => `Mind Games: ${c.rivalName} Mocks Your Tactics`,
    prompt: (c) =>
      `${c.rivalName}'s manager told reporters that ${c.clubName}'s ${c.sportName} setup is "predictable and fragile under pressure." How do you respond?`,
    choices: (c) => [
      {
        id: 'bold',
        label: 'Pin the quote on the dressing room wall',
        tone: 'bold',
        previewEffect: '+4% Next-Match ATT & +2% DEF · +3 Morale',
        moraleDelta: 3,
        matchBuff: { label: 'Derby Fire (+4% ATT / +2% DEF)', attackBonusPct: 4, defenseBonusPct: 2 },
        outcomeNote: `The ${c.sportName} squad is burning with derby intensity for the next kickoff.`,
      },
      {
        id: 'diplomatic',
        label: '"We do our talking on the scoreboard."',
        tone: 'diplomatic',
        previewEffect: '+5 Squad Morale · +10 Prestige · +3 Board',
        moraleDelta: 5,
        prestigeDelta: 10,
        boardConfidenceDelta: 3,
        outcomeNote: 'Classy response earned nationwide respect and steadied dressing room nerves.',
      },
      {
        id: 'pragmatic',
        label: 'Hype the feud to sell premium derby seats',
        tone: 'pragmatic',
        previewEffect: '+€65k Ticket Hype · -2 Board Confidence',
        cashDelta: 65_000,
        boardConfidenceDelta: -2,
        outcomeNote: 'Hospitality boxes sold out overnight, bringing in €65k in advance derby receipts.',
      },
    ],
  },
  {
    templateId: 'captain_bonus_demand',
    category: 'dressing_room',
    speaker: (c) => c.captainName,
    speakerRole: 'Team Captain',
    headline: (c) => `${c.captainName} Requests a Matchday Win Bonus Pool`,
    prompt: (c) =>
      `"Boss, the ${c.sportName} squad has been putting in extra shifts. A modest bonus pool before our next fixture would send morale through the roof."`,
    choices: () => [
      {
        id: 'bold',
        label: 'Approve €50k team bonus pool immediately',
        tone: 'bold',
        previewEffect: '-€50k Cash · +8 Morale · +3% Next-Match ATT',
        cashDelta: -50_000,
        moraleDelta: 8,
        matchBuff: { label: 'Win Bonus Surge (+3% ATT)', attackBonusPct: 3, defenseBonusPct: 0 },
        outcomeNote: 'The locker room erupted in cheers — every starter is locked in.',
      },
      {
        id: 'diplomatic',
        label: 'Tie bonuses to end-of-season trophy finishes',
        tone: 'diplomatic',
        previewEffect: '+3 Morale · +4 Board Confidence',
        moraleDelta: 3,
        boardConfidenceDelta: 4,
        outcomeNote: 'Your captain respected the ambition and backed the trophy-linked structure.',
      },
      {
        id: 'pragmatic',
        label: 'Hold treasury for Campus upgrades instead',
        tone: 'pragmatic',
        previewEffect: '+5 Board Confidence · -5 Squad Morale',
        boardConfidenceDelta: 5,
        moraleDelta: -5,
        outcomeNote: 'The Finance Board applauded your discipline, though a few starters looked deflated.',
      },
    ],
  },
  {
    templateId: 'sponsor_training_shoot',
    category: 'sponsor',
    speaker: () => 'Marcus Lindholm',
    speakerRole: 'Commercial Partner Rep',
    headline: () => 'Last-Minute Sponsor Commercial Shoot',
    prompt: (c) =>
      `Your lead sponsor wants ${c.captainName} and two starters for a 3-hour jersey promo shoot tomorrow morning — right before ${c.sportName} match prep.`,
    choices: () => [
      {
        id: 'pragmatic',
        label: 'Approve full-squad promo shoot',
        tone: 'pragmatic',
        previewEffect: '+€80k Sponsor Fee · -4 Squad Morale',
        cashDelta: 80_000,
        moraleDelta: -4,
        outcomeNote: 'Commercial revenue jumped by €80k, though the extra filming tired the starters.',
      },
      {
        id: 'diplomatic',
        label: 'Send bench ambassadors & youth prospects',
        tone: 'diplomatic',
        previewEffect: '+€35k Sponsor Fee · +6 Prestige',
        cashDelta: 35_000,
        prestigeDelta: 6,
        outcomeNote: 'A smart compromise: starters stayed fresh while young prospects loved the spotlight.',
      },
      {
        id: 'bold',
        label: 'Decline — protect matchday focus completely',
        tone: 'bold',
        previewEffect: '+3% Next-Match ATT & DEF · +4 Morale',
        moraleDelta: 4,
        matchBuff: { label: 'Locked-In Prep (+3% ATT / +3% DEF)', attackBonusPct: 3, defenseBonusPct: 3 },
        outcomeNote: 'Your tactical session was razor sharp with zero commercial distractions.',
      },
    ],
  },
  {
    templateId: 'ultras_ticket_protest',
    category: 'press',
    speaker: () => 'Supporters Trust',
    speakerRole: 'Home Fans Collective',
    headline: (c) => `${c.city} Fans Request Subsidized Home Section`,
    prompt: (c) =>
      `Fan groups want lower prices for the standing terrace at the next ${c.sportName} home date to pack the venue with wall-to-wall noise.`,
    choices: () => [
      {
        id: 'bold',
        label: 'Subsidize the fan terrace (-€35k)',
        tone: 'bold',
        previewEffect: '-€35k Cash · +16 Prestige · +4% Next-Match DEF',
        cashDelta: -35_000,
        prestigeDelta: 16,
        moraleDelta: 4,
        matchBuff: { label: 'Fortress Atmosphere (+4% DEF)', attackBonusPct: 0, defenseBonusPct: 4 },
        outcomeNote: 'Supporters hailed you as a people’s chairman — expect a deafening crowd.',
      },
      {
        id: 'diplomatic',
        label: 'Keep pricing, gift free club scarves to attendees',
        tone: 'diplomatic',
        previewEffect: '+8 Prestige · +3 Morale · +2 Board',
        prestigeDelta: 8,
        moraleDelta: 3,
        boardConfidenceDelta: 2,
        outcomeNote: 'Supporters appreciated the gesture and filled the stands in club colors.',
      },
      {
        id: 'pragmatic',
        label: 'Keep premium matchday pricing unchanged',
        tone: 'pragmatic',
        previewEffect: '+€45k Cash · +3 Board · -5 Prestige',
        cashDelta: 45_000,
        boardConfidenceDelta: 3,
        prestigeDelta: -5,
        outcomeNote: 'Matchday margins grew, though a few vocal fan blogs grumbled online.',
      },
    ],
  },
  {
    templateId: 'medical_clearance_gamble',
    category: 'dressing_room',
    speaker: () => 'Dr. Sofia Petrov',
    speakerRole: 'Club Medical Director',
    headline: (c) => `Sports Science Alert: ${c.captainName}'s Workload`,
    prompt: (c) =>
      `GPS telemetry shows elevated fatigue across the ${c.sportName} starting lineup ahead of the upcoming fixture. How should we adjust?`,
    choices: () => [
      {
        id: 'bold',
        label: 'Book private cryo & hydro recovery suite',
        tone: 'bold',
        previewEffect: '-€40k Cash · +6 Morale · +4% Next-Match DEF',
        cashDelta: -40_000,
        moraleDelta: 6,
        matchBuff: { label: 'Fresh Legs Recovery (+4% DEF)', attackBonusPct: 0, defenseBonusPct: 4 },
        outcomeNote: 'Recovery markers rebounded rapidly — defensive pressing looks crisp.',
      },
      {
        id: 'pragmatic',
        label: 'Push through with high-tempo finishing drills',
        tone: 'pragmatic',
        previewEffect: '+5% Next-Match ATT · -4 Squad Morale',
        moraleDelta: -4,
        matchBuff: { label: 'Razor Finishing (+5% ATT)', attackBonusPct: 5, defenseBonusPct: 0 },
        outcomeNote: 'Brutal session, but your attackers look lethal in front of target.',
      },
      {
        id: 'diplomatic',
        label: 'Switch to light tactical walkthrough & film study',
        tone: 'diplomatic',
        previewEffect: '+4 Morale · +3 Board · +2% Next-Match DEF',
        moraleDelta: 4,
        boardConfidenceDelta: 3,
        matchBuff: { label: 'Film Study Discipline (+2% DEF)', attackBonusPct: 0, defenseBonusPct: 2 },
        outcomeNote: 'Smart load management kept everyone sharp and tactically aligned.',
      },
    ],
  },
  {
    templateId: 'tactical_leak_rumor',
    category: 'derby',
    speaker: () => 'Chief Video Analyst',
    speakerRole: 'Analytics Hub',
    headline: (c) => `Intel Alert: ${c.rivalName} Scouted Your Formation`,
    prompt: (c) =>
      `Analysts spotted ${c.rivalName} scouts filming your open ${c.sportName} drill session. Do you overhaul the plan or use it against them?`,
    choices: () => [
      {
        id: 'bold',
        label: 'Feed them a decoy set-piece & spring a trap',
        tone: 'bold',
        previewEffect: '+10 Prestige · +4% Next-Match ATT',
        prestigeDelta: 10,
        matchBuff: { label: 'Tactical Decoy (+4% ATT)', attackBonusPct: 4, defenseBonusPct: 0 },
        outcomeNote: 'Masterclass mind games — your unexpected attacking patterns caught rivals cold.',
      },
      {
        id: 'diplomatic',
        label: 'Close training & drill compact defensive shape',
        tone: 'diplomatic',
        previewEffect: '+4% Next-Match DEF · +3 Board Confidence',
        boardConfidenceDelta: 3,
        matchBuff: { label: 'Closed-Door Shape (+4% DEF)', attackBonusPct: 0, defenseBonusPct: 4 },
        outcomeNote: 'Tight security and disciplined defensive drills steadied the back line.',
      },
      {
        id: 'pragmatic',
        label: 'Ignore the noise & sell open-training fan passes',
        tone: 'pragmatic',
        previewEffect: '+€50k Cash · +4 Morale',
        cashDelta: 50_000,
        moraleDelta: 4,
        outcomeNote: 'Hundreds of cheering supporters paid to watch training, lifting spirits and cash.',
      },
    ],
  },
  {
    templateId: 'charity_exhibition_invite',
    category: 'board',
    speaker: (c) => `Mayor of ${c.city}`,
    speakerRole: 'Municipal Sports Council',
    headline: (c) => `${c.city} Youth Athletics Charity Gala`,
    prompt: (c) =>
      `The city wants ${c.clubName} to headline an all-sports youth charity evening. It won't pay cash, but it could elevate the club's standing across ${c.city}.`,
    choices: () => [
      {
        id: 'bold',
        label: 'Co-sponsor the youth courts (-€45k)',
        tone: 'bold',
        previewEffect: '-€45k Cash · +24 Prestige · +6 Board Confidence',
        cashDelta: -45_000,
        prestigeDelta: 24,
        boardConfidenceDelta: 6,
        outcomeNote: 'Front-page civic praise boosted club prestige and Board approval.',
      },
      {
        id: 'diplomatic',
        label: 'Send club captains for a free clinic',
        tone: 'diplomatic',
        previewEffect: '+12 Prestige · +5 Squad Morale',
        prestigeDelta: 12,
        moraleDelta: 5,
        outcomeNote: 'Inspiring afternoon with young fans left the squad beaming with pride.',
      },
      {
        id: 'pragmatic',
        label: 'Politely decline to run an extra tactical camp',
        tone: 'pragmatic',
        previewEffect: '+3% Next-Match ATT & +3% DEF · -3 Prestige',
        prestigeDelta: -3,
        matchBuff: { label: 'Extra Tactical Camp (+3% ATT / +3% DEF)', attackBonusPct: 3, defenseBonusPct: 3 },
        outcomeNote: 'Pure sporting focus sharpened every unit ahead of kickoff.',
      },
    ],
  },
  {
    templateId: 'board_midseason_review',
    category: 'board',
    speaker: () => 'Club President',
    speakerRole: 'Executive Boardroom',
    headline: () => 'Boardroom Check-In: Strategic Priorities',
    prompt: (c) =>
      `The Board is reviewing ${c.clubName}'s multi-sport roadmap and offered you a choice of executive backing before the next fixture block.`,
    choices: () => [
      {
        id: 'bold',
        label: 'Request Club Token scouting budget (-€35k)',
        tone: 'bold',
        previewEffect: '-€35k Cash · +8 Club Tokens · +3 Morale',
        cashDelta: -35_000,
        tokensDelta: 8,
        moraleDelta: 3,
        outcomeNote: 'Executive token allocation cleared for express scouting and operations.',
      },
      {
        id: 'diplomatic',
        label: 'Pitch long-term Campus sustainability',
        tone: 'diplomatic',
        previewEffect: '+€40k Infrastructure Grant · +6 Board Confidence',
        cashDelta: 40_000,
        boardConfidenceDelta: 6,
        outcomeNote: 'The Board greenlit a €40k infrastructure grant for your Campus plans.',
      },
      {
        id: 'pragmatic',
        label: 'Demand maximum matchday intensity bonus',
        tone: 'pragmatic',
        previewEffect: '+10 Prestige · +4% Next-Match ATT',
        prestigeDelta: 10,
        matchBuff: { label: 'Board Backing (+4% ATT)', attackBonusPct: 4, defenseBonusPct: 0 },
        outcomeNote: 'A unified vote of confidence electrified the starting lineup.',
      },
    ],
  },
];

export function generateManagerDilemma(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng()
): ManagerDilemma {
  const sportId = state.activeSportId;
  const division = state.sports[sportId];
  const cfg = getSportConfig(sportId);
  const leadership = division ? resolveDivisionLeadership(division) : null;
  const rival = division ? resolveDivisionRival(division) : null;

  const ctx: DilemmaContext = {
    clubName: state.club.name,
    city: state.club.city,
    sportName: cfg.shortName,
    captainName: leadership?.captain?.name ?? 'Squad Captain',
    rivalName: rival?.name ?? 'Division Rivals',
  };

  // First dilemma for a brand-new club is always the Opening Press Conference
  const resolvedCount = state.dilemmasResolved ?? 0;
  const template =
    resolvedCount === 0
      ? DILEMMA_TEMPLATES[0]
      : rng.pick(DILEMMA_TEMPLATES.slice(1));

  return {
    id: createId('dil', rng),
    templateId: template.templateId,
    category: template.category,
    speaker: template.speaker(ctx),
    speakerRole: template.speakerRole,
    headline: template.headline(ctx),
    prompt: template.prompt(ctx),
    sportId,
    choices: template.choices(ctx),
    createdAt: now,
  };
}

/**
 * Spawns a fresh interactive dilemma if none is active and the club is due for one
 * (initial club launch or every 2 official matches played).
 */
export function maybeSpawnDilemma(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng()
): FranchiseState {
  if (state.activeDilemma) return state;
  const matches = state.totalMatchesPlayed ?? 0;
  const resolved = state.dilemmasResolved ?? 0;
  const due =
    (resolved === 0 && matches === 0) ||
    (matches > 0 && matches % 2 === 0);
  if (!due) return state;

  return {
    ...state,
    activeDilemma: generateManagerDilemma(state, now, rng),
  };
}

export function resolveManagerDilemma(
  state: FranchiseState,
  choiceId: string,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState; outcomeNote?: string } {
  const dilemma = state.activeDilemma;
  if (!dilemma) {
    return { ok: false, reason: 'No active manager dilemma right now.', state };
  }
  const choice = dilemma.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { ok: false, reason: 'Invalid dilemma choice.', state };
  }

  const cashDelta = choice.cashDelta ?? 0;
  if (cashDelta < 0 && state.treasury < Math.abs(cashDelta)) {
    return {
      ok: false,
      reason: `Need €${Math.abs(cashDelta).toLocaleString()} in treasury for this option.`,
      state,
    };
  }

  const board = state.board ?? createInitialBoard();
  const nextBoard = {
    ...board,
    confidence: clamp(board.confidence + (choice.boardConfidenceDelta ?? 0), 15, 100),
  };

  const targetDiv = state.sports[dilemma.sportId];
  const moraleDelta = choice.moraleDelta ?? 0;
  const nextSports =
    targetDiv && moraleDelta !== 0
      ? {
          ...state.sports,
          [dilemma.sportId]: {
            ...targetDiv,
            roster: targetDiv.roster.map((a) => ({
              ...a,
              morale: clamp(a.morale + moraleDelta, 35, 100),
            })),
          },
        }
      : state.sports;

  let nextState: FranchiseState = {
    ...state,
    treasury: Math.max(0, state.treasury + cashDelta),
    tokens: Math.max(0, (state.tokens ?? 0) + (choice.tokensDelta ?? 0)),
    prestige: Math.max(0, state.prestige + (choice.prestigeDelta ?? 0)),
    board: nextBoard,
    sports: nextSports,
    activeDilemma: null,
    dilemmasResolved: (state.dilemmasResolved ?? 0) + 1,
    dilemmaMatchBuff: choice.matchBuff
      ? { ...choice.matchBuff, remainingMatches: 1 }
      : state.dilemmaMatchBuff ?? null,
    updatedAt: now,
  };

  nextState = pushInboxMessage(nextState, {
    category: dilemma.category === 'board' ? 'board' : 'match',
    sender: dilemma.speaker,
    subject: `Decision Logged: ${dilemma.headline}`,
    body: `${choice.outcomeNote} (${choice.previewEffect})`,
    timestamp: now,
  });

  return { ok: true, state: nextState, outcomeNote: choice.outcomeNote };
}

export function consumeDilemmaMatchBuff(state: FranchiseState): FranchiseState {
  if (!state.dilemmaMatchBuff) return state;
  const remaining = state.dilemmaMatchBuff.remainingMatches - 1;
  return {
    ...state,
    dilemmaMatchBuff:
      remaining > 0
        ? { ...state.dilemmaMatchBuff, remainingMatches: remaining }
        : null,
  };
}
