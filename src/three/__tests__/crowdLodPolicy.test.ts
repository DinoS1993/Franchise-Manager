import { describe, expect, it } from 'vitest';
import {
  assignSpatialChunkIndex,
  computeCrowdLodPlan,
  computeFrontRowCutoffY,
} from '../crowdLodPolicy';

describe('crowdLodPolicy (100% uniform real GLB fans + spatial frustum culling)', () => {
  it('keeps 100% uniform high-res GLB fans on both mobile and desktop (zero mixed styles)', () => {
    for (const isMobile of [true, false]) {
      for (const glbTrisPerFan of [1800, 5500, 10_000]) {
        const plan = computeCrowdLodPlan({
          halfL: 52.5,
          halfW: 34,
          totalSeats: 1150,
          glbTrisPerFan,
          isMobile,
          quality: 'performance',
          isHomeCeremony: false,
        });

        expect(plan.glbSeatBudget).toBe(1150);
        expect(plan.useCompactLodForSouth).toBe(false);
        expect(plan.xChunks).toBe(4);
        expect(plan.zChunks).toBe(2);
        expect(plan.estimatedVisibleTris).toBeLessThan(plan.estimatedTotalTris * 0.5);
      }
    }
  });

  it('adapts spatial frustum-culling chunks across indoor & court sports', () => {
    const hockey = computeCrowdLodPlan({
      halfL: 30,
      halfW: 15,
      totalSeats: 800,
      glbTrisPerFan: 2400,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });
    expect(hockey.glbSeatBudget).toBe(800);
    expect(hockey.xChunks).toBe(3);
    expect(hockey.zChunks).toBe(1);

    const basketball = computeCrowdLodPlan({
      halfL: 14,
      halfW: 7.5,
      totalSeats: 800,
      glbTrisPerFan: 2400,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });
    expect(basketball.glbSeatBudget).toBe(800);
    expect(basketball.xChunks).toBe(2);
    expect(basketball.zChunks).toBe(1);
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

  it('computes elevation cutoff cleanly for any seat budget', () => {
    const elevations = [8.5, 1.2, 4.4, 2.0, 6.1, 1.5, 9.0, 3.1];
    expect(computeFrontRowCutoffY(elevations, 3)).toBeCloseTo(2.0, 5);
    expect(computeFrontRowCutoffY(elevations, 0)).toBe(-Infinity);
    expect(computeFrontRowCutoffY(elevations, 99)).toBe(Infinity);
  });

  it('scales mobile Football density 3.6x via 2-tri impostors with <1% extra triangle overhead', () => {
    const baseline = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 1150,
      glbTrisPerFan: 2400,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });
    const dense = computeCrowdLodPlan({
      halfL: 52.5,
      halfW: 34,
      totalSeats: 4200,
      glbTrisPerFan: 2400,
      isMobile: true,
      quality: 'performance',
      isHomeCeremony: false,
    });

    expect(baseline.glbSeatBudget).toBe(1150);
    expect(baseline.impostorSeatBudget).toBe(0);

    expect(dense.glbSeatBudget).toBe(1150);
    expect(dense.impostorSeatBudget).toBe(3050);
    expect(dense.useCompactLodForSouth).toBe(false);
    // 3050 extra fans * 2 tris = 6,100 tris total (<0.3% overhead vs 2.76M GLB pool!)
    expect(dense.estimatedVisibleTris).toBeLessThan(baseline.estimatedVisibleTris * 1.01);
  });
});
