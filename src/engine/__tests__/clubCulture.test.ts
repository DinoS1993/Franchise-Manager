import { describe, expect, it } from 'vitest';
import { trainAthlete } from '../athlete';
import {
  applyMatchToSupporterPulse,
  assignHqDirective,
  buildMatchDeskAnalysis,
  getActiveDirectiveEffects,
  getSocietySurgeModifiers,
  HQ_DIRECTIVE_COOLDOWN_MS,
  resolveSupporterPulse,
  SOCIETY_SURGE_DURATION_MS,
} from '../clubCulture';
import {
  createNewFranchise,
  migrateFranchiseState,
  unlockSportDivision,
} from '../franchise';
import {
  buildSportMatchStatRows,
  predictMatchProbability,
  simulateMatch,
} from '../matchSimulator';
import { createRng } from '../rng';
import type { SportId } from '../../types/game';

const BASE_NOW = 1_750_000_000_000;

function makeFranchiseWithSports(extraSports: SportId[] = ['basketball']) {
  let state = createNewFranchise(
    {
      name: 'AC Valen',
      city: 'Valen',
      primaryColor: '#0EA5E9',
      secondaryColor: '#F59E0B',
    },
    BASE_NOW,
    createRng(77)
  );
  state = {
    ...state,
    treasury: 15_000_000,
    prestige: 2000,
    facilities: {
      ...state.facilities,
      arena: { ...state.facilities.arena, level: 4 },
      aquatic_center: { ...state.facilities.aquatic_center, level: 2 },
      tennis_center: { ...state.facilities.tennis_center, level: 2 },
      commercial_plaza: { ...state.facilities.commercial_plaza, level: 3 },
      medical_lab: { ...state.facilities.medical_lab, level: 4 },
      analytics_hub: { ...state.facilities.analytics_hub, level: 4 },
      youth_academy: { ...state.facilities.youth_academy, level: 4 },
    },
  };
  for (const sp of extraSports) {
    if (!state.unlockedSports.includes(sp)) {
      const unlocked = unlockSportDivision(state, sp, BASE_NOW, createRng(99));
      if (unlocked.ok) state = unlocked.state;
    }
  }
  return state;
}

describe('Phase 1 — Match Desk Analysis, Supporter Pulse & Campus HQ Directives', () => {
  it('builds a 3-bullet telemetry Match Desk Analysis across all 7 sports', () => {
    const sports: SportId[] = [
      'football',
      'basketball',
      'volleyball',
      'tennis',
      'handball',
      'water_polo',
      'ice_hockey',
    ];
    const state = makeFranchiseWithSports(sports);

    for (const sportId of sports) {
      const div = state.sports[sportId]!;
      const result = simulateMatch({
        state,
        sportId,
        season: 1,
        round: 1,
        homeTeam: div.teams[0],
        awayTeam: div.teams[1],
        now: BASE_NOW,
        seed: 404,
      });

      expect(result.matchDeskMeta).toBeDefined();
      const rows = buildSportMatchStatRows(result, 100, true);
      const report = buildMatchDeskAnalysis(result, rows, {
        subsMade: 2,
        shoutsUsed: 1,
        formationName: 'Test Shape',
        avgCondition: 82,
      });

      expect(report.bullets).toHaveLength(3);
      expect(report.bullets[0].category).toBe('Tactical Edge');
      expect(report.bullets[1].category).toBe('Condition & Depth');
      expect(report.bullets[2].category).toBe('Decisive Factor');
      for (const b of report.bullets) {
        expect(b.text.length).toBeGreaterThan(20);
      }
    }
  });

  it('flags Rotate Squad when starting condition is critically fatigued', () => {
    const state = makeFranchiseWithSports(['basketball']);
    const div = state.sports.football!;
    const result = simulateMatch({
      state,
      sportId: 'football',
      season: 1,
      round: 1,
      homeTeam: div.teams[0],
      awayTeam: div.teams[1],
      now: BASE_NOW,
      seed: 12,
    });
    const rows = buildSportMatchStatRows(result, 100, true);
    const fatiguedReport = buildMatchDeskAnalysis(result, rows, {
      subsMade: 0,
      avgCondition: 62,
    });

    expect(fatiguedReport.bullets[1].tone).toBe('warning');
    expect(fatiguedReport.recommendedAction?.kind).toBe('rotate');
    expect(fatiguedReport.recommendedAction?.label).toBe('Rotate Squad');
  });

  it('evolves Supporter Pulse and triggers cross-sport Society Surge for OTHER divisions only', () => {
    const state = makeFranchiseWithSports(['basketball']);
    const initialPulse = resolveSupporterPulse(state, BASE_NOW);
    expect(initialPulse.surgeActive).toBe(false);

    // Winning a football rivalry match boosts pulse and activates a 24h Society Surge
    const { pulse, triggeredSurge } = applyMatchToSupporterPulse(state, {
      sportId: 'football',
      outcome: 'win',
      userIsHome: true,
      isDerby: true,
      newWinStreak: 1,
      now: BASE_NOW,
    });
    expect(triggeredSurge).toBe(true);
    expect(pulse.score).toBeGreaterThan(initialPulse.state.score);
    expect(pulse.surgeActiveUntil).toBe(BASE_NOW + SOCIETY_SURGE_DURATION_MS);

    const surgedState = { ...state, supporterPulse: pulse };

    // Cross-sport rule: Basketball gets the Society Surge boost; Football (source) does not
    const footballMods = getSocietySurgeModifiers(surgedState, 'football', BASE_NOW + 60_000);
    const bballMods = getSocietySurgeModifiers(surgedState, 'basketball', BASE_NOW + 60_000);
    expect(footballMods.activeForSport).toBe(false);
    expect(footballMods.gateBonusPct).toBe(0);
    expect(bballMods.activeForSport).toBe(true);
    expect(bballMods.gateBonusPct).toBeGreaterThanOrEqual(10);
    expect(bballMods.gateBonusPct).toBeLessThanOrEqual(15);
    expect(bballMods.homeMomentumBonus).toBeGreaterThan(0);

    // Expires cleanly after 24h
    const expiredMods = getSocietySurgeModifiers(
      surgedState,
      'basketball',
      BASE_NOW + SOCIETY_SURGE_DURATION_MS + 1000
    );
    expect(expiredMods.activeForSport).toBe(false);
  });

  it('assigns Weekly Campus HQ Directives, enforces cooldown, and applies facility-scaled bonuses', () => {
    const state = makeFranchiseWithSports(['basketball']);

    // Locked sport rejected
    const badAssign = assignHqDirective(state, 'recovery_priority', 'ice_hockey', BASE_NOW);
    expect(badAssign.ok).toBe(false);

    // Valid assignment to football
    const assigned = assignHqDirective(state, 'match_prep_focus', 'football', BASE_NOW);
    expect(assigned.ok).toBe(true);
    expect(assigned.state.hqDirective?.directiveId).toBe('match_prep_focus');
    expect(assigned.state.hqDirective?.targetSportId).toBe('football');

    const footballFx = getActiveDirectiveEffects(assigned.state, 'football');
    const bballFx = getActiveDirectiveEffects(assigned.state, 'basketball');
    expect(footballFx.active).toBe(true);
    expect(footballFx.matchPrepEdge).toBeGreaterThan(0);
    expect(footballFx.extraCohesionGain).toBe(2);
    expect(bballFx.active).toBe(false);

    // Surface Analytics Directive edge in pre-match prediction
    const fDiv = assigned.state.sports.football!;
    const pred = predictMatchProbability({
      state: assigned.state,
      sportId: 'football',
      homeTeam: fDiv.teams[0],
      awayTeam: fDiv.teams[1],
    });
    expect(pred.edges.some((e) => e.label.includes('Analytics Directive'))).toBe(true);

    // Cooldown prevents immediate switch unless expired or devFastMode is active
    const blockedSwitch = assignHqDirective(
      assigned.state,
      'recovery_priority',
      'basketball',
      BASE_NOW + 60_000
    );
    expect(blockedSwitch.ok).toBe(false);

    const unlockedAfterWeek = assignHqDirective(
      assigned.state,
      'prospect_spotlight',
      'basketball',
      BASE_NOW + HQ_DIRECTIVE_COOLDOWN_MS + 1000
    );
    expect(unlockedAfterWeek.ok).toBe(true);
    const academyFx = getActiveDirectiveEffects(unlockedAfterWeek.state, 'basketball');
    expect(academyFx.u21GrowthChanceBonus).toBeGreaterThan(0.25);

    // U21 training accepts u21GrowthBonus cleanly without throwing or overflowing potential
    const youngPlayer = {
      ...unlockedAfterWeek.state.sports.basketball!.roster[0],
      age: 19,
      overall: 62,
      potential: 82,
      lastTrainedAt: 0,
    };
    const trained = trainAthlete(
      youngPlayer,
      4,
      BASE_NOW + HQ_DIRECTIVE_COOLDOWN_MS + 1000,
      createRng(5),
      academyFx.u21GrowthChanceBonus
    );
    expect(trained.ok).toBe(true);
    expect(trained.athlete).toBeDefined();
    expect(trained.athlete!.overall).toBeGreaterThanOrEqual(youngPlayer.overall);
    expect(trained.athlete!.overall).toBeLessThanOrEqual(trained.athlete!.potential);
  });

  it('backfills supporterPulse and hqDirective cleanly when migrating legacy saves', () => {
    const state = makeFranchiseWithSports();
    const legacy = { ...state } as Record<string, unknown>;
    delete legacy.supporterPulse;
    delete legacy.hqDirective;

    const migrated = migrateFranchiseState(legacy as unknown as typeof state, BASE_NOW);
    expect(migrated.supporterPulse).toBeDefined();
    expect(migrated.supporterPulse?.tier).toBeDefined();
    expect(migrated.hqDirective).toBeNull();
  });
});
