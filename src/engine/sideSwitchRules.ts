import type { MatchEvent, SportId } from '../types/game';

export interface MatchSideState {
  /**
   * True when Home and Away have switched ends relative to the opening whistle.
   * - false: Home defends Left (-X) and attacks Right (+X); Away defends Right (+X) and attacks Left (-X).
   * - true:  Home defends Right (+X) and attacks Left (-X); Away defends Left (-X) and attacks Right (+X).
   */
  sidesSwapped: boolean;
  /** Short broadcast callout describing the most recent side switch (or null before the first switch). */
  switchLabel: string | null;
}

/**
 * Parses a volleyball clock string such as `"S5 · 8–6"` or `"End S5 (15–12)"`
 * into the set number and current set point score.
 */
function parseVolleyballClock(clock: string): { setNum: number; homePts: number; awayPts: number } | null {
  const m = clock.match(/S(\d+)[^\d]+(\d+)\s*[–-]\s*(\d+)/i);
  if (!m) return null;
  return {
    setNum: Number(m[1]),
    homePts: Number(m[2]),
    awayPts: Number(m[3]),
  };
}

/**
 * Parses a tennis clock string such as `"R1 · S1 4–2"` or `"R2 · S3 5–4"`
 * into rubber, set number, and games score.
 */
function parseTennisSetClock(
  clock: string
): { setNum: number; homeGames: number; awayGames: number } | null {
  const m = clock.match(/S(\d+)\s+(\d+)\s*[–-]\s*(\d+)/i);
  if (!m) return null;
  return {
    setNum: Number(m[1]),
    homeGames: Number(m[2]),
    awayGames: Number(m[3]),
  };
}

/**
 * Parses the final set scores embedded in a Tennis Match Point summary,
 * e.g. `"Singles #1 (6-3, 6-4) — MATCH POINT!"` or `"(6-3, 4-6, 6-4)"`.
 */
function parseTennisMatchPointSets(text: string): { homeGames: number; awayGames: number }[] {
  const paren = text.match(/\(([^)]+)\)/);
  if (!paren) return [];
  const sets: { homeGames: number; awayGames: number }[] = [];
  const pairRe = /(\d+)\s*[–-]\s*(\d+)/g;
  let m: RegExpExecArray | null;
  while ((m = pairRe.exec(paren[1])) !== null) {
    sets.push({ homeGames: Number(m[1]), awayGames: Number(m[2]) });
  }
  return sets;
}

/**
 * Computes ITF Rule 10 side-change state for Tennis inside the active rubber:
 * - Players change ends after the 1st, 3rd, 5th, and every subsequent odd game of each set.
 * - At the end of a set, players change ends ONLY if total games in that set was odd
 *   (equivalently, each completed set of `G` games contributes `Math.ceil(G / 2)` end changes).
 * - Within the active set at game total `g = h + a` (representing the point deciding game `g`),
 *   `g - 1` prior games have completed in this set, contributing `Math.ceil(Math.max(0, g - 1) / 2)` end changes.
 * - Each new rubber (`period` increments 1..5) starts fresh on opening ends (`sidesSwapped = false`).
 */
function resolveTennisRubberSideState(
  rubberEvents: readonly MatchEvent[]
): MatchSideState {
  if (rubberEvents.length === 0) {
    return { sidesSwapped: false, switchLabel: null };
  }

  const latest = rubberEvents[rubberEvents.length - 1];
  const rubberNum = latest.period ?? 1;

  // Opening kickoff of Rubber 1 starts on default ends
  if (latest.type === 'kickoff') {
    return { sidesSwapped: false, switchLabel: null };
  }

  // Match Point event includes the full set score string e.g. "(6-3, 6-4)"
  if (/MATCH\s*PT/i.test(latest.clock)) {
    const parsedSets = parseTennisMatchPointSets(latest.text);
    if (parsedSets.length > 0) {
      let flips = 0;
      for (let i = 0; i < parsedSets.length - 1; i++) {
        flips += Math.ceil((parsedSets[i].homeGames + parsedSets[i].awayGames) / 2);
      }
      const lastSet = parsedSets[parsedSets.length - 1];
      const lastTotal = lastSet.homeGames + lastSet.awayGames;
      flips += Math.ceil(Math.max(0, lastTotal - 1) / 2);
      return {
        sidesSwapped: flips % 2 === 1,
        switchLabel: `R${rubberNum} · Change of Ends`,
      };
    }
  }

  // Track highest game total seen for every set inside this rubber up to the current event
  const maxGamesBySet = new Map<number, number>();
  let currentSet = 1;
  let currentGames = 0;

  for (const ev of rubberEvents) {
    const parsed = parseTennisSetClock(ev.clock);
    if (!parsed) continue;
    const total = parsed.homeGames + parsed.awayGames;
    const prevMax = maxGamesBySet.get(parsed.setNum) ?? 0;
    if (total > prevMax) {
      maxGamesBySet.set(parsed.setNum, total);
    }
    currentSet = parsed.setNum;
    currentGames = total;
  }

  let flips = 0;
  for (const [setNum, totalGames] of maxGamesBySet.entries()) {
    if (setNum < currentSet) {
      flips += Math.ceil(totalGames / 2);
    }
  }
  flips += Math.ceil(Math.max(0, currentGames - 1) / 2);

  return {
    sidesSwapped: flips % 2 === 1,
    switchLabel: flips > 0 ? `R${rubberNum} · Change of Ends` : null,
  };
}

/**
 * Resolves whether Home and Away have switched ends according to each sport's
 * official governing-body rules:
 *
 * - **Football & Women's Football (IFAB / FIFA)**: Switch ends at Half-Time (start of 2nd Half);
 *   if Extra Time occurs, alternate ends per half (`(period - 1) % 2 === 1`).
 * - **Handball (IHF)**: Switch ends at Half-Time (start of 2nd Half; `(period - 1) % 2 === 1`).
 * - **Basketball (FIBA / NBA)**: Switch baskets at Half-Time only (after Q2 — Q1 & Q2 defend
 *   initial basket; Q3, Q4 & OT defend opposite basket).
 * - **Water Polo (World Aquatics)**: Switch ends at Half-Time only (after Q2 — Q1 & Q2 initial end;
 *   Q3, Q4 & OT opposite end).
 * - **Ice Hockey (IIHF / NHL)**: Switch ends after EVERY period (P1 normal, P2 switched,
 *   P3 normal, OT switched — `(period - 1) % 2 === 1`).
 * - **Volleyball (FIVB 2025–2028)**: Switch courts after EVERY set (`(set - 1) % 2 === 1`),
 *   AND in the deciding 5th set switch courts mid-set as soon as the leading team reaches 8 points.
 * - **Tennis (ITF Rule 10)**: Within each rubber, change ends after every odd-numbered game
 *   of a set (1, 3, 5, ...) and after a set only if total games in that set was odd.
 *
 * Note: On `period_end` or `full_time`, teams hold the side state of the period that just ended
 * (never flipping prematurely at the whistle or flipping backward on FT after overtime).
 */
export function resolveMatchSideState(
  sportId: SportId,
  visibleEvents: readonly MatchEvent[]
): MatchSideState {
  if (!visibleEvents || visibleEvents.length === 0) {
    return { sidesSwapped: false, switchLabel: null };
  }

  // On full_time, preserve the side state of the last active playing event
  // (prevents an Ice Hockey OT win from flipping back to P3's side at the FT whistle).
  let effectiveEndIdx = visibleEvents.length - 1;
  while (effectiveEndIdx > 0 && visibleEvents[effectiveEndIdx].type === 'full_time') {
    effectiveEndIdx -= 1;
  }

  const latest = visibleEvents[effectiveEndIdx];
  const period = Math.max(1, latest.period ?? 1);

  if (sportId === 'tennis') {
    const rubberEvents: MatchEvent[] = [];
    for (let i = 0; i <= effectiveEndIdx; i++) {
      const ev = visibleEvents[i];
      if ((ev.period ?? 1) === period && ev.type !== 'period_end' && ev.type !== 'full_time') {
        rubberEvents.push(ev);
      }
    }
    return resolveTennisRubberSideState(rubberEvents);
  }

  if (sportId === 'volleyball') {
    // FIVB Rule 18.2: Switch courts after every set (Set 1 normal, Set 2 swapped, Set 3 normal, Set 4 swapped, Set 5 starts normal)
    const baseSwapped = (period - 1) % 2 === 1;
    // In the deciding 5th set, switch courts without delay when the leading team reaches 8 points!
    if (period >= 5) {
      let reachedEight = false;
      for (let i = 0; i <= effectiveEndIdx; i++) {
        const ev = visibleEvents[i];
        if ((ev.period ?? 1) !== period) continue;
        const parsed = parseVolleyballClock(ev.clock);
        if (parsed && Math.max(parsed.homePts, parsed.awayPts) >= 8) {
          reachedEight = true;
          break;
        }
      }
      if (reachedEight) {
        return {
          sidesSwapped: !baseSwapped,
          switchLabel: 'Deciding Set (8 Pts) · Switch Courts',
        };
      }
    }
    return {
      sidesSwapped: baseSwapped,
      switchLabel: period > 1 ? `Set ${period} · Switch Courts` : null,
    };
  }

  if (sportId === 'basketball') {
    // FIBA & NBA: Switch baskets at Half-Time only (Q1 & Q2 normal; Q3, Q4 & OT switched)
    const swapped = period >= 3;
    return {
      sidesSwapped: swapped,
      switchLabel: swapped ? '2nd Half · Teams Switch Baskets' : null,
    };
  }

  if (sportId === 'water_polo') {
    // World Aquatics: Switch ends at Half-Time only (Q1 & Q2 normal; Q3, Q4 & OT switched)
    const swapped = period >= 3;
    return {
      sidesSwapped: swapped,
      switchLabel: swapped ? '2nd Half · Teams Switch Ends' : null,
    };
  }

  if (sportId === 'ice_hockey') {
    // IIHF & NHL: Switch ends after EVERY period (P1 normal, P2 switched, P3 normal, OT switched)
    const swapped = (period - 1) % 2 === 1;
    return {
      sidesSwapped: swapped,
      switchLabel:
        period === 1
          ? null
          : period >= 4
            ? 'Overtime · Teams Switch Ends'
            : `Period ${period} · Teams Switch Ends`,
    };
  }

  // Football, Women's Football, Handball: 2 Halves — switch ends at Half-Time (start of 2nd Half)
  const swapped = (period - 1) % 2 === 1;
  return {
    sidesSwapped: swapped,
    switchLabel:
      period === 1
        ? null
        : period === 2
          ? '2nd Half · Teams Switch Ends'
          : 'Overtime · Teams Switch Ends',
  };
}
