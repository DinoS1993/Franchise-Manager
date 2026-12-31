import { describe, expect, it } from 'vitest';
import {
  assignSpatialChunkIndex,
  computeCrowdLodPlan,
  computeFrontRowCutoffY,
  REAL_GLB_FULL_STADIUM_MAX_TRIS,
} from '../crowdLodPolicy';

describe('crowdLodPolicy (real textured 3D GLB fans + spatial frustum culling)', () => {
  it('keeps 100% real textured GLB fans across the entire stadium for normal crowd GLBs', () => {
    const perfPlan = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 1450,
      glbTrisPerFan: 1800,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });

    expect(perfPlan.glbSeatBudget).toBe(1450);
    expect(perfPlan.xChunks).toBe(4);
    expect(perfPlan.zChunks).toBe(2);
    expect(perfPlan.useCompactLodForSouth).toBe(false);
    // Frustum culling keeps broadcast visible tris well under half of total tris
    expect(perfPlan.estimatedVisibleTris).toBeLessThan(perfPlan.estimatedTotalTris * 0.5);
  });

  it('caps front-row GLB budget only when ultra-heavy player rigs (>4500 tris) are used on mobile', () => {
    const heavyPlan = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 1450,
      glbTrisPerFan: REAL_GLB_FULL_STADIUM_MAX_TRIS + 5500, // 10,000 tris/fan
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });

    expect(heavyPlan.glbSeatBudget).toBeGreaterThan(50);
    expect(heavyPlan.glbSeatBudget).toBeLessThan(1450);
    expect(heavyPlan.useCompactLodForSouth).toBe(true);
    expect(heavyPlan.estimatedVisibleTris).toBeLessThan(600_000);
  });

  it('adapts spatial frustum-culling chunks across indoor & court sports', () => {
    const hockey = computeCrowdLodPlan({
      halfL: 30,
      halfW: 15,
      totalSeats: 950,
      glbTrisPerFan: 1800,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });
    expect(hockey.glbSeatBudget).toBe(950);
    expect(hockey.xChunks).toBe(3);
    expect(hockey.zChunks).toBe(1);

    const basketball = computeCrowdLodPlan({
      halfL: 14,
      halfW: 7.5,
      totalSeats: 950,
      glbTrisPerFan: 1800,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });
    expect(basketball.glbSeatBudget).toBe(950);
    expect(basketball.xChunks).toBe(2);
    expect(basketball.zChunks).toBe(1);
  });

  it('preserves higher close-up GLB budget on ceremonies even with ultra-heavy meshes', () => {
    const liveMatch = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 1650,
      glbTrisPerFan: 10_000,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });
    const ceremony = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 1650,
      glbTrisPerFan: 10_000,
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
    expect(cutoff).toBeCloseTo(2.0, 5);
    expect(computeFrontRowCutoffY(elevations, 0)).toBe(-Infinity);
    expect(computeFrontRowCutoffY(elevations, 99)).toBe(Infinity);
  });
});
