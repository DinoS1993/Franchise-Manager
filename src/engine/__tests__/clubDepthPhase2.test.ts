import { describe, expect, it } from 'vitest';
import {
  advanceDivisionUnitSync,
  assignTraitsForAthlete,
  computeDivisionUnitSync,
  computeSquadTraitMatchImpact,
  detectCrossSportGrudge,
  getDoctrineEffects,
  getDoctrineProgress,
  recordRivalryMatch,
  unlockDoctrinePerk,
} from '../clubDepthPhase2';
import {
  generateAnnualAcademyIntakeForSport,
  promoteAnnualIntakeProspect,
} from '../economy';
import {
  getFacilityUpgradeCost,
  getFacilityUpgradeDurationMs,
} from '../facilities';
import {
  createNewFranchise,
  migrateFranchiseState,
  unlockSportDivision,
} from '../franchise';
import { buildSeasonSummary, startNextSeason } from '../league';
import { simulateMatch } from '../matchSimulator';
import { createRng } from '../rng';
import type { SportId } from '../../types/game';

const BASE_NOW = 1_750_000_000_000;

function makePhase2Franchise(extraSports: SportId[] = ['basketball', 'volleyball']) {
  let state = createNewFranchise(
    {
      name: 'AC Valen',
      city: 'Valen',
      primaryColor: '#0EA5E9',
      secondaryColor: '#F59E0B',
    },
    BASE_NOW,
    createRng(108)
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
      youth_academy: { ...state.facilities.youth_academy, level: 5 },
    },
  };
  for (const sp of extraSports) {
    if (!state.unlockedSports.includes(sp)) {
      const u = unlockSportDivision(state, sp, BASE_NOW, createRng(109));
      if (u.ok) state = u.state;
    }
  }
  return state;
}

describe('Phase 2 — Unit Sync, Athlete Traits, Rivalry Ledger, President Doctrine & Season Honors', () => {
  it('tracks sport-specific Unit Sync groups and grows familiarity when starters play together', () => {
    const state = makePhase2Franchise(['basketball', 'volleyball', 'tennis', 'ice_hockey']);

    const fbSync = computeDivisionUnitSync(state.sports.football!);
    expect(fbSync.units.map((u) => u.label)).toEqual(['Backline', 'Engine Room', 'Front Line']);

    const bbSync = computeDivisionUnitSync(state.sports.basketball!);
    expect(bbSync.units.map((u) => u.label)).toEqual(['Backcourt', 'Frontcourt']);

    const vbSync = computeDivisionUnitSync(state.sports.volleyball!);
    expect(vbSync.units.map((u) => u.label)).toEqual(['Net Wall', 'Backcourt Receive']);

    const tnSync = computeDivisionUnitSync(state.sports.tennis!);
    expect(tnSync.units.map((u) => u.label)).toEqual(['Singles Rhythm', 'Doubles Pairing']);

    const hkSync = computeDivisionUnitSync(state.sports.ice_hockey!);
    expect(hkSync.units.map((u) => u.label)).toEqual(['Defense Unit', 'Attack Unit']);

    // Playing together grows Unit Sync score
    const beforeAvg = fbSync.averageScore;
    const nextSlots = advanceDivisionUnitSync(state.sports.football!, 1.3);
    const updatedDiv = { ...state.sports.football!, unitSync: nextSlots };
    const afterAvg = computeDivisionUnitSync(updatedDiv).averageScore;
    expect(afterAvg).toBeGreaterThan(beforeAvg);
  });

  it('assigns 0-2 sport-relevant original Athlete Traits and feeds them into match impact', () => {
    const state = makePhase2Franchise(['basketball', 'volleyball']);
    const fbRoster = state.sports.football!.roster;

    for (const a of fbRoster) {
      expect(Array.isArray(a.traits)).toBe(true);
      expect((a.traits ?? []).length).toBeLessThanOrEqual(2);
    }

    const star = { ...fbRoster[0], traits: ['crowd_catalyst' as const, 'big_match_temperament' as const] };
    const impact = computeSquadTraitMatchImpact([star], {
      userIsHome: true,
      isDerby: true,
      isCup: false,
      isGrudge: false,
      pulseTier: 'fever_pitch',
    });
    expect(impact.att).toBeGreaterThan(2.5);
    expect(impact.def).toBeGreaterThan(0.5);
    expect(impact.highlightLabel).toBeTruthy();

    // Deterministic backfill when migrating legacy athletes without traits
    const legacy = { ...state };
    const stripped = legacy.sports.football!.roster.map((a) => {
      const copy = { ...a };
      delete copy.traits;
      return copy;
    });
    legacy.sports = {
      ...legacy.sports,
      football: { ...legacy.sports.football!, roster: stripped, unitSync: undefined },
    };
    const migrated = migrateFranchiseState(legacy, BASE_NOW);
    expect(migrated.sports.football!.unitSync).toBeDefined();
    expect(migrated.sports.football!.roster.every((a) => Array.isArray(a.traits))).toBe(true);

    const det1 = assignTraitsForAthlete(fbRoster[0]);
    const det2 = assignTraitsForAthlete(fbRoster[0]);
    expect(det1).toEqual(det2);
  });

  it('tracks Multi-Sport Rivalry Ledger and triggers Cross-Sport Grudge on cross-sport rematches', () => {
    const state = makePhase2Franchise(['basketball']);
    const rivalName = 'Real Solaria';

    // Lose to Real Solaria in Football
    const ledgerAfterLoss = recordRivalryMatch(state, {
      opponentName: rivalName,
      opponentShortCode: 'RSO',
      opponentColor: '#F59E0B',
      sportId: 'football',
      userScore: 1,
      oppScore: 2,
      now: BASE_NOW,
    });
    const stateAfterLoss = { ...state, rivalryLedger: ledgerAfterLoss };

    // Facing Real Solaria in Football is NOT cross-sport; facing them in Basketball IS a Cross-Sport Grudge!
    const sameSport = detectCrossSportGrudge(stateAfterLoss, rivalName, 'football');
    expect(sameSport.active).toBe(false);

    const crossSport = detectCrossSportGrudge(stateAfterLoss, rivalName, 'basketball');
    expect(crossSport.active).toBe(true);
    expect(crossSport.lostSportId).toBe('football');
    expect(crossSport.scoreLine).toBe('1–2');

    // Simulating a Basketball match vs Real Solaria injects heightened Grudge commentary
    const bDiv = stateAfterLoss.sports.basketball!;
    const grudgeOpponent = { ...bDiv.teams[1], name: rivalName, shortCode: 'RSO' };
    const sim = simulateMatch({
      state: stateAfterLoss,
      sportId: 'basketball',
      season: 1,
      round: 1,
      homeTeam: bDiv.teams[0],
      awayTeam: grudgeOpponent,
      now: BASE_NOW + 1000,
      seed: 303,
    });
    expect(sim.events.some((ev) => ev.text.includes('CROSS-SPORT GRUDGE'))).toBe(true);
  });

  it('unlocks President Doctrine perks with free Dynasty Tier points and applies facility/intake effects', () => {
    const state = makePhase2Franchise(['basketball']);

    // Tier 1 has 0 points; Tier 4 has 3 free Doctrine points
    expect(getDoctrineProgress(state, 1).availablePoints).toBe(0);
    expect(getDoctrineProgress(state, 4).availablePoints).toBe(3);

    const blocked = unlockDoctrinePerk(state, 'rapid_blueprints', 1, BASE_NOW);
    expect(blocked.ok).toBe(false);

    const u1 = unlockDoctrinePerk(state, 'rapid_blueprints', 4, BASE_NOW);
    expect(u1.ok).toBe(true);
    const u2 = unlockDoctrinePerk(u1.state, 'eco_efficient_works', 4, BASE_NOW);
    expect(u2.ok).toBe(true);
    const u3 = unlockDoctrinePerk(u2.state, 'master_complex', 4, BASE_NOW);
    expect(u3.ok).toBe(true);

    const fx = getDoctrineEffects(u3.state.doctrine);
    expect(fx.campusTimerMul).toBe(0.94);
    expect(fx.campusCostMul).toBe(0.94);
    expect(fx.extraAcademyProspects).toBe(1);

    // Facility cost & timer reflect 6% reduction
    const baseCost = getFacilityUpgradeCost('stadium', 3, 1.0);
    const discCost = getFacilityUpgradeCost('stadium', 3, fx.campusCostMul);
    expect(discCost).toBeLessThan(baseCost);

    const baseTimer = getFacilityUpgradeDurationMs('stadium', 3, false, 1.0);
    const discTimer = getFacilityUpgradeDurationMs('stadium', 3, false, fx.campusTimerMul);
    expect(discTimer).toBeLessThan(baseTimer);

    // Annual Academy Intake yields 3 prospects normally, 4 with Master Complex perk
    const baseIntake = generateAnnualAcademyIntakeForSport(state, 'football', BASE_NOW, createRng(11));
    const boostedIntake = generateAnnualAcademyIntakeForSport(u3.state, 'football', BASE_NOW, createRng(11));
    expect(baseIntake).toHaveLength(3);
    expect(boostedIntake).toHaveLength(4);
    expect(boostedIntake[0].signingFee).toBe(0);

    // Promoting a homegrown intake prospect adds them free to the roster
    const promo = promoteAnnualIntakeProspect(u3.state, boostedIntake[0], BASE_NOW);
    expect(promo.ok).toBe(true);
    expect(promo.state.sports.football!.roster.length).toBe(
      u3.state.sports.football!.roster.length + 1
    );
  });

  it('archives Season Honors automatically when rolling over to the next season', () => {
    const state = makePhase2Franchise(['basketball']);
    const fbDiv = state.sports.football!;
    const summary = buildSeasonSummary(fbDiv, BASE_NOW);
    const readyState = {
      ...state,
      sports: {
        ...state.sports,
        football: {
          ...fbDiv,
          pendingSeasonSummary: summary,
        },
      },
    };

    const rolled = startNextSeason(readyState, 'football', BASE_NOW + 5000, createRng(77));
    expect(rolled.ok).toBe(true);
    expect(rolled.honor).toBeDefined();
    expect(rolled.state.seasonHonorsArchive?.length).toBe(1);
    expect(rolled.state.seasonHonorsArchive?.[0].season).toBe(1);
    expect(rolled.state.seasonHonorsArchive?.[0].sportId).toBe('football');
  });
});
