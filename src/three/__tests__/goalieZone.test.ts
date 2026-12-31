import { describe, expect, it } from 'vitest';
import type { SportId } from '../../types/game';
import {
  clampGoaliePosition2D,
  clampGoaliePosition3D,
  computeGoalieOpenPlayTarget3D,
  computeGoalieShotDefenseTarget3D,
  getSportGoalieZone2D,
  getSportGoalieZone3D,
  sportHasGoalie,
} from '../goalieZone';

/** Mirror of CUSTOM_ARENA_SPECS length & goalLineInset for all 8 divisions */
const ARENA_DIMS: Record<SportId, { length: number; width: number; goalLineInset: number }> = {
  football: { length: 105, width: 68, goalLineInset: 0.45 },
  womens_football: { length: 105, width: 68, goalLineInset: 0.45 },
  ice_hockey: { length: 60, width: 30, goalLineInset: 4.0 },
  handball: { length: 40, width: 20, goalLineInset: 0.35 },
  water_polo: { length: 25, width: 20, goalLineInset: 0.35 },
  basketball: { length: 28, width: 15, goalLineInset: 1.575 },
  volleyball: { length: 18, width: 9, goalLineInset: 0 },
  tennis: { length: 23.77, width: 10.97, goalLineInset: 0 },
};

const GOALIE_SPORTS: SportId[] = [
  'football',
  'womens_football',
  'ice_hockey',
  'handball',
  'water_polo',
];

const NON_GOALIE_SPORTS: SportId[] = ['basketball', 'volleyball', 'tennis'];

describe('SportGoalieZone (3D & 2D goalkeeper geometry and clamping)', () => {
  it('identifies exactly the 5 goalie divisions and 3 non-goalie sports', () => {
    for (const s of GOALIE_SPORTS) {
      expect(sportHasGoalie(s)).toBe(true);
    }
    for (const s of NON_GOALIE_SPORTS) {
      expect(sportHasGoalie(s)).toBe(false);
      const d = ARENA_DIMS[s];
      expect(getSportGoalieZone3D(s, d.length / 2, d.goalLineInset).hasGoalie).toBe(false);
      expect(getSportGoalieZone2D(s, 420).hasGoalie).toBe(false);
    }
  });

  it('keeps every 3D goalkeeper and saved-shot stop strictly in front of the goal line', () => {
    for (const sport of GOALIE_SPORTS) {
      const { length, goalLineInset } = ARENA_DIMS[sport];
      const halfLen = length / 2;
      const zone = getSportGoalieZone3D(sport, halfLen, goalLineInset);

      expect(zone.hasGoalie).toBe(true);
      expect(zone.minAbsX).toBeGreaterThan(0);
      expect(zone.maxAbsX).toBeLessThan(zone.goalLineAbsX);
      expect(zone.restAbsX).toBeLessThanOrEqual(zone.maxAbsX);
      expect(zone.restAbsX).toBeGreaterThanOrEqual(zone.minAbsX);
      expect(zone.challengeAbsX).toBeLessThanOrEqual(zone.maxAbsX);
      expect(zone.challengeAbsX).toBeGreaterThanOrEqual(zone.minAbsX);
      expect(zone.sweeperAbsX).toBeLessThanOrEqual(zone.maxAbsX);
      expect(zone.sweeperAbsX).toBeGreaterThanOrEqual(zone.minAbsX);
      expect(zone.saveAbsX).toBeLessThan(zone.goalLineAbsX);
      expect(zone.maxLateralZ).toBeGreaterThan(0);

      // Verify clearance vs actual GLB goal line (halfLen - goalLineInset)
      const glbGoalLineX = halfLen - goalLineInset;
      expect(zone.maxAbsX).toBeLessThan(glbGoalLineX - 0.5);
      expect(zone.saveAbsX).toBeLessThan(glbGoalLineX - 0.5);
    }
  });

  it('places Ice Hockey goalies inside the blue crease (strictly ahead of the 26.0m red goal line)', () => {
    const zone = getSportGoalieZone3D('ice_hockey', 30, 4.0);
    // Red goal line is at ±26.0m; net extends behind to ±27.15m; blue crease is 24.17..26.0m
    expect(zone.goalLineAbsX).toBeCloseTo(26.0, 2);
    expect(zone.restAbsX).toBeLessThan(25.5);
    expect(zone.restAbsX).toBeGreaterThan(24.5);
    expect(zone.challengeAbsX).toBeLessThan(zone.restAbsX);
    expect(zone.saveAbsX).toBeLessThan(25.0);
    // Even if steering tries to force the goalie inside the net (±26.65m old bug), clamp keeps them outside
    const homeClamped = clampGoaliePosition3D(zone, true, -26.65, 5.0);
    const awayClamped = clampGoaliePosition3D(zone, false, 26.65, -5.0);
    expect(homeClamped.x).toBeGreaterThan(-25.5);
    expect(awayClamped.x).toBeLessThan(25.5);
    expect(Math.abs(homeClamped.z)).toBeLessThanOrEqual(zone.maxLateralZ);
    expect(Math.abs(awayClamped.z)).toBeLessThanOrEqual(zone.maxLateralZ);
  });

  it('protects Water Polo goalies from both GLB (12.15m) and procedural floating (11.5m) goal frames', () => {
    const zone = getSportGoalieZone3D('water_polo', 12.5, 0.35);
    expect(zone.maxAbsX).toBeLessThan(11.0);
    expect(zone.restAbsX).toBeLessThan(10.8);
    expect(zone.saveAbsX).toBeLessThan(10.5);
  });

  it('produces valid open-play and shot-defense 3D targets across all ball positions for all 5 goalie divisions', () => {
    for (const sport of GOALIE_SPORTS) {
      const { length, width, goalLineInset } = ARENA_DIMS[sport];
      const halfLen = length / 2;
      const halfWid = width / 2;
      const zone = getSportGoalieZone3D(sport, halfLen, goalLineInset);

      for (const isHome of [true, false]) {
        for (const ballX of [-halfLen, -halfLen * 0.5, 0, halfLen * 0.5, halfLen]) {
          for (const ballZ of [-halfWid, 0, halfWid]) {
            const open = computeGoalieOpenPlayTarget3D(zone, {
              isHome,
              ballX,
              ballZ,
              halfLen,
              isOwnTeamAttacking: isHome ? ballX > 0 : ballX < 0,
            });
            expect(Math.abs(open.tx)).toBeLessThanOrEqual(zone.maxAbsX + 1e-6);
            expect(Math.abs(open.tx)).toBeGreaterThanOrEqual(zone.minAbsX - 1e-6);
            expect(Math.sign(open.tx)).toBe(isHome ? -1 : 1);
            expect(Math.abs(open.tz)).toBeLessThanOrEqual(zone.maxLateralZ + 1e-6);
          }
        }

        const shot = computeGoalieShotDefenseTarget3D(zone, {
          isHome,
          shotZ: halfWid,
          goalZ: halfWid,
          isShotInFlightOrRebound: true,
        });
        expect(Math.abs(shot.tx)).toBeCloseTo(zone.challengeAbsX, 5);
        expect(Math.sign(shot.tx)).toBe(isHome ? -1 : 1);
        expect(Math.abs(shot.tz)).toBeLessThanOrEqual(zone.maxLateralZ + 1e-6);
      }
    }
  });

  it('keeps every 2D broadcast goalkeeper strictly in front of the drawn goal line and clamped on both sides', () => {
    const W = 860;
    const H = 490;
    const pad = 34;
    const fh = H - pad * 2;

    for (const sport of GOALIE_SPORTS) {
      const zone2D = getSportGoalieZone2D(sport, fh);
      expect(zone2D.hasGoalie).toBe(true);
      expect(zone2D.minSafeInset).toBeGreaterThan(zone2D.goalLineInset);
      expect(zone2D.restInset).toBeGreaterThanOrEqual(zone2D.minSafeInset);
      expect(zone2D.challengeInset).toBeGreaterThanOrEqual(zone2D.restInset);
      expect(zone2D.saveInset).toBeGreaterThan(zone2D.goalLineInset);

      // Clamping extreme defensive/attacking tactical shifts keeps home & away GKs inside their crease
      const homeInNet = clampGoaliePosition2D(zone2D, true, pad, 0, W, H, pad);
      const awayInNet = clampGoaliePosition2D(zone2D, false, W - pad, H, W, H, pad);
      expect(homeInNet.x).toBeGreaterThanOrEqual(pad + zone2D.minSafeInset);
      expect(awayInNet.x).toBeLessThanOrEqual(W - pad - zone2D.minSafeInset);
      expect(Math.abs(homeInNet.y - H / 2)).toBeLessThanOrEqual(zone2D.maxLateralY);
      expect(Math.abs(awayInNet.y - H / 2)).toBeLessThanOrEqual(zone2D.maxLateralY);
    }
  });
});
