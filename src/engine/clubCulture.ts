import { getSportConfig } from '../data/sports';
import type {
  CampusDirectiveId,
  CampusDirectiveState,
  FacilityId,
  FranchiseState,
  MatchResult,
  SportId,
  SupporterPulseState,
  SupporterPulseTier,
} from '../types/game';
import { clamp } from './rng';
import type { SportStatRow } from './matchSimulator';

// -----------------------------------------------------------------------------
// 1. SUPPORTER PULSE & CROSS-SPORT "SOCIETY SURGE"
// -----------------------------------------------------------------------------

export const SOCIETY_SURGE_DURATION_MS = 24 * 60 * 60_000; // 24 hours

export interface SupporterPulseMeta {
  tier: SupporterPulseTier;
  label: string;
  shortLabel: string;
  badgeClass: string;
  audioMultiplier: number; // Scales crowd ambience & cheer volume safely
  homeEdgePct: number; // Subtle base home atmosphere boost (%)
}

export const SUPPORTER_PULSE_TIERS: Record<SupporterPulseTier, SupporterPulseMeta> = {
  calm: {
    tier: 'calm',
    label: 'Calm',
    shortLabel: 'Calm',
    badgeClass: 'border-slate-500/40 bg-slate-800/75 text-slate-200',
    audioMultiplier: 1.0,
    homeEdgePct: 0,
  },
  energized: {
    tier: 'energized',
    label: 'Energized',
    shortLabel: 'Energized',
    badgeClass: 'border-sky-400/45 bg-sky-500/20 text-sky-200',
    audioMultiplier: 1.15,
    homeEdgePct: 0.75,
  },
  electric: {
    tier: 'electric',
    label: 'Electric',
    shortLabel: 'Electric',
    badgeClass: 'border-amber-400/55 bg-amber-500/20 text-amber-200',
    audioMultiplier: 1.3,
    homeEdgePct: 1.4,
  },
  fever_pitch: {
    tier: 'fever_pitch',
    label: 'Fever Pitch',
    shortLabel: 'Fever Pitch',
    badgeClass: 'border-orange-400/70 bg-gradient-to-r from-amber-500/30 to-orange-500/30 text-amber-100',
    audioMultiplier: 1.45,
    homeEdgePct: 2.0,
  },
};

export function resolvePulseTierFromScore(score: number): SupporterPulseTier {
  if (score >= 78) return 'fever_pitch';
  if (score >= 54) return 'electric';
  if (score >= 28) return 'energized';
  return 'calm';
}

export function getFanPlazaPulseFloor(fanPlazaLevel: number): number {
  return clamp(Math.max(0, fanPlazaLevel - 1) * 4, 0, 32);
}

/**
 * Initializes Supporter Pulse cleanly for new clubs OR existing mid-season saves.
 */
export function createInitialSupporterPulse(
  now: number,
  fanPlazaLevel = 1,
  currentWinStreak = 0
): SupporterPulseState {
  const floor = getFanPlazaPulseFloor(fanPlazaLevel);
  const score = clamp(Math.max(floor, 18 + currentWinStreak * 12 + (fanPlazaLevel - 1) * 4), 10, 100);
  return {
    score,
    tier: resolvePulseTierFromScore(score),
    surgeActiveUntil: null,
    lastUpdatedAt: now,
  };
}

export interface ResolvedSupporterPulse {
  state: SupporterPulseState;
  meta: SupporterPulseMeta;
  surgeActive: boolean;
  surgeRemainingMs: number;
  surgeSourceName: string | null;
  gateBonusPct: number; // +10% to +15% cross-sport gate income when Society Surge is active
  crowdMomentumPct: number; // +1.5% to +2.5% cross-sport home momentum
}

export function resolveSupporterPulse(
  franchise: FranchiseState,
  now: number
): ResolvedSupporterPulse {
  const fanPlazaLvl = franchise.facilities?.commercial_plaza?.level ?? 1;
  const raw =
    franchise.supporterPulse ??
    createInitialSupporterPulse(now, fanPlazaLvl, franchise.clubRecords?.currentWinStreak ?? 0);
  const floor = getFanPlazaPulseFloor(fanPlazaLvl);
  const score = clamp(Math.max(floor, raw.score), 0, 100);
  const tier = resolvePulseTierFromScore(score);
  const surgeRemainingMs =
    raw.surgeActiveUntil && raw.surgeActiveUntil > now ? raw.surgeActiveUntil - now : 0;
  const surgeActive = surgeRemainingMs > 0;
  const gateBonusPct = surgeActive ? clamp(10 + Math.floor(fanPlazaLvl / 3), 10, 15) : 0;
  const crowdMomentumPct = surgeActive ? clamp(1.5 + Math.floor(fanPlazaLvl / 5) * 0.5, 1.5, 2.5) : 0;
  const surgeSourceName =
    surgeActive && raw.surgeSourceSport ? getSportConfig(raw.surgeSourceSport).shortName : null;

  return {
    state: {
      ...raw,
      score,
      tier,
    },
    meta: SUPPORTER_PULSE_TIERS[tier],
    surgeActive,
    surgeRemainingMs,
    surgeSourceName,
    gateBonusPct,
    crowdMomentumPct,
  };
}

/**
 * Computes Society Surge bonuses for a specific target sport division.
 * By design, Society Surge ripples across ALL OTHER divisions (cross-sport club synergy).
 */
export function getSocietySurgeModifiers(
  franchise: FranchiseState,
  targetSportId: SportId,
  now: number
): {
  activeForSport: boolean;
  gateMultiplier: number;
  gateBonusPct: number;
  homeMomentumBonus: number;
  pulseHomeBonus: number;
  sourceSportName: string | null;
  reason: string | null;
} {
  const resolved = resolveSupporterPulse(franchise, now);
  const sourceSport = resolved.state.surgeSourceSport;
  const activeForSport =
    resolved.surgeActive && Boolean(sourceSport) && sourceSport !== targetSportId;

  return {
    activeForSport,
    gateMultiplier: activeForSport ? 1 + resolved.gateBonusPct / 100 : 1,
    gateBonusPct: activeForSport ? resolved.gateBonusPct : 0,
    homeMomentumBonus: activeForSport ? resolved.crowdMomentumPct / 100 : 0,
    pulseHomeBonus: resolved.meta.homeEdgePct / 100,
    sourceSportName: activeForSport ? resolved.surgeSourceName : null,
    reason: activeForSport ? resolved.state.surgeReason ?? null : null,
  };
}

export function applyMatchToSupporterPulse(
  franchise: FranchiseState,
  opts: {
    sportId: SportId;
    outcome: 'win' | 'draw' | 'loss';
    userIsHome: boolean;
    isDerby?: boolean;
    isCupWin?: boolean;
    newWinStreak: number;
    now: number;
  }
): { pulse: SupporterPulseState; triggeredSurge: boolean } {
  const fanPlazaLvl = franchise.facilities?.commercial_plaza?.level ?? 1;
  const current = resolveSupporterPulse(franchise, opts.now).state;
  const floor = getFanPlazaPulseFloor(fanPlazaLvl);

  let delta = 0;
  if (opts.outcome === 'win') {
    delta = opts.userIsHome ? 13 : 9;
    if (opts.isDerby) delta += 10;
    if (opts.isCupWin) delta += 12;
    if (opts.newWinStreak >= 3) delta += 6;
  } else if (opts.outcome === 'draw') {
    delta = opts.userIsHome ? -2 : 2;
  } else {
    // Higher Fan Plaza cushions pulse drops slightly
    const cushion = Math.min(4, Math.floor(fanPlazaLvl / 3));
    delta = -(opts.userIsHome ? 12 : 8) + cushion;
  }

  const nextScore = clamp(Math.max(floor, current.score + delta), 0, 100);
  const nextTier = resolvePulseTierFromScore(nextScore);

  const qualifiesForSurge =
    opts.outcome === 'win' && (Boolean(opts.isDerby) || Boolean(opts.isCupWin) || opts.newWinStreak >= 3);

  let surgeActiveUntil =
    current.surgeActiveUntil && current.surgeActiveUntil > opts.now
      ? current.surgeActiveUntil
      : null;
  let surgeSourceSport = surgeActiveUntil ? current.surgeSourceSport : undefined;
  let surgeReason = surgeActiveUntil ? current.surgeReason : undefined;

  if (qualifiesForSurge) {
    surgeActiveUntil = opts.now + SOCIETY_SURGE_DURATION_MS;
    surgeSourceSport = opts.sportId;
    const sportShort = getSportConfig(opts.sportId).shortName;
    surgeReason = opts.isCupWin
      ? `${sportShort} Cup Knockout Win`
      : opts.isDerby
        ? `${sportShort} Rivalry Triumph`
        : `${sportShort} ${opts.newWinStreak}-Win Streak`;
  }

  return {
    triggeredSurge: qualifiesForSurge,
    pulse: {
      score: nextScore,
      tier: nextTier,
      surgeActiveUntil,
      surgeSourceSport,
      surgeReason,
      lastUpdatedAt: opts.now,
    },
  };
}

// -----------------------------------------------------------------------------
// 2. WEEKLY CAMPUS "HQ DIRECTIVE" (Cross-Sport Resource Allocation)
// -----------------------------------------------------------------------------

export const HQ_DIRECTIVE_COOLDOWN_MS = 24 * 60 * 60_000; // Once per game-week (24h real-time; instant in Dev Fast Mode)

export interface HqDirectiveSpec {
  id: CampusDirectiveId;
  facilityId: FacilityId;
  title: string;
  facilityLabel: string;
  shortTag: string;
  summary: string;
  accentClass: string;
  getBonusLabel: (facilityLevel: number) => string;
}

export const HQ_DIRECTIVE_ORDER: CampusDirectiveId[] = [
  'recovery_priority',
  'match_prep_focus',
  'prospect_spotlight',
];

export const HQ_DIRECTIVE_SPECS: Record<CampusDirectiveId, HqDirectiveSpec> = {
  recovery_priority: {
    id: 'recovery_priority',
    facilityId: 'medical_lab',
    title: 'Recovery Priority',
    facilityLabel: 'Medical Lab',
    shortTag: 'Recovery',
    summary: 'Allocates cryo & physio bays so the chosen division recovers extra condition between fixtures.',
    accentClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    getBonusLabel: (lvl) => `+${4 + Math.min(6, Math.floor(lvl * 0.5))}% post-match condition recovery`,
  },
  match_prep_focus: {
    id: 'match_prep_focus',
    facilityId: 'analytics_hub',
    title: 'Match Prep Focus',
    facilityLabel: 'Analytics Hub',
    shortTag: 'Match Prep',
    summary: 'Dedicates video analysts to one division for sharper tactical familiarity and cohesion.',
    accentClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
    getBonusLabel: (lvl) =>
      `+${(2 + Math.min(1.5, Math.floor(lvl / 3) * 0.5)).toFixed(1)}% tactical cohesion edge`,
  },
  prospect_spotlight: {
    id: 'prospect_spotlight',
    facilityId: 'youth_academy',
    title: 'Prospect Spotlight',
    facilityLabel: 'Youth Academy',
    shortTag: 'U21 Growth',
    summary: 'Directs specialist academy coaches to accelerate U21 match XP and training breakthroughs.',
    accentClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    getBonusLabel: (lvl) =>
      `+${25 + Math.min(25, lvl * 3)}% U21 training breakthrough & match growth`,
  },
};

export interface ActiveDirectiveEffects {
  active: boolean;
  directiveId: CampusDirectiveId | null;
  extraConditionRecovery: number; // Applied post-match for recovery_priority
  matchPrepEdge: number; // Applied to user match strength (0.02..0.035) for match_prep_focus
  extraCohesionGain: number; // +2 post-match cohesion for match_prep_focus
  u21GrowthChanceBonus: number; // +0.25..+0.50 bonus U21 breakthrough chance
  label: string | null;
}

export function getActiveDirectiveEffects(
  franchise: FranchiseState,
  sportId: SportId
): ActiveDirectiveEffects {
  const dir = franchise.hqDirective;
  if (!dir || dir.targetSportId !== sportId) {
    return {
      active: false,
      directiveId: null,
      extraConditionRecovery: 0,
      matchPrepEdge: 0,
      extraCohesionGain: 0,
      u21GrowthChanceBonus: 0,
      label: null,
    };
  }

  const spec = HQ_DIRECTIVE_SPECS[dir.directiveId];
  const facLvl = franchise.facilities?.[spec.facilityId]?.level ?? 1;

  if (dir.directiveId === 'recovery_priority') {
    const extraCond = 4 + Math.min(6, Math.floor(facLvl * 0.5));
    return {
      active: true,
      directiveId: dir.directiveId,
      extraConditionRecovery: extraCond,
      matchPrepEdge: 0,
      extraCohesionGain: 0,
      u21GrowthChanceBonus: 0,
      label: `Medical Directive (+${extraCond}% Recovery)`,
    };
  }

  if (dir.directiveId === 'match_prep_focus') {
    const edgePct = 2 + Math.min(1.5, Math.floor(facLvl / 3) * 0.5);
    return {
      active: true,
      directiveId: dir.directiveId,
      extraConditionRecovery: 0,
      matchPrepEdge: edgePct / 100,
      extraCohesionGain: 2,
      u21GrowthChanceBonus: 0,
      label: `Analytics Directive (+${edgePct.toFixed(1)}% Prep)`,
    };
  }

  const growthBonus = 0.25 + Math.min(0.25, facLvl * 0.03);
  return {
    active: true,
    directiveId: dir.directiveId,
    extraConditionRecovery: 0,
    matchPrepEdge: 0,
    extraCohesionGain: 0,
    u21GrowthChanceBonus: growthBonus,
    label: `Academy Directive (U21 Spotlight)`,
  };
}

export function assignHqDirective(
  state: FranchiseState,
  directiveId: CampusDirectiveId,
  targetSportId: SportId,
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  if (!state.unlockedSports.includes(targetSportId)) {
    return { ok: false, reason: 'Unlock that sport division first.', state };
  }

  const existing = state.hqDirective;
  if (
    existing &&
    existing.directiveId === directiveId &&
    existing.targetSportId === targetSportId
  ) {
    return { ok: false, reason: 'This HQ Directive is already active on that division.', state };
  }

  if (!state.devFastMode && existing && existing.nextChangeAt > now) {
    const mins = Math.max(1, Math.ceil((existing.nextChangeAt - now) / 60_000));
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    const waitLabel = hrs > 0 ? `${hrs}h ${remMins}m` : `${mins}m`;
    return {
      ok: false,
      reason: `Weekly HQ Directive locked for ${waitLabel}.`,
      state,
    };
  }

  const nextDirective: CampusDirectiveState = {
    directiveId,
    targetSportId,
    assignedAt: now,
    nextChangeAt: state.devFastMode ? now : now + HQ_DIRECTIVE_COOLDOWN_MS,
  };

  return {
    ok: true,
    state: {
      ...state,
      hqDirective: nextDirective,
      updatedAt: now,
    },
  };
}

// -----------------------------------------------------------------------------
// 3. POST-MATCH TACTICAL BREAKDOWN ("MATCH DESK ANALYSIS" — ALL 7 SPORTS)
// -----------------------------------------------------------------------------

export interface MatchDeskBullet {
  category: 'Tactical Edge' | 'Condition & Depth' | 'Decisive Factor';
  tone: 'positive' | 'warning' | 'neutral';
  text: string;
}

export interface MatchDeskReport {
  bullets: [MatchDeskBullet, MatchDeskBullet, MatchDeskBullet];
  recommendedAction: {
    kind: 'tactics' | 'rotate';
    label: string;
  } | null;
}

export function buildMatchDeskAnalysis(
  match: MatchResult,
  statRows: SportStatRow[],
  liveContext?: {
    subsMade?: number;
    shoutsUsed?: number;
    formationName?: string;
    avgCondition?: number;
  }
): MatchDeskReport {
  const meta = match.matchDeskMeta;
  const userIsHome = match.userIsHome;
  const userScore = userIsHome ? match.homeScore : match.awayScore;
  const oppScore = userIsHome ? match.awayScore : match.homeScore;
  const won = userScore > oppScore;
  const lost = userScore < oppScore;

  const findRow = (labelPart: string) =>
    statRows.find((r) => r.label.toLowerCase().includes(labelPart.toLowerCase()));
  const uVal = (row?: SportStatRow) => (row ? (userIsHome ? row.h : row.a) : 0);
  const oVal = (row?: SportStatRow) => (row ? (userIsHome ? row.a : row.h) : 0);

  const formationTag = liveContext?.formationName ?? meta?.usedFormationName ?? 'your setup';
  const subsMade = liveContext?.subsMade ?? meta?.subsMade ?? 0;
  const shoutsUsed = liveContext?.shoutsUsed ?? meta?.shoutsUsed ?? 0;
  const avgCond = liveContext?.avgCondition ?? meta?.avgStarterCondition ?? 82;

  // --- BULLET 1: TACTICAL EDGE (Sport-accurate real telemetry) ---
  let tacticalText = '';
  let tacticalTone: MatchDeskBullet['tone'] = won ? 'positive' : lost ? 'warning' : 'neutral';

  switch (match.sportId) {
    case 'basketball': {
      const fg = findRow('FG%');
      const tp = findRow('3PT%');
      const tov = findRow('Turnover');
      const uFg = uVal(fg);
      const oFg = oVal(fg);
      const u3 = uVal(tp);
      const o3 = oVal(tp);
      const uTov = uVal(tov);
      const oTov = oVal(tov);
      if (u3 - o3 >= 5) {
        tacticalText = `${formationTag} stretched the floor — ${u3}% from 3PT vs ${o3}% opened driving lanes (${uFg}% FG).`;
        tacticalTone = 'positive';
      } else if (uFg < oFg - 3) {
        tacticalText = `Shot efficiency lagged (${uFg}% FG vs ${oFg}%, ${uTov} turnovers) — tighten paint protection or adjust spacing.`;
        tacticalTone = 'warning';
      } else {
        tacticalText = `Half-court discipline in ${formationTag} yielded ${uFg}% FG and forced ${oTov} rival turnovers.`;
        tacticalTone = uFg >= oFg ? 'positive' : 'neutral';
      }
      break;
    }

    case 'volleyball': {
      const kills = findRow('Kills');
      const blocks = findRow('Blocks');
      const atk = findRow('Attack %');
      const uK = uVal(kills);
      const oK = oVal(kills);
      const uB = uVal(blocks);
      const oB = oVal(blocks);
      const uAtk = uVal(atk);
      if (uB > oB + 2) {
        tacticalText = `Front-row wall dominated the net (${uB} blocks vs ${oB}) while converting ${uK} kills at ${uAtk}% attack efficiency.`;
        tacticalTone = 'positive';
      } else if (uK < oK) {
        tacticalText = `Rival out-killed you ${oK}–${uK} (${uAtk}% attack efficiency) — test a faster tempo or wider wing setting.`;
        tacticalTone = 'warning';
      } else {
        tacticalText = `${formationTag} produced ${uK} kills (${uAtk}% attack %) and ${uB} net blocks across ${match.periodScores.length} sets.`;
        tacticalTone = won ? 'positive' : 'neutral';
      }
      break;
    }

    case 'tennis': {
      const serve = findRow('1st Serve');
      const aces = findRow('Aces');
      const bp = findRow('Break Points');
      const uSrv = uVal(serve);
      const oSrv = oVal(serve);
      const uAces = uVal(aces);
      const uBp = uVal(bp);
      if (uSrv >= oSrv && uBp >= oVal(bp)) {
        tacticalText = `Dominant service games (${uSrv}% 1st serve, ${uAces} aces) paired with ${uBp} break-point chances controlled the tie.`;
        tacticalTone = 'positive';
      } else if (lost) {
        tacticalText = `Return pressure fell short (${uSrv}% 1st serve vs ${oSrv}%, ${uBp} break points) — try switching court posture.`;
        tacticalTone = 'warning';
      } else {
        tacticalText = `Clean baseline rhythm delivered ${uSrv}% 1st serves and ${uAces} aces in ${formationTag}.`;
        tacticalTone = 'neutral';
      }
      break;
    }

    case 'handball': {
      const fb = findRow('Fast Breaks');
      const saves = findRow('Saves');
      const shots = findRow('Shots');
      const uFb = uVal(fb);
      const uSv = uVal(saves);
      const oSv = oVal(saves);
      if (uFb >= oVal(fb) + 2) {
        tacticalText = `Transition pace in ${formationTag} tore through the backcourt (${uFb} fast breaks, ${uVal(shots)} shots).`;
        tacticalTone = 'positive';
      } else if (uSv < oSv - 2) {
        tacticalText = `Opposing keeper out-saved yours ${oSv}–${uSv} — tighten the 6m defensive wall to cut clear looks.`;
        tacticalTone = 'warning';
      } else {
        tacticalText = `Structured 6m play generated ${uVal(shots)} shots, ${uFb} fast breaks, and ${uSv} goalkeeper stops.`;
        tacticalTone = won ? 'positive' : 'neutral';
      }
      break;
    }

    case 'water_polo': {
      const pp = findRow('Power Play');
      const saves = findRow('Saves');
      const steals = findRow('Steals');
      const uPp = uVal(pp);
      const oPp = oVal(pp);
      if (uPp > oPp + 5) {
        tacticalText = `Clinical 6-on-5 man-up execution (${uPp}% power play vs ${oPp}%) plus ${uVal(steals)} steals swung the pool.`;
        tacticalTone = 'positive';
      } else if (uPp < oPp - 5) {
        tacticalText = `Man-up conversion lagged (${uPp}% vs ${oPp}% power play) — adjust pressing depth to draw cleaner exclusions.`;
        tacticalTone = 'warning';
      } else {
        tacticalText = `Perimeter defense logged ${uVal(saves)} saves and ${uVal(steals)} steals with ${uPp}% man-up conversion.`;
        tacticalTone = won ? 'positive' : 'neutral';
      }
      break;
    }

    case 'ice_hockey': {
      const sog = findRow('Shots on Goal');
      const fo = findRow('Faceoff');
      const pp = findRow('Power Play');
      const uSog = uVal(sog);
      const oSog = oVal(sog);
      const uFo = uVal(fo);
      if (uSog > oSog + 4) {
        tacticalText = `${formationTag} forecheck tilted the ice (${uSog}–${oSog} SOG, ${uFo}% faceoffs, ${uVal(pp)} power plays).`;
        tacticalTone = 'positive';
      } else if (uSog < oSog - 4) {
        tacticalText = `Outshot ${oSog}–${uSog} (${uFo}% faceoffs) — consider switching neutral-zone posture to limit zone entries.`;
        tacticalTone = 'warning';
      } else {
        tacticalText = `Balanced blue-line structure posted ${uSog} shots on goal and ${uFo}% faceoff control in ${formationTag}.`;
        tacticalTone = won ? 'positive' : 'neutral';
      }
      break;
    }

    case 'football':
    case 'womens_football':
    default: {
      const poss = findRow('Possession');
      const chances = findRow('Chances');
      const xg = findRow('Expected');
      const uPoss = uVal(poss);
      const uCh = uVal(chances);
      const oCh = oVal(chances);
      const uXg = uVal(xg);
      const oXg = oVal(xg);
      const shoutSuffix = shoutsUsed > 0 ? ` (${shoutsUsed} touchline shout${shoutsUsed > 1 ? 's' : ''})` : '';
      if (meta?.tacticCounterActive) {
        tacticalText = `${formationTag} countered their shape${shoutSuffix} — ${uPoss}% possession and ${uXg} xG vs ${oXg} xG.`;
        tacticalTone = 'positive';
      } else if (meta?.oppCounterActive || uXg < oXg - 0.5) {
        tacticalText = `Rival shape out-created you (${oCh}–${uCh} chances, ${oXg} vs ${uXg} xG) — tweak pressing or formation next match.`;
        tacticalTone = 'warning';
      } else {
        tacticalText = `${formationTag} produced ${uCh} chances (${uXg} xG) on ${uPoss}% ball control${shoutSuffix}.`;
        tacticalTone = uXg >= oXg ? 'positive' : 'neutral';
      }
      break;
    }
  }

  // --- BULLET 2: CONDITION & DEPTH (Late-period swing, fatigue & subs) ---
  const periods = match.periodScores ?? [];
  const lastPeriod = periods[periods.length - 1];
  const lastUserPts = lastPeriod ? (userIsHome ? lastPeriod.home : lastPeriod.away) : 0;
  const lastOppPts = lastPeriod ? (userIsHome ? lastPeriod.away : lastPeriod.home) : 0;
  const fadedLate = Boolean(lastPeriod && lastOppPts > lastUserPts);
  const surgedLate = Boolean(lastPeriod && lastUserPts > lastOppPts);

  let conditionText = '';
  let conditionTone: MatchDeskBullet['tone'] = 'neutral';
  const fatigueFlagged = avgCond < 72 || (fadedLate && lost && subsMade === 0);

  if (avgCond < 72) {
    conditionText = `Heavy legs showed (avg starter condition ${Math.round(avgCond)}%)${fadedLate ? ` and conceded the final frame (${lastUserPts}–${lastOppPts})` : ''} — rotate fresh bench players.`;
    conditionTone = 'warning';
  } else if (subsMade > 0 && surgedLate) {
    conditionText = `Smart rotation: ${subsMade} fresh sub${subsMade > 1 ? 's' : ''} helped lock down the closing frame (${lastUserPts}–${lastOppPts}).`;
    conditionTone = 'positive';
  } else if (fadedLate && lost) {
    conditionText = `Lost grip in the final frame (${lastUserPts}–${lastOppPts})${subsMade === 0 ? ' with no bench subs used' : ''} — fresher depth late can protect leads.`;
    conditionTone = 'warning';
  } else if (surgedLate) {
    conditionText = `Strong conditioning (${Math.round(avgCond)}% avg) powered a decisive closing period (${lastUserPts}–${lastOppPts}).`;
    conditionTone = 'positive';
  } else {
    conditionText = `Squad held steady at ${Math.round(avgCond)}% avg condition${subsMade > 0 ? ` across ${subsMade} substitution${subsMade > 1 ? 's' : ''}` : ''}.`;
    conditionTone = 'neutral';
  }

  // --- BULLET 3: DECISIVE FACTOR (MOTM / standout athlete + turning-point period) ---
  const ratings = [...(match.playerRatings ?? [])].sort((a, b) => b.rating - a.rating);
  const standout = ratings.find((r) => r.isMotm) ?? ratings[0];
  let bestPeriodLabel = '';
  let biggestSwing = -1;
  for (const ps of periods) {
    const uP = userIsHome ? ps.home : ps.away;
    const oP = userIsHome ? ps.away : ps.home;
    const swing = Math.abs(uP - oP);
    if (swing > biggestSwing) {
      biggestSwing = swing;
      bestPeriodLabel = `${ps.label} (${uP}–${oP})`;
    }
  }

  let decisiveText = '';
  if (standout) {
    const contribParts: string[] = [];
    if (standout.goalsOrPoints > 0) {
      contribParts.push(
        match.sportId === 'basketball' || match.sportId === 'volleyball'
          ? `${standout.goalsOrPoints} pts`
          : match.sportId === 'tennis'
            ? `${standout.goalsOrPoints} rubber${standout.goalsOrPoints > 1 ? 's' : ''}`
            : `${standout.goalsOrPoints} goal${standout.goalsOrPoints > 1 ? 's' : ''}`
      );
    }
    if (standout.stops > 0) {
      contribParts.push(`${standout.stops} key stop${standout.stops > 1 ? 's' : ''}`);
    }
    const contribStr = contribParts.length > 0 ? ` (${contribParts.join(', ')})` : '';
    const surgeTag =
      meta?.societySurgeActive && meta.societySurgeSourceSport
        ? ` · ${getSportConfig(meta.societySurgeSourceSport).shortName} Society Surge lifted the stands`
        : '';
    decisiveText = `${standout.name} led your side with a ${standout.rating.toFixed(1)} rating${contribStr}${bestPeriodLabel ? `; turning point in ${bestPeriodLabel}` : ''}${surgeTag}.`;
  } else {
    decisiveText = bestPeriodLabel
      ? `Decisive momentum swing occurred in ${bestPeriodLabel}.`
      : won
        ? 'Clinical finishing in key moments secured the result.'
        : 'Fine margins in decisive possessions separated the two clubs.';
  }

  // Contextual shortcut CTA (only when actionable!)
  let recommendedAction: MatchDeskReport['recommendedAction'] = null;
  if (fatigueFlagged) {
    recommendedAction = { kind: 'rotate', label: 'Rotate Squad' };
  } else if (tacticalTone === 'warning' || meta?.oppCounterActive || lost) {
    recommendedAction = { kind: 'tactics', label: 'Adjust Tactics' };
  }

  return {
    bullets: [
      { category: 'Tactical Edge', tone: tacticalTone, text: tacticalText },
      { category: 'Condition & Depth', tone: conditionTone, text: conditionText },
      { category: 'Decisive Factor', tone: won ? 'positive' : 'neutral', text: decisiveText },
    ],
    recommendedAction,
  };
}
