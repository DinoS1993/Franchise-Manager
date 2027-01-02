import { describe, expect, it } from 'vitest';
import type { MatchEvent } from '../../types/game';
import { resolveMatchSideState } from '../sideSwitchRules';

function ev(
  period: number,
  clock: string,
  type: MatchEvent['type'] = 'highlight',
  text = ''
): MatchEvent {
  return {
    id: `ev_${period}_${clock}_${type}`,
    period,
    clock,
    team: 'home',
    type,
    homeScore: 0,
    awayScore: 0,
    text,
  };
}

describe('resolveMatchSideState — official per-sport side switching rules', () => {
  it('Football & Women’s Football switch ends at Half-Time (not on HT whistle, immediately at 2nd Half)', () => {
    for (const sport of ['football', 'womens_football'] as const) {
      const e1 = [ev(1, "1'"), ev(1, "32'", 'score')];
      expect(resolveMatchSideState(sport, e1).sidesSwapped).toBe(false);

      // Half-time whistle keeps 1st-half sides until 2nd half kicks off
      const ht = [...e1, ev(1, 'HT', 'period_end')];
      expect(resolveMatchSideState(sport, ht).sidesSwapped).toBe(false);

      // 2nd Half switches ends
      const h2 = [...ht, ev(2, "52'", 'highlight')];
      expect(resolveMatchSideState(sport, h2).sidesSwapped).toBe(true);
      expect(resolveMatchSideState(sport, h2).switchLabel).toContain('2nd Half');

      // Full-time preserves 2nd-half sides
      const ft = [...h2, ev(2, 'FT', 'full_time')];
      expect(resolveMatchSideState(sport, ft).sidesSwapped).toBe(true);
    }
  });

  it('Handball switches ends at Half-Time', () => {
    expect(resolveMatchSideState('handball', [ev(1, "15'")]).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('handball', [ev(1, 'HT', 'period_end')]).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('handball', [ev(1, 'HT', 'period_end'), ev(2, "34'")]).sidesSwapped).toBe(true);
  });

  it('Basketball switches baskets ONLY at Half-Time (Q1/Q2 same, Q3/Q4/OT switched)', () => {
    const q1 = [ev(1, "Q1 4'")];
    const q2 = [...q1, ev(1, 'End Q1', 'period_end'), ev(2, "Q2 3'")];
    const q3 = [...q2, ev(2, 'End Q2', 'period_end'), ev(3, "Q3 2'")];
    const q4 = [...q3, ev(3, 'End Q3', 'period_end'), ev(4, "Q4 8'")];
    const ot = [...q4, ev(5, "OT 2'", 'score')];
    const ftAfterOt = [...ot, ev(4, 'FT', 'full_time')];

    expect(resolveMatchSideState('basketball', q1).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('basketball', q2).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('basketball', q3).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('basketball', q4).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('basketball', ot).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('basketball', ftAfterOt).sidesSwapped).toBe(true);
  });

  it('Water Polo switches ends ONLY at Half-Time per World Aquatics rules (Q1/Q2 same, Q3/Q4/OT switched)', () => {
    expect(resolveMatchSideState('water_polo', [ev(1, "Q1 3'")]).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('water_polo', [ev(2, "Q2 5'")]).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('water_polo', [ev(3, "Q3 2'")]).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('water_polo', [ev(4, "Q4 6'")]).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('water_polo', [ev(5, 'OT', 'score')]).sidesSwapped).toBe(true);
  });

  it('Ice Hockey switches ends after EVERY period (P1 normal, P2 switched, P3 normal, OT switched) and holds OT side at FT', () => {
    const p1 = [ev(1, "P1 8'")];
    const p2 = [...p1, ev(1, 'End P1', 'period_end'), ev(2, "P2 4'")];
    const p3 = [...p2, ev(2, 'End P2', 'period_end'), ev(3, "P3 11'")];
    const ot = [...p3, ev(4, 'OT', 'score')];
    const ftAfterOt = [...ot, ev(3, 'FT', 'full_time')];

    expect(resolveMatchSideState('ice_hockey', p1).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('ice_hockey', p2).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('ice_hockey', p3).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('ice_hockey', ot).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('ice_hockey', ftAfterOt).sidesSwapped).toBe(true);
  });

  it('Volleyball switches courts after every set AND at 8 points in the deciding 5th set (FIVB Rule 18.2)', () => {
    expect(resolveMatchSideState('volleyball', [ev(1, 'S1 · 10–8')]).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('volleyball', [ev(2, 'S2 · 6–4')]).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('volleyball', [ev(3, 'S3 · 12–10')]).sidesSwapped).toBe(false);
    expect(resolveMatchSideState('volleyball', [ev(4, 'S4 · 9–9')]).sidesSwapped).toBe(true);

    // Deciding 5th set starts on normal side (< 8 pts)
    const s5Early = [ev(4, 'End S4 (25–22)', 'period_end'), ev(5, 'S5 · 3–2')];
    expect(resolveMatchSideState('volleyball', s5Early).sidesSwapped).toBe(false);

    // Leading team reaches 8 points -> immediate mid-set court switch!
    const s5At8 = [...s5Early, ev(5, 'S5 · 8–6', 'score')];
    expect(resolveMatchSideState('volleyball', s5At8).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('volleyball', s5At8).switchLabel).toContain('8 Pts');

    // Remains switched for the rest of Set 5
    const s5End = [...s5At8, ev(5, 'S5 · 15–12', 'score'), ev(5, 'FT', 'full_time')];
    expect(resolveMatchSideState('volleyball', s5End).sidesSwapped).toBe(true);
  });

  it('Tennis follows ITF Rule 10 (change ends after odd games & odd-game sets, reset cleanly per rubber)', () => {
    // Rubber 1 opening kickoff -> normal ends
    const kickoff = [ev(1, 'R1 · S1 0–0', 'kickoff')];
    expect(resolveMatchSideState('tennis', kickoff).sidesSwapped).toBe(false);

    // S1 4-2 = 6 games (gBefore=5 -> ceil(5/2)=3 flips -> swapped!)
    const s1Mid = [...kickoff, ev(1, 'R1 · S1 4–2', 'score')];
    expect(resolveMatchSideState('tennis', s1Mid).sidesSwapped).toBe(true);

    // S1 6-3 = 9 games (gBefore=8 -> ceil(8/2)=4 flips -> back to original ends during game 9!)
    const s1End = [...s1Mid, ev(1, 'R1 · S1 6–3', 'score')];
    expect(resolveMatchSideState('tennis', s1End).sidesSwapped).toBe(false);

    // S2 1-0 = 1st game of Set 2 after 9-game (odd) Set 1 -> 5 prior flips + 0 = 5 -> swapped!
    const s2Game1 = [...s1End, ev(1, 'R1 · S2 1–0', 'score')];
    expect(resolveMatchSideState('tennis', s2Game1).sidesSwapped).toBe(true);

    // S2 5-3 = 8 games in Set 2 after 9-game Set 1 -> 5 + ceil(7/2)=4 -> 9 -> swapped!
    const s2Late = [...s1End, ev(1, 'R1 · S2 5–3', 'defense')];
    expect(resolveMatchSideState('tennis', s2Late).sidesSwapped).toBe(true);

    // Match Point (6-3, 6-4) -> Set 1 = 9 games (5 flips), Set 2 final game 10 (gBefore=9 -> 5 flips) -> 10 -> false!
    const matchPt = [
      ...s2Late,
      ev(1, 'R1 · MATCH PT', 'score', 'Singles #1 (6-3, 6-4) — MATCH POINT!'),
    ];
    expect(resolveMatchSideState('tennis', matchPt).sidesSwapped).toBe(false);

    // Even-game Set 1 (6-4 = 10 games -> 5 flips) -> Set 2 Game 1 stays on same end as Set 1 Game 10 (5 flips -> true)
    const evenSet1 = [
      ev(2, 'R2 · S1 6–4', 'score'),
      ev(2, 'R2 · S2 1–0', 'score'),
    ];
    expect(resolveMatchSideState('tennis', [evenSet1[0]]).sidesSwapped).toBe(true);
    expect(resolveMatchSideState('tennis', evenSet1).sidesSwapped).toBe(true);
  });
});
