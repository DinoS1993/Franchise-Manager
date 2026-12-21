import type {
  Athlete,
  AthleteRarity,
  DivisionTactics,
  FormationPreset,
  SpecialAbilityId,
  SportId,
  SubstitutionRules,
} from '../types/game';

/**
 * Authentic, real-world substitution & timeout rules per sport.
 */
export const SPORT_SUB_RULES: Record<SportId, SubstitutionRules> = {
  football: {
    maxSubs: 5,
    allowReEntry: false,
    timeoutsPerMatch: 0,
    ruleSummary: 'FIFA Rule: Max 5 substitutions · Subbed-off players cannot re-enter',
  },
  womens_football: {
    maxSubs: 5,
    allowReEntry: false,
    timeoutsPerMatch: 0,
    ruleSummary: 'FIFA Rule: Max 5 substitutions · Subbed-off players cannot re-enter',
  },
  basketball: {
    maxSubs: null,
    allowReEntry: true,
    timeoutsPerMatch: 3,
    ruleSummary: 'FIBA/NBA Rule: Unlimited rolling rotations (re-entry allowed) · 3 Timeouts',
  },
  volleyball: {
    maxSubs: 6,
    allowReEntry: true,
    timeoutsPerMatch: 2,
    ruleSummary: 'FIVB Rule: Up to 6 rotations per match + Libero swaps · 2 Timeouts',
  },
  handball: {
    maxSubs: null,
    allowReEntry: true,
    timeoutsPerMatch: 3,
    ruleSummary: 'IHF Rule: Unlimited rolling offense/defense line swaps · 3 Team Timeouts',
  },
  water_polo: {
    maxSubs: null,
    allowReEntry: true,
    timeoutsPerMatch: 2,
    ruleSummary: 'World Aquatics: Unlimited rolling swimming rotations · 2 Timeouts',
  },
  ice_hockey: {
    maxSubs: null,
    allowReEntry: true,
    timeoutsPerMatch: 1,
    ruleSummary: 'IIHF/NHL Rule: Unlimited rolling line shifts · 1 Timeout',
  },
  tennis: {
    maxSubs: 0,
    allowReEntry: false,
    timeoutsPerMatch: 0,
    ruleSummary: 'Davis Cup Tie: Pre-tie singles & doubles order locked (no mid-rubber subs)',
  },
};

export const SPORT_FORMATIONS: Record<SportId, FormationPreset[]> = {
  football: [
    {
      id: '4-3-3',
      name: '4-3-3 Wing Attack',
      description: 'Wide forwards stretch the backline with dynamic midfield triangles.',
      attackMod: 4,
      defenseMod: 0,
      controlMod: 2,
      slots: [
        { label: 'GK', x: 8, y: 50 },
        { label: 'LB', x: 24, y: 16 },
        { label: 'CB', x: 22, y: 39 },
        { label: 'CB', x: 22, y: 61 },
        { label: 'RB', x: 24, y: 84 },
        { label: 'CM', x: 48, y: 26 },
        { label: 'CDM', x: 42, y: 50 },
        { label: 'CM', x: 48, y: 74 },
        { label: 'LW', x: 74, y: 18 },
        { label: 'ST', x: 82, y: 50 },
        { label: 'RW', x: 74, y: 82 },
      ],
    },
    {
      id: '4-2-3-1',
      name: '4-2-3-1 Control',
      description: 'Double pivot shields the defense while a #10 dictates tempo.',
      attackMod: 2,
      defenseMod: 2,
      controlMod: 4,
      slots: [
        { label: 'GK', x: 8, y: 50 },
        { label: 'LB', x: 24, y: 16 },
        { label: 'CB', x: 22, y: 39 },
        { label: 'CB', x: 22, y: 61 },
        { label: 'RB', x: 24, y: 84 },
        { label: 'CDM', x: 40, y: 36 },
        { label: 'CDM', x: 40, y: 64 },
        { label: 'LAM', x: 62, y: 20 },
        { label: 'CAM', x: 64, y: 50 },
        { label: 'RAM', x: 62, y: 80 },
        { label: 'ST', x: 83, y: 50 },
      ],
    },
    {
      id: '4-4-2',
      name: '4-4-2 Classic Counter',
      description: 'Compact twin banks of four feeding a lethal strike partnership.',
      attackMod: 3,
      defenseMod: 2,
      controlMod: 1,
      slots: [
        { label: 'GK', x: 8, y: 50 },
        { label: 'LB', x: 24, y: 16 },
        { label: 'CB', x: 22, y: 39 },
        { label: 'CB', x: 22, y: 61 },
        { label: 'RB', x: 24, y: 84 },
        { label: 'LM', x: 50, y: 16 },
        { label: 'CM', x: 48, y: 39 },
        { label: 'CM', x: 48, y: 61 },
        { label: 'RM', x: 50, y: 84 },
        { label: 'ST', x: 78, y: 37 },
        { label: 'ST', x: 78, y: 63 },
      ],
    },
    {
      id: '3-5-2',
      name: '3-5-2 Wingback Overload',
      description: 'Dominates midfield possession with relentless overlapping wingbacks.',
      attackMod: 3,
      defenseMod: -1,
      controlMod: 5,
      slots: [
        { label: 'GK', x: 8, y: 50 },
        { label: 'CB', x: 22, y: 26 },
        { label: 'CB', x: 20, y: 50 },
        { label: 'CB', x: 22, y: 74 },
        { label: 'LWB', x: 48, y: 12 },
        { label: 'CM', x: 46, y: 35 },
        { label: 'CDM', x: 40, y: 50 },
        { label: 'CM', x: 46, y: 65 },
        { label: 'RWB', x: 48, y: 88 },
        { label: 'ST', x: 79, y: 36 },
        { label: 'ST', x: 79, y: 64 },
      ],
    },
    {
      id: '5-3-2',
      name: '5-3-2 Fortress Block',
      description: 'Five-man defensive wall built to frustrate elite attacking clubs.',
      attackMod: -2,
      defenseMod: 6,
      controlMod: 1,
      slots: [
        { label: 'GK', x: 8, y: 50 },
        { label: 'LWB', x: 28, y: 12 },
        { label: 'CB', x: 21, y: 31 },
        { label: 'CB', x: 19, y: 50 },
        { label: 'CB', x: 21, y: 69 },
        { label: 'RWB', x: 28, y: 88 },
        { label: 'CM', x: 48, y: 28 },
        { label: 'CDM', x: 44, y: 50 },
        { label: 'CM', x: 48, y: 72 },
        { label: 'ST', x: 76, y: 38 },
        { label: 'ST', x: 76, y: 62 },
      ],
    },
  ],
  womens_football: [], // Populated below from football
  basketball: [
    {
      id: '5-out-pace',
      name: '5-Out Pace & Space',
      description: 'Maximizes 3-point spacing and driving lanes around the arc.',
      attackMod: 5,
      defenseMod: -1,
      controlMod: 2,
      slots: [
        { label: 'PG', x: 46, y: 50 },
        { label: 'SG', x: 62, y: 18 },
        { label: 'SF', x: 62, y: 82 },
        { label: 'PF', x: 80, y: 22 },
        { label: 'C', x: 74, y: 64 },
      ],
    },
    {
      id: 'pick-and-roll',
      name: 'Euro Pick & Roll',
      description: 'High-IQ ball-screen reads with balanced rim protection.',
      attackMod: 3,
      defenseMod: 2,
      controlMod: 4,
      slots: [
        { label: 'PG', x: 52, y: 50 },
        { label: 'SG', x: 64, y: 18 },
        { label: 'SF', x: 78, y: 84 },
        { label: 'PF', x: 76, y: 26 },
        { label: 'C', x: 66, y: 55 },
      ],
    },
    {
      id: '2-3-zone',
      name: '2-3 Paint Fortress',
      description: 'Packs the paint to shut down drives and dominate defensive rebounds.',
      attackMod: -1,
      defenseMod: 5,
      controlMod: 2,
      slots: [
        { label: 'PG', x: 34, y: 34 },
        { label: 'SG', x: 34, y: 66 },
        { label: 'SF', x: 20, y: 18 },
        { label: 'PF', x: 20, y: 82 },
        { label: 'C', x: 18, y: 50 },
      ],
    },
    {
      id: 'full-press',
      name: 'Full-Court Press',
      description: 'Relentless traps force turnovers & fast breaks at higher stamina cost.',
      attackMod: 4,
      defenseMod: 3,
      controlMod: -2,
      slots: [
        { label: 'PG', x: 68, y: 35 },
        { label: 'SG', x: 68, y: 65 },
        { label: 'SF', x: 52, y: 24 },
        { label: 'PF', x: 52, y: 76 },
        { label: 'C', x: 32, y: 50 },
      ],
    },
  ],
  volleyball: [
    {
      id: '5-1-pro',
      name: '5-1 Pro System',
      description: 'One elite setter orchestrates quick middle & pipe attacks.',
      attackMod: 4,
      defenseMod: 2,
      controlMod: 3,
      slots: [
        { label: 'S', x: 65, y: 76 },
        { label: 'OH1', x: 68, y: 22 },
        { label: 'MB1', x: 72, y: 50 },
        { label: 'OPP', x: 34, y: 76 },
        { label: 'OH2', x: 32, y: 24 },
        { label: 'L/MB', x: 28, y: 50 },
      ],
    },
    {
      id: '6-2-power',
      name: '6-2 Double Hitter',
      description: 'Always keeps three front-row attackers at the net.',
      attackMod: 5,
      defenseMod: 1,
      controlMod: 1,
      slots: [
        { label: 'S/OPP', x: 66, y: 78 },
        { label: 'OH1', x: 68, y: 22 },
        { label: 'MB1', x: 72, y: 50 },
        { label: 'S2', x: 30, y: 74 },
        { label: 'OH2', x: 30, y: 26 },
        { label: 'MB2', x: 24, y: 50 },
      ],
    },
  ],
  handball: [
    {
      id: '6-0-wall',
      name: '6-0 European Wall',
      description: 'Classic compact 6-meter line defense with rapid wing breaks.',
      attackMod: 2,
      defenseMod: 5,
      controlMod: 2,
      slots: [
        { label: 'GK', x: 10, y: 50 },
        { label: 'LW', x: 42, y: 12 },
        { label: 'LB', x: 58, y: 28 },
        { label: 'CB', x: 64, y: 50 },
        { label: 'RB', x: 58, y: 72 },
        { label: 'RW', x: 42, y: 88 },
        { label: 'PIV', x: 78, y: 50 },
      ],
    },
    {
      id: '5-1-spear',
      name: '5-1 Active Press',
      description: 'Point defender disrupts opposing playmakers to spark fast breaks.',
      attackMod: 4,
      defenseMod: 3,
      controlMod: 1,
      slots: [
        { label: 'GK', x: 10, y: 50 },
        { label: 'LW', x: 52, y: 12 },
        { label: 'LB', x: 64, y: 30 },
        { label: 'CB', x: 50, y: 50 },
        { label: 'RB', x: 64, y: 70 },
        { label: 'RW', x: 52, y: 88 },
        { label: 'PIV', x: 80, y: 50 },
      ],
    },
  ],
  water_polo: [
    {
      id: 'm-zone',
      name: 'M-Zone Umbrella',
      description: 'Drops onto 2-meter center forward and launches counter-swims.',
      attackMod: 2,
      defenseMod: 4,
      controlMod: 3,
      slots: [
        { label: 'GK', x: 10, y: 50 },
        { label: 'CD', x: 32, y: 50 },
        { label: 'DR1', x: 56, y: 16 },
        { label: 'DR2', x: 64, y: 34 },
        { label: 'DR3', x: 64, y: 66 },
        { label: 'DR4', x: 56, y: 84 },
        { label: 'CF', x: 80, y: 50 },
      ],
    },
    {
      id: 'full-press-wp',
      name: 'Olympic Full Press',
      description: 'Aggressive tight marking across the pool to force shot-clock errors.',
      attackMod: 4,
      defenseMod: 3,
      controlMod: 1,
      slots: [
        { label: 'GK', x: 10, y: 50 },
        { label: 'CD', x: 38, y: 50 },
        { label: 'DR1', x: 64, y: 15 },
        { label: 'DR2', x: 70, y: 35 },
        { label: 'DR3', x: 70, y: 65 },
        { label: 'DR4', x: 64, y: 85 },
        { label: 'CF', x: 84, y: 50 },
      ],
    },
  ],
  tennis: [
    {
      id: 'all-court',
      name: 'All-Court Pressure',
      description: 'Balanced baseline consistency with opportunistic net approaches.',
      attackMod: 3,
      defenseMod: 3,
      controlMod: 3,
      slots: [
        { label: 'S1', x: 26, y: 24 },
        { label: 'S2', x: 26, y: 76 },
        { label: 'S3', x: 46, y: 50 },
        { label: 'DBL', x: 64, y: 50 },
      ],
    },
    {
      id: 'serve-volley',
      name: 'Serve & Volley Blitz',
      description: 'Attacks the net early to shorten points and pressure returners.',
      attackMod: 5,
      defenseMod: 1,
      controlMod: 2,
      slots: [
        { label: 'S1', x: 42, y: 26 },
        { label: 'S2', x: 42, y: 74 },
        { label: 'S3', x: 56, y: 50 },
        { label: 'DBL', x: 72, y: 50 },
      ],
    },
  ],
  ice_hockey: [
    {
      id: '1-2-2-forecheck',
      name: '1-2-2 Forecheck',
      description: 'High-pressure puck pursuit in the offensive zone.',
      attackMod: 4,
      defenseMod: 2,
      controlMod: 3,
      slots: [
        { label: 'G', x: 10, y: 50 },
        { label: 'LD', x: 34, y: 30 },
        { label: 'RD', x: 34, y: 70 },
        { label: 'LW', x: 68, y: 20 },
        { label: 'C', x: 74, y: 50 },
        { label: 'RW', x: 68, y: 80 },
      ],
    },
    {
      id: 'neutral-trap',
      name: '1-3-1 Neutral Trap',
      description: 'Clamps down the blue line and punishes turnovers on the break.',
      attackMod: 1,
      defenseMod: 5,
      controlMod: 3,
      slots: [
        { label: 'G', x: 10, y: 50 },
        { label: 'LD', x: 28, y: 34 },
        { label: 'RD', x: 28, y: 66 },
        { label: 'LW', x: 52, y: 20 },
        { label: 'C', x: 56, y: 50 },
        { label: 'RW', x: 52, y: 80 },
      ],
    },
  ],
};

SPORT_FORMATIONS.womens_football = SPORT_FORMATIONS.football;

export function getDefaultDetailedTactics(sportId: SportId): DivisionTactics {
  const formations = SPORT_FORMATIONS[sportId];
  return {
    formation: formations[0]?.id ?? 'balanced',
    mentality: 'balanced',
    passing: 'mixed',
    pressing: 'medium',
    focusZone: 'balanced',
  };
}

export function getFormationPreset(sportId: SportId, formationId?: string): FormationPreset {
  const list = SPORT_FORMATIONS[sportId];
  return list.find((f) => f.id === formationId) ?? list[0];
}

export function getAthleteRarity(overall: number): {
  tier: AthleteRarity;
  label: string;
  badgeClass: string;
} {
  if (overall >= 94) {
    return { tier: 'legend', label: 'HOF Legend', badgeClass: 'bg-amber-400/25 text-amber-200 border-amber-400/60' };
  }
  if (overall >= 88) {
    return { tier: 'world_class', label: 'World Class', badgeClass: 'bg-cyan-400/20 text-cyan-200 border-cyan-400/50' };
  }
  if (overall >= 80) {
    return { tier: 'elite', label: 'Elite', badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50' };
  }
  if (overall >= 70) {
    return { tier: 'gold', label: 'Gold', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
  }
  if (overall >= 60) {
    return { tier: 'silver', label: 'Silver', badgeClass: 'bg-slate-400/20 text-slate-200 border-slate-400/40' };
  }
  return { tier: 'bronze', label: 'Bronze', badgeClass: 'bg-orange-700/25 text-orange-300 border-orange-500/35' };
}

export const SPECIAL_ABILITY_META: Record<
  SpecialAbilityId,
  { label: string; desc: string }
> = {
  clinical_finisher: { label: 'Clinical Finisher', desc: '+6% scoring conversion inside the box' },
  playmaker: { label: 'Playmaker', desc: '+5% team tempo & assist creation' },
  defensive_wall: { label: 'Defensive Wall', desc: '+6% blocks, interceptions & tackles' },
  clutch_shooter: { label: 'Clutch Shooter', desc: '+8% scoring efficiency in final periods' },
  set_piece_master: { label: 'Set-Piece Master', desc: 'Extra danger on corners, free kicks & power plays' },
  iron_lungs: { label: 'Iron Lungs', desc: '40% slower in-match stamina drain' },
  shot_stopper: { label: 'Shot Stopper', desc: '+8% goalkeeper save percentage' },
};

export function pickDefaultAbilityForPosition(pos: string): SpecialAbilityId {
  const upper = pos.toUpperCase();
  if (upper === 'GK' || upper === 'G') return 'shot_stopper';
  if (['DEF', 'CD', 'D', 'MB', 'C'].includes(upper)) return 'defensive_wall';
  if (['MID', 'PG', 'S', 'CB'].includes(upper)) return 'playmaker';
  if (['SG', 'S1', 'S2', 'W', 'OH'].includes(upper)) return 'clutch_shooter';
  return 'clinical_finisher';
}

export function getEffectiveCondition(athlete: Athlete): number {
  return athlete.condition ?? 92;
}
