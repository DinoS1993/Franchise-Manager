import { describe, expect, it } from 'vitest';
import {
  assignSpatialChunkIndex,
  COMPACT_3D_FAN_LOD_TRIS,
  computeCrowdLodPlan,
  computeFrontRowCutoffY,
} from '../crowdLodPolicy';

describe('crowdLodPolicy (mobile 60 FPS hybrid 3D LOD & spatial frustum culling)', () => {
  it('caps Football mobile visible crowd triangles tightly even with heavy GLB fan meshes', () => {
    const perfPlan = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 1950,
      glbTrisPerFan: 3500,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });

    expect(perfPlan.xChunks).toBe(4);
    expect(perfPlan.zChunks).toBe(2);
    expect(perfPlan.useCompactLodForSouth).toBe(true);
    expect(perfPlan.glbSeatBudget).toBeGreaterThan(0);
    expect(perfPlan.glbSeatBudget).toBeLessThanOrEqual(60);
    expect(perfPlan.estimatedVisibleTris).toBeLessThan(300_000);

    const highPlan = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 2400,
      glbTrisPerFan: 3500,
      isMobile: true,
      quality: 'high',
      isHomeCeremony: false,
    });
    expect(highPlan.glbSeatBudget).toBeGreaterThan(perfPlan.glbSeatBudget);
    expect(highPlan.estimatedVisibleTris).toBeLessThan(420_000);
  });

  it('drops to uniform compact 3D LOD on mobile Performance when runtime player GLBs are ultra-heavy', () => {
    const plan = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 1950,
      glbTrisPerFan: 10_000,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });

    expect(plan.glbSeatBudget).toBe(0);
    expect(plan.estimatedTotalTris).toBe(1950 * COMPACT_3D_FAN_LOD_TRIS);
    expect(plan.estimatedVisibleTris).toBeLessThan(200_000);
  });

  it('adapts chunk counts and triangle budgets across indoor & court sports', () => {
    const hockey = computeCrowdLodPlan({
      halfL: 30,
      halfW: 15,
      totalSeats: 1100,
      glbTrisPerFan: 2400,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });
    expect(hockey.xChunks).toBe(3);
    expect(hockey.zChunks).toBe(1);
    expect(hockey.estimatedVisibleTris).toBeLessThan(250_000);

    const basketball = computeCrowdLodPlan({
      halfL: 14,
      halfW: 7.5,
      totalSeats: 1100,
      glbTrisPerFan: 2400,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });
    expect(basketball.xChunks).toBe(2);
    expect(basketball.zChunks).toBe(1);
    expect(basketball.estimatedVisibleTris).toBeLessThan(300_000);
  });

  it('preserves higher close-up GLB crowd detail during home ceremonies', () => {
    const liveMatch = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 2100,
      glbTrisPerFan: 1800,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });
    const ceremony = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 2100,
      glbTrisPerFan: 1800,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: true,
    });
    expect(ceremony.glbSeatBudget).toBeGreaterThan(liveMatch.glbSeatBudget);
    expect(ceremony.useCompactLodForSouth).toBe(false);
  });

  it('partitions spatial chunks deterministically across all 4 stands without out-of-bounds indices', () => {
    const xs = [-65, -30, 0, 30, 65];
    const chunks = xs.map((x) => assignSpatialChunkIndex('north', x, -40, 52.5, 34, 4, 2));
    expect(chunks[0]).toBe(0);
    expect(chunks[chunks.length - 1]).toBe(3);
    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i]).toBeGreaterThanOrEqual(chunks[i - 1]);
    }

    const westTop = assignSpatialChunkIndex('west', -58, -25, 52.5, 34, 4, 2);
    const westBot = assignSpatialChunkIndex('west', -58, 25, 52.5, 34, 4, 2);
    expect(westTop).toBe(0);
    expect(westBot).toBe(1);
  });

  it('selects the lowest-elevation front rows for full-detail GLB placement', () => {
    const elevations = [8.5, 1.2, 4.4, 2.0, 6.1, 1.5, 9.0, 3.1];
    const cutoff = computeFrontRowCutoffY(elevations, 3);
    // 3 lowest elevations are 1.2, 1.5, 2.0 -> cutoff should be 2.0
    expect(cutoff).toBeCloseTo(2.0, 5);
    expect(computeFrontRowCutoffY(elevations, 0)).toBe(-Infinity);
    expect(computeFrontRowCutoffY(elevations, 99)).toBe(Infinity);
  });
});
