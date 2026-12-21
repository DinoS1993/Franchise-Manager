import { describe, expect, it } from 'vitest';
import { checkSportUnlock } from '../economy';
import {
  getFacilityUpgradeCost,
  getFacilityUpgradeDurationMs,
  resolveCompletedUpgrades,
  startFacilityUpgrade,
} from '../facilities';
import {
  getCampusOverallEvolution,
  getFacilityStageMeta,
  getFacilityVisualTier,
  getNextVisualTierMilestone,
} from '../facilityVisuals';
import { createNewFranchise } from '../franchise';
import { createRng } from '../rng';

describe('timestamp facility upgrades', () => {
  const t0 = 1_700_000_000_000;

  it('starts an upgrade, deducts treasury, sets upgradeEndsAt, and completes on timestamp', () => {
    const state = createNewFranchise(
      { name: 'Campus FC', city: 'Madrid', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(7)
    );

    const expectedCost = getFacilityUpgradeCost('stadium', 1);
    const expectedDuration = getFacilityUpgradeDurationMs('stadium', 1, false);
    expect(expectedDuration).toBeGreaterThanOrEqual(300_000);
    expect(getFacilityUpgradeDurationMs('stadium', 1, true)).toBe(15_000);

    const startRes = startFacilityUpgrade(state, 'stadium', t0);
    expect(startRes.ok).toBe(true);
    expect(startRes.state.treasury).toBe(state.treasury - expectedCost);
    expect(startRes.state.facilities.stadium.upgradeEndsAt).toBe(t0 + expectedDuration);
    expect(startRes.state.facilities.stadium.level).toBe(1);

    // Block concurrent double-upgrade on the same facility
    const dupRes = startFacilityUpgrade(startRes.state, 'stadium', t0 + 5_000);
    expect(dupRes.ok).toBe(false);

    // Not complete 1 second early
    const beforeDone = resolveCompletedUpgrades(startRes.state, t0 + expectedDuration - 1000);
    expect(beforeDone.completed).toHaveLength(0);
    expect(beforeDone.state.facilities.stadium.level).toBe(1);

    // Completes cleanly at upgradeEndsAt and grants +15 Prestige
    const atDone = resolveCompletedUpgrades(startRes.state, t0 + expectedDuration);
    expect(atDone.completed).toEqual(['stadium']);
    expect(atDone.state.facilities.stadium.level).toBe(2);
    expect(atDone.state.facilities.stadium.upgradeEndsAt).toBeNull();
    expect(atDone.state.prestige).toBe(state.prestige + 15);
  });

  it('rejects upgrades when treasury is insufficient', () => {
    const state = createNewFranchise(
      { name: 'LowCash FC', city: 'Rome', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(8)
    );
    const broke = { ...state, treasury: 5_000 };
    const res = startFacilityUpgrade(broke, 'arena', t0);
    expect(res.ok).toBe(false);
    expect(res.state.facilities.arena.upgradeEndsAt).toBeNull();
  });

  it('gates Water Polo behind Aquatic Center Lv.1 and unlocks once construction finishes', () => {
    const base = createNewFranchise(
      { name: 'Aqua Club', city: 'Split', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(9)
    );
    const rich = { ...base, treasury: 5_000_000, prestige: 600 };

    // Blocked while Aquatic Center is Lv.0
    const checkBefore = checkSportUnlock(rich, 'water_polo', t0);
    expect(checkBefore.canUnlock).toBe(false);
    expect(checkBefore.reasons.some((r) => r.includes('Aquatic Center'))).toBe(true);

    // Build Aquatic Center Lv.0 -> Lv.1
    const started = startFacilityUpgrade(rich, 'aquatic_center', t0);
    expect(started.ok).toBe(true);
    const doneAt = started.state.facilities.aquatic_center.upgradeEndsAt!;

    const checkAfter = checkSportUnlock(started.state, 'water_polo', doneAt);
    expect(checkAfter.canUnlock).toBe(true);
  });

  it('evolves facility visual stages from Lv.0 Plot through Lv.15 Iconic Landmark', () => {
    expect(getFacilityVisualTier(0)).toBe(0);
    expect(getFacilityVisualTier(1)).toBe(1);
    expect(getFacilityVisualTier(4)).toBe(2);
    expect(getFacilityVisualTier(7)).toBe(3);
    expect(getFacilityVisualTier(12)).toBe(4);
    expect(getFacilityVisualTier(15)).toBe(4);

    expect(getFacilityStageMeta('stadium', 1).stageName).toBe('Municipal Ground');
    expect(getFacilityStageMeta('stadium', 12).stageName).toBe('Iconic World Cathedral');

    expect(getNextVisualTierMilestone('stadium', 1)?.requiredLevel).toBe(4);
    expect(getNextVisualTierMilestone('stadium', 12)).toBeNull();

    const state = createNewFranchise(
      { name: 'Evo Club', city: 'Belgrade', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(10)
    );
    const evo = getCampusOverallEvolution(state);
    expect(evo.builtCount).toBe(6);
    expect(evo.title).toBe('Rising Club Complex');
  });
});
