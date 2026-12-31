import type {
  Athlete,
  AthleteRarity,
  DivisionTactics,
  FormationPreset,
  MatchResult,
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
    ruleSummary: 'Pro Football Rule: Max 5 substitutions · Subbed-off players cannot re-enter',
  },
  womens_football: {
    maxSubs: 5,
    allowReEntry: false,
    timeoutsPerMatch: 0,
    ruleSummary: 'Pro Football Rule: Max 5 substitutions · Subbed-off players cannot re-enter',
  },
  basketball: {
    maxSubs: null,
    allowReEntry: true,
    timeoutsPerMatch: 3,
    ruleSummary: 'Pro Hoops Rule: Unlimited rolling rotations (re-entry allowed) · 3 Timeouts',
  },
  volleyball: {
    maxSubs: 6,
    allowReEntry: true,
    timeoutsPerMatch: 2,
    ruleSummary: 'Pro Court Rule: Up to 6 rotations per match + Libero swaps · 2 Timeouts',
  },
  handball: {
    maxSubs: null,
    allowReEntry: true,
    timeoutsPerMatch: 3,
    ruleSummary: 'Pro Handball Rule: Unlimited rolling offense/defense line swaps · 3 Team Timeouts',
  },
  water_polo: {
    maxSubs: null,
    allowReEntry: true,
    timeoutsPerMatch: 2,
    ruleSummary: 'Aquatic Rule: Unlimited rolling swimming rotations · 2 Timeouts',
  },
  ice_hockey: {
    maxSubs: null,
    allowReEntry: true,
    timeoutsPerMatch: 1,
    ruleSummary: 'Pro Ice Rule: Unlimited rolling line shifts · 1 Timeout',
  },
  tennis: {
    maxSubs: 0,
    allowReEntry: false,
    timeoutsPerMatch: 0,
    ruleSummary: 'Club Team Tie: Pre-tie singles & doubles order locked (no mid-rubber subs)',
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
      name: '4-4-2 Counter',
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
      name: '3-5-2 Wingbacks',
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
      name: '5-3-2 Fortress',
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
      name: '5-Out Spacing',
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
      name: '6-0 Euro Wall',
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
      name: 'Full-Pool Press',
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
      name: 'All-Court Press',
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
      name: 'Serve & Volley',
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
      name: '1-3-1 Trap',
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
    tempo: 'balanced',
    transition: 'balanced',
    autoManage: false,
  };
}

export function getFormationPreset(sportId: SportId, formationId?: string): FormationPreset {
  const list = SPORT_FORMATIONS[sportId];
  return list.find((f) => f.id === formationId) ?? list[0];
}

/**
 * Maps a tactical formation slot label (e.g. 'LB', 'CDM', 'LW', 'DR1', 'MB1') to the ordered
 * list of natural Athlete.position codes for that sport.
 */
export function getSlotPreferredPositions(sportId: SportId, slotLabel: string): string[] {
  const label = slotLabel.toUpperCase();
  if (sportId === 'football' || sportId === 'womens_football') {
    if (label === 'GK') return ['GK'];
    if (label === 'LB' || label === 'CB' || label === 'RB' || label === 'LWB' || label === 'RWB') {
      return ['DEF'];
    }
    if (
      label === 'CDM' ||
      label === 'CM' ||
      label === 'LM' ||
      label === 'RM' ||
      label === 'CAM' ||
      label === 'LAM' ||
      label === 'RAM'
    ) {
      return ['MID'];
    }
    if (label === 'LW' || label === 'RW' || label === 'ST' || label === 'CF') {
      return ['FWD'];
    }
    return [label];
  }

  if (sportId === 'basketball') {
    return [label];
  }

  if (sportId === 'volleyball') {
    if (label === 'S') return ['S'];
    if (label === 'S/OPP' || label === 'S2') return ['S', 'OPP'];
    if (label === 'OPP') return ['OPP'];
    if (label.startsWith('OH')) return ['OH'];
    if (label.startsWith('MB')) return ['MB'];
    if (label === 'L/MB') return ['MB', 'OH'];
    return [label];
  }

  if (sportId === 'handball') {
    if (label === 'GK') return ['GK'];
    if (label === 'LW' || label === 'RW') return ['WING'];
    if (label === 'LB' || label === 'CB' || label === 'RB') return ['BACK'];
    if (label === 'PIV') return ['PIV'];
    return [label];
  }

  if (sportId === 'water_polo') {
    if (label === 'GK') return ['GK'];
    if (label === 'CD') return ['CD'];
    if (label === 'CF') return ['CF'];
    if (label.startsWith('DR')) return ['DR'];
    return [label];
  }

  if (sportId === 'ice_hockey') {
    if (label === 'G') return ['G'];
    if (label === 'LD' || label === 'RD' || label === 'D') return ['D'];
    if (label === 'C') return ['C'];
    if (label === 'LW' || label === 'RW' || label === 'W') return ['W'];
    return [label];
  }

  // tennis (S1, S2, S3, DBL) and fallback
  return [label];
}

export function isAthleteNaturalForSlot(
  sportId: SportId,
  athletePosition: string,
  slotLabel: string
): boolean {
  const preferred = getSlotPreferredPositions(sportId, slotLabel);
  return preferred.includes(athletePosition.toUpperCase());
}

/**
 * Reorders an existing set of starter IDs to match a formation's natural position slots,
 * keeping starters who already sit in a matching primary slot in place whenever possible.
 */
export function alignStarterIdsToFormation(
  sportId: SportId,
  roster: Athlete[],
  starterIds: string[],
  formationId?: string
): string[] {
  const formation = getFormationPreset(sportId, formationId);
  if (!formation || formation.slots.length === 0) return starterIds;

  const byId = new Map(roster.map((a) => [a.id, a]));
  const uniqueStarters: Athlete[] = [];
  const seen = new Set<string>();
  for (const id of starterIds) {
    if (seen.has(id)) continue;
    const ath = byId.get(id);
    if (ath) {
      uniqueStarters.push(ath);
      seen.add(id);
    }
  }
  if (uniqueStarters.length === 0) return starterIds;

  const slots = formation.slots;
  const assigned: (string | null)[] = Array(slots.length).fill(null);
  const used = new Set<string>();

  // Pass 1: keep starters already sitting in a slot matching their primary natural position
  for (let i = 0; i < slots.length && i < starterIds.length; i++) {
    const id = starterIds[i];
    const ath = byId.get(id);
    if (!ath || used.has(id)) continue;
    const primary = getSlotPreferredPositions(sportId, slots[i].label)[0];
    if (primary && ath.position.toUpperCase() === primary) {
      assigned[i] = id;
      used.add(id);
    }
  }

  // Pass 2: assign highest-OVR remaining starter matching primary natural position
  for (let i = 0; i < slots.length; i++) {
    if (assigned[i]) continue;
    const primary = getSlotPreferredPositions(sportId, slots[i].label)[0];
    if (!primary) continue;
    const candidate = uniqueStarters
      .filter((a) => !used.has(a.id) && a.position.toUpperCase() === primary)
      .sort((a, b) => b.overall - a.overall)[0];
    if (candidate) {
      assigned[i] = candidate.id;
      used.add(candidate.id);
    }
  }

  // Pass 3: assign highest-OVR remaining starter matching any secondary preferred position
  for (let i = 0; i < slots.length; i++) {
    if (assigned[i]) continue;
    const preferred = getSlotPreferredPositions(sportId, slots[i].label);
    const candidate = uniqueStarters
      .filter((a) => !used.has(a.id) && preferred.includes(a.position.toUpperCase()))
      .sort((a, b) => b.overall - a.overall)[0];
    if (candidate) {
      assigned[i] = candidate.id;
      used.add(candidate.id);
    }
  }

  // Pass 4: fill any remaining empty slots with remaining unused starters
  const remaining = uniqueStarters.filter((a) => !used.has(a.id));
  let remIdx = 0;
  for (let i = 0; i < slots.length; i++) {
    if (!assigned[i] && remIdx < remaining.length) {
      assigned[i] = remaining[remIdx].id;
      used.add(remaining[remIdx].id);
      remIdx++;
    }
  }

  const ordered = assigned.filter((id): id is string => id !== null);
  while (remIdx < remaining.length) {
    ordered.push(remaining[remIdx].id);
    remIdx++;
  }
  return ordered;
}

export function isAthleteUnavailable(athlete: Athlete): boolean {
  return Boolean(
    athlete.onLoan || (athlete.injuredMatches ?? 0) > 0 || (athlete.suspendedMatches ?? 0) > 0
  );
}

/**
 * Selects the best available (non-loaned, non-injured, non-suspended) starting lineup for the
 * active formation, placing each chosen athlete directly into their natural formation slot.
 */
export function pickBestFormationStarterIds(
  sportId: SportId,
  roster: Athlete[],
  formationId?: string
): string[] {
  const formation = getFormationPreset(sportId, formationId);
  const fullyAvailable = roster.filter((a) => !isAthleteUnavailable(a));
  const nonLoaned = roster.filter((a) => !a.onLoan);
  const pool =
    fullyAvailable.length >= formation.slots.length
      ? fullyAvailable
      : nonLoaned.length >= formation.slots.length
        ? nonLoaned
        : roster;

  const score = (a: Athlete) => a.overall * 0.8 + (a.condition ?? 90) * 0.2;
  const slots = formation.slots;
  const assigned: (string | null)[] = Array(slots.length).fill(null);
  const used = new Set<string>();

  // Pass 1: primary natural position match
  for (let i = 0; i < slots.length; i++) {
    const primary = getSlotPreferredPositions(sportId, slots[i].label)[0];
    if (!primary) continue;
    const candidate = pool
      .filter((a) => !used.has(a.id) && a.position.toUpperCase() === primary)
      .sort((a, b) => score(b) - score(a) || b.overall - a.overall)[0];
    if (candidate) {
      assigned[i] = candidate.id;
      used.add(candidate.id);
    }
  }

  // Pass 2: secondary preferred position match
  for (let i = 0; i < slots.length; i++) {
    if (assigned[i]) continue;
    const preferred = getSlotPreferredPositions(sportId, slots[i].label);
    const candidate = pool
      .filter((a) => !used.has(a.id) && preferred.includes(a.position.toUpperCase()))
      .sort((a, b) => score(b) - score(a) || b.overall - a.overall)[0];
    if (candidate) {
      assigned[i] = candidate.id;
      used.add(candidate.id);
    }
  }

  // Pass 3: fill any remaining slots with best remaining athlete
  for (let i = 0; i < slots.length; i++) {
    if (assigned[i]) continue;
    const candidate = pool
      .filter((a) => !used.has(a.id))
      .sort((a, b) => score(b) - score(a) || b.overall - a.overall)[0];
    if (candidate) {
      assigned[i] = candidate.id;
      used.add(candidate.id);
    }
  }

  return assigned.filter((id): id is string => id !== null);
}

export interface SwapRecommendations {
  /** Starter slot indices on the pitch that naturally fit the selected player */
  naturalSlotIndices: number[];
  /** Best recommended starter slot index on the pitch for the selected player */
  bestSlotIndex: number | null;
  /** Available bench athlete IDs that naturally fit the selected starter's pitch slot */
  naturalBenchIds: string[];
  /** Best recommended bench athlete ID to bring into the selected starter's slot */
  bestBenchId: string | null;
}

/**
 * Computes natural-position fit highlights and the single best recommended swap target
 * whenever a manager selects a bench player or a starter on the tactics pitch.
 */
export function getSwapRecommendations(
  sportId: SportId,
  roster: Athlete[],
  starterIds: string[],
  selectedAthleteId: string | null,
  formationId?: string
): SwapRecommendations {
  const empty: SwapRecommendations = {
    naturalSlotIndices: [],
    bestSlotIndex: null,
    naturalBenchIds: [],
    bestBenchId: null,
  };
  if (!selectedAthleteId) return empty;

  const byId = new Map(roster.map((a) => [a.id, a]));
  const selected = byId.get(selectedAthleteId);
  if (!selected || selected.onLoan) return empty;

  const slots = getFormationPreset(sportId, formationId).slots;
  const effScore = (a: Athlete) => a.overall * 0.8 + getEffectiveCondition(a) * 0.2;
  const selectedStarterIdx = starterIds.indexOf(selectedAthleteId);

  // Case 1: Bench player selected -> highlight natural pitch slots & suggest weakest/out-of-position starter there
  if (selectedStarterIdx === -1) {
    if (isAthleteUnavailable(selected)) return empty;
    const naturalSlotIndices: number[] = [];
    for (let i = 0; i < slots.length && i < starterIds.length; i++) {
      if (isAthleteNaturalForSlot(sportId, selected.position, slots[i].label)) {
        naturalSlotIndices.push(i);
      }
    }

    let bestSlotIndex: number | null = null;
    if (naturalSlotIndices.length > 0) {
      bestSlotIndex = [...naturalSlotIndices].sort((idxA, idxB) => {
        const athA = byId.get(starterIds[idxA]);
        const athB = byId.get(starterIds[idxB]);
        if (!athA) return -1;
        if (!athB) return 1;
        // Prefer replacing an injured/suspended or out-of-position occupant first
        const unavailA = isAthleteUnavailable(athA) ? 1 : 0;
        const unavailB = isAthleteUnavailable(athB) ? 1 : 0;
        if (unavailA !== unavailB) return unavailB - unavailA;
        const oopA = isAthleteNaturalForSlot(sportId, athA.position, slots[idxA].label) ? 0 : 1;
        const oopB = isAthleteNaturalForSlot(sportId, athB.position, slots[idxB].label) ? 0 : 1;
        if (oopA !== oopB) return oopB - oopA;
        // Otherwise replace the lowest effective-score (weakest or most fatigued) starter
        return effScore(athA) - effScore(athB) || athA.overall - athB.overall;
      })[0];
    }

    return {
      naturalSlotIndices,
      bestSlotIndex,
      naturalBenchIds: [],
      bestBenchId: null,
    };
  }

  // Case 2: Starter selected -> highlight natural available bench replacements + natural pitch slots if OOP
  const selectedSlot = slots[selectedStarterIdx];
  const starterIdSet = new Set(starterIds);
  const availableBench = roster.filter((a) => !starterIdSet.has(a.id) && !isAthleteUnavailable(a));

  const naturalBench = selectedSlot
    ? availableBench.filter((b) => isAthleteNaturalForSlot(sportId, b.position, selectedSlot.label))
    : [];
  const bestBench =
    naturalBench.length > 0
      ? [...naturalBench].sort((a, b) => effScore(b) - effScore(a) || b.overall - a.overall)[0]
      : null;

  const naturalSlotIndices: number[] = [];
  for (let i = 0; i < slots.length && i < starterIds.length; i++) {
    if (i === selectedStarterIdx) continue;
    if (isAthleteNaturalForSlot(sportId, selected.position, slots[i].label)) {
      naturalSlotIndices.push(i);
    }
  }

  // Only show a pitch BEST badge for a starter when they are currently out of position
  let bestSlotIndex: number | null = null;
  const selectedIsNatural = selectedSlot
    ? isAthleteNaturalForSlot(sportId, selected.position, selectedSlot.label)
    : true;
  if (!selectedIsNatural && naturalSlotIndices.length > 0 && selectedSlot) {
    bestSlotIndex = [...naturalSlotIndices].sort((idxA, idxB) => {
      const athA = byId.get(starterIds[idxA]);
      const athB = byId.get(starterIds[idxB]);
      if (!athA) return -1;
      if (!athB) return 1;
      const mutualA = isAthleteNaturalForSlot(sportId, athA.position, selectedSlot.label) ? 1 : 0;
      const mutualB = isAthleteNaturalForSlot(sportId, athB.position, selectedSlot.label) ? 1 : 0;
      if (mutualA !== mutualB) return mutualB - mutualA;
      const oopA = isAthleteNaturalForSlot(sportId, athA.position, slots[idxA].label) ? 0 : 1;
      const oopB = isAthleteNaturalForSlot(sportId, athB.position, slots[idxB].label) ? 0 : 1;
      if (oopA !== oopB) return oopB - oopA;
      return effScore(athA) - effScore(athB);
    })[0];
  }

  return {
    naturalSlotIndices,
    bestSlotIndex,
    naturalBenchIds: naturalBench.map((b) => b.id),
    bestBenchId: bestBench?.id ?? null,
  };
}

const INJURY_LABELS = [
  'Hamstring Strain',
  'Ankle Sprain',
  'Quad Tightness',
  'Calf Pull',
  'Shoulder Bruise',
  'Groin Strain',
] as const;

export interface PostMatchAvailabilityResult {
  roster: Athlete[];
  starterIds: string[];
  alerts: string[];
}

/**
 * Ticks down existing multi-match injuries and disciplinary suspensions, processes new
 * knocks/red cards/yellow-card accumulation from `matchResult.events`, and automatically
 * rotates any newly unavailable starters out in-place for healthy bench replacements.
 */
export function applyPostMatchAvailability(
  roster: Athlete[],
  starterIds: string[],
  matchResult: MatchResult,
  medLabLvl: number,
  medCoachLvl: number,
  rng: {
    chance: (p: number) => boolean;
    int: (min: number, max: number) => number;
    pick: <T>(arr: readonly T[]) => T;
  }
): PostMatchAvailabilityResult {
  const alerts: string[] = [];
  const userSide: 'home' | 'away' = matchResult.userIsHome ? 'home' : 'away';
  const recoveryStep = medLabLvl >= 5 ? 2 : 1;

  // Step 1: Tick down existing injuries & suspensions for athletes who sat out this match
  let nextRoster: Athlete[] = roster.map((a) => {
    const prevInj = a.injuredMatches ?? 0;
    const prevSus = a.suspendedMatches ?? 0;
    if (prevInj <= 0 && prevSus <= 0) return a;
    const nextInj = Math.max(0, prevInj - recoveryStep);
    const nextSus = Math.max(0, prevSus - 1);
    return {
      ...a,
      injuredMatches: nextInj,
      injuryLabel: nextInj > 0 ? a.injuryLabel : undefined,
      suspendedMatches: nextSus,
    };
  });

  // Step 2: Process new in-match knocks & cards for the user's team
  const injuryProtection = Math.min(0.32, medLabLvl * 0.04 + medCoachLvl * 0.03);
  const knockInjuryChance = Math.max(0.16, 0.45 - injuryProtection);
  const knockedIds = new Set<string>();
  const redCardActors = new Set<string>();
  const yellowCardActors = new Set<string>();

  for (const ev of matchResult.events ?? []) {
    if (ev.type !== 'drama') continue;
    if (ev.dramaKind === 'knock' && ev.injuredAthleteId) {
      knockedIds.add(ev.injuredAthleteId);
    } else if (ev.team === userSide && ev.actorName) {
      if (ev.dramaKind === 'red_card') redCardActors.add(ev.actorName);
      else if (ev.dramaKind === 'card') yellowCardActors.add(ev.actorName);
    }
  }

  nextRoster = nextRoster.map((a) => {
    let updated = a;
    if (knockedIds.has(a.id) && (a.injuredMatches ?? 0) === 0) {
      const cond = a.condition ?? 85;
      const fatigueMult = cond < 65 ? 1.25 : 1.0;
      if (rng.chance(Math.min(0.75, knockInjuryChance * fatigueMult))) {
        const matchesOut = medLabLvl >= 3 ? 1 : rng.int(1, 2);
        const label = rng.pick(INJURY_LABELS);
        updated = {
          ...updated,
          injuredMatches: matchesOut,
          injuryLabel: label,
        };
        alerts.push(
          `Medical Report: ${a.name} suffered a ${label} (out ${matchesOut} match${matchesOut > 1 ? 'es' : ''}) — heal instantly with a Med-Lab Pack.`
        );
      }
    }

    if (redCardActors.has(a.name)) {
      updated = {
        ...updated,
        suspendedMatches: Math.max(1, updated.suspendedMatches ?? 0),
      };
      alerts.push(`Disciplinary Notice: ${a.name} received a red card and is suspended for 1 match.`);
    } else if (yellowCardActors.has(a.name)) {
      const nextYellows = (updated.seasonYellowCards ?? 0) + 1;
      if (nextYellows % 3 === 0) {
        updated = {
          ...updated,
          seasonYellowCards: nextYellows,
          suspendedMatches: Math.max(1, updated.suspendedMatches ?? 0),
        };
        alerts.push(
          `Disciplinary Notice: ${a.name} reached ${nextYellows} cautions and is suspended for 1 match.`
        );
      } else {
        updated = {
          ...updated,
          seasonYellowCards: nextYellows,
        };
      }
    }
    return updated;
  });

  // Step 3: Auto-replace any unavailable starter in-place with the best healthy bench player
  const byId = new Map(nextRoster.map((a) => [a.id, a]));
  const nextStarterIds = [...starterIds];
  const starterSet = new Set(nextStarterIds);

  for (let i = 0; i < nextStarterIds.length; i++) {
    const ath = byId.get(nextStarterIds[i]);
    if (!ath || !isAthleteUnavailable(ath)) continue;
    const replacement = nextRoster
      .filter((b) => !starterSet.has(b.id) && !isAthleteUnavailable(b))
      .sort(
        (a, b) =>
          (b.position === ath.position ? 1 : 0) - (a.position === ath.position ? 1 : 0) ||
          b.overall - a.overall
      )[0];
    if (replacement) {
      starterSet.delete(ath.id);
      starterSet.add(replacement.id);
      nextStarterIds[i] = replacement.id;
    }
  }

  return { roster: nextRoster, starterIds: nextStarterIds, alerts };
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Inspects a squad's actual 6-stat profile (Attack, Defense, Physical, IQ, Technique, Mentality)
 * and selects the best-fitting formation, mentality, passing, pressing, focus zone, tempo & transition.
 */
export function deriveSmartTeamTactics(
  sportId: SportId,
  roster: Athlete[],
  starterIds: string[]
): { tactics: DivisionTactics; styleSummary: string } {
  const starters = roster.filter((a) => starterIds.includes(a.id));
  const pool = starters.length > 0 ? starters : roster;
  const formations = SPORT_FORMATIONS[sportId];

  if (pool.length === 0) {
    return {
      tactics: getDefaultDetailedTactics(sportId),
      styleSummary: 'Balanced All-Round',
    };
  }

  const avg = (fn: (a: Athlete) => number) =>
    pool.reduce((s, a) => s + fn(a), 0) / Math.max(1, pool.length);

  const att = avg((a) => a.attack);
  const def = avg((a) => a.defense);
  const phy = avg((a) => a.physical);
  const iq = avg((a) => a.tacticalIQ);
  const tec = avg((a) => a.technique ?? Math.round((a.attack + a.tacticalIQ) * 0.5));

  // Pick mentality from Attack vs Defense balance
  const mentality: DivisionTactics['mentality'] =
    att - def >= 2.2 ? 'attacking' : def - att >= 2.2 ? 'defensive' : 'balanced';

  // Pick best matching formation from the sport's authentic presets
  const sortedFormations = [...formations].sort((a, b) => {
    const scoreA =
      mentality === 'attacking'
        ? a.attackMod * 1.4 + a.controlMod * 0.4
        : mentality === 'defensive'
          ? a.defenseMod * 1.4 + a.controlMod * 0.4
          : a.controlMod * 1.2 + (a.attackMod + a.defenseMod) * 0.3;
    const scoreB =
      mentality === 'attacking'
        ? b.attackMod * 1.4 + b.controlMod * 0.4
        : mentality === 'defensive'
          ? b.defenseMod * 1.4 + b.controlMod * 0.4
          : b.controlMod * 1.2 + (b.attackMod + b.defenseMod) * 0.3;
    return scoreB - scoreA;
  });
  const chosenFormation = sortedFormations[0] ?? formations[0];

  const passing: DivisionTactics['passing'] =
    tec + iq > phy + att + 1.5 ? 'short' : phy + att > tec + iq + 1.5 ? 'direct' : 'mixed';
  const pressing: DivisionTactics['pressing'] =
    phy >= 64 && mentality !== 'defensive' ? 'high' : mentality === 'defensive' ? 'low' : 'medium';
  const focusZone: DivisionTactics['focusZone'] =
    phy >= iq + 2 ? 'wings' : iq >= phy + 2 ? 'center' : 'balanced';
  const tempo: NonNullable<DivisionTactics['tempo']> =
    phy >= 65 && passing === 'direct' ? 'fast' : passing === 'short' ? 'slow' : 'balanced';
  const transition: NonNullable<DivisionTactics['transition']> =
    mentality === 'defensive' || passing === 'direct'
      ? 'counter'
      : passing === 'short'
        ? 'possession'
        : 'balanced';

  const styleSummary =
    transition === 'counter' && pressing === 'low'
      ? `${chosenFormation.name} · Low-Block Counter`
      : pressing === 'high' && passing === 'short'
        ? `${chosenFormation.name} · High-Press Possession`
        : mentality === 'attacking'
          ? `${chosenFormation.name} · Relentless ${focusZone === 'wings' ? 'Wing' : 'Direct'} Attack`
          : mentality === 'defensive'
            ? `${chosenFormation.name} · Compact Lockout`
            : `${chosenFormation.name} · Controlled Tempo`;

  return {
    tactics: {
      formation: chosenFormation.id,
      mentality,
      passing,
      pressing,
      focusZone,
      tempo,
      transition,
      autoManage: false,
    },
    styleSummary,
  };
}

/**
 * Resolves a complete, consistent tactical blueprint for any Ghost or AI LeagueTeam.
 */
export function deriveOpponentTacticsForTeam(
  sportId: SportId,
  team: {
    id: string;
    name: string;
    tactic: DivisionTactics['mentality'];
    formation?: string;
    passing?: DivisionTactics['passing'];
    pressing?: DivisionTactics['pressing'];
    focusZone?: DivisionTactics['focusZone'];
    tempo?: DivisionTactics['tempo'];
    transition?: DivisionTactics['transition'];
  }
): DivisionTactics {
  const formations = SPORT_FORMATIONS[sportId];
  const h = stableHash(`${sportId}:${team.id}:${team.name}`);

  const pickFormForTactic = () => {
    const sorted = [...formations].sort((a, b) =>
      team.tactic === 'attacking'
        ? b.attackMod - a.attackMod
        : team.tactic === 'defensive'
          ? b.defenseMod - a.defenseMod
          : b.controlMod - a.controlMod
    );
    return sorted[h % Math.min(2, sorted.length)]?.id ?? formations[0].id;
  };

  const passing: DivisionTactics['passing'] =
    team.passing ??
    (team.tactic === 'attacking'
      ? h % 2 === 0
        ? 'direct'
        : 'short'
      : team.tactic === 'defensive'
        ? 'direct'
        : h % 2 === 0
          ? 'short'
          : 'mixed');

  const pressing: DivisionTactics['pressing'] =
    team.pressing ??
    (team.tactic === 'attacking' ? 'high' : team.tactic === 'defensive' ? 'low' : 'medium');

  const focusZone: DivisionTactics['focusZone'] =
    team.focusZone ?? (['wings', 'center', 'balanced'] as const)[h % 3];

  const tempo: NonNullable<DivisionTactics['tempo']> =
    team.tempo ??
    (team.tactic === 'attacking' ? 'fast' : team.tactic === 'defensive' ? 'slow' : 'balanced');

  const transition: NonNullable<DivisionTactics['transition']> =
    team.transition ??
    (team.tactic === 'defensive'
      ? 'counter'
      : passing === 'short'
        ? 'possession'
        : h % 2 === 0
          ? 'counter'
          : 'balanced');

  return {
    formation: team.formation ?? pickFormForTactic(),
    mentality: team.tactic,
    passing,
    pressing,
    focusZone,
    tempo,
    transition,
  };
}

/**
 * Computes the optimal counter-tactic setup to out-coach a specific Ghost/AI opponent.
 */
export function buildCounterTacticsForOpponent(
  sportId: SportId,
  opp: DivisionTactics,
  myRoster: Athlete[] = [],
  myStarterIds: string[] = []
): DivisionTactics {
  const smart = deriveSmartTeamTactics(sportId, myRoster, myStarterIds).tactics;
  const formations = SPORT_FORMATIONS[sportId];

  const mentality: DivisionTactics['mentality'] =
    opp.mentality === 'attacking'
      ? 'defensive'
      : opp.mentality === 'defensive'
        ? 'balanced'
        : 'attacking';

  const pressing: DivisionTactics['pressing'] =
    opp.passing === 'short' ? 'high' : opp.pressing === 'high' ? 'low' : 'medium';

  const passing: DivisionTactics['passing'] =
    opp.pressing === 'high' ? 'direct' : opp.pressing === 'low' ? 'short' : 'mixed';

  const focusZone: DivisionTactics['focusZone'] =
    opp.pressing === 'low'
      ? 'wings'
      : opp.focusZone === 'wings'
        ? 'center'
        : smart.focusZone;

  const transition: NonNullable<DivisionTactics['transition']> =
    opp.mentality === 'attacking' || opp.pressing === 'high'
      ? 'counter'
      : opp.mentality === 'defensive'
        ? 'possession'
        : 'balanced';

  const tempo: NonNullable<DivisionTactics['tempo']> =
    transition === 'counter' ? 'fast' : transition === 'possession' ? 'slow' : 'balanced';

  const bestFormation =
    [...formations].sort((a, b) =>
      mentality === 'defensive'
        ? b.defenseMod - a.defenseMod
        : mentality === 'attacking'
          ? b.attackMod - a.attackMod
          : b.controlMod - a.controlMod
    )[0]?.id ?? smart.formation;

  return {
    formation: bestFormation,
    mentality,
    passing,
    pressing,
    focusZone,
    tempo,
    transition,
    autoManage: false,
  };
}

export interface TacticalMatchupReport {
  tacticalMultiplier: number; // e.g. 0.94 to 1.13 — allows genuine tactical upsets!
  squadFitPct: number; // 55..100%
  counterEdges: string[];
  manualBonusPct: number;
}

/**
 * Evaluates deep tactical matchup + squad-to-tactic fit + manual control mastery bonus.
 * Enables well-coached underdogs (~6–10 OVR lower) to pull off realistic tactical upsets!
 */
export function evaluateTacticalMatchup(params: {
  myTactics: DivisionTactics;
  oppTactics: DivisionTactics;
  myStarters: Athlete[];
  analystLevel: number;
  headCoachLevel: number;
  isManualControl: boolean;
}): TacticalMatchupReport {
  const { myTactics, oppTactics, myStarters, analystLevel, headCoachLevel, isManualControl } = params;
  let edgePct = 0;
  const counterEdges: string[] = [];

  // 1. Mentality triangle (+4.5% for reading opponent's stance)
  if (
    (myTactics.mentality === 'defensive' && oppTactics.mentality === 'attacking') ||
    (myTactics.mentality === 'balanced' && oppTactics.mentality === 'defensive') ||
    (myTactics.mentality === 'attacking' && oppTactics.mentality === 'balanced')
  ) {
    edgePct += 4.5;
    counterEdges.push(`Mentality Counter (+4.5%)`);
  }

  // 2. Pressing vs Passing / Transition giant-killer matrix
  const myTrans = myTactics.transition ?? 'balanced';
  const oppTrans = oppTactics.transition ?? 'balanced';
  if (oppTactics.pressing === 'high' && (myTactics.passing === 'direct' || myTrans === 'counter')) {
    edgePct += 4.2;
    counterEdges.push('Counter Breaks High Press (+4.2%)');
  } else if (myTactics.pressing === 'high' && oppTactics.passing === 'short' && oppTrans !== 'counter') {
    edgePct += 3.2;
    counterEdges.push('High Press Disrupts Buildup (+3.2%)');
  } else if (oppTactics.pressing === 'low' && myTactics.passing === 'short' && myTactics.focusZone === 'wings') {
    edgePct += 3.5;
    counterEdges.push('Wide Buildup Unlocks Low Block (+3.5%)');
  }

  // 3. Focus Zone counter
  if (myTactics.focusZone === 'center' && oppTactics.focusZone === 'wings') {
    edgePct += 2.0;
    counterEdges.push('Central Overload (+2.0%)');
  } else if (myTactics.focusZone === 'wings' && oppTactics.focusZone === 'center') {
    edgePct += 2.0;
    counterEdges.push('Flank Exploitation (+2.0%)');
  }

  // 4. Squad-to-Tactic Fit % using all 6 player attributes
  let squadFitPct = 78;
  if (myStarters.length > 0) {
    const avg = (fn: (a: Athlete) => number) =>
      myStarters.reduce((s, a) => s + fn(a), 0) / myStarters.length;
    const att = avg((a) => a.attack);
    const def = avg((a) => a.defense);
    const phy = avg((a) => a.physical);
    const iq = avg((a) => a.tacticalIQ);
    const tec = avg((a) => a.technique ?? Math.round((a.attack + a.tacticalIQ) * 0.5));
    const men = avg((a) => a.mentality ?? Math.round((a.tacticalIQ + a.defense) * 0.5));
    const teamAvg = (att + def + phy + iq + tec + men) / 6;

    let fitDelta = 0;
    if (myTactics.passing === 'short') fitDelta += (tec + iq) * 0.5 - teamAvg;
    if (myTactics.passing === 'direct') fitDelta += (phy + att) * 0.5 - teamAvg;
    if (myTactics.pressing === 'high') fitDelta += (phy + men) * 0.5 - teamAvg;
    if (myTactics.pressing === 'low') fitDelta += (def + iq) * 0.5 - teamAvg;
    if (myTactics.mentality === 'attacking') fitDelta += (att - teamAvg) * 0.7;
    if (myTactics.mentality === 'defensive') fitDelta += (def - teamAvg) * 0.7;

    squadFitPct = Math.max(58, Math.min(99, Math.round(80 + fitDelta * 2.2)));
    const fitBonus = ((squadFitPct - 76) / 23) * 3.5; // -2.7% to +3.5%
    edgePct += fitBonus;
    if (fitBonus >= 1.8) {
      counterEdges.push(`Squad Tactical Fit ${squadFitPct}% (+${fitBonus.toFixed(1)}%)`);
    }
  }

  // 5. Performance Analyst edge (turns scouting prep into real matchday accuracy)
  if (analystLevel > 0) {
    const analystEdge = Math.min(4.0, analystLevel * 0.65);
    edgePct += analystEdge;
  }

  // 6. Manual Manager Mastery vs Coach Auto-Manage:
  // Delegating to a Head Coach plays solidly, but taking full manual control gives the highest ceiling!
  const manualBonusPct = isManualControl
    ? 2.8
    : Math.min(1.6, headCoachLevel * 0.25);
  edgePct += manualBonusPct;
  if (isManualControl && edgePct >= 4.0) {
    counterEdges.push('Hands-On Tactical Mastery (+2.8%)');
  }

  const clampedEdge = Math.max(-5, Math.min(14.5, edgePct));
  return {
    tacticalMultiplier: 1 + clampedEdge / 100,
    squadFitPct,
    counterEdges,
    manualBonusPct,
  };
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
