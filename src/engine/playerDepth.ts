import type {
  Athlete,
  AthleteContractTerms,
  SportDivisionState,
  SportId,
  SquadRolePromise,
  TrainingFocus,
} from '../types/game';
import { clamp } from './rng';

export type SixStatKey = TrainingFocus;

export const SIX_STAT_ORDER: SixStatKey[] = [
  'attack',
  'defense',
  'physical',
  'tacticalIQ',
  'technique',
  'mentality',
];

export interface StatLabelSpec {
  short: string;
  full: string;
  detail: string;
  color: string;
  barClass: string;
}

const DEFAULT_STAT_COLORS: Record<SixStatKey, { color: string; barClass: string }> = {
  attack: { color: '#FB7185', barClass: 'bg-rose-400' },
  defense: { color: '#38BDF8', barClass: 'bg-sky-400' },
  physical: { color: '#34D399', barClass: 'bg-emerald-400' },
  tacticalIQ: { color: '#FBBF24', barClass: 'bg-amber-400' },
  technique: { color: '#A78BFA', barClass: 'bg-violet-400' },
  mentality: { color: '#F97316', barClass: 'bg-orange-400' },
};

/**
 * Detailed sport-contextual labels for the 6 unified cross-sport attributes.
 */
export const SPORT_STAT_LABELS: Record<SportId, Record<SixStatKey, StatLabelSpec>> = {
  football: {
    attack: { short: 'ATT', full: 'Finishing & Attack', detail: 'Shot power, off-ball runs & box threat', ...DEFAULT_STAT_COLORS.attack },
    defense: { short: 'DEF', full: 'Tackling & Marking', detail: '1v1 duels, interceptions & aerial cover', ...DEFAULT_STAT_COLORS.defense },
    physical: { short: 'PHY', full: 'Pace & Stamina', detail: 'Sprint burst, balance & 90-min engine', ...DEFAULT_STAT_COLORS.physical },
    tacticalIQ: { short: 'IQ', full: 'Vision & Positioning', detail: 'Spatial awareness, pressing triggers & reads', ...DEFAULT_STAT_COLORS.tacticalIQ },
    technique: { short: 'TEC', full: 'Dribbling & Passing', detail: 'First touch, tight control & through-balls', ...DEFAULT_STAT_COLORS.technique },
    mentality: { short: 'MEN', full: 'Composure & Grit', detail: 'Big-match nerve, leadership & work rate', ...DEFAULT_STAT_COLORS.mentality },
  },
  womens_football: {
    attack: { short: 'ATT', full: 'Finishing & Attack', detail: 'Clinical strikes, movement & box threat', ...DEFAULT_STAT_COLORS.attack },
    defense: { short: 'DEF', full: 'Tackling & Marking', detail: 'Interceptions, timing & defensive cover', ...DEFAULT_STAT_COLORS.defense },
    physical: { short: 'PHY', full: 'Pace & Stamina', detail: 'Acceleration, agility & pressing endurance', ...DEFAULT_STAT_COLORS.physical },
    tacticalIQ: { short: 'IQ', full: 'Vision & Positioning', detail: 'Off-ball lines, tempo control & reads', ...DEFAULT_STAT_COLORS.tacticalIQ },
    technique: { short: 'TEC', full: 'Dribbling & Passing', detail: 'Ball mastery, vision passes & set-piece whip', ...DEFAULT_STAT_COLORS.technique },
    mentality: { short: 'MEN', full: 'Composure & Grit', detail: 'Clutch calm, teamwork & mental resilience', ...DEFAULT_STAT_COLORS.mentality },
  },
  basketball: {
    attack: { short: 'SCO', full: 'Scoring & Finishing', detail: 'Rim finishing, pull-ups & 3PT gravity', ...DEFAULT_STAT_COLORS.attack },
    defense: { short: 'DEF', full: 'Perimeter & Rim D', detail: 'Closeouts, help rotations & rim deterrence', ...DEFAULT_STAT_COLORS.defense },
    physical: { short: 'ATH', full: 'Vertical & Speed', detail: 'Explosive leap, lateral quickness & frame', ...DEFAULT_STAT_COLORS.physical },
    tacticalIQ: { short: 'IQ', full: 'Court Vision & Reads', detail: 'Pick-and-roll reads, spacing & help IQ', ...DEFAULT_STAT_COLORS.tacticalIQ },
    technique: { short: 'HDL', full: 'Shooting & Handles', detail: 'Ball-handling, footwork & silky release', ...DEFAULT_STAT_COLORS.technique },
    mentality: { short: 'CLU', full: 'Clutch & Poise', detail: '4th-quarter composure, FT nerve & hustle', ...DEFAULT_STAT_COLORS.mentality },
  },
  volleyball: {
    attack: { short: 'SPK', full: 'Spiking & Kill Power', detail: 'Cross-court power, line shots & tool plays', ...DEFAULT_STAT_COLORS.attack },
    defense: { short: 'BLK', full: 'Blocking & Digging', detail: 'Net roof timing, pancake digs & coverage', ...DEFAULT_STAT_COLORS.defense },
    physical: { short: 'JMP', full: 'Vertical & Agility', detail: 'Approach jump reach & lateral reaction', ...DEFAULT_STAT_COLORS.physical },
    tacticalIQ: { short: 'IQ', full: 'Reads & Setter IQ', detail: 'Blocker deception, seam reads & positioning', ...DEFAULT_STAT_COLORS.tacticalIQ },
    technique: { short: 'SRV', full: 'Serve & Pass Touch', detail: 'Jump-serve accuracy, reception & soft hands', ...DEFAULT_STAT_COLORS.technique },
    mentality: { short: 'FOC', full: 'Focus & Resilience', detail: 'Deuce-point calm & rally persistence', ...DEFAULT_STAT_COLORS.mentality },
  },
  handball: {
    attack: { short: 'SHT', full: 'Jump Shot & Break', detail: '9m cannon release, fast-break & pivot finish', ...DEFAULT_STAT_COLORS.attack },
    defense: { short: 'BLK', full: '6-0 Block & Steals', detail: 'Contact stops, passing-lane steals & wall', ...DEFAULT_STAT_COLORS.defense },
    physical: { short: 'PWR', full: 'Power & Sprint', detail: 'Body strength, contact balance & counter pace', ...DEFAULT_STAT_COLORS.physical },
    tacticalIQ: { short: 'IQ', full: 'Playmaking & Timing', detail: 'Crossing plays, pivot feeds & 7v6 reads', ...DEFAULT_STAT_COLORS.tacticalIQ },
    technique: { short: 'FNT', full: 'Feints & Wing Touch', detail: 'Spin shots, lobs, 1v1 feints & ball grip', ...DEFAULT_STAT_COLORS.technique },
    mentality: { short: 'GRT', full: 'Grit & 7m Nerve', detail: 'Penalty coolness & physical battle toughness', ...DEFAULT_STAT_COLORS.mentality },
  },
  water_polo: {
    attack: { short: 'SHT', full: 'Perimeter & 2m Shot', detail: 'Skip shots, backhands & center-forward turns', ...DEFAULT_STAT_COLORS.attack },
    defense: { short: 'PRS', full: 'Press & Shot Block', detail: '2m fronting, steals & elevated arm blocks', ...DEFAULT_STAT_COLORS.defense },
    physical: { short: 'SWM', full: 'Eggbeater & Swim', detail: 'Sprint swim-offs, elevation height & endurance', ...DEFAULT_STAT_COLORS.physical },
    tacticalIQ: { short: 'IQ', full: '6-on-5 & Transitions', detail: 'Man-up spacing, counter lanes & shot-clock IQ', ...DEFAULT_STAT_COLORS.tacticalIQ },
    technique: { short: 'CTL', full: 'Ball Control & Lob', detail: 'Wet-ball pump fakes, cross-pool pass & lobs', ...DEFAULT_STAT_COLORS.technique },
    mentality: { short: 'GRT', full: 'Stamina Grit & Calm', detail: 'Underwater composure & late-quarter discipline', ...DEFAULT_STAT_COLORS.mentality },
  },
  tennis: {
    attack: { short: 'WNR', full: 'Forehand & Winners', detail: 'Heavy topspin, inside-out aggression & pace', ...DEFAULT_STAT_COLORS.attack },
    defense: { short: 'RET', full: 'Return & Counter', detail: 'Deep returns, stretch retrieval & passing shots', ...DEFAULT_STAT_COLORS.defense },
    physical: { short: 'FTW', full: 'Footwork & Stamina', detail: 'Split-step speed, court coverage & 5-set legs', ...DEFAULT_STAT_COLORS.physical },
    tacticalIQ: { short: 'IQ', full: 'Point Construction', detail: 'Pattern selection, angle geometry & adaptation', ...DEFAULT_STAT_COLORS.tacticalIQ },
    technique: { short: 'SRV', full: 'Serve & Volley Touch', detail: 'Kick/flat serve precision, slices & drop shots', ...DEFAULT_STAT_COLORS.technique },
    mentality: { short: 'CLU', full: 'Break-Point Nerve', detail: 'Tiebreak ice, reset speed & match toughness', ...DEFAULT_STAT_COLORS.mentality },
  },
  ice_hockey: {
    attack: { short: 'SNP', full: 'Sniping & Forecheck', detail: 'One-timers, wrist shots & net-front tips', ...DEFAULT_STAT_COLORS.attack },
    defense: { short: 'CHK', full: 'Stick Check & Body', detail: 'Gap control, shot blocking & board battles', ...DEFAULT_STAT_COLORS.defense },
    physical: { short: 'SKT', full: 'Skating & Balance', detail: 'Edge acceleration, hits & shift stamina', ...DEFAULT_STAT_COLORS.physical },
    tacticalIQ: { short: 'IQ', full: 'Hockey Sense & Lanes', detail: 'Zone entries, power-play reads & coverage', ...DEFAULT_STAT_COLORS.tacticalIQ },
    technique: { short: 'PCK', full: 'Deking & Tape Pass', detail: 'Stickhandling, sauce passes & faceoff draw', ...DEFAULT_STAT_COLORS.technique },
    mentality: { short: 'GRT', full: 'Playoff Grit & Poise', detail: 'Overtime poise, discipline & clutch compete', ...DEFAULT_STAT_COLORS.mentality },
  },
};

function quickHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Returns all 6 attributes for any athlete, deterministically deriving `technique`
 * and `mentality` for legacy saved players so old saves upgrade seamlessly.
 */
export function getAthleteSixStats(athlete: Athlete): Record<SixStatKey, number> {
  const hash = quickHash(athlete.id + athlete.name);
  const derivedTechnique = clamp(
    Math.round(athlete.attack * 0.45 + athlete.tacticalIQ * 0.4 + athlete.physical * 0.15) +
      ((hash % 7) - 3),
    35,
    99
  );
  const derivedMentality = clamp(
    Math.round(
      athlete.tacticalIQ * 0.48 +
        athlete.defense * 0.27 +
        athlete.attack * 0.25 +
        (athlete.age >= 27 ? 3 : athlete.age <= 20 ? -2 : 0)
    ) +
      (((hash >> 4) % 7) - 3),
    35,
    99
  );
  return {
    attack: athlete.attack,
    defense: athlete.defense,
    physical: athlete.physical,
    tacticalIQ: athlete.tacticalIQ,
    technique: athlete.technique ?? derivedTechnique,
    mentality: athlete.mentality ?? derivedMentality,
  };
}

export interface AthleteFormSummary {
  avgRating: number | null;
  recentRatings: number[];
  modifier: number; // -4 to +4 temporary stat & OVR boost/dip
  label: 'On Fire' | 'Good Form' | 'Steady' | 'Cold' | 'Slump';
  arrow: '↑↑' | '↑' | '→' | '↓' | '↓↓';
  toneClass: string;
  badgeClass: string;
}

/**
 * Computes temporary matchday Form boost/penalty (-4..+4) from an athlete's last 5 match ratings.
 */
export function computeAthleteForm(athlete: Athlete): AthleteFormSummary {
  const recent = (athlete.recentRatings ?? []).slice(-5);
  if (recent.length === 0) {
    return {
      avgRating: null,
      recentRatings: [],
      modifier: 0,
      label: 'Steady',
      arrow: '→',
      toneClass: 'text-slate-300',
      badgeClass: 'border-slate-700 bg-slate-900/80 text-slate-300',
    };
  }
  const avg = Math.round((recent.reduce((s, r) => s + r, 0) / recent.length) * 100) / 100;
  // Require at least 2 matches for extreme +4/-4 so 1 lucky/bad game gives a balanced ±1..2
  const sampleScale = recent.length === 1 ? 0.6 : 1;
  let modifier = 0;
  if (avg >= 8.1) modifier = Math.round(4 * sampleScale);
  else if (avg >= 7.6) modifier = Math.round(3 * sampleScale);
  else if (avg >= 7.2) modifier = Math.max(1, Math.round(2 * sampleScale));
  else if (avg >= 6.85) modifier = 1;
  else if (avg <= 5.3) modifier = -Math.round(4 * sampleScale);
  else if (avg <= 5.7) modifier = -Math.round(3 * sampleScale);
  else if (avg <= 6.05) modifier = -Math.max(1, Math.round(2 * sampleScale));
  else if (avg <= 6.35) modifier = -1;

  if (modifier >= 3) {
    return {
      avgRating: avg,
      recentRatings: recent,
      modifier,
      label: 'On Fire',
      arrow: '↑↑',
      toneClass: 'text-emerald-300',
      badgeClass: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200',
    };
  }
  if (modifier >= 1) {
    return {
      avgRating: avg,
      recentRatings: recent,
      modifier,
      label: 'Good Form',
      arrow: '↑',
      toneClass: 'text-emerald-300',
      badgeClass: 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300',
    };
  }
  if (modifier <= -3) {
    return {
      avgRating: avg,
      recentRatings: recent,
      modifier,
      label: 'Slump',
      arrow: '↓↓',
      toneClass: 'text-rose-300',
      badgeClass: 'border-rose-400/60 bg-rose-500/20 text-rose-200',
    };
  }
  if (modifier <= -1) {
    return {
      avgRating: avg,
      recentRatings: recent,
      modifier,
      label: 'Cold',
      arrow: '↓',
      toneClass: 'text-amber-300',
      badgeClass: 'border-amber-500/40 bg-amber-950/50 text-amber-300',
    };
  }
  return {
    avgRating: avg,
    recentRatings: recent,
    modifier: 0,
    label: 'Steady',
    arrow: '→',
    toneClass: 'text-slate-300',
    badgeClass: 'border-slate-700 bg-slate-900/80 text-slate-300',
  };
}

/**
 * Returns effective 6-stats + effective OVR after applying the player's current Form modifier.
 */
export function getEffectiveAthleteStats(athlete: Athlete): {
  base: Record<SixStatKey, number>;
  effective: Record<SixStatKey, number>;
  form: AthleteFormSummary;
  effectiveOverall: number;
} {
  const base = getAthleteSixStats(athlete);
  const form = computeAthleteForm(athlete);
  const mod = form.modifier;
  const effective: Record<SixStatKey, number> = {
    attack: clamp(base.attack + mod, 35, 99),
    defense: clamp(base.defense + mod, 35, 99),
    physical: clamp(base.physical + Math.round(mod * 0.5), 35, 99),
    tacticalIQ: clamp(base.tacticalIQ + Math.round(mod * 0.75), 35, 99),
    technique: clamp(base.technique + mod, 35, 99),
    mentality: clamp(base.mentality + mod, 35, 99),
  };
  const effectiveOverall = clamp(athlete.overall + mod, 35, 99);
  return { base, effective, form, effectiveOverall };
}

export function getDefaultContractTerms(athlete: Athlete): AthleteContractTerms {
  if (athlete.contract) return athlete.contract;
  const rolePromise: SquadRolePromise =
    athlete.overall >= 76
      ? 'star'
      : athlete.overall >= 63
        ? 'starter'
        : athlete.age <= 20
          ? 'prospect'
          : 'rotation';
  const releaseClause = Math.max(
    60_000,
    Math.round((athlete.marketValue * (athlete.age <= 22 ? 1.8 : 1.45)) / 5000) * 5000
  );
  return {
    rolePromise,
    releaseClause,
    signingBonus: Math.round((athlete.wage * 2) / 1000) * 1000,
    goalBonus: Math.round((athlete.wage * 0.15) / 500) * 500,
  };
}

export interface SatisfactionFactor {
  label: string;
  tone: 'positive' | 'neutral' | 'negative';
  detail: string;
}

export interface SatisfactionReport {
  score: number; // 0-100
  status: 'Delighted' | 'Happy' | 'Content' | 'Concerned' | 'Unsettled';
  transferRequested: boolean;
  toneClass: string;
  factors: SatisfactionFactor[];
}

export function getRolePromiseLabel(role: SquadRolePromise): string {
  switch (role) {
    case 'star':
      return 'Star Player';
    case 'starter':
      return 'Regular Starter';
    case 'rotation':
      return 'Squad Rotation';
    case 'prospect':
      return 'Youth Prospect';
  }
}

/**
 * Evaluates a player's happiness with the manager, playing time, contract, and coaching setup.
 */
export function computeSatisfactionBreakdown(
  athlete: Athlete,
  division: SportDivisionState | undefined,
  coachLevel: number
): SatisfactionReport {
  const contract = getDefaultContractTerms(athlete);
  const isStarter = division ? division.starterIds.includes(athlete.id) : true;
  const benched = athlete.benchedStreak ?? 0;
  const factors: SatisfactionFactor[] = [];

  // 1. Playing time vs promised squad role
  if (athlete.onLoan) {
    factors.push({
      label: 'Playing Time',
      tone: 'positive',
      detail: `Gaining regular minutes on loan at ${athlete.loanClubName ?? 'partner club'}`,
    });
  } else if (isStarter) {
    factors.push({
      label: 'Playing Time',
      tone: 'positive',
      detail: `Starting matches (${getRolePromiseLabel(contract.rolePromise)})`,
    });
  } else if (contract.rolePromise === 'star' && benched >= 1) {
    factors.push({
      label: 'Playing Time',
      tone: 'negative',
      detail: `Benched ${benched}× despite Star Player promise`,
    });
  } else if (contract.rolePromise === 'starter' && benched >= 2) {
    factors.push({
      label: 'Playing Time',
      tone: 'negative',
      detail: `Frustrated by ${benched} straight matches on the bench`,
    });
  } else {
    factors.push({
      label: 'Playing Time',
      tone: 'neutral',
      detail: `Accepting ${getRolePromiseLabel(contract.rolePromise)} role`,
    });
  }

  // 2. Coaching & Management
  if (coachLevel >= 3) {
    factors.push({
      label: 'Coaching Staff',
      tone: 'positive',
      detail: 'Impressed by elite coaching & tactical clarity',
    });
  } else if (coachLevel >= 1) {
    factors.push({
      label: 'Coaching Staff',
      tone: 'neutral',
      detail: 'Respects the current coaching setup',
    });
  } else {
    factors.push({
      label: 'Coaching Staff',
      tone: 'negative',
      detail: 'Wants a stronger Head Coach / backroom staff',
    });
  }

  // 3. Form & Locker Room Morale
  const form = computeAthleteForm(athlete);
  if (form.modifier >= 2 || athlete.morale >= 82) {
    factors.push({
      label: 'Dressing Room',
      tone: 'positive',
      detail: form.modifier >= 2 ? `Thriving in ${form.label} (${form.avgRating?.toFixed(1)} avg)` : 'High morale with teammates',
    });
  } else if (athlete.morale < 58 || form.modifier <= -2) {
    factors.push({
      label: 'Dressing Room',
      tone: 'negative',
      detail: form.modifier <= -2 ? 'Low confidence after recent poor ratings' : 'Struggling for dressing-room motivation',
    });
  } else {
    factors.push({
      label: 'Dressing Room',
      tone: 'neutral',
      detail: 'Settled within the squad',
    });
  }

  // 4. Contract & Wages
  const expectedWage = Math.round(1200 + Math.pow(Math.max(1, athlete.overall - 45), 1.92) * 28);
  const wageRatio = athlete.wage / Math.max(1, expectedWage);
  if ((athlete.contractSeasons ?? 2) <= 1 && athlete.overall >= 70) {
    factors.push({
      label: 'Contract',
      tone: 'negative',
      detail: 'Final season of deal — weighing offers elsewhere',
    });
  } else if (wageRatio < 0.78) {
    factors.push({
      label: 'Contract',
      tone: 'negative',
      detail: 'Feels underpaid relative to current ability',
    });
  } else {
    factors.push({
      label: 'Contract',
      tone: 'positive',
      detail: `Happy with ${athlete.contractSeasons ?? 2}S deal`,
    });
  }

  const baseScore =
    athlete.satisfaction ??
    clamp(
      Math.round(athlete.morale * 0.75 + 16 + coachLevel * 2 - (isStarter ? 0 : benched * 6)),
      20,
      98
    );
  const transferRequested = Boolean(athlete.transferRequested) || baseScore < 35;

  const status: SatisfactionReport['status'] =
    baseScore >= 82
      ? 'Delighted'
      : baseScore >= 66
        ? 'Happy'
        : baseScore >= 50
          ? 'Content'
          : baseScore >= 35
            ? 'Concerned'
            : 'Unsettled';

  const toneClass =
    baseScore >= 66
      ? 'text-emerald-300'
      : baseScore >= 50
        ? 'text-sky-300'
        : baseScore >= 35
          ? 'text-amber-300'
          : 'text-rose-400';

  return { score: baseScore, status, transferRequested, toneClass, factors };
}

/**
 * Updates an athlete's Form history, benched streak, and Satisfaction after a match.
 * Returns the updated athlete plus an optional urgent inbox alert if they hand in a transfer request.
 */
export function updateAthleteFormAndSatisfaction(
  athlete: Athlete,
  opts: {
    played: boolean;
    matchRating?: number;
    teamWon: boolean;
    teamLost: boolean;
    coachLevel: number;
  }
): { athlete: Athlete; newTransferRequest: boolean } {
  const contract = getDefaultContractTerms(athlete);
  const nextRatings =
    opts.matchRating !== undefined
      ? [...(athlete.recentRatings ?? []), Math.round(opts.matchRating * 10) / 10].slice(-5)
      : athlete.recentRatings ?? [];

  const nextBenched = athlete.onLoan
    ? 0
    : opts.played
      ? 0
      : (athlete.benchedStreak ?? 0) + 1;

  let satDelta = 0;
  if (opts.teamWon) satDelta += 3;
  else if (opts.teamLost) satDelta -= 3;

  if (opts.played) {
    satDelta += contract.rolePromise === 'star' || contract.rolePromise === 'starter' ? 3 : 2;
    if (opts.matchRating !== undefined) {
      if (opts.matchRating >= 7.8) satDelta += 3;
      else if (opts.matchRating <= 5.8) satDelta -= 3;
    }
  } else if (!athlete.onLoan) {
    if (contract.rolePromise === 'star') satDelta -= 9;
    else if (contract.rolePromise === 'starter') satDelta -= nextBenched >= 2 ? 7 : 3;
    else if (contract.rolePromise === 'rotation') satDelta -= nextBenched >= 4 ? 3 : 0;
  }

  satDelta += opts.coachLevel >= 3 ? 2 : opts.coachLevel === 0 ? -1 : 0;

  const prevSat = athlete.satisfaction ?? clamp(Math.round(athlete.morale * 0.8 + 14), 35, 92);
  const nextSat = clamp(prevSat + satDelta, 12, 100);
  const wasRequested = Boolean(athlete.transferRequested);
  const nowRequested = nextSat < 35 ? true : nextSat >= 56 ? false : wasRequested;

  return {
    athlete: {
      ...athlete,
      recentRatings: nextRatings,
      benchedStreak: nextBenched,
      satisfaction: nextSat,
      transferRequested: nowRequested,
      transferListed: nowRequested ? true : athlete.transferListed,
      askingPrice:
        nowRequested && !athlete.askingPrice
          ? Math.max(20_000, Math.round((athlete.marketValue * 0.95) / 5000) * 5000)
          : athlete.askingPrice,
      contract,
    },
    newTransferRequest: !wasRequested && nowRequested,
  };
}
