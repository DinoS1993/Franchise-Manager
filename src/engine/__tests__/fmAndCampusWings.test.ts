import { describe, expect, it } from 'vitest';
import {
  FACILITY_ORDER,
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

describe('FM Systems & Expanded 8-Facility Campus Sub-Wings', () => {
  const t0 = 1_700_000_000_000;

  it('includes 8 campus facilities and upgrades nested sub-wings inside Youth Academy', () => {
    expect(FACILITY_ORDER).toHaveLength(8);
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
});
