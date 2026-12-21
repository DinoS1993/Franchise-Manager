/**
 * Deterministic seedable PRNG (Mulberry32) so match simulations and unit tests
 * are reproducible while defaulting to live randomness in gameplay.
 */
export interface Rng {
  next(): number; // [0, 1)
  int(min: number, max: number): number; // inclusive [min, max]
  pick<T>(items: readonly T[]): T;
  weightedPick<T extends { weight: number }>(items: readonly T[]): T;
  chance(probability: number): boolean;
}

export function createRng(seed?: number): Rng {
  let state = (seed ?? Math.floor(Math.random() * 0xffffffff)) >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number): number => {
    if (max <= min) return min;
    return Math.floor(next() * (max - min + 1)) + min;
  };

  const pick = <T>(items: readonly T[]): T => {
    return items[Math.floor(next() * items.length)];
  };

  const weightedPick = <T extends { weight: number }>(items: readonly T[]): T => {
    const total = items.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
    if (total <= 0) return items[0];
    let roll = next() * total;
    for (const item of items) {
      roll -= Math.max(0, item.weight);
      if (roll <= 0) return item;
    }
    return items[items.length - 1];
  };

  const chance = (probability: number): boolean => next() < probability;

  return { next, int, pick, weightedPick, chance };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createId(prefix: string, rng?: Rng): string {
  const rand = rng ? Math.floor(rng.next() * 1e9).toString(36) : Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36).slice(-5);
  return `${prefix}_${time}${rand}`;
}
