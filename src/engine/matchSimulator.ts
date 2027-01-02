import { getSportConfig } from '../data/sports';
import type {
  Athlete,
  CampusDirectiveId,
  DivisionTactics,
  FocusZone,
  FranchiseState,
  LeagueTeam,
  MatchBoxStats,
  MatchEvent,
  MatchOddsEdge,
  MatchPeriodScore,
  MatchPlayerRating,
  MatchPrediction,
  MatchResult,
  PassingStyle,
  PressingStyle,
  SportConfig,
  SportId,
  TacticStyle,
} from '../types/game';
import { calculateMatchFinancials } from './economy';
import {
  getActiveDirectiveEffects,
  getSocietySurgeModifiers,
  resolveSupporterPulse,
} from './clubCulture';
import {
  computeDivisionUnitSync,
  computeSquadTraitMatchImpact,
  detectCrossSportGrudge,
  getDoctrineEffects,
} from './clubDepthPhase2';
import { resolveDivisionLeadership, resolveDivisionRival } from './league';
import { getEffectiveAthleteStats } from './playerDepth';
import { clamp, createId, createRng, type Rng } from './rng';
import {
  deriveOpponentTacticsForTeam,
  evaluateTacticalMatchup,
  getDefaultDetailedTactics,
  getFormationPreset,
} from './tactics';

export interface TeamStrength {
  attack: number;
  defense: number;
  control: number;
  overall: number;
  paceModifier: number;
}

const TACTIC_MODIFIERS: Record<
  TacticStyle,
  { attack: number; defense: number; pace: number }
> = {
  attacking: { attack: 1.08, defense: 0.93, pace: 1.1 },
  balanced: { attack: 1.0, defense: 1.0, pace: 1.0 },
  defensive: { attack: 0.93, defense: 1.08, pace: 0.9 },
};

const PASSING_MODS: Record<PassingStyle, { att: number; def: number; ctrl: number; pace: number }> = {
  short: { att: -0.4, def: 0.3, ctrl: 1.4, pace: -0.04 },
  mixed: { att: 0, def: 0, ctrl: 0, pace: 0 },
  direct: { att: 1.4, def: -0.6, ctrl: -0.5, pace: 0.06 },
};

const PRESSING_MODS: Record<PressingStyle, { att: number; def: number; ctrl: number; pace: number }> = {
  high: { att: 1.1, def: 0.5, ctrl: -0.2, pace: 0.06 },
  medium: { att: 0, def: 0, ctrl: 0, pace: 0 },
  low: { att: -0.8, def: 1.6, ctrl: -0.2, pace: -0.06 },
};

const FOCUS_MODS: Record<FocusZone, { att: number; def: number; ctrl: number; pace: number }> = {
  wings: { att: 0.9, def: -0.4, ctrl: -0.2, pace: 0.03 },
  center: { att: -0.2, def: -0.2, ctrl: 1.1, pace: 0 },
  balanced: { att: 0, def: 0, ctrl: 0, pace: 0 },
};

export function getTacticCounterBonus(mine: TacticStyle, opp: TacticStyle): number {
  if (mine === 'attacking' && opp === 'balanced') return 1.04;
  if (mine === 'balanced' && opp === 'defensive') return 1.04;
  if (mine === 'defensive' && opp === 'attacking') return 1.04;
  return 1.0;
}

/**
 * Smooth, strictly monotonic diminishing-returns curve for stacked club multipliers.
 * Keeps every individual buff/upgrade meaningfully positive while preventing runaway +35 OVR stacking.
 */
function compressClubMultiplier(rawMul: number): number {
  if (rawMul >= 1.0) {
    const excess = rawMul - 1.0;
    return 1.0 + 0.19 * Math.tanh(excess / 0.175);
  }
  const deficit = 1.0 - rawMul;
  return 1.0 - 0.15 * Math.tanh(deficit / 0.16);
}

/**
 * Smoothly scales live match coaching boosts (Team Talks, Shouts, Super-Subs) so active
 * in-match management genuinely swings contests and can earn statement wins without guaranteed 5-0s.
 */
function scaleLiveBoost(delta: number): number {
  if (delta === 0) return 0;
  if (delta < 0) return -4.5 * Math.tanh(Math.abs(delta) / 9);
  return 7.6 * Math.tanh(delta / 10.5);
}

/**
 * Computes zero-sum tactical shape deltas (formation + passing + pressing + focus + transition)
 * applied symmetrically to both user and AI teams so tactics shape playstyle rather than inflating OVR.
 */
function computeTacticalShapeDeltas(
  sportId: SportId,
  dt: DivisionTactics
): { att: number; def: number; ctrl: number; paceDelta: number } {
  const formation = getFormationPreset(sportId, dt.formation);
  const fMean = (formation.attackMod + formation.defenseMod + formation.controlMod) / 3;
  const fAtt = (formation.attackMod - fMean) * 0.45;
  const fDef = (formation.defenseMod - fMean) * 0.45;
  const fCtrl = (formation.controlMod - fMean) * 0.45;

  const passMod = PASSING_MODS[dt.passing ?? 'mixed'];
  const pressMod = PRESSING_MODS[dt.pressing ?? 'medium'];
  const focusMod = FOCUS_MODS[dt.focusZone ?? 'balanced'];
  const transAtt = dt.transition === 'counter' ? 0.8 : dt.transition === 'possession' ? -0.2 : 0;
  const transDef = dt.transition === 'counter' ? 0.4 : dt.transition === 'possession' ? -0.1 : 0;
  const transCtrl = dt.transition === 'possession' ? 1.0 : dt.transition === 'counter' ? -0.6 : 0;
  const tempoPace = dt.tempo === 'fast' ? 0.05 : dt.tempo === 'slow' ? -0.05 : 0;

  return {
    att: fAtt + passMod.att + pressMod.att + focusMod.att + transAtt,
    def: fDef + passMod.def + pressMod.def + focusMod.def + transDef,
    ctrl: fCtrl + passMod.ctrl + pressMod.ctrl + focusMod.ctrl + transCtrl,
    paceDelta: passMod.pace + pressMod.pace + focusMod.pace + tempoPace,
  };
}

const TRAIT_IMPACT_SCALE = 0.28;
const ABILITY_BONUS_SCALE = 0.45;
const MATCHUP_EDGE_SCALE = 0.72;
const DEFAULT_NEUTRAL_MATCHUP_PCT = 4.2; // Baseline manual (2.8%) + typical starter squad fit (~1.4%)

/**
 * Scales club-wide global infrastructure (Staff, Analytics Hub, Hall of Fame) by division maturity
 * so a veteran club opening a brand-new Tier 1 60 OVR division stays ~50/50 (at most 51/49) vs Tier 1 peers.
 */
function getGlobalClubSpilloverScale(divisionTier: number): number {
  const tier = Math.max(1, Math.floor(divisionTier));
  if (tier === 1) return 0.02;
  if (tier === 2) return 0.4;
  if (tier === 3) return 0.75;
  return 1.0;
}

/**
 * Expected average scaled trait bonus for a sport's starter count and rating, used as neutral
 * baseline for pure AI clubs (real human snapshots pass their actual `team.traitBonus`).
 */
function getDefaultSportTraitBaseline(sportId: SportId, rating: number): number {
  const starterCount = getSportConfig(sportId).starterCount;
  return clamp(0.32 + starterCount * 0.095 + (rating - 58) * 0.015, 0.65, 1.65);
}

/**
 * Symmetrical tactical counter evaluator for AI & Human online rivals: uses the exact same
 * mentality + pressing/passing/transition + focus zone magnitudes as evaluateTacticalMatchup.
 */
function computeAiTacticalCounterMultiplier(
  aiTactics: DivisionTactics,
  userTactics: DivisionTactics
): number {
  let edgePct = 0;
  const aiTrans = aiTactics.transition ?? 'balanced';
  const userTrans = userTactics.transition ?? 'balanced';

  if (
    (aiTactics.mentality === 'defensive' && userTactics.mentality === 'attacking') ||
    (aiTactics.mentality === 'balanced' && userTactics.mentality === 'defensive') ||
    (aiTactics.mentality === 'attacking' && userTactics.mentality === 'balanced')
  ) {
    edgePct += 4.5;
  }

  if (userTactics.pressing === 'high' && (aiTactics.passing === 'direct' || aiTrans === 'counter')) {
    edgePct += 4.2;
  } else if (aiTactics.pressing === 'high' && userTactics.passing === 'short' && userTrans !== 'counter') {
    edgePct += 3.2;
  } else if (userTactics.pressing === 'low' && aiTactics.passing === 'short' && aiTactics.focusZone === 'wings') {
    edgePct += 3.5;
  }

  if (aiTactics.focusZone === 'center' && userTactics.focusZone === 'wings') {
    edgePct += 2.0;
  } else if (aiTactics.focusZone === 'wings' && userTactics.focusZone === 'center') {
    edgePct += 2.0;
  }

  return 1 + (Math.min(11.0, edgePct) * MATCHUP_EDGE_SCALE) / 100;
}

function computeAbilityBonuses(starters: Athlete[]): {
  att: number;
  def: number;
  ctrl: number;
  count: number;
} {
  let att = 0;
  let def = 0;
  let ctrl = 0;
  let count = 0;
  for (const a of starters) {
    if (!a.specialAbility) continue;
    count += 1;
    switch (a.specialAbility) {
      case 'clinical_finisher':
        att += 2.2;
        break;
      case 'playmaker':
        ctrl += 2.2;
        att += 0.8;
        break;
      case 'defensive_wall':
        def += 2.2;
        break;
      case 'clutch_shooter':
        att += 1.8;
        ctrl += 0.5;
        break;
      case 'set_piece_master':
        att += 1.8;
        break;
      case 'shot_stopper':
        def += 2.6;
        break;
      case 'iron_lungs':
        ctrl += 1.0;
        def += 0.5;
        break;
    }
  }
  return {
    att: Math.min(7, att),
    def: Math.min(7, def),
    ctrl: Math.min(6, ctrl),
    count,
  };
}

function computeUserStrength(
  sportId: SportId,
  roster: Athlete[],
  starterIds: string[],
  tactic: TacticStyle,
  isHome: boolean,
  detailedTactics?: DivisionTactics
): TeamStrength & { avgMorale: number } {
  const starters = roster.filter((a) => starterIds.includes(a.id));
  const pool = starters.length > 0 ? starters : roster;

  // Anchor mean (ATT/DEF/CTRL) to exact average starter OVR + moderated Form so equal-OVR clubs
  // across all 7 sports have zero position-weight drift while preserving tactical Attack/Defense shape.
  const effectivePool = pool.map((a) => getEffectiveAthleteStats(a));
  const avgBase = (fn: (e: ReturnType<typeof getEffectiveAthleteStats>) => number) =>
    effectivePool.length > 0
      ? effectivePool.reduce((s, e) => s + fn(e), 0) / effectivePool.length
      : 58;
  const exactAvgOvr =
    pool.length > 0 ? pool.reduce((s, a) => s + a.overall, 0) / pool.length : 58;
  const avgFormMod =
    effectivePool.length > 0
      ? effectivePool.reduce((s, e) => s + e.form.modifier, 0) / effectivePool.length
      : 0;
  const avgMorale =
    pool.length > 0 ? pool.reduce((s, a) => s + a.morale, 0) / pool.length : 80;

  const homeFactor = isHome ? 1.032 : 1.0;
  const mod = TACTIC_MODIFIERS[tactic];
  const dt = detailedTactics ?? getDefaultDetailedTactics(sportId);
  const shape = computeTacticalShapeDeltas(sportId, dt);
  const abilityBonus = computeAbilityBonuses(pool);

  const tacticalAttDelta = shape.att + abilityBonus.att * ABILITY_BONUS_SCALE;
  const tacticalDefDelta = shape.def + abilityBonus.def * ABILITY_BONUS_SCALE;
  const tacticalCtrlDelta = shape.ctrl + abilityBonus.ctrl * ABILITY_BONUS_SCALE;

  const rawAtt = avgBase((e) => e.base.attack * 0.78 + e.base.technique * 0.22);
  const rawDef = avgBase((e) => e.base.defense * 0.82 + e.base.mentality * 0.18);
  const rawCtrl = avgBase(
    (e) =>
      e.base.tacticalIQ * 0.42 +
      e.base.physical * 0.28 +
      e.base.technique * 0.18 +
      e.base.mentality * 0.12
  );
  const rawMean = (rawAtt + rawDef + rawCtrl) / 3;
  const anchorOvr = exactAvgOvr + avgFormMod * 0.4;
  const baseAtt = anchorOvr + (rawAtt - rawMean);
  const baseDef = anchorOvr + (rawDef - rawMean);
  const baseCtrl = anchorOvr + (rawCtrl - rawMean);

  const attack = (baseAtt + tacticalAttDelta) * mod.attack * homeFactor;
  const defense = (baseDef + tacticalDefDelta) * mod.defense * homeFactor;
  const control = (baseCtrl + tacticalCtrlDelta) * homeFactor;
  const overall = (attack + defense + control) / 3;
  const paceModifier = clamp(mod.pace + shape.paceDelta, 0.8, 1.28);

  return { attack, defense, control, overall, paceModifier, avgMorale };
}

function computeAiStrength(
  sportId: SportId,
  team: LeagueTeam,
  aiDetailed: DivisionTactics,
  userDetailed: DivisionTactics,
  isHome: boolean,
  divisionTier: number
): TeamStrength {
  const mod = TACTIC_MODIFIERS[team.tactic];
  const homeFactor = isHome ? 1.032 : 1.0;
  const tacticalCounter = computeAiTacticalCounterMultiplier(aiDetailed, userDetailed);
  const shape = computeTacticalShapeDeltas(sportId, aiDetailed);

  // Real human online clubs carry their actual clamped trait & readiness bonuses;
  // pure AI clubs & legacy snapshots use the exact 50/50 neutral league baseline.
  const traitBaseline =
    typeof team.traitBonus === 'number' && Number.isFinite(team.traitBonus)
      ? clamp(team.traitBonus, 0, 3.2)
      : getDefaultSportTraitBaseline(sportId, team.rating);
  const clubReadiness =
    typeof team.clubBonusPct === 'number' && Number.isFinite(team.clubBonusPct)
      ? 1 + clamp(team.clubBonusPct, -0.04, 0.12)
      : 1.008 + Math.max(0, divisionTier - 1) * 0.008;

  const attMul = compressClubMultiplier(clubReadiness * tacticalCounter);
  const defMul = compressClubMultiplier(clubReadiness * tacticalCounter);
  const ctrlMul = compressClubMultiplier(clubReadiness * tacticalCounter);

  const base = team.rating + traitBaseline;
  const attack = (base + shape.att) * mod.attack * homeFactor * attMul;
  const defense = (base + shape.def) * mod.defense * homeFactor * defMul;
  const control = (base + shape.ctrl) * homeFactor * ctrlMul;

  return {
    attack,
    defense,
    control,
    overall: (attack + defense + control) / 3,
    paceModifier: clamp(mod.pace + shape.paceDelta, 0.8, 1.28),
  };
}

/**
 * Computes compact, clamped public matchday bonus summary for clubs_public/{uid} snapshots so
 * real human clubs carry their authentic earned bonuses into League & PvP matches while keeping
 * newly founded Tier 1 divisions strictly balanced (~50/50 to 51/49 vs same-OVR peers).
 */
export function computeDivisionPublicBonuses(
  state: FranchiseState,
  sportId: SportId
): { clubBonusPct: number; traitBonus: number } {
  const division = state.sports[sportId];
  if (!division) return { clubBonusPct: 0.008, traitBonus: getDefaultSportTraitBaseline(sportId, 59) };

  const starters = division.roster.filter((a) => division.starterIds.includes(a.id));
  const pool = starters.length > 0 ? starters : division.roster;
  const tier = division.divisionTier ?? 1;
  const globalScale = getGlobalClubSpilloverScale(tier);

  const avgMorale = pool.length > 0 ? pool.reduce((s, a) => s + a.morale, 0) / pool.length : 80;
  // Floor offline defending condition gently at 82 so logging off right after a match never cripples defense
  const avgCond =
    pool.length > 0
      ? Math.max(82, pool.reduce((s, a) => s + (a.condition ?? 90), 0) / pool.length)
      : 90;
  const leadership = resolveDivisionLeadership(division);
  const captainActive = Boolean(
    leadership.captain && division.starterIds.includes(leadership.captain.id)
  );
  const specialistActive = Boolean(
    leadership.specialist && division.starterIds.includes(leadership.specialist.id)
  );
  const unitSyncState = computeDivisionUnitSync(division);

  const moraleFactor = 1 + (avgMorale - 80) * 0.0009;
  const condFactor = 1 + (avgCond - 90) * 0.0008;
  const cohesionFactor = 1 + ((division.cohesion ?? 68) - 68) * 0.0007;
  const unitSyncFactor = 1 + clamp((unitSyncState.averageScore - 58) * 0.00045, -0.015, 0.018);
  const leadEdge =
    ((captainActive ? 0.008 : -0.012) + (specialistActive ? 0.008 : -0.012)) * 0.5;

  const tacticianLvl = state.staff?.tactician?.level ?? 0;
  const headCoachLvl = state.staff?.head_coach?.level ?? 0;
  const staffEdge = ((tacticianLvl * 0.9 + headCoachLvl * 0.45) / 100) * globalScale;
  const analyticsAvg =
    (((state.facilities.analytics_hub?.subLevels?.opp_scouting ?? 0) +
      (state.facilities.analytics_hub?.subLevels?.set_piece_lab ?? 0)) *
      0.5 *
      0.008) *
    globalScale;
  const hofAura = Math.min(0.04, (state.hallOfFame?.length ?? 0) * 0.005) * globalScale;
  const prepAvg =
    (((division.prep?.attackBonus ?? 0) +
      (division.prep?.defenseBonus ?? 0) +
      (division.prep?.controlBonus ?? 0)) /
      3) *
    0.004;

  const rawMul =
    moraleFactor *
    condFactor *
    cohesionFactor *
    unitSyncFactor *
    (1 + leadEdge + staffEdge + analyticsAvg + hofAura + prepAvg);

  // Newly founded Tier 1 divisions stay capped tightly (~50/50 to 51/49 vs equal-OVR Tier 1 peers)
  const maxBonus = tier === 1 ? 0.022 : tier === 2 ? 0.065 : 0.11;
  const clubBonusPct = Math.round(clamp(rawMul - 1, -0.04, maxBonus) * 1000) / 1000;

  const traitImpact = computeSquadTraitMatchImpact(pool, {
    userIsHome: false,
    isDerby: false,
    isCup: false,
    isGrudge: false,
    pulseTier: 'calm',
  });
  const abilityBonus = computeAbilityBonuses(pool);
  const avgTrait =
    ((traitImpact.att + traitImpact.def + traitImpact.ctrl) / 3) * TRAIT_IMPACT_SCALE +
    ((abilityBonus.att + abilityBonus.def + abilityBonus.ctrl) / 3) * ABILITY_BONUS_SCALE;
  const traitBonus = Math.round(clamp(avgTrait, 0, 3.2) * 100) / 100;

  return { clubBonusPct, traitBonus };
}

export interface ComputedMatchStrengths {
  homeStrength: TeamStrength;
  awayStrength: TeamStrength;
  userStrength: TeamStrength;
  oppStrength: TeamStrength;
  userIsHome: boolean;
  starters: Athlete[];
  activeTactic: TacticStyle;
  activeDetailed: DivisionTactics;
  avgCond: number;
  avgFormDelta: number;
  squadFitPct: number;
  matchupEdges: string[];
  isManualControl: boolean;
  traitCount: number;
  tacticCounterActive: boolean;
  oppCounterActive: boolean;
  captainActive: boolean;
  specialistActive: boolean;
  isDerby: boolean;
  dilemmaBuffLabel: string | null;
  societySurgeActive: boolean;
  societySurgeSourceSport?: SportId;
  societySurgeGateBonusPct: number;
  societySurgeLabel: string | null;
  directiveLabel: string | null;
  directiveId: CampusDirectiveId | null;
  unitSyncAvg: number;
  unitSyncLabel: string | null;
  traitHighlightLabel: string | null;
  grudgeActive: boolean;
  grudgeSummary: string | null;
  doctrineBigMatchActive: boolean;
}

export function computeMatchTeamStrengths(params: {
  state: FranchiseState;
  sportId: SportId;
  homeTeam: LeagueTeam;
  awayTeam: LeagueTeam;
  overrideUserTactic?: TacticStyle;
  overrideFormation?: string;
  overrideStarterIds?: string[];
  liveBoost?: { attackDelta: number; defenseDelta: number };
  now?: number;
  isCupMode?: boolean;
}): ComputedMatchStrengths {
  const {
    state,
    sportId,
    homeTeam,
    awayTeam,
    overrideUserTactic,
    overrideFormation,
    overrideStarterIds,
    liveBoost,
  } = params;

  const evalNow = params.now ?? state.updatedAt ?? Date.now();
  const division = state.sports[sportId]!;
  const userIsHome = homeTeam.isUser;
  const activeStarterIds = overrideStarterIds ?? division.starterIds;
  const baseDetailed = division.detailedTactics ?? getDefaultDetailedTactics(sportId);
  const activeTactic = overrideUserTactic ?? baseDetailed.mentality ?? division.tactic;
  const activeDetailed: DivisionTactics = {
    ...baseDetailed,
    mentality: activeTactic,
    formation: overrideFormation ?? baseDetailed.formation,
  };
  const starters = division.roster.filter((a) => activeStarterIds.includes(a.id));
  const oppTeam = userIsHome ? awayTeam : homeTeam;
  const oppDetailed = deriveOpponentTacticsForTeam(sportId, oppTeam);

  // Phase 1 Leadership, Rivalry & Dilemma Buff modifiers
  const leadership = resolveDivisionLeadership(division);
  const captainActive = Boolean(
    leadership.captain && activeStarterIds.includes(leadership.captain.id)
  );
  const specialistActive = Boolean(
    leadership.specialist && activeStarterIds.includes(leadership.specialist.id)
  );
  const rivalTeam = resolveDivisionRival(division);
  const isDerby = Boolean(rivalTeam && oppTeam.id === rivalTeam.id);
  const dilemmaBuff = state.dilemmaMatchBuff;
  const dilemmaAttEdge = (dilemmaBuff?.attackBonusPct ?? 0) / 100;
  const dilemmaDefEdge = (dilemmaBuff?.defenseBonusPct ?? 0) / 100;
  const secretCampActive = Boolean(division.secretCampActive);
  const campAttEdge = secretCampActive ? 0.05 : 0;
  const campDefEdge = secretCampActive ? 0.05 : 0;
  const campCtrlEdge = secretCampActive ? 0.04 : 0;

  // Supporter Pulse, Cross-Sport Society Surge & Weekly Campus HQ Directive
  const divisionTier = division.divisionTier ?? 1;
  const globalClubScale = getGlobalClubSpilloverScale(divisionTier);
  const surgeMods = getSocietySurgeModifiers(state, sportId, evalNow);
  const directiveFx = getActiveDirectiveEffects(state, sportId);
  const homePulseFactor = userIsHome
    ? 1 + (surgeMods.pulseHomeBonus + surgeMods.homeMomentumBonus) * globalClubScale
    : 1.0;
  const directivePrepFactor = 1 + directiveFx.matchPrepEdge;

  // Total Manager + FM modifiers: Training Prep, Staff Tactician, Head Coach, Analyst, Form, Condition & Deep Matchup
  const prep = division.prep;
  const tacticianLvl = state.staff?.tactician?.level ?? 0;
  const headCoachLvl = state.staff?.head_coach?.level ?? 0;
  const analystLvl = state.staff?.analyst?.level ?? 0;
  const isManualControl = !activeDetailed.autoManage;

  const matchup = evaluateTacticalMatchup({
    myTactics: activeDetailed,
    oppTactics: oppDetailed,
    myStarters: starters,
    analystLevel: analystLvl,
    headCoachLevel: headCoachLvl,
    isManualControl,
  });

  const avgCond =
    starters.length > 0
      ? starters.reduce((s, a) => s + (a.condition ?? 90), 0) / starters.length
      : 90;
  const avgFormDelta =
    starters.length > 0
      ? starters.reduce((s, a) => s + getEffectiveAthleteStats(a).form.modifier, 0) / starters.length
      : 0;
  // Center readiness factors around a fresh club's starting baseline (90% cond, 68 cohesion, 58 unit sync)
  const condFactor = 1 + (avgCond - 90) * 0.0008;
  const cohesionFactor = 1 + ((division.cohesion ?? 68) - 68) * 0.0007;
  const analyticsEdge =
    (state.facilities.analytics_hub?.subLevels?.opp_scouting ?? 0) * 0.008 * globalClubScale;
  const setPieceEdge =
    (state.facilities.analytics_hub?.subLevels?.set_piece_lab ?? 0) * 0.008 * globalClubScale;
  const captainDefEdge = captainActive ? 0.008 : -0.012;
  const captainCtrlEdge = captainActive ? 0.006 : -0.008;
  const specialistAttEdge = specialistActive ? 0.008 : -0.012;
  const hofAuraFactor =
    1 + Math.min(0.04, (state.hallOfFame?.length ?? 0) * 0.005) * globalClubScale;
  const lowTicketHomeBoost = userIsHome && state.ticketPriceTier === 'low' ? 1.015 : 1.0;

  // Phase 2: Sport-specific Unit Sync, Original Athlete Traits, Cross-Sport Grudge & President's Doctrine
  const unitSyncState = computeDivisionUnitSync({
    ...division,
    starterIds: activeStarterIds,
  });
  const unitSyncFactor = 1 + clamp((unitSyncState.averageScore - 58) * 0.00045, -0.015, 0.018);
  const grudgeInfo = detectCrossSportGrudge(state, oppTeam.name, sportId);
  const resolvedPulse = resolveSupporterPulse(state, evalNow);
  const traitImpact = computeSquadTraitMatchImpact(starters, {
    userIsHome,
    isDerby,
    isCup: Boolean(params.isCupMode),
    isGrudge: grudgeInfo.active,
    pulseTier: resolvedPulse.state.tier,
  });
  const doctrineFx = getDoctrineEffects(state.doctrine);
  const isBigMatch = isDerby || Boolean(params.isCupMode) || grudgeInfo.active;
  const doctrineBigMatchFactor = isBigMatch ? 1 + doctrineFx.bigMatchEdge * globalClubScale : 1.0;

  // Remove default neutral manual+fit baseline & tier-scale global Analyst edge so equal mirror matches are 50/50
  const rawAnalystPct = Math.min(4.0, analystLvl * 0.65);
  const rawMatchupPct = (matchup.tacticalMultiplier - 1) * 100;
  const netMatchupPct =
    rawMatchupPct - DEFAULT_NEUTRAL_MATCHUP_PCT - rawAnalystPct * (1 - globalClubScale);
  const scaledMatchupMul = 1 + (netMatchupPct * MATCHUP_EDGE_SCALE) / 100;

  const applyBoost = (
    str: TeamStrength & { avgMorale?: number },
    isUser: boolean
  ): TeamStrength => {
    if (!isUser) return str;
    const moraleFactor = 1 + ((str.avgMorale ?? 80) - 80) * 0.0009;
    const staffGlobalPct = (tacticianLvl * 0.9 + headCoachLvl * 0.45) * globalClubScale;
    const prepAtt =
      1 +
      ((prep?.attackBonus ?? 0) * 0.4 + staffGlobalPct) / 100 +
      setPieceEdge +
      specialistAttEdge +
      dilemmaAttEdge * 0.75 +
      campAttEdge * 0.8;
    const prepDef =
      1 +
      ((prep?.defenseBonus ?? 0) * 0.4 + staffGlobalPct) / 100 +
      analyticsEdge +
      captainDefEdge +
      dilemmaDefEdge * 0.75 +
      campDefEdge * 0.8;
    const prepCtrl =
      1 +
      ((prep?.controlBonus ?? 0) * 0.4 + staffGlobalPct) / 100 +
      captainCtrlEdge +
      campCtrlEdge * 0.8;
    const sharedMul =
      moraleFactor *
      condFactor *
      cohesionFactor *
      unitSyncFactor *
      directivePrepFactor *
      homePulseFactor *
      doctrineBigMatchFactor *
      hofAuraFactor *
      scaledMatchupMul;
    const attMul = compressClubMultiplier(prepAtt * sharedMul * lowTicketHomeBoost);
    const defMul = compressClubMultiplier(prepDef * sharedMul * lowTicketHomeBoost);
    const ctrlMul = compressClubMultiplier(prepCtrl * sharedMul);

    const attack =
      (str.attack + traitImpact.att * TRAIT_IMPACT_SCALE) * attMul +
      scaleLiveBoost(liveBoost?.attackDelta ?? 0);
    const defense =
      (str.defense + traitImpact.def * TRAIT_IMPACT_SCALE) * defMul +
      scaleLiveBoost(liveBoost?.defenseDelta ?? 0);
    const control = (str.control + traitImpact.ctrl * TRAIT_IMPACT_SCALE) * ctrlMul;
    return {
      attack,
      defense,
      control,
      overall: (attack + defense + control) / 3,
      paceModifier: str.paceModifier,
    };
  };

  const homeStrength = applyBoost(
    homeTeam.isUser
      ? computeUserStrength(
          sportId,
          division.roster,
          activeStarterIds,
          activeTactic,
          true,
          activeDetailed
        )
      : computeAiStrength(sportId, homeTeam, oppDetailed, activeDetailed, true, divisionTier),
    homeTeam.isUser
  );

  const awayStrength = applyBoost(
    awayTeam.isUser
      ? computeUserStrength(
          sportId,
          division.roster,
          activeStarterIds,
          activeTactic,
          false,
          activeDetailed
        )
      : computeAiStrength(sportId, awayTeam, oppDetailed, activeDetailed, false, divisionTier),
    awayTeam.isUser
  );

  const userStrength = userIsHome ? homeStrength : awayStrength;
  const oppStrength = userIsHome ? awayStrength : homeStrength;
  const traitCount =
    starters.filter((a) => Boolean(a.specialAbility)).length + traitImpact.traitHits;

  return {
    homeStrength,
    awayStrength,
    userStrength,
    oppStrength,
    userIsHome,
    starters,
    activeTactic,
    activeDetailed,
    avgCond,
    avgFormDelta,
    squadFitPct: matchup.squadFitPct,
    matchupEdges: matchup.counterEdges,
    isManualControl,
    traitCount,
    tacticCounterActive:
      getTacticCounterBonus(activeTactic, oppTeam.tactic) > 1 || matchup.tacticalMultiplier >= 1.06,
    oppCounterActive: getTacticCounterBonus(oppTeam.tactic, activeTactic) > 1,
    captainActive,
    specialistActive,
    isDerby,
    dilemmaBuffLabel: secretCampActive
      ? 'Secret Camp (+5%)'
      : (dilemmaBuff?.label ?? null),
    societySurgeActive: surgeMods.activeForSport,
    societySurgeSourceSport: surgeMods.activeForSport ? state.supporterPulse?.surgeSourceSport : undefined,
    societySurgeGateBonusPct: surgeMods.gateBonusPct,
    societySurgeLabel: surgeMods.activeForSport
      ? `Society Surge (+${surgeMods.gateBonusPct}% Gate${surgeMods.sourceSportName ? ` · ${surgeMods.sourceSportName}` : ''})`
      : null,
    directiveLabel: directiveFx.matchPrepEdge > 0 ? directiveFx.label : null,
    directiveId: directiveFx.directiveId,
    unitSyncAvg: unitSyncState.averageScore,
    unitSyncLabel:
      unitSyncState.averageScore >= 72
        ? `Unit Sync ${unitSyncState.averageScore}%`
        : null,
    traitHighlightLabel: traitImpact.highlightLabel,
    grudgeActive: grudgeInfo.active,
    grudgeSummary: grudgeInfo.summary ?? null,
    doctrineBigMatchActive: isBigMatch && doctrineFx.bigMatchEdge > 0,
  };
}

/**
 * Predicts pre-match Win / Draw / Loss probabilities directly from the engine's
 * exact TeamStrength math, returning calibrated percentages + key tactical edges.
 */
export function predictMatchProbability(params: {
  state: FranchiseState;
  sportId: SportId;
  homeTeam: LeagueTeam;
  awayTeam: LeagueTeam;
  allowDrawsOverride?: boolean;
  overrideUserTactic?: TacticStyle;
  overrideFormation?: string;
  overrideStarterIds?: string[];
  liveBoost?: { attackDelta: number; defenseDelta: number };
}): MatchPrediction {
  const config = getSportConfig(params.sportId);
  const allowDraws = params.allowDrawsOverride ?? config.allowDraws;
  const computed = computeMatchTeamStrengths(params);
  const {
    userStrength,
    oppStrength,
    userIsHome,
    avgCond,
    avgFormDelta,
    matchupEdges,
    isManualControl,
    traitCount,
    tacticCounterActive,
    oppCounterActive,
    activeDetailed,
    captainActive,
    specialistActive,
    isDerby,
    dilemmaBuffLabel,
    societySurgeLabel,
    directiveLabel,
    unitSyncLabel,
    traitHighlightLabel,
    grudgeActive,
    doctrineBigMatchActive,
  } = computed;

  const delta = userStrength.overall - oppStrength.overall;
  // Slightly softer curve so sharp tactics + form + home crowd can produce authentic giant-killing upsets!
  const scale =
    config.matchFormat === 'sets' || config.matchFormat === 'club_tie'
      ? 0.125
      : config.id === 'basketball' || config.id === 'handball'
        ? 0.11
        : 0.092;

  const rawWinShare = 1 / (1 + Math.exp(-delta * scale));

  let winPct: number;
  let drawPct: number;
  let lossPct: number;

  if (allowDraws) {
    const peakDraw = config.id === 'handball' ? 0.14 : 0.27;
    const rawDraw = clamp(peakDraw * Math.exp(-Math.pow(delta / 13, 2)), 0.06, peakDraw);
    const nonDraw = 1 - rawDraw;
    winPct = Math.round(clamp(rawWinShare * nonDraw, 0.05, 0.9) * 100);
    drawPct = Math.round(rawDraw * 100);
    lossPct = Math.max(1, 100 - winPct - drawPct);
    if (winPct + drawPct + lossPct !== 100) {
      winPct = 100 - drawPct - lossPct;
    }
  } else {
    drawPct = 0;
    winPct = Math.round(clamp(rawWinShare, 0.06, 0.94) * 100);
    lossPct = 100 - winPct;
  }

  const edges: MatchOddsEdge[] = [];
  if (grudgeActive) {
    edges.push({ label: 'Cross-Sport Grudge', tone: 'positive' });
  }
  if (isDerby) {
    edges.push({ label: 'Heated Derby (+18% Gate)', tone: 'positive' });
  }
  if (societySurgeLabel) {
    edges.push({ label: societySurgeLabel, tone: 'positive' });
  }
  if (directiveLabel) {
    edges.push({ label: directiveLabel, tone: 'positive' });
  }
  if (unitSyncLabel) {
    edges.push({ label: unitSyncLabel, tone: 'positive' });
  }
  if (traitHighlightLabel) {
    edges.push({ label: traitHighlightLabel, tone: 'positive' });
  }
  if (doctrineBigMatchActive) {
    edges.push({ label: 'Big-Game Doctrine (+2%)', tone: 'positive' });
  }
  if (dilemmaBuffLabel) {
    edges.push({ label: dilemmaBuffLabel, tone: 'positive' });
  }
  if (matchupEdges.length > 0) {
    edges.push({ label: matchupEdges[0], tone: 'positive' });
  } else if (tacticCounterActive) {
    edges.push({ label: 'Tactic Counter +4%', tone: 'positive' });
  } else if (oppCounterActive) {
    edges.push({ label: 'Countered -4%', tone: 'negative' });
  }
  if (avgFormDelta >= 0.8) {
    edges.push({ label: `Hot Form (+${avgFormDelta.toFixed(1)} OVR)`, tone: 'positive' });
  } else if (avgFormDelta <= -0.8) {
    edges.push({ label: `Cold Form (${avgFormDelta.toFixed(1)} OVR)`, tone: 'negative' });
  }
  if (userIsHome) {
    edges.push({ label: 'Home Crowd +4%', tone: 'positive' });
  } else {
    edges.push({ label: 'Away Venue', tone: 'neutral' });
  }
  if (!isManualControl) {
    edges.push({ label: 'Coach Auto-Pilot', tone: 'neutral' });
  }
  if (avgCond < 70) {
    edges.push({ label: `Fatigue (${Math.round(avgCond)}%)`, tone: 'negative' });
  } else if (avgCond >= 90) {
    edges.push({ label: 'Fresh Legs', tone: 'positive' });
  }
  if (captainActive && specialistActive) {
    edges.push({ label: 'Captain & Specialist', tone: 'positive' });
  } else if (traitCount > 0) {
    edges.push({ label: `${traitCount} Trait${traitCount > 1 ? 's' : ''} Active`, tone: 'positive' });
  }
  const prep = params.state.sports[params.sportId]?.prep;
  if (prep && prep.attackBonus + prep.defenseBonus >= 10) {
    edges.push({ label: 'Sharp Prep', tone: 'positive' });
  }
  const formation = getFormationPreset(params.sportId, activeDetailed.formation);
  if (formation) {
    edges.push({ label: formation.id.toUpperCase(), tone: 'neutral' });
  }

  return {
    winPct,
    drawPct,
    lossPct,
    userIsHome,
    userEffectiveOvr: Math.round(userStrength.overall),
    oppEffectiveOvr: Math.round(oppStrength.overall),
    userAttack: Math.round(userStrength.attack),
    userDefense: Math.round(userStrength.defense),
    userControl: Math.round(userStrength.control),
    oppAttack: Math.round(oppStrength.attack),
    oppDefense: Math.round(oppStrength.defense),
    oppControl: Math.round(oppStrength.control),
    edges: edges.slice(0, 5),
    allowDraws,
  };
}

/**
 * Computes live shifting in-match Win / Draw / Loss probability based on current score,
 * remaining match progress (0 = kickoff, 1 = full time), and current tactical strength.
 */
export function computeLiveWinProbability(params: {
  basePrediction: MatchPrediction;
  userScore: number;
  oppScore: number;
  progressFraction: number; // 0..1
  sportId: SportId;
  allowDrawsOverride?: boolean;
}): { winPct: number; drawPct: number; lossPct: number; momentumLabel: string } {
  const { basePrediction, userScore, oppScore, progressFraction, sportId, allowDrawsOverride } = params;
  const config = getSportConfig(sportId);
  const allowDraws = allowDrawsOverride ?? config.allowDraws;
  const p = clamp(progressFraction, 0, 1);

  if (p >= 1) {
    if (userScore > oppScore) return { winPct: 100, drawPct: 0, lossPct: 0, momentumLabel: 'Victory Sealed' };
    if (userScore < oppScore) return { winPct: 0, drawPct: 0, lossPct: 100, momentumLabel: 'Full Time Defeat' };
    return { winPct: 0, drawPct: 100, lossPct: 0, momentumLabel: 'Points Shared' };
  }

  const scoreDiff = userScore - oppScore;
  // Normalize 1-score impact by sport scoring scale
  const scoreUnit =
    config.id === 'basketball'
      ? 10
      : config.id === 'handball'
        ? 4
        : config.id === 'water_polo'
          ? 2.2
          : config.matchFormat === 'sets' || config.matchFormat === 'club_tie'
            ? 1.1
            : 1.0;

  const baseStrengthDelta = (basePrediction.userEffectiveOvr - basePrediction.oppEffectiveOvr) * 0.08;
  // As time progresses, remaining pre-match strength fades while actual score lead dominates
  const timeWeight = 0.75 + p * 2.15;
  const remainingWeight = 1 - p * 0.82;
  const combinedLogit = baseStrengthDelta * remainingWeight + (scoreDiff / scoreUnit) * timeWeight;
  const rawWinShare = 1 / (1 + Math.exp(-combinedLogit * 1.15));

  let winPct: number;
  let drawPct: number;
  let lossPct: number;

  if (allowDraws) {
    const absScore = Math.abs(scoreDiff) / scoreUnit;
    // If tied late, draw probability rises sharply; if leading/trailing, draw shrinks
    const baseDraw = scoreDiff === 0 ? 0.26 + p * 0.38 : Math.max(0.03, (0.24 - absScore * 0.11) * (1 - p * 0.55));
    const clampedDraw = clamp(baseDraw, 0.02, 0.68);
    const nonDraw = 1 - clampedDraw;
    winPct = Math.round(clamp(rawWinShare * nonDraw, 0.02, 0.96) * 100);
    drawPct = Math.round(clampedDraw * 100);
    lossPct = Math.max(1, 100 - winPct - drawPct);
    if (winPct + drawPct + lossPct !== 100) {
      winPct = Math.max(1, 100 - drawPct - lossPct);
    }
  } else {
    drawPct = 0;
    winPct = Math.round(clamp(rawWinShare, 0.03, 0.97) * 100);
    lossPct = 100 - winPct;
  }

  const momentumLabel =
    winPct >= 72
      ? 'Commanding Control'
      : winPct >= 56
        ? 'Edge in Your Favor'
        : lossPct >= 72
          ? 'Under Heavy Pressure'
          : lossPct >= 56
            ? 'Chasing the Game'
            : 'Knife-Edge Contest';

  return { winPct, drawPct, lossPct, momentumLabel };
}

function formatTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`
  );
}

const AI_ACTOR_POOL = [
  'Kovalev', 'Tavares', 'Kovacevic', 'Serrano', 'Babic', 'Conti', 'Lind', 'Ibarra',
  'Novak', 'Tadic', 'Varela', 'Ferrer', 'Keller', 'Sato', 'Moreau', 'Sosa',
];

function pickActorName(
  isUserSide: boolean,
  starters: Athlete[],
  role: 'attack' | 'defense',
  rng: Rng
): string {
  if (!isUserSide || starters.length === 0) {
    return rng.pick(AI_ACTOR_POOL);
  }
  const weighted = starters.map((a) => ({
    athlete: a,
    weight: Math.max(10, role === 'attack' ? a.attack * 1.4 - a.defense * 0.3 : a.defense * 1.3),
  }));
  return rng.weightedPick(weighted).athlete.name;
}

function computeMatchPlayerRatings(
  starters: Athlete[],
  userWon: boolean,
  userDrew: boolean,
  scorerCounts: Map<string, { team: 'home' | 'away'; points: number }>,
  defenseCounts: Map<string, number>,
  userSide: 'home' | 'away',
  rng: Rng
): MatchPlayerRating[] {
  const baseTeamRating = userWon ? 6.85 : userDrew ? 6.5 : 6.15;
  const rows: MatchPlayerRating[] = starters.map((a) => {
    const scoreInfo = scorerCounts.get(a.name);
    const goalsOrPoints = scoreInfo && scoreInfo.team === userSide ? scoreInfo.points : 0;
    const stops = defenseCounts.get(a.name) ?? 0;
    const ovrFactor = (a.overall - 62) * 0.015;
    const scoreBoost = Math.min(2.2, goalsOrPoints > 0 ? 0.65 + Math.log2(goalsOrPoints + 1) * 0.55 : 0);
    const stopBoost = Math.min(1.2, stops * 0.38);
    const noise = (rng.next() - 0.45) * 0.55;
    const raw = clamp(baseTeamRating + ovrFactor + scoreBoost + stopBoost + noise, 5.4, 9.9);
    return {
      athleteId: a.id,
      name: a.name,
      position: a.position,
      rating: Math.round(raw * 10) / 10,
      goalsOrPoints,
      stops,
    };
  });

  rows.sort((a, b) => b.rating - a.rating);
  if (rows.length > 0) {
    rows[0].isMotm = true;
  }
  return rows;
}

export interface SimulateMatchParams {
  state: FranchiseState;
  sportId: SportId;
  mode?: 'league' | 'pvp' | 'scrimmage' | 'cup';
  season: number;
  round: number;
  homeTeam: LeagueTeam;
  awayTeam: LeagueTeam;
  now: number;
  seed?: number;
  allowDrawsOverride?: boolean;
  overrideUserTactic?: TacticStyle;
  overrideFormation?: string;
  overrideStarterIds?: string[];
  liveBoost?: { attackDelta: number; defenseDelta: number };
}

export function simulateMatch(params: SimulateMatchParams): MatchResult {
  const {
    state,
    sportId,
    mode = 'league',
    season,
    round,
    homeTeam,
    awayTeam,
    now,
    seed,
    allowDrawsOverride,
    overrideUserTactic,
    overrideFormation,
    overrideStarterIds,
    liveBoost,
  } = params;
  const rng = createRng(seed);
  const baseConfig = getSportConfig(sportId);
  const config: SportConfig =
    allowDrawsOverride !== undefined
      ? { ...baseConfig, allowDraws: allowDrawsOverride }
      : baseConfig;

  const {
    homeStrength,
    awayStrength,
    userIsHome,
    starters,
    isDerby,
    avgCond,
    tacticCounterActive,
    oppCounterActive,
    activeDetailed,
    activeTactic,
    societySurgeActive,
    societySurgeSourceSport,
    societySurgeGateBonusPct,
    directiveId,
    grudgeActive,
    grudgeSummary,
  } = computeMatchTeamStrengths({
    state,
    sportId,
    homeTeam,
    awayTeam,
    overrideUserTactic,
    overrideFormation,
    overrideStarterIds,
    liveBoost,
    now,
    isCupMode: mode === 'cup',
  });
  const activeDerby = isDerby && (mode === 'league' || mode === 'cup');

  let resultCore: {
    homeScore: number;
    awayScore: number;
    overtime?: boolean;
    periodScores: MatchPeriodScore[];
    events: MatchEvent[];
    scorerCounts: Map<string, { team: 'home' | 'away'; points: number }>;
    defenseCounts: Map<string, number>;
    stats: MatchBoxStats;
  };

  if (config.matchFormat === 'sets') {
    resultCore = simulateSetsMatch(
      config,
      homeTeam,
      awayTeam,
      homeStrength,
      awayStrength,
      userIsHome,
      starters,
      rng
    );
  } else if (config.matchFormat === 'club_tie') {
    resultCore = simulateClubTieMatch(
      config,
      homeTeam,
      awayTeam,
      homeStrength,
      awayStrength,
      userIsHome,
      starters,
      rng
    );
  } else {
    resultCore = simulateTimedPeriodsMatch(
      config,
      homeTeam,
      awayTeam,
      homeStrength,
      awayStrength,
      userIsHome,
      starters,
      rng,
      activeDerby
    );
  }

  if (grudgeActive && grudgeSummary && resultCore.events.length > 1) {
    const first = resultCore.events[0];
    const oppClubName = userIsHome ? awayTeam.name : homeTeam.name;
    const grudgeEvent: MatchEvent = {
      id: createId('ev_grudge', rng),
      clock: first.clock,
      period: first.period,
      type: 'drama',
      dramaKind: 'derby',
      team: userIsHome ? 'home' : 'away',
      text: `CROSS-SPORT GRUDGE vs ${oppClubName}! ${grudgeSummary}`,
      homeScore: first.homeScore,
      awayScore: first.awayScore,
      isHighlight: true,
    };
    resultCore.events = [first, grudgeEvent, ...resultCore.events.slice(1)];
  }

  const userScore = userIsHome ? resultCore.homeScore : resultCore.awayScore;
  const oppScore = userIsHome ? resultCore.awayScore : resultCore.homeScore;
  const outcome: 'win' | 'draw' | 'loss' =
    userScore > oppScore ? 'win' : userScore === oppScore ? 'draw' : 'loss';

  const opponent = userIsHome ? awayTeam : homeTeam;
  const baseFinancials = calculateMatchFinancials(state, sportId, userIsHome, outcome, opponent.rating);
  const derbyTicketBonus = activeDerby ? Math.round(baseFinancials.ticketIncome * 0.18) : 0;
  const derbyPrestigeBonus = activeDerby && outcome === 'win' ? 4 : 0;
  const surgeTicketBonus =
    societySurgeActive && societySurgeGateBonusPct > 0
      ? Math.round(baseFinancials.ticketIncome * (societySurgeGateBonusPct / 100))
      : 0;
  const totalTicketBonus = derbyTicketBonus + surgeTicketBonus;
  const financials =
    totalTicketBonus > 0 || derbyPrestigeBonus > 0
      ? {
          ...baseFinancials,
          ticketIncome: baseFinancials.ticketIncome + totalTicketBonus,
          netProfit: baseFinancials.netProfit + totalTicketBonus,
          prestigeDelta: baseFinancials.prestigeDelta + derbyPrestigeBonus,
        }
      : baseFinancials;

  const unitLabel =
    config.matchFormat === 'sets'
      ? 'pts'
      : config.matchFormat === 'club_tie'
        ? 'rubbers'
        : config.id === 'basketball'
          ? 'pts'
          : 'goals';

  const topPerformers = Array.from(resultCore.scorerCounts.entries())
    .sort((a, b) => b[1].points - a[1].points)
    .slice(0, 3)
    .map(([name, info]) => ({
      name,
      team: info.team,
      contribution: `${info.points} ${unitLabel}`,
    }));

  const playerRatings = computeMatchPlayerRatings(
    starters,
    outcome === 'win',
    outcome === 'draw',
    resultCore.scorerCounts,
    resultCore.defenseCounts,
    userIsHome ? 'home' : 'away',
    rng
  );

  const usedFormationPreset = getFormationPreset(sportId, activeDetailed.formation);

  return {
    id: createId('match', rng),
    sportId,
    mode,
    isDerby: activeDerby,
    season,
    round,
    homeTeamId: homeTeam.id,
    homeTeamName: homeTeam.name,
    homeColor: homeTeam.primaryColor,
    awayTeamId: awayTeam.id,
    awayTeamName: awayTeam.name,
    awayColor: awayTeam.primaryColor,
    userIsHome,
    homeScore: resultCore.homeScore,
    awayScore: resultCore.awayScore,
    overtime: resultCore.overtime,
    periodScores: resultCore.periodScores,
    events: resultCore.events,
    topPerformers,
    stats: resultCore.stats,
    playerRatings,
    matchDeskMeta: {
      avgStarterCondition: Math.round(avgCond),
      tacticCounterActive,
      oppCounterActive,
      usedFormationName: usedFormationPreset.name,
      usedTactic: activeTactic,
      societySurgeActive,
      societySurgeSourceSport,
      directiveActive: directiveId,
    },
    financials,
    playedAt: now,
  };
}

function simulateTimedPeriodsMatch(
  config: SportConfig,
  homeTeam: LeagueTeam,
  awayTeam: LeagueTeam,
  homeStrength: TeamStrength,
  awayStrength: TeamStrength,
  userIsHome: boolean,
  starters: Athlete[],
  rng: Rng,
  isDerby = false
) {
  const events: MatchEvent[] = [];
  const periodScores: MatchPeriodScore[] = [];
  const scorerCounts = new Map<string, { team: 'home' | 'away'; points: number }>();
  const defenseCounts = new Map<string, number>();

  let homeScore = 0;
  let awayScore = 0;
  let homeChances = 0;
  let awayChances = 0;
  let homeSaves = 0;
  let awaySaves = 0;
  let homeXg = 0;
  let awayXg = 0;
  let cardDramaEmitted = false;
  let knockDramaEmitted = false;

  events.push({
    id: createId('ev', rng),
    clock: '00:00',
    period: 1,
    team: 'neutral',
    type: 'kickoff',
    homeScore: 0,
    awayScore: 0,
    text: formatTemplate(rng.pick(config.commentaryTemplates.kickoff), {
      home: homeTeam.name,
      away: awayTeam.name,
    }),
  });

  if (isDerby) {
    events.push({
      id: createId('ev', rng),
      clock: '01:00',
      period: 1,
      team: 'neutral',
      type: 'drama',
      dramaKind: 'derby',
      homeScore: 0,
      awayScore: 0,
      text: `HEATED DERBY ATMOSPHERE! Packed stands roar as ${homeTeam.name} and ${awayTeam.name} collide (+18% Gate Receipts)!`,
    });
  }

  const baseEvents = config.scoringModel.eventsPerPeriod ?? 6;
  const baseChance = config.scoringModel.baseScoreChance ?? 0.35;
  const scoreOptions = config.scoringModel.scoreOptions ?? [{ label: 'Goal', points: 1, weight: 1 }];
  const avgPace = (homeStrength.paceModifier + awayStrength.paceModifier) / 2;

  // Per-sport possession & conversion sensitivity so alternating-possession sports stay realistic
  // while football/hockey still allow earned 4-0 / 5-0 wins when outclassing or actively out-coaching rivals
  const simCurve =
    config.id === 'basketball'
      ? { possSlope: 0.0025, possMin: 0.45, possMax: 0.55, scoreSlope: 0.0036, scoreMin: 0.58, scoreMax: 0.9 }
      : config.id === 'handball'
        ? { possSlope: 0.0025, possMin: 0.45, possMax: 0.55, scoreSlope: 0.0038, scoreMin: 0.55, scoreMax: 0.9 }
        : config.id === 'water_polo'
          ? { possSlope: 0.003, possMin: 0.44, possMax: 0.56, scoreSlope: 0.005, scoreMin: 0.28, scoreMax: 0.76 }
          : config.id === 'ice_hockey'
            ? { possSlope: 0.006, possMin: 0.38, possMax: 0.62, scoreSlope: 0.0052, scoreMin: 0.1, scoreMax: 0.56 }
            : { possSlope: 0.0068, possMin: 0.36, possMax: 0.64, scoreSlope: 0.0086, scoreMin: 0.1, scoreMax: 0.68 };

  for (let p = 1; p <= config.periods; p++) {
    let pHome = 0;
    let pAway = 0;
    const count = Math.max(3, Math.round(baseEvents * avgPace));
    const minutes = Array.from({ length: count }, (_, idx) =>
      Math.max(
        1,
        Math.min(
          config.periodDurationMinutes,
          Math.round(((idx + 0.5) / count) * config.periodDurationMinutes + rng.int(-1, 1))
        )
      )
    ).sort((a, b) => a - b);

    const addBuildupBeats = baseEvents <= 8;
    for (let e = 0; e < count; e++) {
      const minute = minutes[e];
      const absMin = (p - 1) * config.periodDurationMinutes + minute;
      const clock =
        config.periodLabel === 'Half' ? `${absMin}'` : `${config.periodLabel}${p} ${minute}'`;

      // Mid-match Live Drama: sport-specific minor/severe penalties (Yellow/Red Card, Flagrant Foul, Penalty Box, 2-Min Suspension, Exclusion, Code Violation)
      if (!cardDramaEmitted && e === Math.floor(count / 2) && rng.chance(isDerby ? 0.58 : 0.36)) {
        cardDramaEmitted = true;
        const cardSide: 'home' | 'away' = rng.chance(0.5) ? 'home' : 'away';
        const isUserSide = (cardSide === 'home' && userIsHome) || (cardSide === 'away' && !userIsHome);
        const offender = pickActorName(isUserSide, starters, 'defense', rng);
        const isSevere = rng.chance(isDerby ? 0.28 : 0.2);

        let infractionLabel: string;
        switch (config.id) {
          case 'basketball':
            infractionLabel = isSevere
              ? `FLAGRANT FOUL! ${offender} commits an excessive mid-air foul — 2 free throws & possession!`
              : `TECHNICAL FOUL! ${offender} penalized for protesting the call — bonus free throw awarded!`;
            break;
          case 'ice_hockey':
            infractionLabel = isSevere
              ? `5-MIN MAJOR PENALTY! ${offender} sent off for boarding — extended Power Play!`
              : `2-MIN PENALTY BOX! ${offender} called for roughing in a fiery crease exchange!`;
            break;
          case 'handball':
            infractionLabel = isSevere
              ? `DIRECT RED CARD! ${offender} disqualified for a reckless fast-break foul!`
              : `2-MIN SUSPENSION! ${offender} receives a two-minute bench exclusion — rival goes 6v5!`;
            break;
          case 'water_polo':
            infractionLabel = isSevere
              ? `BRUTALITY RED CARD! ${offender} ejected with a 5-meter penalty awarded!`
              : `EXCLUSION FOUL (20s)! ${offender} sent to the corner — rival sets up 6-on-5 man-up!`;
            break;
          case 'volleyball':
            infractionLabel = isSevere
              ? `RED CARD · POINT PENALTY! ${offender} penalized at the net — rival awarded a free point!`
              : `YELLOW WARNING! ${offender} cautioned by the first referee for net conduct!`;
            break;
          case 'tennis':
            infractionLabel = isSevere
              ? `CODE VIOLATION · POINT PENALTY! ${offender} docked a point by the chair umpire!`
              : `CODE VIOLATION · WARNING! ${offender} receives an official racket-abuse warning!`;
            break;
          default:
            infractionLabel = isSevere
              ? `RED CARD! ${offender} is sent off for a reckless last-ditch tackle!`
              : `YELLOW CARD! ${offender} goes into the referee's book for a late tactical challenge!`;
            break;
        }

        events.push({
          id: createId('ev', rng),
          clock,
          period: p,
          team: cardSide,
          type: 'drama',
          dramaKind: isSevere ? 'red_card' : 'card',
          actorName: offender,
          homeScore,
          awayScore,
          text: infractionLabel,
        });
      } else if (
        !knockDramaEmitted &&
        p >= Math.ceil(config.periods / 2) &&
        e === 1 &&
        starters.length > 0 &&
        rng.chance(0.26)
      ) {
        knockDramaEmitted = true;
        const tiredCandidate = [...starters].sort(
          (a, b) => (a.condition ?? 90) - (b.condition ?? 90)
        )[0];
        if (tiredCandidate) {
          events.push({
            id: createId('ev', rng),
            clock,
            period: p,
            team: userIsHome ? 'home' : 'away',
            type: 'drama',
            dramaKind: 'knock',
            actorName: tiredCandidate.name,
            injuredAthleteId: tiredCandidate.id,
            homeScore,
            awayScore,
            text: `MEDICAL ALERT: ${tiredCandidate.name} took a heavy knock and is visibly tiring — consider bringing on a fresh Super-Sub!`,
          });
        }
      }

      const homePossessionProb = clamp(
        0.5 + (homeStrength.control - awayStrength.control) * simCurve.possSlope,
        simCurve.possMin,
        simCurve.possMax
      );
      const isHomeAttack = rng.chance(homePossessionProb);
      const att = isHomeAttack ? homeStrength.attack : awayStrength.attack;
      const def = isHomeAttack ? awayStrength.defense : homeStrength.defense;
      const teamName = isHomeAttack ? homeTeam.name : awayTeam.name;
      const oppName = isHomeAttack ? awayTeam.name : homeTeam.name;
      const teamSide: 'home' | 'away' = isHomeAttack ? 'home' : 'away';
      const isUserAttacking = (isHomeAttack && userIsHome) || (!isHomeAttack && !userIsHome);

      // Insert a tactical build-up beat a few minutes before each chance window for lower-event sports
      // (keeps exact goal/score distribution intact while giving managers real time to react & sub!)
      if (addBuildupBeats) {
        const buildupMin = Math.max(1, minute - rng.int(2, 4));
        const buildupAbs = (p - 1) * config.periodDurationMinutes + buildupMin;
        const buildupClock =
          config.periodLabel === 'Half'
            ? `${buildupAbs}'`
            : `${config.periodLabel}${p} ${buildupMin}'`;
        const buildupActor = pickActorName(isUserAttacking, starters, 'attack', rng);
        events.push({
          id: createId('ev', rng),
          clock: buildupClock,
          period: p,
          team: teamSide,
          type: 'highlight',
          actorName: buildupActor,
          homeScore,
          awayScore,
          text: formatTemplate(rng.pick(config.commentaryTemplates.highlight), {
            actor: buildupActor,
            team: teamName,
            opponent: oppName,
          }),
        });
      }

      const scoreProb = clamp(
        baseChance + (att - def) * simCurve.scoreSlope,
        simCurve.scoreMin,
        simCurve.scoreMax
      );
      if (isHomeAttack) {
        homeChances += 1;
        homeXg += scoreProb;
      } else {
        awayChances += 1;
        awayXg += scoreProb;
      }

      if (rng.chance(scoreProb)) {
        const option = rng.weightedPick(scoreOptions);
        const actor = pickActorName(isUserAttacking, starters, 'attack', rng);
        if (isHomeAttack) {
          homeScore += option.points;
          pHome += option.points;
        } else {
          awayScore += option.points;
          pAway += option.points;
        }

        const prev = scorerCounts.get(actor);
        scorerCounts.set(actor, {
          team: teamSide,
          points: (prev?.points ?? 0) + option.points,
        });

        const scoreText =
          config.id === 'basketball'
            ? option.points === 3
              ? rng.pick([
                  `SPLASH FROM DOWNTOWN! ${actor} drains a 3-pointer (+3) for ${teamName}!`,
                  `STEP-BACK THREE! ${actor} buries it from beyond the arc (+3) for ${teamName}!`,
                  `CORNER THREE! ${actor} fires off the kick-out for +3 for ${teamName}!`,
                ])
              : option.points === 1
                ? rng.pick([
                    `FREE THROW GOOD! ${actor} calmly sinks the charity-stripe shot (+1) for ${teamName}!`,
                    `CLUTCH AT THE LINE! ${actor} swishes the free throw (+1) for ${teamName}!`,
                  ])
                : rng.pick([
                    `BUCKET! ${actor} drives the lane and lays it in (+2) for ${teamName}!`,
                    `SLAM DUNK! ${actor} throws it down off the pick-and-roll (+2) for ${teamName}!`,
                    `SMOOTH MID-RANGE! ${actor} pulls up from the elbow for +2 for ${teamName}!`,
                  ])
            : formatTemplate(rng.pick(config.commentaryTemplates.score), {
                actor,
                team: teamName,
                opponent: oppName,
                points: option.points,
                scoreLabel: option.label,
              });

        events.push({
          id: createId('ev', rng),
          clock,
          period: p,
          team: teamSide,
          type: 'score',
          actorName: actor,
          points: option.points,
          homeScore,
          awayScore,
          text: scoreText,
        });
      } else if (rng.chance(0.55)) {
        const defenderSide: 'home' | 'away' = isHomeAttack ? 'away' : 'home';
        const isUserDefending = !isUserAttacking;
        const actor = pickActorName(isUserDefending, starters, 'defense', rng);
        if (defenderSide === 'home') homeSaves += 1;
        else awaySaves += 1;
        if (isUserDefending) {
          defenseCounts.set(actor, (defenseCounts.get(actor) ?? 0) + 1);
        }
        events.push({
          id: createId('ev', rng),
          clock,
          period: p,
          team: defenderSide,
          type: 'defense',
          actorName: actor,
          homeScore,
          awayScore,
          text: formatTemplate(rng.pick(config.commentaryTemplates.defense), {
            actor,
            team: oppName,
            opponent: teamName,
          }),
        });
      } else if (addBuildupBeats || rng.chance(0.45)) {
        const actor = pickActorName(isUserAttacking, starters, 'attack', rng);
        events.push({
          id: createId('ev', rng),
          clock,
          period: p,
          team: teamSide,
          type: 'highlight',
          actorName: actor,
          homeScore,
          awayScore,
          text: formatTemplate(rng.pick(config.commentaryTemplates.highlight), {
            actor,
            team: teamName,
            opponent: oppName,
          }),
        });
      }
    }

    periodScores.push({
      label: config.periodLabel === 'Half' ? `H${p}` : `${config.periodLabel}${p}`,
      home: pHome,
      away: pAway,
    });

    if (p < config.periods) {
      events.push({
        id: createId('ev', rng),
        clock: `${config.periodLabel === 'Half' ? 'HT' : `End ${config.periodLabel}${p}`}`,
        period: p,
        team: 'neutral',
        type: 'period_end',
        homeScore,
        awayScore,
        text: formatTemplate(rng.pick(config.commentaryTemplates.periodEnd), {
          period: p,
          home: homeTeam.name,
          away: awayTeam.name,
        }),
      });
    }
  }

  let overtime = false;
  if (!config.allowDraws && homeScore === awayScore) {
    overtime = true;
    const homeEdge = clamp(0.5 + (homeStrength.overall - awayStrength.overall) * 0.012, 0.35, 0.65);
    const homeWinsOt = rng.chance(homeEdge);

    if (config.id === 'basketball') {
      // Authentic mini-OT sequence using strictly legal 2PT / 3PT baskets (never a +5/+10 jump!)
      let otHome = 0;
      let otAway = 0;
      const otSteps: { side: 'home' | 'away'; pts: 2 | 3; clock: string }[] = homeWinsOt
        ? [
            { side: 'away', pts: 2, clock: "OT 2'" },
            { side: 'home', pts: 2, clock: "OT 3'" },
            { side: 'home', pts: rng.chance(0.45) ? 3 : 2, clock: "OT 5'" },
          ]
        : [
            { side: 'home', pts: 2, clock: "OT 2'" },
            { side: 'away', pts: 2, clock: "OT 3'" },
            { side: 'away', pts: rng.chance(0.45) ? 3 : 2, clock: "OT 5'" },
          ];
      otSteps.forEach((step, sIdx) => {
        const isUserStep = (step.side === 'home' && userIsHome) || (step.side === 'away' && !userIsHome);
        const actor = pickActorName(isUserStep, starters, 'attack', rng);
        if (step.side === 'home') {
          homeScore += step.pts;
          otHome += step.pts;
        } else {
          awayScore += step.pts;
          otAway += step.pts;
        }
        const prev = scorerCounts.get(actor);
        scorerCounts.set(actor, { team: step.side, points: (prev?.points ?? 0) + step.pts });
        const stepTeamName = step.side === 'home' ? homeTeam.name : awayTeam.name;
        const isWinner = sIdx === otSteps.length - 1;
        events.push({
          id: createId('ev', rng),
          clock: step.clock,
          period: config.periods + 1,
          team: step.side,
          type: 'score',
          actorName: actor,
          points: step.pts,
          homeScore,
          awayScore,
          text: isWinner
            ? `OVERTIME BUZZER-BEATER! ${actor} nails the ${step.pts}PT winner (+${step.pts}) for ${stepTeamName}!`
            : `OVERTIME BUCKET! ${actor} converts a clutch ${step.pts}PT shot (+${step.pts}) for ${stepTeamName}!`,
        });
      });
      periodScores.push({ label: 'OT', home: otHome, away: otAway });
    } else {
      const otHome = homeWinsOt ? 1 : 0;
      const otAway = homeWinsOt ? 0 : 1;
      homeScore += otHome;
      awayScore += otAway;

      const winSide: 'home' | 'away' = homeWinsOt ? 'home' : 'away';
      const isUserWin = (homeWinsOt && userIsHome) || (!homeWinsOt && !userIsHome);
      const actor = pickActorName(isUserWin, starters, 'attack', rng);

      periodScores.push({ label: 'OT', home: otHome, away: otAway });
      events.push({
        id: createId('ev', rng),
        clock: 'OT',
        period: config.periods + 1,
        team: winSide,
        type: 'score',
        actorName: actor,
        points: 1,
        homeScore,
        awayScore,
        text: `OVERTIME DECIDER! ${actor} delivers under maximum pressure to seal it for ${
          homeWinsOt ? homeTeam.name : awayTeam.name
        }!`,
      });
    }
  }

  events.push({
    id: createId('ev', rng),
    clock: 'FT',
    period: config.periods,
    team: 'neutral',
    type: 'full_time',
    homeScore,
    awayScore,
    text: formatTemplate(rng.pick(config.commentaryTemplates.fullTime), {
      home: homeTeam.name,
      away: awayTeam.name,
      homeScore,
      awayScore,
    }),
  });

  const totalChances = Math.max(1, homeChances + awayChances);
  const ctrlShare = clamp(
    0.5 + (homeStrength.control - awayStrength.control) * simCurve.possSlope,
    simCurve.possMin,
    simCurve.possMax
  );
  const homePossession = clamp(Math.round((ctrlShare * 0.65 + (homeChances / totalChances) * 0.35) * 100), 32, 68);

  return {
    homeScore,
    awayScore,
    overtime,
    periodScores,
    events,
    scorerCounts,
    defenseCounts,
    stats: {
      homePossession,
      awayPossession: 100 - homePossession,
      homeChances,
      awayChances,
      homeSaves,
      awaySaves,
      homeXg: Math.round(homeXg * 10) / 10,
      awayXg: Math.round(awayXg * 10) / 10,
    },
  };
}

function simulateSetsMatch(
  config: SportConfig,
  homeTeam: LeagueTeam,
  awayTeam: LeagueTeam,
  homeStrength: TeamStrength,
  awayStrength: TeamStrength,
  userIsHome: boolean,
  starters: Athlete[],
  rng: Rng
) {
  const events: MatchEvent[] = [];
  const periodScores: MatchPeriodScore[] = [];
  const scorerCounts = new Map<string, { team: 'home' | 'away'; points: number }>();

  const setsToWin = config.scoringModel.setsToWin ?? 3;
  const targetRegular = config.scoringModel.pointsPerSet ?? 25;
  const targetDecider = config.scoringModel.decidingSetPoints ?? 15;
  const winBy = config.scoringModel.winBy ?? 2;

  let homeSets = 0;
  let awaySets = 0;
  let setNumber = 0;

  events.push({
    id: createId('ev', rng),
    clock: 'Set 1',
    period: 1,
    team: 'neutral',
    type: 'kickoff',
    homeScore: 0,
    awayScore: 0,
    text: formatTemplate(rng.pick(config.commentaryTemplates.kickoff), {
      home: homeTeam.name,
      away: awayTeam.name,
    }),
  });

  const rallyHomeProb = clamp(
    0.5 + (homeStrength.overall - awayStrength.overall) * 0.0032,
    0.41,
    0.59
  );

  while (homeSets < setsToWin && awaySets < setsToWin && setNumber < setsToWin * 2 - 1) {
    setNumber += 1;
    const target = setNumber === setsToWin * 2 - 1 ? targetDecider : targetRegular;
    let hPts = 0;
    let aPts = 0;
    let emittedEarly = false;
    let emittedMid = false;
    let emittedCrunch = false;
    let emittedSetPt = false;

    while (
      (hPts < target && aPts < target) ||
      Math.abs(hPts - aPts) < winBy
    ) {
      const homePoint = rng.chance(rallyHomeProb);
      if (homePoint) hPts += 1;
      else aPts += 1;

      const totalPts = hPts + aPts;
      const isDecider = target === targetDecider;
      const earlyTrigger = !emittedEarly && totalPts === (isDecider ? 5 : 8);
      const midTrigger = !emittedMid && totalPts === (isDecider ? 11 : 18);
      const crunchTrigger = !emittedCrunch && totalPts === (isDecider ? 18 : 30);
      const setPtTrigger =
        !emittedSetPt &&
        Math.max(hPts, aPts) === target - 1 &&
        Math.abs(hPts - aPts) <= 4;

      if (earlyTrigger || midTrigger || crunchTrigger || setPtTrigger) {
        if (earlyTrigger) emittedEarly = true;
        if (midTrigger) emittedMid = true;
        if (crunchTrigger) emittedCrunch = true;
        if (setPtTrigger) emittedSetPt = true;

        const side: 'home' | 'away' = homePoint ? 'home' : 'away';
        const isUserSide = (homePoint && userIsHome) || (!homePoint && !userIsHome);
        const isBlockMoment = midTrigger && rng.chance(0.5);
        const actor = pickActorName(isUserSide, starters, isBlockMoment ? 'defense' : 'attack', rng);
        const prev = scorerCounts.get(actor);
        scorerCounts.set(actor, { team: side, points: (prev?.points ?? 0) + rng.int(2, 4) });

        const tag = setPtTrigger ? 'SET PT' : crunchTrigger ? 'CRUNCH' : midTrigger ? 'MID' : 'OPEN';
        const baseText = isBlockMoment
          ? formatTemplate(rng.pick(config.commentaryTemplates.defense), {
              actor,
              team: homePoint ? homeTeam.name : awayTeam.name,
              opponent: homePoint ? awayTeam.name : homeTeam.name,
            })
          : formatTemplate(rng.pick(config.commentaryTemplates.score), {
              actor,
              team: homePoint ? homeTeam.name : awayTeam.name,
              opponent: homePoint ? awayTeam.name : homeTeam.name,
            });

        events.push({
          id: createId('ev', rng),
          clock: `S${setNumber} · ${hPts}–${aPts}`,
          period: setNumber,
          team: side,
          type: isBlockMoment ? 'defense' : 'score',
          actorName: actor,
          homeScore: homeSets,
          awayScore: awaySets,
          text: setPtTrigger
            ? `SET POINT! ${baseText} (${hPts}–${aPts})`
            : `[${tag}] ${baseText} (${hPts}–${aPts})`,
        });
      }
      if (hPts > 40 || aPts > 40) break;
    }

    const homeWonSet = hPts > aPts;
    if (homeWonSet) homeSets += 1;
    else awaySets += 1;

    periodScores.push({
      label: `S${setNumber}`,
      home: hPts,
      away: aPts,
    });

    const winSide: 'home' | 'away' = homeWonSet ? 'home' : 'away';
    const isUserSetWin = (homeWonSet && userIsHome) || (!homeWonSet && !userIsHome);
    const closer = pickActorName(isUserSetWin, starters, 'attack', rng);
    const prevCloser = scorerCounts.get(closer);
    scorerCounts.set(closer, { team: winSide, points: (prevCloser?.points ?? 0) + 2 });
    const winnerTeam = homeWonSet ? homeTeam.name : awayTeam.name;

    // Decisive Set-Clinching Highlight Point (points: 1 = +1 Set won!)
    events.push({
      id: createId('ev', rng),
      clock: `S${setNumber} · ${hPts}–${aPts}`,
      period: setNumber,
      team: winSide,
      type: 'score',
      actorName: closer,
      points: 1,
      homeScore: homeSets,
      awayScore: awaySets,
      text: `SET ${setNumber} CLINCHED! ${closer} slams down the set winner (${hPts}–${aPts}) for ${winnerTeam}!`,
    });

    events.push({
      id: createId('ev', rng),
      clock: `End S${setNumber} (${hPts}–${aPts})`,
      period: setNumber,
      team: winSide,
      type: 'period_end',
      homeScore: homeSets,
      awayScore: awaySets,
      text: `${formatTemplate(rng.pick(config.commentaryTemplates.periodEnd), {
        period: setNumber,
        team: winnerTeam,
      })} (${hPts}–${aPts})`,
    });
  }

  events.push({
    id: createId('ev', rng),
    clock: 'FT',
    period: setNumber,
    team: 'neutral',
    type: 'full_time',
    homeScore: homeSets,
    awayScore: awaySets,
    text: formatTemplate(rng.pick(config.commentaryTemplates.fullTime), {
      home: homeTeam.name,
      away: awayTeam.name,
      homeScore: homeSets,
      awayScore: awaySets,
    }),
  });

  const totalHomePts = periodScores.reduce((s, p) => s + p.home, 0);
  const totalAwayPts = periodScores.reduce((s, p) => s + p.away, 0);
  const totalPts = Math.max(1, totalHomePts + totalAwayPts);
  const homePossession = clamp(Math.round((totalHomePts / totalPts) * 100), 34, 66);

  return {
    homeScore: homeSets,
    awayScore: awaySets,
    overtime: setNumber === setsToWin * 2 - 1,
    periodScores,
    events,
    scorerCounts,
    defenseCounts: new Map<string, number>(),
    stats: {
      homePossession,
      awayPossession: 100 - homePossession,
      homeChances: totalHomePts,
      awayChances: totalAwayPts,
      homeSaves: Math.max(2, Math.round(totalHomePts * 0.14)),
      awaySaves: Math.max(2, Math.round(totalAwayPts * 0.14)),
      homeXg: Math.round((totalHomePts / 25) * 10) / 10,
      awayXg: Math.round((totalAwayPts / 25) * 10) / 10,
    },
  };
}

function simulateClubTieMatch(
  config: SportConfig,
  homeTeam: LeagueTeam,
  awayTeam: LeagueTeam,
  homeStrength: TeamStrength,
  awayStrength: TeamStrength,
  userIsHome: boolean,
  starters: Athlete[],
  rng: Rng
) {
  const events: MatchEvent[] = [];
  const periodScores: MatchPeriodScore[] = [];
  const scorerCounts = new Map<string, { team: 'home' | 'away'; points: number }>();

  const rubbersCount = config.scoringModel.rubbersCount ?? 5;
  const rubberLabels = config.scoringModel.rubberLabels ?? [
    'Singles #1',
    'Singles #2',
    'Singles #3',
    'Singles #4',
    'Deciding Doubles',
  ];

  let homeRubbers = 0;
  let awayRubbers = 0;

  events.push({
    id: createId('ev', rng),
    clock: 'R1 · S1 0–0',
    period: 1,
    team: 'neutral',
    type: 'kickoff',
    homeScore: 0,
    awayScore: 0,
    text: formatTemplate(rng.pick(config.commentaryTemplates.kickoff), {
      home: homeTeam.name,
      away: awayTeam.name,
    }),
  });

  const avgStarterOvr =
    starters.length > 0
      ? starters.reduce((sum, a) => sum + a.overall, 0) / starters.length
      : 60;

  for (let r = 0; r < rubbersCount; r++) {
    const label = rubberLabels[r] ?? `Rubber ${r + 1}`;
    const userAthlete = starters[r % Math.max(1, starters.length)];
    // Zero-sum per-rubber star variance: top singles ace has an edge while deeper rubbers stay competitive
    const userBoost = userAthlete ? (userAthlete.overall - avgStarterOvr) * 0.005 : 0;

    const baseProb = clamp(
      0.5 +
        (homeStrength.overall - awayStrength.overall) * 0.011 +
        (userIsHome ? userBoost : -userBoost),
      0.28,
      0.72
    );

    const homeWinsRubber = rng.chance(baseProb);
    const straightSets = rng.chance(0.62);
    const s1Loser = rng.int(2, 5);
    const s2Loser = rng.int(3, 6);
    const s1H = homeWinsRubber ? 6 : s1Loser;
    const s1A = homeWinsRubber ? s1Loser : 6;
    const s2H = straightSets
      ? homeWinsRubber
        ? s2Loser === 6
          ? 7
          : 6
        : s2Loser === 6
          ? 5
          : s2Loser
      : homeWinsRubber
        ? 4
        : 6;
    const s2A = straightSets
      ? homeWinsRubber
        ? s2Loser === 6
          ? 5
          : s2Loser
        : s2Loser === 6
          ? 7
          : 6
      : homeWinsRubber
        ? 6
        : 4;
    const s3Loser = rng.int(3, 5);
    const s3H = homeWinsRubber ? 6 : s3Loser;
    const s3A = homeWinsRubber ? s3Loser : 6;

    const s1 = `${s1H}-${s1A}`;
    const s2 = `${s2H}-${s2A}`;
    const s3 = straightSets ? '' : `, ${s3H}-${s3A}`;
    const setScoreStr = `${s1}, ${s2}${s3}`;

    const side: 'home' | 'away' = homeWinsRubber ? 'home' : 'away';
    const oppSide: 'home' | 'away' = homeWinsRubber ? 'away' : 'home';
    const isUserWinner = (homeWinsRubber && userIsHome) || (!homeWinsRubber && !userIsHome);
    const winnerActor =
      isUserWinner && userAthlete
        ? userAthlete.name
        : pickActorName(isUserWinner, starters, 'attack', rng);
    const oppActor = pickActorName(!isUserWinner, starters, 'defense', rng);
    const winTeamName = homeWinsRubber ? homeTeam.name : awayTeam.name;
    const loseTeamName = homeWinsRubber ? awayTeam.name : homeTeam.name;

    // Emit multiple key highlights per set inside this Rubber (Break Points, Set Points, Clutch Saves, Match Point!)
    const s1BreakH = homeWinsRubber ? Math.min(4, s1H - 1) : Math.max(2, s1H - 1);
    const s1BreakA = homeWinsRubber ? Math.max(2, s1A - 1) : Math.min(4, s1A - 1);
    events.push({
      id: createId('ev', rng),
      clock: `R${r + 1} · S1 ${s1BreakH}–${s1BreakA}`,
      period: r + 1,
      team: side,
      type: 'score',
      actorName: winnerActor,
      homeScore: homeRubbers,
      awayScore: awayRubbers,
      text: `${label} · BREAK POINT! ${winnerActor} rips a cross-court winner to break serve (${s1BreakH}–${s1BreakA})!`,
    });

    events.push({
      id: createId('ev', rng),
      clock: `R${r + 1} · S1 ${s1H}–${s1A}`,
      period: r + 1,
      team: side,
      type: 'score',
      actorName: winnerActor,
      homeScore: homeRubbers,
      awayScore: awayRubbers,
      text: `${label} · SET 1! ${winnerActor} fires an ace down the T to seal Set 1 (${s1H}–${s1A}) for ${winTeamName}!`,
    });

    if (straightSets) {
      const s2MidH = Math.max(3, s2H - 1);
      const s2MidA = Math.max(3, s2A - 1);
      events.push({
        id: createId('ev', rng),
        clock: `R${r + 1} · S2 ${s2MidH}–${s2MidA}`,
        period: r + 1,
        team: oppSide,
        type: 'defense',
        actorName: oppActor,
        homeScore: homeRubbers,
        awayScore: awayRubbers,
        text: `${label} · CLUTCH SAVE! ${oppActor} fights off break point with a sharp passing shot down the line (${s2MidH}–${s2MidA})!`,
      });
    } else {
      events.push({
        id: createId('ev', rng),
        clock: `R${r + 1} · S2 ${s2H}–${s2A}`,
        period: r + 1,
        team: oppSide,
        type: 'score',
        actorName: oppActor,
        homeScore: homeRubbers,
        awayScore: awayRubbers,
        text: `${label} · SET 2 FIGHTBACK! ${oppActor} steals Set 2 (${s2H}–${s2A}) for ${loseTeamName} — forcing a deciding 3rd set!`,
      });
      events.push({
        id: createId('ev', rng),
        clock: `R${r + 1} · S3 ${Math.max(3, s3H - 1)}–${Math.max(2, s3A - 1)}`,
        period: r + 1,
        team: side,
        type: 'score',
        actorName: winnerActor,
        homeScore: homeRubbers,
        awayScore: awayRubbers,
        text: `${label} · DECIDING SET BREAK! ${winnerActor} crushes a return winner to seize control in Set 3!`,
      });
    }

    if (homeWinsRubber) homeRubbers += 1;
    else awayRubbers += 1;

    const prev = scorerCounts.get(winnerActor);
    scorerCounts.set(winnerActor, { team: side, points: (prev?.points ?? 0) + 1 });

    periodScores.push({
      label: `R${r + 1}`,
      home: homeWinsRubber ? 1 : 0,
      away: homeWinsRubber ? 0 : 1,
      detail: `${label}: ${setScoreStr}`,
    });

    events.push({
      id: createId('ev', rng),
      clock: `R${r + 1} · MATCH PT`,
      period: r + 1,
      team: side,
      type: 'score',
      actorName: winnerActor,
      points: 1,
      homeScore: homeRubbers,
      awayScore: awayRubbers,
      text: `${label} (${setScoreStr}) — MATCH POINT! ${formatTemplate(rng.pick(config.commentaryTemplates.score), {
        actor: winnerActor,
        team: winTeamName,
        opponent: loseTeamName,
      })}`,
    });
  }

  events.push({
    id: createId('ev', rng),
    clock: 'FT',
    period: rubbersCount,
    team: 'neutral',
    type: 'full_time',
    homeScore: homeRubbers,
    awayScore: awayRubbers,
    text: formatTemplate(rng.pick(config.commentaryTemplates.fullTime), {
      home: homeTeam.name,
      away: awayTeam.name,
      homeScore: homeRubbers,
      awayScore: awayRubbers,
    }),
  });

  const homePossession = clamp(Math.round((homeRubbers / Math.max(1, rubbersCount)) * 100), 30, 70);

  return {
    homeScore: homeRubbers,
    awayScore: awayRubbers,
    overtime: false,
    periodScores,
    events,
    scorerCounts,
    defenseCounts: new Map<string, number>(),
    stats: {
      homePossession,
      awayPossession: 100 - homePossession,
      homeChances: homeRubbers * 12 + rng.int(4, 9),
      awayChances: awayRubbers * 12 + rng.int(4, 9),
      homeSaves: rng.int(4, 10),
      awaySaves: rng.int(4, 10),
      homeXg: Math.round((homeRubbers + 0.4) * 10) / 10,
      awayXg: Math.round((awayRubbers + 0.4) * 10) / 10,
    },
  };
}

export interface SportStatRow {
  label: string;
  h: number;
  a: number;
  suffix: string;
}

/**
 * Maps each sport to accurate native match statistics so non-football matches
 * never display football-only labels like Possession % or Expected (xG).
 */
export function buildSportMatchStatRows(
  match: MatchResult,
  progressPct: number,
  isFinished: boolean
): SportStatRow[] {
  const st = match.stats;
  if (!st) return [];
  const scale = isFinished ? 1 : clamp(progressPct / 100, 0.08, 1);
  const scaleInt = (n: number, min = 0) => Math.max(min, Math.round(n * scale));
  // Deterministic lightweight hash per match ID for secondary stat variety
  let hash = 17;
  for (let i = 0; i < match.id.length; i++) {
    hash = (hash * 31 + match.id.charCodeAt(i)) >>> 0;
  }
  const jitter = (offset: number, span: number) => ((hash >>> offset) % span) - Math.floor(span / 2);

  switch (match.sportId) {
    case 'basketball': {
      const hFg = clamp(Math.round(41 + (st.homePossession - 45) * 0.45 + (match.homeScore - 78) * 0.18), 35, 62);
      const aFg = clamp(Math.round(41 + (st.awayPossession - 45) * 0.45 + (match.awayScore - 78) * 0.18), 35, 62);
      const h3p = clamp(Math.round(31 + (hFg - 44) * 0.55 + jitter(2, 7)), 24, 52);
      const a3p = clamp(Math.round(31 + (aFg - 44) * 0.55 + jitter(5, 7)), 24, 52);
      const hReb = Math.max(24, Math.round(32 + (st.homePossession - 50) * 0.55 + st.homeSaves * 0.7));
      const aReb = Math.max(24, Math.round(32 + (st.awayPossession - 50) * 0.55 + st.awaySaves * 0.7));
      const hAst = Math.max(10, Math.round(match.homeScore * 0.24 + jitter(8, 5)));
      const aAst = Math.max(10, Math.round(match.awayScore * 0.24 + jitter(11, 5)));
      const hDef = Math.max(4, Math.round(st.homeSaves * 1.15 + 3));
      const aDef = Math.max(4, Math.round(st.awaySaves * 1.15 + 3));
      const hTov = clamp(Math.round(14 - (st.homePossession - 50) * 0.2 + jitter(14, 5)), 5, 22);
      const aTov = clamp(Math.round(14 - (st.awayPossession - 50) * 0.2 + jitter(17, 5)), 5, 22);
      return [
        { label: 'FG%', h: hFg, a: aFg, suffix: '%' },
        { label: '3PT%', h: h3p, a: a3p, suffix: '%' },
        { label: 'Rebounds', h: scaleInt(hReb, 1), a: scaleInt(aReb, 1), suffix: '' },
        { label: 'Assists', h: scaleInt(hAst, 1), a: scaleInt(aAst, 1), suffix: '' },
        { label: 'Steals / Blocks', h: scaleInt(hDef, 0), a: scaleInt(aDef, 0), suffix: '' },
        { label: 'Turnovers', h: scaleInt(hTov, 0), a: scaleInt(aTov, 0), suffix: '' },
      ];
    }

    case 'volleyball': {
      const setsPlayed = Math.max(3, match.periodScores.length || 3);
      const hKills = Math.max(18, Math.round(setsPlayed * 11 + (st.homePossession - 50) * 0.35 + match.homeScore * 3));
      const aKills = Math.max(18, Math.round(setsPlayed * 11 + (st.awayPossession - 50) * 0.35 + match.awayScore * 3));
      const hBlocks = Math.max(3, Math.round(st.homeSaves * 1.2 + setsPlayed));
      const aBlocks = Math.max(3, Math.round(st.awaySaves * 1.2 + setsPlayed));
      const hAces = Math.max(1, Math.round(setsPlayed * 1.6 + jitter(3, 4) + match.homeScore * 0.5));
      const aAces = Math.max(1, Math.round(setsPlayed * 1.6 + jitter(6, 4) + match.awayScore * 0.5));
      const hDigs = Math.max(14, Math.round(setsPlayed * 10 + st.homeSaves * 1.6));
      const aDigs = Math.max(14, Math.round(setsPlayed * 10 + st.awaySaves * 1.6));
      const hAtk = clamp(Math.round(32 + (st.homePossession - 48) * 0.65 + (match.homeScore - match.awayScore) * 3), 20, 58);
      const aAtk = clamp(Math.round(32 + (st.awayPossession - 48) * 0.65 + (match.awayScore - match.homeScore) * 3), 20, 58);
      return [
        { label: 'Kills', h: scaleInt(hKills, 1), a: scaleInt(aKills, 1), suffix: '' },
        { label: 'Blocks', h: scaleInt(hBlocks, 0), a: scaleInt(aBlocks, 0), suffix: '' },
        { label: 'Aces', h: scaleInt(hAces, 0), a: scaleInt(aAces, 0), suffix: '' },
        { label: 'Digs', h: scaleInt(hDigs, 1), a: scaleInt(aDigs, 1), suffix: '' },
        { label: 'Attack %', h: hAtk, a: aAtk, suffix: '%' },
      ];
    }

    case 'tennis': {
      const rubbers = Math.max(3, match.periodScores.length || 3);
      const hAces = Math.max(2, Math.round(rubbers * 3.5 + match.homeScore * 2 + jitter(2, 5)));
      const aAces = Math.max(2, Math.round(rubbers * 3.5 + match.awayScore * 2 + jitter(5, 5)));
      const hServe = clamp(Math.round(62 + (st.homePossession - 50) * 0.35 + jitter(7, 6)), 52, 78);
      const aServe = clamp(Math.round(62 + (st.awayPossession - 50) * 0.35 + jitter(10, 6)), 52, 78);
      const hWin = Math.max(12, Math.round(st.homeChances * 0.75));
      const aWin = Math.max(12, Math.round(st.awayChances * 0.75));
      const hUe = Math.max(6, Math.round(rubbers * 5.2 - (st.homePossession - 50) * 0.18 + jitter(12, 5)));
      const aUe = Math.max(6, Math.round(rubbers * 5.2 - (st.awayPossession - 50) * 0.18 + jitter(15, 5)));
      const hBp = Math.max(1, Math.round(match.homeScore * 2.2 + 2));
      const aBp = Math.max(1, Math.round(match.awayScore * 2.2 + 2));
      return [
        { label: 'Aces', h: scaleInt(hAces, 0), a: scaleInt(aAces, 0), suffix: '' },
        { label: '1st Serve %', h: hServe, a: aServe, suffix: '%' },
        { label: 'Winners', h: scaleInt(hWin, 1), a: scaleInt(aWin, 1), suffix: '' },
        { label: 'Unforced Errors', h: scaleInt(hUe, 0), a: scaleInt(aUe, 0), suffix: '' },
        { label: 'Break Points', h: scaleInt(hBp, 0), a: scaleInt(aBp, 0), suffix: '' },
      ];
    }

    case 'handball': {
      const hShots = Math.max(match.homeScore + 6, Math.round(match.homeScore * 1.48 + st.awaySaves * 0.6));
      const aShots = Math.max(match.awayScore + 6, Math.round(match.awayScore * 1.48 + st.homeSaves * 0.6));
      const hSaves = Math.max(4, Math.round(st.homeSaves * 1.4 + 3));
      const aSaves = Math.max(4, Math.round(st.awaySaves * 1.4 + 3));
      const hFast = Math.max(1, Math.round(match.homeScore * 0.18 + jitter(3, 3)));
      const aFast = Math.max(1, Math.round(match.awayScore * 0.18 + jitter(6, 3)));
      const hTov = clamp(Math.round(11 - (st.homePossession - 50) * 0.16 + jitter(9, 4)), 4, 18);
      const aTov = clamp(Math.round(11 - (st.awayPossession - 50) * 0.16 + jitter(12, 4)), 4, 18);
      const hPen = Math.max(1, Math.round(2 + (hash % 4) + (match.homeScore > match.awayScore ? 1 : 0)));
      const aPen = Math.max(1, Math.round(2 + ((hash >>> 4) % 4) + (match.awayScore > match.homeScore ? 1 : 0)));
      return [
        { label: 'Shots', h: scaleInt(hShots, 1), a: scaleInt(aShots, 1), suffix: '' },
        { label: 'Saves', h: scaleInt(hSaves, 0), a: scaleInt(aSaves, 0), suffix: '' },
        { label: 'Fast Breaks', h: scaleInt(hFast, 0), a: scaleInt(aFast, 0), suffix: '' },
        { label: 'Turnovers', h: scaleInt(hTov, 0), a: scaleInt(aTov, 0), suffix: '' },
        { label: '7m Penalties', h: scaleInt(hPen, 0), a: scaleInt(aPen, 0), suffix: '' },
      ];
    }

    case 'water_polo': {
      const hShots = Math.max(match.homeScore + 7, Math.round(match.homeScore * 2.1 + st.awaySaves * 0.9));
      const aShots = Math.max(match.awayScore + 7, Math.round(match.awayScore * 2.1 + st.homeSaves * 0.9));
      const hSaves = Math.max(4, Math.round(st.homeSaves * 1.5 + 3));
      const aSaves = Math.max(4, Math.round(st.awaySaves * 1.5 + 3));
      const hExcl = clamp(Math.round(7 + jitter(2, 5)), 3, 13);
      const aExcl = clamp(Math.round(7 + jitter(5, 5)), 3, 13);
      const hPp = clamp(Math.round(38 + (match.homeScore - match.awayScore) * 4 + jitter(8, 12)), 18, 75);
      const aPp = clamp(Math.round(38 + (match.awayScore - match.homeScore) * 4 + jitter(11, 12)), 18, 75);
      const hSteals = Math.max(2, Math.round(st.homeSaves * 0.8 + 3));
      const aSteals = Math.max(2, Math.round(st.awaySaves * 0.8 + 3));
      return [
        { label: 'Shots', h: scaleInt(hShots, 1), a: scaleInt(aShots, 1), suffix: '' },
        { label: 'Saves', h: scaleInt(hSaves, 0), a: scaleInt(aSaves, 0), suffix: '' },
        { label: 'Exclusions', h: scaleInt(hExcl, 0), a: scaleInt(aExcl, 0), suffix: '' },
        { label: 'Power Play %', h: hPp, a: aPp, suffix: '%' },
        { label: 'Steals', h: scaleInt(hSteals, 0), a: scaleInt(aSteals, 0), suffix: '' },
      ];
    }

    case 'ice_hockey': {
      const hSog = Math.max(match.homeScore + 12, Math.round(22 + st.homeChances * 1.45));
      const aSog = Math.max(match.awayScore + 12, Math.round(22 + st.awayChances * 1.45));
      const hSaves = Math.max(8, aSog - match.awayScore);
      const aSaves = Math.max(8, hSog - match.homeScore);
      const hHits = Math.max(8, Math.round(16 + (st.awayPossession - 45) * 0.35 + jitter(2, 8)));
      const aHits = Math.max(8, Math.round(16 + (st.homePossession - 45) * 0.35 + jitter(6, 8)));
      const hPp = Math.max(1, Math.round(2 + (hash % 4)));
      const aPp = Math.max(1, Math.round(2 + ((hash >>> 3) % 4)));
      const hFo = clamp(Math.round(50 + (st.homePossession - 50) * 0.65 + jitter(9, 6)), 36, 64);
      const aFo = 100 - hFo;
      return [
        { label: 'Shots on Goal', h: scaleInt(hSog, 1), a: scaleInt(aSog, 1), suffix: '' },
        { label: 'Saves', h: scaleInt(hSaves, 0), a: scaleInt(aSaves, 0), suffix: '' },
        { label: 'Hits', h: scaleInt(hHits, 0), a: scaleInt(aHits, 0), suffix: '' },
        { label: 'Power Play', h: scaleInt(hPp, 0), a: scaleInt(aPp, 0), suffix: '' },
        { label: 'Faceoff %', h: hFo, a: aFo, suffix: '%' },
      ];
    }

    case 'football':
    case 'womens_football':
    default:
      return [
        { label: 'Possession %', h: st.homePossession, a: st.awayPossession, suffix: '%' },
        {
          label: 'Chances',
          h: isFinished ? st.homeChances : Math.max(1, Math.round(st.homeChances * scale)),
          a: isFinished ? st.awayChances : Math.max(1, Math.round(st.awayChances * scale)),
          suffix: '',
        },
        {
          label: 'Saves / Stops',
          h: isFinished ? st.homeSaves : Math.round(st.homeSaves * scale),
          a: isFinished ? st.awaySaves : Math.round(st.awaySaves * scale),
          suffix: '',
        },
        {
          label: 'Expected (xG)',
          h: isFinished ? st.homeXg : Math.round(st.homeXg * scale * 10) / 10,
          a: isFinished ? st.awayXg : Math.round(st.awayXg * scale * 10) / 10,
          suffix: '',
        },
      ];
  }
}
