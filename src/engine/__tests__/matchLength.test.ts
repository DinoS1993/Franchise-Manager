import { describe, expect, it } from 'vitest';
import { createNewFranchise, unlockSportDivision } from '../franchise';
import { simulateMatch } from '../matchSimulator';
import { createRng } from '../rng';
import {
  MATCH_LENGTH_PRESETS,
  applyMatchLengthToEvents,
  buildTouchlineDecisionPrompt,
  computeMatchMomentum,
  getShoutAvailability,
  type MatchLengthMode,
} from '../matchLength';
import type { MatchEvent, SportId } from '../../types/game';

const ALL_SPORTS: SportId[] = [
  'football',
  'basketball',
  'ice_hockey',
  'handball',
  'volleyball',
  'water_polo',
  'tennis',
];

describe('matchLength (5-tier length, scoreline invariance, momentum, shouts & 5s decisions)', () => {
  it('defines all 5 ordered match length presets with Medium as balanced 1.0x default', () => {
    expect(MATCH_LENGTH_PRESETS.map((p) => p.id)).toEqual([
      'short',
      'short_medium',
      'medium',
      'medium_long',
      'long',
    ]);
    const med = MATCH_LENGTH_PRESETS.find((p) => p.id === 'medium')!;
    expect(med.tickMultiplier).toBe(1.0);
    expect(med.tacticalPromptCount).toBe(0);
    expect(MATCH_LENGTH_PRESETS.find((p) => p.id === 'medium_long')?.tacticalPromptCount).toBe(1);
    expect(MATCH_LENGTH_PRESETS.find((p) => p.id === 'long')?.tacticalPromptCount).toBe(2);
  });

  it('preserves 100% identical final scorelines and scoring/drama events across all 5 presets and all 7 sports', () => {
    const base = createNewFranchise(
      {
        name: 'AC Valen',
        city: 'Valen',
        primaryColor: '#0EA5E9',
        secondaryColor: '#F59E0B',
      },
      1_700_000_000_000,
      createRng(42)
    );
    let state = {
      ...base,
      treasury: 50_000_000,
      prestige: 2000,
      facilities: Object.fromEntries(
        Object.entries(base.facilities).map(([k, v]) => [k, { ...v, level: Math.max(3, v.level) }])
      ) as typeof base.facilities,
    };
    for (const s of ALL_SPORTS) {
      if (!state.sports[s]) {
        const res = unlockSportDivision(state, s, 1_700_000_000_100, createRng(99));
        if (res.ok) state = res.state;
      }
    }

    const modes: MatchLengthMode[] = ['short', 'short_medium', 'medium', 'medium_long', 'long'];

    for (const sportId of ALL_SPORTS) {
      const div = state.sports[sportId];
      expect(div).toBeDefined();
      const homeTeam = div!.teams[0];
      const awayTeam = div!.teams[1];
      const match = simulateMatch({
        state,
        sportId,
        mode: 'scrimmage',
        season: 1,
        round: 1,
        homeTeam,
        awayTeam,
        now: 1_700_000_010_000 + sportId.length * 997,
        seed: 202 + sportId.length,
      });

      const baseScoreIds = match.events.filter((e) => e.type === 'score').map((e) => e.id);
      const baseDramaIds = match.events.filter((e) => e.type === 'drama').map((e) => e.id);

      const lengths: Record<MatchLengthMode, number> = {
        short: 0,
        short_medium: 0,
        medium: 0,
        medium_long: 0,
        long: 0,
      };

      for (const mode of modes) {
        const adapted = applyMatchLengthToEvents({
          events: match.events,
          sportId,
          homeTeamName: match.homeTeamName,
          awayTeamName: match.awayTeamName,
          mode,
          seedKey: match.id,
        });
        lengths[mode] = adapted.length;

        // Every score and drama event must survive untouched
        expect(adapted.filter((e) => e.type === 'score').map((e) => e.id)).toEqual(baseScoreIds);
        expect(adapted.filter((e) => e.type === 'drama').map((e) => e.id)).toEqual(baseDramaIds);
        // Final running score must match the original match exactly
        const last = adapted[adapted.length - 1];
        expect(last.homeScore).toBe(match.homeScore);
        expect(last.awayScore).toBe(match.awayScore);
      }

      // Monotonic length scaling: short <= short_medium <= medium < medium_long < long
      expect(lengths.short).toBeLessThanOrEqual(lengths.short_medium);
      expect(lengths.short_medium).toBeLessThanOrEqual(lengths.medium);
      expect(lengths.medium).toBeLessThan(lengths.medium_long);
      expect(lengths.medium_long).toBeLessThan(lengths.long);
    }
  });

  it('computes live match momentum with surge detection and clean [18, 82] bounds', () => {
    const mk = (id: string, team: 'home' | 'away', type: MatchEvent['type']): MatchEvent => ({
      id,
      clock: "20'",
      period: 1,
      team,
      type,
      homeScore: 1,
      awayScore: 0,
      text: 'play',
    });

    const neutral = computeMatchMomentum([]);
    expect(neutral.homePct).toBe(50);
    expect(neutral.leader).toBe('even');
    expect(neutral.hotStreak).toBe(false);

    const homeSurge = computeMatchMomentum([
      mk('1', 'home', 'highlight'),
      mk('2', 'home', 'score'),
      mk('3', 'home', 'highlight'),
      mk('4', 'home', 'defense'),
      mk('5', 'home', 'score'),
    ]);
    expect(homeSurge.leader).toBe('home');
    expect(homeSurge.hotStreak).toBe(true);
    expect(homeSurge.homePct).toBeLessThanOrEqual(82);
    expect(homeSurge.homePct + homeSurge.awayPct).toBe(100);
  });

  it('grants cooldown-based extra shouts on Med-Long and Long while keeping per-period shouts on Medium', () => {
    // Medium: locked until next period
    expect(
      getShoutAvailability({
        mode: 'medium',
        currentPeriod: 1,
        lastShoutPeriod: 1,
        visibleEventCount: 20,
        lastShoutEventCount: 5,
      })
    ).toEqual({ available: false, eventsRemaining: 0 });

    // Long: recharges after 7 plays in the same period
    expect(
      getShoutAvailability({
        mode: 'long',
        currentPeriod: 1,
        lastShoutPeriod: 1,
        visibleEventCount: 9,
        lastShoutEventCount: 5,
      })
    ).toEqual({ available: false, eventsRemaining: 3 });

    expect(
      getShoutAvailability({
        mode: 'long',
        currentPeriod: 1,
        lastShoutPeriod: 1,
        visibleEventCount: 12,
        lastShoutEventCount: 5,
      })
    ).toEqual({ available: true, eventsRemaining: 0 });
  });

  it('builds sport-authentic 3-option AI shift & crunch-time Touchline Decision prompts', () => {
    const leadingPrompt = buildTouchlineDecisionPrompt({
      sportId: 'football',
      promptIndex: 0,
      clock: "58'",
      scoreDiff: 1,
      opponentName: 'FK Jadran',
      userClubName: 'AC Valen',
      momentumAgainstUser: false,
    });
    expect(leadingPrompt.kind).toBe('ai_shift');
    expect(leadingPrompt.options).toHaveLength(3);
    expect(leadingPrompt.options.some((o) => o.recommended)).toBe(true);

    const crunchPrompt = buildTouchlineDecisionPrompt({
      sportId: 'basketball',
      promptIndex: 1,
      clock: 'Q4 02:15',
      scoreDiff: 0,
      opponentName: 'BC Orion',
      userClubName: 'AC Valen',
      momentumAgainstUser: false,
    });
    expect(crunchPrompt.kind).toBe('tactical_dilemma');
    expect(crunchPrompt.options).toHaveLength(3);
  });
});
