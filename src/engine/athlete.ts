import { getSportConfig } from '../data/sports';
import type { Athlete, PositionSpec, SportId } from '../types/game';
import { clamp, createId, createRng, type Rng } from './rng';

export const TRAINING_COOLDOWN_MS = 60_000; // 60 seconds snappy cooldown

const MALE_FIRST_NAMES = [
  'Luka', 'Mateo', 'Nikola', 'Alejandro', 'Marco', 'Stefan', 'Hugo', 'Julian',
  'Filip', 'Daniel', 'Tomas', 'Dario', 'Milos', 'Pablo', 'Viktor', 'Enzo',
  'Sandro', 'Ivan', 'Henrik', 'Carlos', 'Adrian', 'Benoit', 'Kamil', 'Nemanja',
  'Rafael', 'Lucas', 'Emil', 'Sergio', 'Oliver', 'Goran', 'Matias', 'Jordi',
];

const FEMALE_FIRST_NAMES = [
  'Sofia', 'Elena', 'Clara', 'Marta', 'Lucia', 'Ana', 'Milica', 'Camille',
  'Alba', 'Nadia', 'Freja', 'Valeria', 'Jovana', 'Ines', 'Hanna', 'Beatriz',
  'Sara', 'Paula', 'Klara', 'Aitana', 'Lea', 'Marina', 'Zoe', 'Eva',
];

const LAST_NAMES = [
  'Vidal', 'Kovacic', 'Navarro', 'Petrovic', 'Moretti', 'Silva', 'Lindqvist',
  'Markovic', 'Torres', 'Rossi', 'Jovic', 'Fernandez', 'Bauer', 'Kowalski',
  'Hernandez', 'Novak', 'Costa', 'Delgado', 'Sorensen', 'Mendoza', 'Popovic',
  'Bianchi', 'Alvarez', 'Richter', 'Vargas', 'Kralj', 'Ortega', 'Molina',
  'Stojanovic', 'Berger', 'Cano', 'Marquez',
];

export function computeOverall(
  stats: { attack: number; defense: number; physical: number; tacticalIQ: number },
  position?: PositionSpec
): number {
  const weights = position?.weights ?? {
    attack: 0.25,
    defense: 0.25,
    physical: 0.25,
    tacticalIQ: 0.25,
  };
  const weighted =
    stats.attack * weights.attack +
    stats.defense * weights.defense +
    stats.physical * weights.physical +
    stats.tacticalIQ * weights.tacticalIQ;
  return clamp(Math.round(weighted), 35, 99);
}

/**
 * Top Eleven-inspired 1.0–5.0 star scale in 0.5 increments derived from 1–99 OVR.
 */
export function computeStarRating(overall: number): number {
  const normalized = clamp((overall - 36) / 11, 1, 5);
  return Math.round(normalized * 2) / 2;
}

export function computeMarketValue(overall: number, potential: number, age: number): number {
  const base = Math.pow(Math.max(1, overall - 34), 2.18) * 190;
  const potentialUpside = Math.max(0, potential - overall) * 6500;
  const ageFactor = age <= 21 ? 1.24 : age <= 26 ? 1.12 : age <= 30 ? 0.96 : 0.72;
  return Math.round(((base + potentialUpside) * ageFactor) / 5000) * 5000;
}

export function computeWage(overall: number): number {
  const raw = Math.pow(Math.max(1, overall - 38), 1.65) * 48;
  return Math.max(800, Math.round(raw / 100) * 100);
}

export function pickAthleteName(gender: 'men' | 'women' | 'mixed', rng: Rng): string {
  const firstPool =
    gender === 'women'
      ? FEMALE_FIRST_NAMES
      : gender === 'men'
        ? MALE_FIRST_NAMES
        : rng.chance(0.5)
          ? MALE_FIRST_NAMES
          : FEMALE_FIRST_NAMES;
  return `${rng.pick(firstPool)} ${rng.pick(LAST_NAMES)}`;
}

export interface GenerateAthleteOptions {
  sportId: SportId;
  positionCode?: string;
  targetOverall: number;
  age?: number;
  potentialBoost?: number;
  rng?: Rng;
}

export function generateAthlete(options: GenerateAthleteOptions): Athlete {
  const rng = options.rng ?? createRng();
  const config = getSportConfig(options.sportId);
  const position =
    config.positions.find((p) => p.code === options.positionCode) ?? rng.pick(config.positions);

  const age = options.age ?? rng.int(19, 31);
  const target = clamp(options.targetOverall, 42, 92);

  // Bias attributes gently toward position weights while keeping natural variety
  const makeAttr = (weight: number): number => {
    const roleShift = Math.round((weight - 0.25) * 26);
    const variance = rng.int(-5, 5);
    return clamp(target + roleShift + variance, 35, 99);
  };

  let attack = makeAttr(position.weights.attack);
  let defense = makeAttr(position.weights.defense);
  let physical = makeAttr(position.weights.physical);
  let tacticalIQ = makeAttr(position.weights.tacticalIQ);

  // Fine-tune toward exact target OVR so Tier 1 rosters stay PvP-fair
  let overall = computeOverall({ attack, defense, physical, tacticalIQ }, position);
  const delta = target - overall;
  if (Math.abs(delta) >= 2) {
    attack = clamp(attack + delta, 35, 99);
    defense = clamp(defense + delta, 35, 99);
    physical = clamp(physical + delta, 35, 99);
    tacticalIQ = clamp(tacticalIQ + delta, 35, 99);
    overall = computeOverall({ attack, defense, physical, tacticalIQ }, position);
  }

  const naturalGrowthRoom =
    age <= 19 ? rng.int(14, 24) : age <= 23 ? rng.int(6, 15) : age <= 27 ? rng.int(1, 6) : 0;
  const potential = clamp(overall + (options.potentialBoost ?? naturalGrowthRoom), overall, 96);

  return {
    id: createId(`ath_${options.sportId.slice(0, 3)}`, rng),
    name: pickAthleteName(config.gender, rng),
    sportId: options.sportId,
    position: position.code,
    age,
    attack,
    defense,
    physical,
    tacticalIQ,
    overall,
    potential,
    wage: computeWage(overall),
    morale: rng.int(74, 86),
    marketValue: computeMarketValue(overall, potential, age),
  };
}

/**
 * Top Eleven-inspired PvP-fair Tier 1 starter roster generator.
 * Every new club starts on an equalized ~58–60 avg OVR starter budget with:
 * - 1 Club Wonderkid (age 18–19, OVR 58, POT 81–86)
 * - 1 Veteran Captain (age 28–30, OVR 64)
 * - Balanced positional starters + bench
 */
export function generateStarterRoster(
  sportId: SportId,
  tierOffset = 0,
  rng: Rng = createRng()
): { roster: Athlete[]; starterIds: string[] } {
  const config = getSportConfig(sportId);
  const roster: Athlete[] = [];
  const starterIds: string[] = [];

  const starterPositions: string[] = [];
  const benchPositions: string[] = [];

  for (const pos of config.positions) {
    for (let i = 0; i < pos.starterSlots; i++) starterPositions.push(pos.code);
    for (let i = 0; i < pos.benchSlots; i++) benchPositions.push(pos.code);
  }

  while (starterPositions.length < config.starterCount) {
    starterPositions.push(rng.pick(config.positions).code);
  }
  while (benchPositions.length < config.benchSize) {
    benchPositions.push(rng.pick(config.positions).code);
  }

  // Deterministic spread around 59 OVR so average starter OVR is equalized (~58.5–60.0)
  const captainIdx = Math.min(1, starterPositions.length - 1);
  const wonderkidIdx = Math.max(0, starterPositions.length - 1);

  starterPositions.slice(0, config.starterCount).forEach((posCode, index) => {
    let targetOverall = 59 + tierOffset;
    let age = rng.int(22, 27);
    let potentialBoost: number | undefined;

    if (index === captainIdx) {
      targetOverall = 64 + tierOffset;
      age = rng.int(28, 30);
      potentialBoost = 2;
    } else if (index === wonderkidIdx) {
      targetOverall = 58 + tierOffset;
      age = rng.int(18, 19);
      potentialBoost = rng.int(22, 26);
    } else {
      const wave = index % 3 === 0 ? 2 : index % 3 === 1 ? -1 : -2;
      targetOverall = 59 + wave + tierOffset;
    }

    const athlete = generateAthlete({
      sportId,
      positionCode: posCode,
      targetOverall,
      age,
      potentialBoost,
      rng,
    });
    roster.push(athlete);
    starterIds.push(athlete.id);
  });

  benchPositions.slice(0, config.benchSize).forEach((posCode, index) => {
    const isYoungBench = index === 0;
    const athlete = generateAthlete({
      sportId,
      positionCode: posCode,
      targetOverall: (isYoungBench ? 54 : 56) + tierOffset,
      age: isYoungBench ? rng.int(18, 20) : rng.int(21, 28),
      potentialBoost: isYoungBench ? rng.int(16, 22) : undefined,
      rng,
    });
    roster.push(athlete);
  });

  return { roster, starterIds };
}

export function getTrainingCooldownRemainingMs(athlete: Athlete, now: number): number {
  if (!athlete.lastTrainedAt) return 0;
  return Math.max(0, athlete.lastTrainedAt + TRAINING_COOLDOWN_MS - now);
}

export interface TrainResult {
  ok: boolean;
  reason?: string;
  athlete?: Athlete;
  improvedStats?: string[];
}

export function trainAthlete(
  athlete: Athlete,
  medicalLabLevel: number,
  now: number,
  rng: Rng = createRng()
): TrainResult {
  const remaining = getTrainingCooldownRemainingMs(athlete, now);
  if (remaining > 0) {
    return { ok: false, reason: 'Athlete is still recovering from the last training session.' };
  }

  const config = getSportConfig(athlete.sportId);
  const posSpec = config.positions.find((p) => p.code === athlete.position);

  const statKeys = ['attack', 'defense', 'physical', 'tacticalIQ'] as const;
  const updated = { ...athlete, lastTrainedAt: now };
  const improvedStats: string[] = [];

  const headroom = Math.max(0, athlete.potential - athlete.overall);
  const bonusSessions = medicalLabLevel >= 3 && rng.chance(0.35 + medicalLabLevel * 0.05) ? 2 : 1;

  for (let i = 0; i < bonusSessions; i++) {
    const key = rng.pick(statKeys);
    const maxCap = headroom > 0 ? 99 : Math.min(99, athlete.potential + 2);
    const gain = headroom >= 6 && rng.chance(0.35 + medicalLabLevel * 0.05) ? 2 : 1;
    const nextVal = clamp(updated[key] + gain, 35, maxCap);
    if (nextVal > updated[key]) {
      updated[key] = nextVal;
      improvedStats.push(`${key} +${nextVal - athlete[key]}`);
    }
  }

  updated.overall = computeOverall(updated, posSpec);
  updated.potential = Math.max(updated.potential, updated.overall);
  updated.morale = clamp(updated.morale + 3 + Math.floor(medicalLabLevel / 2), 30, 100);
  updated.marketValue = computeMarketValue(updated.overall, updated.potential, updated.age);
  updated.wage = computeWage(updated.overall);

  return {
    ok: true,
    athlete: updated,
    improvedStats: improvedStats.length > 0 ? improvedStats : ['sharpness +1'],
  };
}

export function ageAndDevelopRoster(
  roster: Athlete[],
  youthAcademyLevel: number,
  rng: Rng = createRng()
): Athlete[] {
  return roster.map((athlete) => {
    const config = getSportConfig(athlete.sportId);
    const posSpec = config.positions.find((p) => p.code === athlete.position);
    const nextAge = athlete.age + 1;
    let delta = 0;

    if (nextAge <= 23 && athlete.overall < athlete.potential) {
      const gap = athlete.potential - athlete.overall;
      delta = Math.min(gap, rng.int(1, 2) + (youthAcademyLevel >= 3 ? 1 : 0));
    } else if (nextAge <= 28 && athlete.overall < athlete.potential) {
      delta = rng.chance(0.55) ? 1 : 0;
    } else if (nextAge >= 33) {
      delta = -rng.int(1, 2);
    }

    const attack = clamp(athlete.attack + delta, 35, 99);
    const defense = clamp(athlete.defense + delta, 35, 99);
    const physical = clamp(athlete.physical + (nextAge >= 32 ? delta - 1 : delta), 35, 99);
    const tacticalIQ = clamp(athlete.tacticalIQ + (nextAge <= 34 ? Math.max(0, delta) : 0), 35, 99);
    const overall = computeOverall({ attack, defense, physical, tacticalIQ }, posSpec);

    return {
      ...athlete,
      age: nextAge,
      attack,
      defense,
      physical,
      tacticalIQ,
      overall,
      potential: Math.max(athlete.potential, overall),
      marketValue: computeMarketValue(overall, Math.max(athlete.potential, overall), nextAge),
      wage: computeWage(overall),
      morale: clamp(athlete.morale + 5, 50, 95),
    };
  });
}

export function getLineupAverageRating(roster: Athlete[], starterIds: string[]): number {
  const starters = roster.filter((a) => starterIds.includes(a.id));
  const group = starters.length > 0 ? starters : roster;
  if (group.length === 0) return 50;
  return Math.round(group.reduce((sum, a) => sum + a.overall, 0) / group.length);
}
