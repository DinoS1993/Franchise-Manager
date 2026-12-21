import { describe, expect, it } from 'vitest';
import {
  buildLegacyMonument,
  convertSeasonalLegendTrophies,
  DYNASTY_TIERS,
  getEndgameAchievements,
  getHallOfFameAuraPct,
  inductIntoHallOfFame,
  MAX_STAFF_LEVEL,
} from '../clubOps';
import {
  FACILITY_ORDER,
  FACILITY_SPECS,
  getFacilityUpgradeDurationMs,
  getSubUpgradeLevel,
  upgradeFacilitySubWing,
} from '../facilities';
import {
  buildOppositionScoutReport,
  claimBoardObjective,
  evaluateBoardObjectives,
  praiseOrChatAthlete,
  renewAthleteContract,
  updateAthleteFmSettings,
} from '../fmSystems';
import { createNewFranchise } from '../franchise';
import { createRng } from '../rng';

describe('FM Systems, 8-12 Month Progression & Post-Max Eternal Endgame', () => {
  const t0 = 1_700_000_000_000;

  it('includes 8 campus facilities (Lv.15 max, Lv.8 wings) and upgrades nested sub-wings inside Youth Academy', () => {
    expect(FACILITY_ORDER).toHaveLength(8);
    expect(FACILITY_SPECS.stadium.maxLevel).toBe(15);
    expect(FACILITY_SPECS.analytics_hub.subUpgrades[0].maxLevel).toBe(8);
    expect(getFacilityUpgradeDurationMs('stadium', 14)).toBe(72 * 3600 * 1000);
    expect(MAX_STAFF_LEVEL).toBe(8);
    expect(DYNASTY_TIERS).toHaveLength(10);

    const state = createNewFranchise(
      { name: 'Academy FC', city: 'Belgrade', primaryColor: '#EF4444', secondaryColor: '#FFFFFF' },
      t0,
      createRng(41)
    );

    const res = upgradeFacilitySubWing(state, 'youth_academy', 'youth_coaching', t0);
    expect(res.ok).toBe(true);
    expect(getSubUpgradeLevel(res.state, 'youth_academy', 'youth_coaching')).toBe(1);
    expect(res.state.prestige).toBe(state.prestige + 8);

    // Completing a sub-wing automatically completes the Board Objective!
    const evalState = evaluateBoardObjectives(res.state);
    const claim = claimBoardObjective(evalState, 'obj_subwing', t0 + 1000);
    expect(claim.ok).toBe(true);
    expect(claim.state.board!.confidence).toBeGreaterThan(state.board!.confidence);
  });

  it('generates Opposition Scout Dossier, supports 1-on-1 praise, FM roles & contract renewal', () => {
    const state = createNewFranchise(
      { name: 'FM Pro Club', city: 'Barcelona', primaryColor: '#0EA5E9', secondaryColor: '#DC2626' },
      t0,
      createRng(42)
    );

    const report = buildOppositionScoutReport(state, 'football');
    expect(report).not.toBeNull();
    expect(report!.recommendedCounter).toBeDefined();

    const player = state.sports.football!.roster[0];
    const praised = praiseOrChatAthlete(state, 'football', player.id, t0);
    expect(praised.ok).toBe(true);
    expect(praised.state.sports.football!.roster[0].morale).toBeGreaterThan(player.morale);

    const renewed = renewAthleteContract(praised.state, 'football', player.id, t0 + 1000);
    expect(renewed.ok).toBe(true);
    expect(renewed.state.sports.football!.roster[0].contractSeasons).toBeGreaterThan(
      player.contractSeasons ?? 2
    );

    const roled = updateAthleteFmSettings(
      renewed.state,
      'football',
      player.id,
      { playerRole: 'Deep-Lying Playmaker', trainingFocus: 'tacticalIQ' },
      t0 + 2000
    );
    expect(roled.sports.football!.roster[0].playerRole).toBe('Deep-Lying Playmaker');
  });

  it('supports Post-Max Eternal Endgame: Hall of Fame induction, Infinite Legacy Monuments & Legends Trophy banking', () => {
    const base = createNewFranchise(
      { name: 'Immortal Club', city: 'Belgrade', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(99)
    );

    // Make one veteran eligible for Hall of Fame + give endgame Treasury & Legends ELO
    const fb = base.sports.football!;
    const veteran = { ...fb.roster[0], age: 33, overall: 89, jerseyNumber: 10 };
    const endgameState = {
      ...base,
      treasury: 10_000_000,
      pvp: { ...base.pvp, elo: 1450 },
      sports: {
        ...base.sports,
        football: { ...fb, roster: [veteran, ...fb.roster.slice(1)] },
      },
    };

    const hof = inductIntoHallOfFame(endgameState, 'football', veteran.id, t0 + 5000);
    expect(hof.ok).toBe(true);
    expect(hof.state.hallOfFame).toHaveLength(1);
    expect(getHallOfFameAuraPct(hof.state)).toBe(1);
    expect(hof.state.prestige).toBe(endgameState.prestige + 120);

    const mon = buildLegacyMonument(hof.state, t0 + 6000);
    expect(mon.ok).toBe(true);
    expect(mon.state.legacyMonumentLevel).toBe(1);
    expect(mon.state.treasury).toBe(endgameState.treasury - 2_500_000);

    const leg = convertSeasonalLegendTrophies(mon.state, t0 + 7000);
    expect(leg.ok).toBe(true);
    expect(leg.state.legendTrophies).toBe(250);
    expect(leg.state.pvp.elo).toBe(1200);
    expect(leg.state.tokens).toBeGreaterThan(mon.state.tokens);

    const milestones = getEndgameAchievements(leg.state);
    expect(milestones).toHaveLength(6);
  });
});
