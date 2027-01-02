import type { MatchEvent, SportId, TacticStyle } from '../types/game';

export type MatchLengthMode = 'short' | 'short_medium' | 'medium' | 'medium_long' | 'long';

export interface MatchLengthPreset {
  id: MatchLengthMode;
  label: string;
  shortLabel: string;
  approxDuration: string;
  description: string;
  /** Multiplier applied to per-event playback interval (1.0 = default medium pacing). */
  tickMultiplier: number;
  /** Number of interactive Touchline Decision / AI Shift windows scheduled per match. */
  tacticalPromptCount: number;
  /** Minimum events between touchline shouts on longer modes (null = once per period). */
  shoutCooldownEvents: number | null;
}

export const MATCH_LENGTH_PRESETS: readonly MatchLengthPreset[] = [
  {
    id: 'short',
    label: 'Short',
    shortLabel: 'Short',
    approxDuration: '~35s',
    description: 'Goals, big saves & key cards only',
    tickMultiplier: 0.78,
    tacticalPromptCount: 0,
    shoutCooldownEvents: null,
  },
  {
    id: 'short_medium',
    label: 'Short-Med',
    shortLabel: 'S-Med',
    approxDuration: '~55s',
    description: 'Key plays with light build-up',
    tickMultiplier: 0.88,
    tacticalPromptCount: 0,
    shoutCooldownEvents: null,
  },
  {
    id: 'medium',
    label: 'Medium',
    shortLabel: 'Med',
    approxDuration: '~80s',
    description: 'Balanced default broadcast pace',
    tickMultiplier: 1.0,
    tacticalPromptCount: 0,
    shoutCooldownEvents: null,
  },
  {
    id: 'medium_long',
    label: 'Med-Long',
    shortLabel: 'M-Long',
    approxDuration: '~115s',
    description: 'Extra highlights + 1 tactical decision',
    tickMultiplier: 1.04,
    tacticalPromptCount: 1,
    shoutCooldownEvents: 9,
  },
  {
    id: 'long',
    label: 'Long',
    shortLabel: 'Long',
    approxDuration: '~2.5m',
    description: '2× highlights, extra shouts & 2 decisions',
    tickMultiplier: 1.08,
    tacticalPromptCount: 2,
    shoutCooldownEvents: 7,
  },
];

const MATCH_LENGTH_STORAGE_KEY = 'fm_match_length_mode';
const TACTICAL_AUTOPAUSE_STORAGE_KEY = 'fm_tactical_prompt_autopause';

export function getMatchLengthPreset(mode: MatchLengthMode): MatchLengthPreset {
  return MATCH_LENGTH_PRESETS.find((p) => p.id === mode) ?? MATCH_LENGTH_PRESETS[2];
}

export function getMatchLengthPreference(): MatchLengthMode {
  try {
    const raw = localStorage.getItem(MATCH_LENGTH_STORAGE_KEY);
    if (
      raw === 'short' ||
      raw === 'short_medium' ||
      raw === 'medium' ||
      raw === 'medium_long' ||
      raw === 'long'
    ) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'medium';
}

export function setMatchLengthPreference(mode: MatchLengthMode): MatchLengthMode {
  try {
    localStorage.setItem(MATCH_LENGTH_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
  return mode;
}

export function getTacticalPromptAutoPause(): boolean {
  try {
    const raw = localStorage.getItem(TACTICAL_AUTOPAUSE_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

export function setTacticalPromptAutoPause(enabled: boolean): boolean {
  try {
    localStorage.setItem(TACTICAL_AUTOPAUSE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  return enabled;
}

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function nextRand(state: { s: number }): number {
  let x = state.s >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.s = x >>> 0;
  return (state.s >>> 0) / 4294967296;
}

const SPORT_EXTRA_HIGHLIGHTS: Record<
  SportId,
  {
    attack: readonly string[];
    defense: readonly string[];
  }
> = {
  football: {
    attack: [
      '{team} carve open the flank with a crisp one-two — the cutback rattles the side netting!',
      'WOODWORK! {team} unleash a curling strike from 22 yards that clips the crossbar!',
      'Dangerous corner whipped in by {team} — header flashes inches past the far post!',
      '{team} spring a rapid counter-attack down the wing, forcing {opp} to scramble back!',
      'Clever through-ball splits {opp}’s back line — narrow offside flag halts {team}’s surge!',
      '{team} pin {opp} inside their own box with a relentless spell of one-touch passing!',
    ],
    defense: [
      'Crucial sliding recovery tackle by {opp} snuffs out a dangerous {team} breakaway!',
      'Commanding claim under pressure! {opp}’s goalkeeper punches clear through a crowded box!',
      'Last-ditch block on the edge of the area denies {team} a clean look at goal!',
      'Compact defensive line from {opp} forces {team} wide and wins back possession!',
    ],
  },
  womens_football: {
    attack: [
      '{team} switch play diagonally to the overlap — low driven cross narrowly evades the striker!',
      'OFF THE POST! {team} fire a thunderbolt from distance that trembles the frame!',
      'Smart short-corner routine from {team} creates space, volley whistles just over!',
      '{team} press high and turn {opp} over in midfield, surging toward the penalty area!',
      'Silky midfield triangles from {team} unlock the channel — shot deflected behind for a corner!',
    ],
    defense: [
      'Superb interception by {opp} cuts out the final pass right on the penalty spot!',
      'Brave diving smother by {opp}’s keeper shuts down {team}’s close-range chance!',
      'Well-timed shoulder-to-shoulder challenge from {opp} halts the counter in its tracks!',
    ],
  },
  basketball: {
    attack: [
      '{team} swing the ball around the perimeter — open corner three rims in and out!',
      'Pick-and-roll lob from {team} draws double coverage and forces a tough baseline fadeaway!',
      'Fast-break transition push by {team} creates an open look, short off the front iron!',
      '{team} crash the offensive glass for a second-chance possession under heavy pressure!',
    ],
    defense: [
      'Active hands by {opp} deflect the entry pass and disrupt {team}’s half-court set!',
      'Vertical rim contest from {opp} alters the layup cleanly with zero foul!',
      'Shot-clock pressure forces {team} into a contested step-back jumper at the horn!',
    ],
  },
  ice_hockey: {
    attack: [
      'RINGING IRON! {team}’s blue-line slap shot clangs loud off the crossbar!',
      '{team} cycle hard behind the net and feed the slot — one-timer whistles wide!',
      'Odd-man rush for {team}! Crisp saucer pass across the crease narrowly misses the tape!',
      '{team} hold the offensive zone with heavy forechecking pressure along the boards!',
    ],
    defense: [
      'Flash of leather! {opp}’s goalie kicks out a sharp pad save on the deflection!',
      'Shot-blocking sacrifice by {opp}’s defenseman eats the point blast cleanly!',
      'Stick-check at the blue line breaks up {team}’s zone entry and clears the puck!',
    ],
  },
  handball: {
    attack: [
      '{team} work the ball wide to the wing — tight-angle jump shot kisses the post!',
      'Rapid fast-break wave from {team} forces {opp} into an urgent retreat to the 6m arc!',
      'Crossing backcourt play from {team} opens a 9m gap — rocket drive tipped over!',
      '{team} feed the pivot on the line, drawing a fierce 9-meter free throw!',
    ],
    defense: [
      'Huge two-hand block from {opp}’s 6-0 wall shuts down the backcourt cannon!',
      'Quick footwork by {opp}’s keeper smothers the low bounce shot at the near post!',
      'Aggressive step-out defense by {opp} disrupts {team}’s passing rhythm!',
    ],
  },
  volleyball: {
    attack: [
      'Fierce back-row pipe attack from {team} — dug up miraculously to extend the rally!',
      'Quick middle slide by {team} tests the seam, resulting in a tense joust at the net!',
      'Jump float serve from {team} bends sharply and pushes {opp} completely out of system!',
      'Scrappy pancake save keeps the marathon rally alive as {team} reset the offense!',
    ],
    defense: [
      'Triple-block roof closes the line, forcing {team} to tip softly into deep court!',
      'Full-stretch diving dig by {opp}’s libero keeps a thunderous spike off the floor!',
      'Disciplined net read from {opp} slows the attack down for a clean counter-transition!',
    ],
  },
  water_polo: {
    attack: [
      'Bar-out! {team}’s perimeter skip shot smacks the crossbar and sprays across the pool!',
      '{team} drive hard off the right wing, forcing {opp} to collapse into a tight zone!',
      'Quick counter-swim by {team} builds a 3-on-2 surge before the shot clock ticks down!',
      'Clever lob attempt from {team} sails inches over the top corner!',
    ],
    defense: [
      'Towering two-arm field block from {opp} knocks down the high-velocity perimeter blast!',
      'Crisp steal at the 2-meter set position by {opp} flips possession immediately!',
      'Goalie lunges high across the cage to tip {team}’s corner shot out for a 2m throw!',
    ],
  },
  tennis: {
    attack: [
      'Blistering inside-out forehand from {team} paints the sideline during a 14-shot rally!',
      'Delicate drop-shot duel at the net forces a full-sprint lob recovery from {opp}!',
      'Heavy kick serve out wide pushes {opp} deep behind the baseline on a crucial point!',
      'Deep backhand-to-backhand exchange tests both players’ footing from corner to corner!',
    ],
    defense: [
      'Incredible defensive slice lob by {opp} resets the rally from three meters behind the line!',
      'Reflex half-volley pickup at the feet keeps {opp} alive under heavy net pressure!',
      'Clutch second-serve hold under pressure keeps the set razor-tight!',
    ],
  },
};

function interpolateClock(prevClock: string, nextClock: string, frac: number): string {
  // Handle minute clocks like "14'", "67'"
  const m1 = /^(\d+)'$/.exec(prevClock);
  const m2 = /^(\d+)'$/.exec(nextClock);
  if (m1 && m2) {
    const a = Number(m1[1]);
    const b = Number(m2[1]);
    const v = Math.round(a + (b - a) * frac);
    return `${Math.max(1, v)}'`;
  }
  // Handle period-minute clocks like "Q1 04:12", "P2 11:30", "H1 22'"
  const p1 = /^([A-Za-z]+\d+)\s+(\d+):(\d+)$/.exec(prevClock);
  const p2 = /^([A-Za-z]+\d+)\s+(\d+):(\d+)$/.exec(nextClock);
  if (p1 && p2 && p1[1] === p2[1]) {
    const s1 = Number(p1[2]) * 60 + Number(p1[3]);
    const s2 = Number(p2[2]) * 60 + Number(p2[3]);
    const s = Math.max(0, Math.round(s1 + (s2 - s1) * frac));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${p1[1]} ${mm}:${ss}`;
  }
  return nextClock || prevClock;
}

/**
 * Pure presentation-layer adapter for the 5 Match Length presets.
 *
 * Guarantees 100% scoreline, scoring-event, card, injury, and period-break invariance across
 * all 5 modes (`short` -> `long`) while tightening filler on shorter modes and weaving rich
 * non-scoring highlight beats (woodwork, counters, saves, pressure waves) on longer modes.
 */
export function applyMatchLengthToEvents(params: {
  events: readonly MatchEvent[];
  sportId: SportId;
  homeTeamName: string;
  awayTeamName: string;
  mode: MatchLengthMode;
  seedKey: string;
}): MatchEvent[] {
  const { events, sportId, homeTeamName, awayTeamName, mode, seedKey } = params;
  if (events.length <= 2 || mode === 'medium') {
    return [...events];
  }

  const isLowEventSport =
    sportId === 'football' ||
    sportId === 'womens_football' ||
    sportId === 'ice_hockey' ||
    sportId === 'water_polo';

  // Shorter modes: NEVER drop scores, drama (cards/knocks/derby), kickoff, period_end, or full_time.
  if (mode === 'short' || mode === 'short_medium') {
    let highlightIdx = 0;
    let defenseIdx = 0;
    const out: MatchEvent[] = [];
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (
        ev.type === 'kickoff' ||
        ev.type === 'score' ||
        ev.type === 'drama' ||
        ev.type === 'period_end' ||
        ev.type === 'full_time' ||
        ev.type === 'tactic'
      ) {
        out.push(ev);
        continue;
      }
      if (ev.type === 'defense') {
        defenseIdx++;
        // Short keeps every 2nd big save (~50%); Short-Med keeps ~75% of saves
        if (mode === 'short') {
          if (defenseIdx % 2 === 1) out.push(ev);
        } else if (defenseIdx % 4 !== 0) {
          out.push(ev);
        }
        continue;
      }
      if (ev.type === 'highlight') {
        highlightIdx++;
        // Short skips routine non-scoring build-up; Short-Med keeps ~45% of build-up
        if (mode === 'short_medium' && highlightIdx % 2 === 1) {
          out.push(ev);
        }
      }
    }
    return out;
  }

  // Longer modes (`medium_long` & `long`): weave extra non-scoring highlight / defensive-stop beats
  // between existing events while preserving exact running scores and chronology!
  const targetExtra =
    mode === 'medium_long'
      ? isLowEventSport
        ? 6
        : 5
      : isLowEventSport
        ? 15
        : 11;

  // Eligible insertion slots: right BEFORE any in-play event (never before kickoff, never after full_time)
  const slotIndices: number[] = [];
  for (let i = 1; i < events.length; i++) {
    const prev = events[i - 1];
    const cur = events[i];
    if (prev.type === 'full_time' || cur.type === 'kickoff') continue;
    // Prefer inserting inside active periods (same period as previous or right after kickoff/period_end)
    if (cur.type === 'period_end' || cur.type === 'full_time' || prev.period === cur.period) {
      slotIndices.push(i);
    }
  }
  if (slotIndices.length === 0) return [...events];

  const insertsBefore = new Map<number, number>();
  for (let k = 0; k < targetExtra; k++) {
    const pos = Math.floor(((k + 0.5) / targetExtra) * slotIndices.length);
    const slotIdx = slotIndices[Math.min(slotIndices.length - 1, pos)];
    insertsBefore.set(slotIdx, (insertsBefore.get(slotIdx) ?? 0) + 1);
  }

  const rng = { s: hashSeed(`${seedKey}_${sportId}_${mode}`) };
  const bank = SPORT_EXTRA_HIGHLIGHTS[sportId] ?? SPORT_EXTRA_HIGHLIGHTS.football;
  const out: MatchEvent[] = [];
  let seq = 0;

  for (let i = 0; i < events.length; i++) {
    const extraHere = insertsBefore.get(i) ?? 0;
    if (extraHere > 0) {
      const prev = events[i - 1];
      const cur = events[i];
      for (let e = 0; e < extraHere; e++) {
        seq++;
        const frac = (e + 1) / (extraHere + 1);
        const homeAttacks = nextRand(rng) < 0.5;
        const isDefenseBeat = nextRand(rng) < 0.34;
        const attackName = homeAttacks ? homeTeamName : awayTeamName;
        const defendName = homeAttacks ? awayTeamName : homeTeamName;
        const pool = isDefenseBeat ? bank.defense : bank.attack;
        const template = pool[Math.floor(nextRand(rng) * pool.length) % pool.length];
        const text = template
          .replace(/\{team\}/g, attackName)
          .replace(/\{opp\}/g, defendName);
        const teamSide: 'home' | 'away' = isDefenseBeat
          ? homeAttacks
            ? 'away'
            : 'home'
          : homeAttacks
            ? 'home'
            : 'away';
        out.push({
          id: `ext_${mode}_${seq}_${i}`,
          clock: interpolateClock(prev.clock, cur.clock, frac),
          period: cur.type === 'period_end' || cur.type === 'full_time' ? prev.period : cur.period,
          team: teamSide,
          type: isDefenseBeat ? 'defense' : 'highlight',
          homeScore: prev.homeScore,
          awayScore: prev.awayScore,
          text,
        });
      }
    }
    out.push(events[i]);
  }

  return out;
}

export interface MatchMomentumSnapshot {
  homePct: number;
  awayPct: number;
  leader: 'home' | 'away' | 'even';
  hotStreak: boolean;
}

/**
 * Computes live territorial/chance momentum from the most recent meaningful match plays.
 */
export function computeMatchMomentum(visibleEvents: readonly MatchEvent[]): MatchMomentumSnapshot {
  let balance = 0; // positive = home momentum, negative = away momentum
  let counted = 0;

  for (let i = visibleEvents.length - 1; i >= 0 && counted < 6; i--) {
    const ev = visibleEvents[i];
    if (ev.team === 'neutral') continue;
    const decay = 1 - counted * 0.13;
    const dir = ev.team === 'home' ? 1 : -1;

    if (ev.type === 'score') {
      balance += dir * 24 * decay;
      counted++;
    } else if (ev.type === 'defense') {
      balance += dir * 13 * decay;
      counted++;
    } else if (ev.type === 'highlight') {
      balance += dir * 11 * decay;
      counted++;
    } else if (ev.type === 'drama') {
      // Card or knock hurts the affected team's momentum
      balance -= dir * 12 * decay;
      counted++;
    }
  }

  const homePct = Math.max(18, Math.min(82, Math.round(50 + balance * 0.62)));
  const awayPct = 100 - homePct;
  const leader: 'home' | 'away' | 'even' =
    homePct >= 56 ? 'home' : awayPct >= 56 ? 'away' : 'even';
  return {
    homePct,
    awayPct,
    leader,
    hotStreak: homePct >= 66 || awayPct >= 66,
  };
}

export interface ShoutAvailability {
  available: boolean;
  eventsRemaining: number;
}

/**
 * Determines whether the manager can issue a touchline shout.
 * - `short` / `short_medium` / `medium`: once per period (classic behavior).
 * - `medium_long` / `long`: refreshes on period change OR after `shoutCooldownEvents` match plays.
 */
export function getShoutAvailability(params: {
  mode: MatchLengthMode;
  currentPeriod: number;
  lastShoutPeriod: number;
  visibleEventCount: number;
  lastShoutEventCount: number;
}): ShoutAvailability {
  const { mode, currentPeriod, lastShoutPeriod, visibleEventCount, lastShoutEventCount } = params;
  const preset = getMatchLengthPreset(mode);
  if (lastShoutPeriod === 0) {
    return { available: true, eventsRemaining: 0 };
  }
  if (currentPeriod > lastShoutPeriod) {
    return { available: true, eventsRemaining: 0 };
  }
  if (preset.shoutCooldownEvents === null) {
    return { available: false, eventsRemaining: 0 };
  }
  const elapsed = Math.max(0, visibleEventCount - lastShoutEventCount);
  if (elapsed >= preset.shoutCooldownEvents) {
    return { available: true, eventsRemaining: 0 };
  }
  return {
    available: false,
    eventsRemaining: preset.shoutCooldownEvents - elapsed,
  };
}

export interface TouchlineDecisionOption {
  id: string;
  label: string;
  effectTag: string;
  recommended?: boolean;
  tactic?: TacticStyle;
  attackDelta: number;
  defenseDelta: number;
  commentary: string;
}

export interface TouchlineDecisionPrompt {
  id: string;
  kind: 'ai_shift' | 'tactical_dilemma';
  badge: string;
  title: string;
  description: string;
  clock: string;
  options: readonly [TouchlineDecisionOption, TouchlineDecisionOption, TouchlineDecisionOption];
}

/**
 * Builds a sport-authentic, score-aware Touchline Decision / AI Manager Shift prompt for
 * `medium_long` and `long` matches (rendered as an off-center 5-second auto-resume card).
 */
export function buildTouchlineDecisionPrompt(params: {
  sportId: SportId;
  promptIndex: 0 | 1;
  clock: string;
  scoreDiff: number; // userScore - oppScore
  opponentName: string;
  userClubName: string;
  momentumAgainstUser: boolean;
}): TouchlineDecisionPrompt {
  const { sportId, promptIndex, clock, scoreDiff, opponentName, userClubName, momentumAgainstUser } =
    params;

  const isCourtSport =
    sportId === 'basketball' || sportId === 'volleyball' || sportId === 'tennis';
  const isIce = sportId === 'ice_hockey';
  const isPool = sportId === 'water_polo';

  // Prompt 0 or trailing/leading shift -> Visible AI Manager Tactical Shift / Sub!
  if (promptIndex === 0 || momentumAgainstUser) {
    if (scoreDiff > 0) {
      // User is leading -> AI switches to All-Out Attack / High Press to chase equalizer
      const aiAction = isCourtSport
        ? `${opponentName} switch to full-court pressure & rapid tempo!`
        : isIce
          ? `${opponentName} send extra forecheckers deep chasing the tying goal!`
          : isPool
            ? `${opponentName} trigger a high perimeter press looking for a steal!`
            : `${opponentName} push their fullbacks high into an All-Out Press!`;

      return {
        id: `td_ai_chase_${promptIndex}_${clock}`,
        kind: 'ai_shift',
        badge: `AI MANAGER SHIFT · ${clock}`,
        title: `${opponentName} Going All-Out!`,
        description: aiAction,
        clock,
        options: [
          {
            id: 'counter_space',
            label: isCourtSport ? 'Attack Transition' : 'Hit on Counter',
            effectTag: '+3 ATT · +1 DEF',
            recommended: true,
            tactic: 'balanced',
            attackDelta: 3,
            defenseDelta: 1,
            commentary: `SMART COUNTER! ${userClubName} exploit the space left behind ${opponentName}’s press (+3 ATT / +1 DEF)!`,
          },
          {
            id: 'lock_down',
            label: isCourtSport ? 'Slow Tempo' : 'Compact Block',
            effectTag: '+4 DEF',
            tactic: 'defensive',
            attackDelta: 0,
            defenseDelta: 4,
            commentary: `LOCKDOWN! ${userClubName} drop into a disciplined low block to protect the lead (+4 DEF)!`,
          },
          {
            id: 'match_press',
            label: 'Match Intensity',
            effectTag: '+2 ATT · +1 DEF',
            tactic: 'attacking',
            attackDelta: 2,
            defenseDelta: 1,
            commentary: `${userClubName} refuse to sit back and go toe-to-toe with ${opponentName} (+2 ATT / +1 DEF)!`,
          },
        ],
      };
    }

    if (scoreDiff < 0) {
      // User is trailing -> AI sits deep / slows game to protect lead
      const aiAction = isCourtSport
        ? `${opponentName} slow the clock and pack the paint to protect their lead.`
        : isIce
          ? `${opponentName} collapse into a neutral-zone trap to choke off entries.`
          : `${opponentName} drop deep into a compact defensive shell to see this out.`;

      return {
        id: `td_ai_protect_${promptIndex}_${clock}`,
        kind: 'ai_shift',
        badge: `AI MANAGER SHIFT · ${clock}`,
        title: `${opponentName} Parking Deep`,
        description: aiAction,
        clock,
        options: [
          {
            id: 'overload_attack',
            label: isCourtSport ? 'Spread & Shoot' : 'Overload Flanks',
            effectTag: '+4 ATT',
            recommended: true,
            tactic: 'attacking',
            attackDelta: 4,
            defenseDelta: 0,
            commentary: `TOUCHLINE ADJUSTMENT! ${userClubName} stretch ${opponentName}’s deep block with aggressive overloads (+4 ATT)!`,
          },
          {
            id: 'patient_build',
            label: 'Patient Probe',
            effectTag: '+2 ATT · +2 DEF',
            tactic: 'balanced',
            attackDelta: 2,
            defenseDelta: 2,
            commentary: `${userClubName} stay patient and probe for an opening without getting caught on the break (+2 ATT / +2 DEF)!`,
          },
          {
            id: 'high_trap',
            label: 'High Press Trap',
            effectTag: '+3 ATT · +1 DEF',
            attackDelta: 3,
            defenseDelta: 1,
            commentary: `${userClubName} swarm the ball carrier to force a turnover high up (+3 ATT / +1 DEF)!`,
          },
        ],
      };
    }

    // Level game -> AI brings on fresh impact sub / tactical tweak
    return {
      id: `td_ai_sub_${promptIndex}_${clock}`,
      kind: 'ai_shift',
      badge: `AI BENCH MOVE · ${clock}`,
      title: `${opponentName} Fresh Legs`,
      description: `${opponentName} inject fresh energy off the bench to swing this deadlocked clash!`,
      clock,
      options: [
        {
          id: 'seize_initiative',
          label: 'Seize Tempo',
          effectTag: '+3 ATT · +1 DEF',
          recommended: true,
          tactic: 'attacking',
          attackDelta: 3,
          defenseDelta: 1,
          commentary: `${userClubName} immediately raise the tempo to pin back ${opponentName}’s fresh unit (+3 ATT / +1 DEF)!`,
        },
        {
          id: 'stay_compact',
          label: 'Absorb & Reset',
          effectTag: '+1 ATT · +3 DEF',
          tactic: 'defensive',
          attackDelta: 1,
          defenseDelta: 3,
          commentary: `${userClubName} stay disciplined and soak up ${opponentName}’s energy burst (+1 ATT / +3 DEF)!`,
        },
        {
          id: 'balanced_control',
          label: 'Control Rhythm',
          effectTag: '+2 ATT · +2 DEF',
          tactic: 'balanced',
          attackDelta: 2,
          defenseDelta: 2,
          commentary: `${userClubName} keep calm possession and dictate the pace (+2 ATT / +2 DEF)!`,
        },
      ],
    };
  }

  // Second prompt in Long mode -> Tactical Crunch-Time Dilemma!
  return {
    id: `td_crunch_${promptIndex}_${clock}`,
    kind: 'tactical_dilemma',
    badge: `CRUNCH-TIME CALL · ${clock}`,
    title: scoreDiff === 0 ? 'Go For The Winner?' : 'Final Stretch Instructions',
    description:
      scoreDiff === 0
        ? `Match on a knife-edge — set ${userClubName}’s late-game instruction!`
        : scoreDiff > 0
          ? `Closing stretch ahead — push for a killer cushion or lock it down?`
          : `Clock winding down — commit numbers forward for a late comeback?`,
    clock,
    options: [
      {
        id: 'push_late',
        label: 'All-In Surge',
        effectTag: '+4 ATT',
        recommended: scoreDiff <= 0,
        tactic: 'attacking',
        attackDelta: 4,
        defenseDelta: 0,
        commentary: `CRUNCH-TIME CALL! ${userClubName} throw everything forward for a dramatic late strike (+4 ATT)!`,
      },
      {
        id: 'balanced_clutch',
        label: 'Smart Composure',
        effectTag: '+2 ATT · +2 DEF',
        recommended: scoreDiff === 0,
        tactic: 'balanced',
        attackDelta: 2,
        defenseDelta: 2,
        commentary: `COOL HEADS! ${userClubName} play smart, clinical late-game ball (+2 ATT / +2 DEF)!`,
      },
      {
        id: 'close_out',
        label: 'Close It Out',
        effectTag: '+4 DEF',
        recommended: scoreDiff > 0,
        tactic: 'defensive',
        attackDelta: 0,
        defenseDelta: 4,
        commentary: `GAME MANAGEMENT! ${userClubName} tighten every gap to see out the closing stretch (+4 DEF)!`,
      },
    ],
  };
}
