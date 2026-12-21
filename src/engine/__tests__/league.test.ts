import { describe, expect, it } from 'vitest';
import { createNewFranchise, playNextMatch } from '../franchise';
import { computeStandings, startNextSeason } from '../league';
import { createRng } from '../rng';

describe('league schedule, standings, and Season N+1 rollover', () => {
  const t0 = 1_700_000_000_000;

  it('creates a 12-team 22-round double round-robin schedule and rolls cleanly into Season 2', () => {
    let state = createNewFranchise(
      { name: 'Season FC', city: 'Belgrade', primaryColor: '#EF4444', secondaryColor: '#F8FAFC' },
      t0,
      createRng(77)
    );

    const fb = state.sports.football!;
    expect(fb.teams).toHaveLength(12);
    expect(fb.fixtures).toHaveLength(132); // 22 rounds x 6 fixtures

    const initialAvgAge =
      fb.roster.reduce((sum, a) => sum + a.age, 0) / fb.roster.length;

    // Play all 22 rounds
    for (let round = 1; round <= 22; round++) {
      const res = playNextMatch(state, 'football', t0 + round * 10_000, 1000 + round);
      expect(res.ok).toBe(true);
      state = res.state;
    }

    const completedDiv = state.sports.football!;
    expect(completedDiv.pendingSeasonSummary).not.toBeNull();

    const standings = computeStandings(completedDiv);
    expect(standings).toHaveLength(12);
    for (const row of standings) {
      expect(row.played).toBe(22);
      expect(row.won + row.drawn + row.lost).toBe(22);
      expect(row.points).toBe(row.won * 3 + row.drawn);
    }

    const treasuryBeforeRollover = state.treasury;
    const rollover = startNextSeason(state, 'football', t0 + 200_000, createRng(88));
    expect(rollover.ok).toBe(true);

    const s2 = rollover.state.sports.football!;
    expect(s2.season).toBe(2);
    expect(s2.currentRound).toBe(1);
    expect(s2.pendingSeasonSummary).toBeNull();
    expect(s2.history).toHaveLength(1);
    expect(rollover.state.treasury).toBeGreaterThan(treasuryBeforeRollover);

    const nextAvgAge =
      s2.roster.reduce((sum, a) => sum + a.age, 0) / s2.roster.length;
    expect(nextAvgAge).toBeCloseTo(initialAvgAge + 1, 5);
  });
});
