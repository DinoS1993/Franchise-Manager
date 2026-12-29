import { getSportConfig } from '../data/sports';
import type {
  Athlete,
  AthleteTraitId,
  DoctrinePerkId,
  DoctrinePillarId,
  FranchiseState,
  PresidentDoctrineState,
  RivalryLedgerEntry,
  SeasonHonorArchiveEntry,
  SeasonSummary,
  SportDivisionState,
  SportId,
  SupporterPulseTier,
  UnitSyncSlot,
} from '../types/game';
import { clamp, createId, createRng, type Rng } from './rng';

// =============================================================================
// 1. SPORT-SPECIFIC "UNIT SYNC" (Original Tactical Group Familiarity)
// =============================================================================

export interface SportUnitDef {
  id: string;
  label: string;
  shortLabel: string;
  positions: string[];
}

export const SPORT_UNIT_DEFS: Record<SportId, SportUnitDef[]> = {
  football: [
    { id: 'backline', label: 'Backline', shortLabel: 'Backline', positions: ['GK', 'DEF'] },
    { id: 'engine_room', label: 'Engine Room', shortLabel: 'Engine', positions: ['MID'] },
    { id: 'front_line', label: 'Front Line', shortLabel: 'Front', positions: ['FWD'] },
  ],
  womens_football: [
    { id: 'backline', label: 'Backline', shortLabel: 'Backline', positions: ['GK', 'DEF'] },
    { id: 'engine_room', label: 'Engine Room', shortLabel: 'Engine', positions: ['MID'] },
    { id: 'front_line', label: 'Front Line', shortLabel: 'Front', positions: ['FWD'] },
  ],
  basketball: [
    { id: 'backcourt', label: 'Backcourt', shortLabel: 'Backcourt', positions: ['PG', 'SG', 'SF'] },
    { id: 'frontcourt', label: 'Frontcourt', shortLabel: 'Frontcourt', positions: ['PF', 'C'] },
  ],
  volleyball: [
    { id: 'net_wall', label: 'Net Wall', shortLabel: 'Net Wall', positions: ['MB', 'OH', 'OP'] },
    { id: 'backcourt_receive', label: 'Backcourt Receive', shortLabel: 'Receive', positions: ['S', 'L'] },
  ],
  handball: [
    { id: 'defense_unit', label: 'Defense Unit', shortLabel: 'Defense', positions: ['GK', 'PV', 'CB'] },
    { id: 'attack_unit', label: 'Attack Unit', shortLabel: 'Attack', positions: ['LW', 'RW', 'LB', 'RB'] },
  ],
  water_polo: [
    { id: 'defense_unit', label: 'Defense Unit', shortLabel: 'Defense', positions: ['GK', 'CD', 'DR'] },
    { id: 'attack_unit', label: 'Attack Unit', shortLabel: 'Attack', positions: ['CF', 'WG'] },
  ],
  ice_hockey: [
    { id: 'defense_unit', label: 'Defense Unit', shortLabel: 'Defense', positions: ['G', 'D'] },
    { id: 'attack_unit', label: 'Attack Unit', shortLabel: 'Attack', positions: ['C', 'LW', 'RW'] },
  ],
  tennis: [
    { id: 'singles_rhythm', label: 'Singles Rhythm', shortLabel: 'Singles', positions: ['S1', 'S2'] },
    { id: 'doubles_pairing', label: 'Doubles Pairing', shortLabel: 'Doubles', positions: ['DB', 'S2'] },
  ],
};

export interface ComputedUnitSyncItem {
  id: string;
  label: string;
  shortLabel: string;
  score: number;
  matchesTogether: number;
  memberIds: string[];
  tier: 'elite' | 'synced' | 'building';
}

export interface ComputedDivisionUnitSync {
  units: ComputedUnitSyncItem[];
  averageScore: number;
  /** Small, realistic coordination bonus (0 to +0.032) fed into match control/attack/defense */
  matchBonus: number;
}

function getUnitMemberIds(division: SportDivisionState, unit: SportUnitDef): string[] {
  const starters = division.roster.filter((a) => division.starterIds.includes(a.id));
  const matched = starters.filter((a) => unit.positions.includes(a.position));
  const pool = matched.length > 0 ? matched : starters.slice(0, 2);
  return pool.map((a) => a.id).sort();
}

function countSharedMembers(prevSignature: string, nextIds: string[]): number {
  if (!prevSignature) return 0;
  const prevSet = new Set(prevSignature.split(',').filter(Boolean));
  let shared = 0;
  for (const id of nextIds) {
    if (prevSet.has(id)) shared += 1;
  }
  return shared;
}

export function createInitialUnitSync(division: SportDivisionState): Record<string, UnitSyncSlot> {
  const defs = SPORT_UNIT_DEFS[division.sportId] ?? SPORT_UNIT_DEFS.football;
  const baseScore = clamp(Math.round((division.cohesion ?? 64) * 0.85), 48, 72);
  const result: Record<string, UnitSyncSlot> = {};
  for (const unit of defs) {
    const memberIds = getUnitMemberIds(division, unit);
    result[unit.id] = {
      score: baseScore,
      matchesTogether: Math.max(1, (division.currentRound ?? 1) - 1),
      memberSignature: memberIds.join(','),
    };
  }
  return result;
}

export function computeDivisionUnitSync(division: SportDivisionState): ComputedDivisionUnitSync {
  const defs = SPORT_UNIT_DEFS[division.sportId] ?? SPORT_UNIT_DEFS.football;
  const stored = division.unitSync ?? createInitialUnitSync(division);

  const units: ComputedUnitSyncItem[] = defs.map((unit) => {
    const memberIds = getUnitMemberIds(division, unit);
    const sig = memberIds.join(',');
    const slot = stored[unit.id];
    let score = slot?.score ?? 56;
    const matchesTogether = slot?.matchesTogether ?? 0;

    // Preview realistic live familiarity dip if manager swapped starters inside this unit before next kickoff
    if (slot && slot.memberSignature && slot.memberSignature !== sig && memberIds.length > 0) {
      const shared = countSharedMembers(slot.memberSignature, memberIds);
      const changed = Math.max(0, memberIds.length - shared);
      score = clamp(score - changed * 5, 35, 100);
    }

    const tier: ComputedUnitSyncItem['tier'] =
      score >= 80 ? 'elite' : score >= 62 ? 'synced' : 'building';

    return {
      id: unit.id,
      label: unit.label,
      shortLabel: unit.shortLabel,
      score,
      matchesTogether,
      memberIds,
      tier,
    };
  });

  const averageScore =
    units.length > 0
      ? Math.round(units.reduce((s, u) => s + u.score, 0) / units.length)
      : 56;

  // Modest, balanced coordination bonus: 50% -> 0%, 100% -> +3.2%
  const matchBonus = clamp(((averageScore - 50) / 50) * 0.032, -0.008, 0.032);

  return { units, averageScore, matchBonus };
}

export function advanceDivisionUnitSync(
  division: SportDivisionState,
  growthMultiplier = 1.0
): Record<string, UnitSyncSlot> {
  const defs = SPORT_UNIT_DEFS[division.sportId] ?? SPORT_UNIT_DEFS.football;
  const current = division.unitSync ?? createInitialUnitSync(division);
  const next: Record<string, UnitSyncSlot> = {};

  for (const unit of defs) {
    const memberIds = getUnitMemberIds(division, unit);
    const sig = memberIds.join(',');
    const prev = current[unit.id];
    const hasAnchor = division.roster.some(
      (a) => memberIds.includes(a.id) && a.traits?.includes('locker_room_anchor')
    );

    if (!prev) {
      next[unit.id] = {
        score: 58,
        matchesTogether: 1,
        memberSignature: sig,
      };
      continue;
    }

    const shared = countSharedMembers(prev.memberSignature, memberIds);
    const total = Math.max(1, memberIds.length);
    const retentionRatio = shared / total;

    let delta = 0;
    let matchesTogether = prev.matchesTogether;
    if (retentionRatio >= 0.99) {
      delta = Math.round((5 + (hasAnchor ? 2 : 0)) * growthMultiplier);
      matchesTogether += 1;
    } else if (retentionRatio >= 0.5) {
      delta = Math.round((2 + (hasAnchor ? 1 : 0)) * growthMultiplier);
      matchesTogether += 1;
    } else {
      delta = -4;
      matchesTogether = 1;
    }

    next[unit.id] = {
      score: clamp(prev.score + delta, 35, 100),
      matchesTogether,
      memberSignature: sig,
    };
  }

  return next;
}

// =============================================================================
// 2. ORIGINAL ATHLETE TRAITS (0–2 Balanced Sport-Relevant Traits)
// =============================================================================

export interface AthleteTraitMeta {
  id: AthleteTraitId;
  label: string;
  shortTag: string;
  description: string;
  badgeClass: string;
  sports: SportId[] | 'all';
  preferredPositions?: string[];
}

export const ATHLETE_TRAIT_META: Record<AthleteTraitId, AthleteTraitMeta> = {
  clutch_composure: {
    id: 'clutch_composure',
    label: 'Clutch Composure',
    shortTag: 'Clutch',
    description: 'Stays ice-cold in decisive moments (+1.6 Attack & +0.8 Control in tight phases).',
    badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    sports: 'all',
  },
  tireless_motor: {
    id: 'tireless_motor',
    label: 'Tireless Motor',
    shortTag: 'Motor',
    description: 'High-engine athlete who sustains pressing intensity and resists late fatigue.',
    badgeClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    sports: 'all',
  },
  set_piece_architect: {
    id: 'set_piece_architect',
    label: 'Set-Piece Architect',
    shortTag: 'Dead-Ball',
    description: 'Creates high-value chances from corners, free throws, power plays, and set routines.',
    badgeClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
    sports: ['football', 'womens_football', 'handball', 'water_polo', 'ice_hockey', 'basketball'],
  },
  rim_protector: {
    id: 'rim_protector',
    label: 'Rim Protector',
    shortTag: 'Rim Guard',
    description: 'Controls the paint and deters high-percentage interior shots (+2.0 Defense).',
    badgeClass: 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200',
    sports: ['basketball', 'handball', 'water_polo'],
    preferredPositions: ['C', 'PF', 'PV', 'CD', 'GK'],
  },
  net_enforcer: {
    id: 'net_enforcer',
    label: 'Net Enforcer',
    shortTag: 'Net Wall',
    description: 'Commands the net with timing blocks, put-aways, and reflex volleys (+1.8 Def / +0.8 Att).',
    badgeClass: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
    sports: ['volleyball', 'tennis'],
    preferredPositions: ['MB', 'OH', 'OP', 'DB', 'S1'],
  },
  crowd_catalyst: {
    id: 'crowd_catalyst',
    label: 'Crowd Catalyst',
    shortTag: 'Home Spark',
    description: 'Feeds off home energy — elevates output further during Electric/Fever Pitch Pulse.',
    badgeClass: 'border-orange-400/50 bg-orange-500/15 text-orange-200',
    sports: 'all',
  },
  big_match_temperament: {
    id: 'big_match_temperament',
    label: 'Big-Match Temperament',
    shortTag: 'Big-Match',
    description: 'Thrives under pressure in Rivalry Derbies, Cup knockouts, and Cross-Sport Grudges.',
    badgeClass: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
    sports: 'all',
  },
  press_breaker: {
    id: 'press_breaker',
    label: 'Press Breaker',
    shortTag: 'Press-Proof',
    description: 'Beats high-press traps cleanly and keeps ball security crisp (+1.8 Control).',
    badgeClass: 'border-teal-400/50 bg-teal-500/15 text-teal-200',
    sports: ['football', 'womens_football', 'basketball', 'handball', 'ice_hockey', 'water_polo'],
  },
  transition_spark: {
    id: 'transition_spark',
    label: 'Transition Spark',
    shortTag: 'Fast Break',
    description: 'Accelerates counter-attacks and fast-break scoring runs (+1.7 Attack).',
    badgeClass: 'border-yellow-400/50 bg-yellow-500/15 text-yellow-200',
    sports: ['football', 'womens_football', 'basketball', 'handball', 'ice_hockey', 'water_polo'],
  },
  baseline_grinder: {
    id: 'baseline_grinder',
    label: 'Baseline Grinder',
    shortTag: 'Relentless',
    description: 'Outlasts opponents in extended rallies and defensive digs (+1.4 Control / +1.2 Def).',
    badgeClass: 'border-lime-400/50 bg-lime-500/15 text-lime-200',
    sports: ['tennis', 'volleyball'],
  },
  crease_guardian: {
    id: 'crease_guardian',
    label: 'Crease Guardian',
    shortTag: 'Stopper',
    description: 'Last-line shot-stopping authority under heavy barrage (+2.2 Defense).',
    badgeClass: 'border-blue-400/50 bg-blue-500/15 text-blue-200',
    sports: ['football', 'womens_football', 'handball', 'water_polo', 'ice_hockey'],
    preferredPositions: ['GK', 'G', 'DEF', 'D', 'CD'],
  },
  locker_room_anchor: {
    id: 'locker_room_anchor',
    label: 'Locker Room Anchor',
    shortTag: 'Anchor',
    description: 'Stabilizes teammates and accelerates tactical Unit Sync familiarity (+1.0 Control).',
    badgeClass: 'border-violet-400/50 bg-violet-500/15 text-violet-200',
    sports: 'all',
  },
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function assignTraitsForAthlete(
  athlete: Pick<Athlete, 'id' | 'sportId' | 'position' | 'overall' | 'potential' | 'age'>,
  rng?: Rng
): AthleteTraitId[] {
  const localRng = rng ?? createRng(hashSeed(`${athlete.id}_${athlete.sportId}_${athlete.position}`));
  const candidates = (Object.values(ATHLETE_TRAIT_META) as AthleteTraitMeta[]).filter(
    (m) => m.sports === 'all' || m.sports.includes(athlete.sportId)
  );
  const posMatches = candidates.filter(
    (m) => !m.preferredPositions || m.preferredPositions.includes(athlete.position)
  );
  const pool = posMatches.length >= 3 ? posMatches : candidates;

  // Balanced 0-2 trait distribution: top starters/veterans/high-POT prospects lean 1-2 traits
  let targetCount = 0;
  if (athlete.overall >= 72 || athlete.potential >= 82 || athlete.age >= 28) {
    targetCount = localRng.chance(0.58) ? 2 : 1;
  } else if (athlete.overall >= 58 || athlete.potential >= 74) {
    targetCount = localRng.chance(0.28) ? 2 : localRng.chance(0.75) ? 1 : 0;
  } else {
    targetCount = localRng.chance(0.45) ? 1 : 0;
  }

  const picked: AthleteTraitId[] = [];
  const remaining = [...pool];
  while (picked.length < targetCount && remaining.length > 0) {
    // Slightly prioritize position-specialized traits on the first pick
    const specialistSubset =
      picked.length === 0
        ? remaining.filter((m) => m.preferredPositions?.includes(athlete.position))
        : [];
    const choicePool =
      specialistSubset.length > 0 && localRng.chance(0.55) ? specialistSubset : remaining;
    const chosen = localRng.pick(choicePool);
    picked.push(chosen.id);
    const idx = remaining.findIndex((m) => m.id === chosen.id);
    if (idx >= 0) remaining.splice(idx, 1);
  }
  return picked;
}

export interface SquadTraitMatchImpact {
  att: number;
  def: number;
  ctrl: number;
  traitHits: number;
  highlightLabel: string | null;
}

export function computeSquadTraitMatchImpact(
  starters: Athlete[],
  context: {
    userIsHome: boolean;
    isDerby: boolean;
    isCup: boolean;
    isGrudge: boolean;
    pulseTier: SupporterPulseTier;
  }
): SquadTraitMatchImpact {
  let att = 0;
  let def = 0;
  let ctrl = 0;
  let traitHits = 0;
  const labels = new Set<string>();

  const highPulse = context.pulseTier === 'electric' || context.pulseTier === 'fever_pitch';
  const bigMatch = context.isDerby || context.isCup || context.isGrudge;

  for (const a of starters) {
    const traits = a.traits ?? [];
    for (const tr of traits) {
      traitHits += 1;
      switch (tr) {
        case 'clutch_composure':
          att += 1.2;
          ctrl += 0.6;
          break;
        case 'tireless_motor':
          def += 0.9;
          ctrl += 0.7;
          break;
        case 'set_piece_architect':
          att += 1.3;
          ctrl += 0.4;
          break;
        case 'rim_protector':
          def += 1.7;
          break;
        case 'net_enforcer':
          def += 1.3;
          att += 0.7;
          break;
        case 'crowd_catalyst':
          if (context.userIsHome) {
            att += highPulse ? 1.8 : 1.0;
            ctrl += highPulse ? 0.9 : 0.4;
            labels.add('Crowd Catalyst');
          }
          break;
        case 'big_match_temperament':
          if (bigMatch) {
            att += 1.5;
            def += 1.1;
            labels.add('Big-Match Temperament');
          } else {
            ctrl += 0.5;
          }
          break;
        case 'press_breaker':
          ctrl += 1.5;
          break;
        case 'transition_spark':
          att += 1.4;
          break;
        case 'baseline_grinder':
          ctrl += 1.1;
          def += 0.9;
          break;
        case 'crease_guardian':
          def += 1.8;
          break;
        case 'locker_room_anchor':
          ctrl += 0.9;
          def += 0.5;
          break;
      }
    }
  }

  // Keep trait bonuses balanced so OVR + tactics + traits work in harmony
  const cappedAtt = Math.min(5.5, att);
  const cappedDef = Math.min(5.5, def);
  const cappedCtrl = Math.min(5.0, ctrl);
  const topHighlight = Array.from(labels)[0] ?? null;

  return {
    att: cappedAtt,
    def: cappedDef,
    ctrl: cappedCtrl,
    traitHits,
    highlightLabel: topHighlight,
  };
}

// =============================================================================
// 3. MULTI-SPORT "RIVALRY LEDGER" & CROSS-SPORT GRUDGE
// =============================================================================

export const MAX_RIVALRY_LEDGER_ENTRIES = 16;

export function normalizeClubKey(clubName: string): string {
  return clubName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function recordRivalryMatch(
  state: FranchiseState,
  opts: {
    opponentName: string;
    opponentShortCode: string;
    opponentColor: string;
    sportId: SportId;
    userScore: number;
    oppScore: number;
    now: number;
  }
): Record<string, RivalryLedgerEntry> {
  const key = normalizeClubKey(opts.opponentName);
  const ledger = { ...(state.rivalryLedger ?? {}) };
  if (!key) return ledger;

  const outcome: 'W' | 'D' | 'L' =
    opts.userScore > opts.oppScore ? 'W' : opts.userScore < opts.oppScore ? 'L' : 'D';
  const prev = ledger[key];

  let nextStreak = 0;
  if (outcome === 'W') {
    nextStreak = (prev?.currentStreak ?? 0) > 0 ? (prev?.currentStreak ?? 0) + 1 : 1;
  } else if (outcome === 'L') {
    nextStreak = (prev?.currentStreak ?? 0) < 0 ? (prev?.currentStreak ?? 0) - 1 : -1;
  } else {
    nextStreak = 0;
  }

  const snapshot = {
    sportId: opts.sportId,
    userScore: opts.userScore,
    oppScore: opts.oppScore,
    outcome,
    playedAt: opts.now,
  };

  ledger[key] = {
    key,
    clubName: opts.opponentName,
    shortCode: opts.opponentShortCode,
    primaryColor: opts.opponentColor,
    wins: (prev?.wins ?? 0) + (outcome === 'W' ? 1 : 0),
    draws: (prev?.draws ?? 0) + (outcome === 'D' ? 1 : 0),
    losses: (prev?.losses ?? 0) + (outcome === 'L' ? 1 : 0),
    currentStreak: nextStreak,
    lastThree: [snapshot, ...(prev?.lastThree ?? [])].slice(0, 3),
    lastPlayedAt: opts.now,
  };

  // Prune cleanly to keep Firestore doc compact
  const entries = Object.values(ledger);
  if (entries.length > MAX_RIVALRY_LEDGER_ENTRIES) {
    entries.sort((a, b) => {
      const mA = a.wins + a.draws + a.losses;
      const mB = b.wins + b.draws + b.losses;
      return mB - mA || b.lastPlayedAt - a.lastPlayedAt;
    });
    const pruned: Record<string, RivalryLedgerEntry> = {};
    for (const item of entries.slice(0, MAX_RIVALRY_LEDGER_ENTRIES)) {
      pruned[item.key] = item;
    }
    return pruned;
  }

  return ledger;
}

export interface CrossSportGrudgeInfo {
  active: boolean;
  entry: RivalryLedgerEntry | null;
  lostSportId?: SportId;
  lostSportName?: string;
  scoreLine?: string;
  summary?: string;
}

/**
 * Flags a "Cross-Sport Grudge" when your most recent defeat to this club happened in a DIFFERENT sport!
 */
export function detectCrossSportGrudge(
  state: FranchiseState,
  opponentName: string,
  currentSportId: SportId
): CrossSportGrudgeInfo {
  const key = normalizeClubKey(opponentName);
  const entry = state.rivalryLedger?.[key] ?? null;
  if (!entry || entry.lastThree.length === 0) {
    return { active: false, entry };
  }

  const mostRecent = entry.lastThree[0];
  if (mostRecent.outcome === 'L' && mostRecent.sportId !== currentSportId) {
    const lostSportName = getSportConfig(mostRecent.sportId).shortName;
    const scoreLine = `${mostRecent.userScore}–${mostRecent.oppScore}`;
    return {
      active: true,
      entry,
      lostSportId: mostRecent.sportId,
      lostSportName,
      scoreLine,
      summary: `Lost ${scoreLine} in ${lostSportName} — avenge the club!`,
    };
  }

  return { active: false, entry };
}

export function getSortedRivalries(state: FranchiseState): RivalryLedgerEntry[] {
  const list = Object.values(state.rivalryLedger ?? {});
  return list.sort((a, b) => {
    const totalA = a.wins + a.draws + a.losses;
    const totalB = b.wins + b.draws + b.losses;
    return totalB - totalA || b.lastPlayedAt - a.lastPlayedAt;
  });
}

// =============================================================================
// 4. PRESIDENT'S DOCTRINE (3-Pillar Executive Philosophy Tied to Dynasty Rank)
// =============================================================================

export interface DoctrinePillarSpec {
  id: DoctrinePillarId;
  title: string;
  subtitle: string;
  accentClass: string;
  perks: DoctrinePerkId[];
}

export interface DoctrinePerkSpec {
  id: DoctrinePerkId;
  pillar: DoctrinePillarId;
  title: string;
  shortEffect: string;
  description: string;
  tierOrder: 1 | 2 | 3;
}

export const DOCTRINE_PILLARS: DoctrinePillarSpec[] = [
  {
    id: 'sporting_identity',
    title: 'Sporting Identity',
    subtitle: 'Touchline command, Unit Sync & rivalry edge',
    accentClass: 'border-sky-400/45 bg-sky-500/12 text-sky-200',
    perks: ['touchline_authority', 'unit_cohesion_protocol', 'big_game_mentality'],
  },
  {
    id: 'campus_architecture',
    title: 'Campus Architecture',
    subtitle: 'Build speed, efficiency & homegrown intake',
    accentClass: 'border-emerald-400/45 bg-emerald-500/12 text-emerald-200',
    perks: ['rapid_blueprints', 'eco_efficient_works', 'master_complex'],
  },
  {
    id: 'club_commerce',
    title: 'Club Commerce',
    subtitle: 'Sponsors, matchday hospitality & transfer leverage',
    accentClass: 'border-amber-400/45 bg-amber-500/12 text-amber-200',
    perks: ['premium_partnerships', 'matchday_hospitality', 'global_merchandising'],
  },
];

export const DOCTRINE_PERKS: Record<DoctrinePerkId, DoctrinePerkSpec> = {
  touchline_authority: {
    id: 'touchline_authority',
    pillar: 'sporting_identity',
    title: 'Touchline Authority',
    shortEffect: '+20% Shout impact',
    description: 'Live touchline shouts deliver +1 extra ATT/DEF tactical lift across all sports.',
    tierOrder: 1,
  },
  unit_cohesion_protocol: {
    id: 'unit_cohesion_protocol',
    pillar: 'sporting_identity',
    title: 'Unit Cohesion Protocol',
    shortEffect: '+30% Unit Sync growth',
    description: 'Starters playing together build Unit Sync familiarity 30% faster after every fixture.',
    tierOrder: 2,
  },
  big_game_mentality: {
    id: 'big_game_mentality',
    pillar: 'sporting_identity',
    title: 'Big-Game Mentality',
    shortEffect: '+2% Derby/Cup edge',
    description: 'Clubs lift their level by +2% in Cup knockouts, Derbies, and Cross-Sport Grudges.',
    tierOrder: 3,
  },
  rapid_blueprints: {
    id: 'rapid_blueprints',
    pillar: 'campus_architecture',
    title: 'Rapid Blueprints',
    shortEffect: '-6% Build timers',
    description: 'Streamlined engineering shaves 6% off every Campus facility upgrade timer.',
    tierOrder: 1,
  },
  eco_efficient_works: {
    id: 'eco_efficient_works',
    pillar: 'campus_architecture',
    title: 'Eco-Efficient Works',
    shortEffect: '-6% Campus costs',
    description: 'Bulk contractor sourcing trims 6% off Campus facility upgrade cash costs.',
    tierOrder: 2,
  },
  master_complex: {
    id: 'master_complex',
    pillar: 'campus_architecture',
    title: 'Master Complex',
    shortEffect: '+1 Academy Intake',
    description: 'Annual End-of-Season Academy Intake unveils 4 homegrown prospects instead of 3.',
    tierOrder: 3,
  },
  premium_partnerships: {
    id: 'premium_partnerships',
    pillar: 'club_commerce',
    title: 'Premium Partnerships',
    shortEffect: '+8% Sponsor value',
    description: 'Commercial credibility boosts all Sponsor payout claims by +8%.',
    tierOrder: 1,
  },
  matchday_hospitality: {
    id: 'matchday_hospitality',
    pillar: 'club_commerce',
    title: 'Matchday Hospitality',
    shortEffect: '+8% Ticket revenue',
    description: 'Premium fan suites lift base matchday ticket revenue across every venue by +8%.',
    tierOrder: 2,
  },
  global_merchandising: {
    id: 'global_merchandising',
    pillar: 'club_commerce',
    title: 'Global Merchandising',
    shortEffect: '+10% Sale proceeds',
    description: 'Global club reputation raises outbound player transfer sale proceeds by +10%.',
    tierOrder: 3,
  },
};

export interface DoctrineEffects {
  shoutBonusPoint: number;
  unitSyncGrowthMul: number;
  bigMatchEdge: number;
  campusTimerMul: number;
  campusCostMul: number;
  extraAcademyProspects: number;
  sponsorBaseMul: number;
  hospitalityTicketMul: number;
  transferSaleMul: number;
}

export function getDoctrineEffects(doctrine?: PresidentDoctrineState): DoctrineEffects {
  const set = new Set<DoctrinePerkId>(doctrine?.unlockedPerks ?? []);
  return {
    shoutBonusPoint: set.has('touchline_authority') ? 1 : 0,
    unitSyncGrowthMul: set.has('unit_cohesion_protocol') ? 1.3 : 1.0,
    bigMatchEdge: set.has('big_game_mentality') ? 0.02 : 0,
    campusTimerMul: set.has('rapid_blueprints') ? 0.94 : 1.0,
    campusCostMul: set.has('eco_efficient_works') ? 0.94 : 1.0,
    extraAcademyProspects: set.has('master_complex') ? 1 : 0,
    sponsorBaseMul: set.has('premium_partnerships') ? 1.08 : 1.0,
    hospitalityTicketMul: set.has('matchday_hospitality') ? 1.08 : 1.0,
    transferSaleMul: set.has('global_merchandising') ? 1.1 : 1.0,
  };
}

export function getDoctrineProgress(
  state: FranchiseState,
  dynastyTier: number
): {
  totalPoints: number;
  spentPoints: number;
  availablePoints: number;
  unlockedPerks: DoctrinePerkId[];
  effects: DoctrineEffects;
} {
  const unlockedPerks = state.doctrine?.unlockedPerks ?? [];
  // Reaching each new Dynasty tier (Tier 2..10) awards 1 free Doctrine Point (9 total = all 9 perks)
  const totalPoints = Math.max(0, dynastyTier - 1);
  const spentPoints = unlockedPerks.length;
  const availablePoints = Math.max(0, totalPoints - spentPoints);
  return {
    totalPoints,
    spentPoints,
    availablePoints,
    unlockedPerks,
    effects: getDoctrineEffects(state.doctrine),
  };
}

export function unlockDoctrinePerk(
  state: FranchiseState,
  perkId: DoctrinePerkId,
  dynastyTier: number,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const progress = getDoctrineProgress(state, dynastyTier);
  if (progress.unlockedPerks.includes(perkId)) {
    return { ok: false, reason: 'Doctrine perk already unlocked.', state };
  }
  if (progress.availablePoints <= 0) {
    return {
      ok: false,
      reason: `Reach Dynasty Tier ${dynastyTier + 1} to earn your next Doctrine Point.`,
      state,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      doctrine: {
        unlockedPerks: [...progress.unlockedPerks, perkId],
      },
      updatedAt: now,
    },
  };
}

// =============================================================================
// 5. END-OF-SEASON HONORS ARCHIVE BUILDER
// =============================================================================

export function buildSeasonHonorArchiveEntry(
  summary: SeasonSummary,
  divisionTier: number,
  now: number
): SeasonHonorArchiveEntry {
  const mvpName = summary.awards?.mvp?.name ?? summary.topScorerOrMvp;
  const mvpStatLine = summary.awards?.mvp?.statLine ?? `Season ${summary.season} MVP`;
  const topPerformerName =
    summary.awards?.topScorer?.name ?? summary.awards?.defensiveWall?.name ?? mvpName;
  const topPerformerStatLine =
    summary.awards?.topScorer?.statLine ?? summary.awards?.defensiveWall?.statLine ?? 'Top Output';

  return {
    id: createId('honor', createRng(now + summary.season * 31)),
    season: summary.season,
    sportId: summary.sportId,
    divisionTier,
    userRank: summary.userRank,
    mvpName,
    mvpStatLine,
    topPerformerName,
    topPerformerStatLine,
    youngStarName: summary.awards?.youngStar?.name,
    recordedAt: now,
  };
}
