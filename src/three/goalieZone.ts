import type { SportId } from '../types/game';

/**
 * Pure, sport-aware goalkeeper geometry and positioning contract shared across
 * both the 3D Match Engine (`Match3DScene`) and 2D TV Broadcast (`MatchBroadcastView`).
 *
 * Guarantees for every goalie sport (`football`, `womens_football`, `ice_hockey`,
 * `handball`, `water_polo`):
 *   - `minAbsX <= sweeperAbsX <= challengeAbsX <= restAbsX <= maxAbsX < goalLineAbsX`
 *   - `saveAbsX < goalLineAbsX` (saved shots always stop in front of the goal line, never inside the net)
 *   - Hard clamping (`clampGoaliePosition`) ensures a goalkeeper can NEVER drift
 *     behind the goal line or clip into the goal net / posts on any frame.
 */
export interface SportGoalieZone3D {
  hasGoalie: boolean;
  /** Distance from center (0) to the true goal line (> 0). */
  goalLineAbsX: number;
  /** Hard outer |x| boundary: GK can NEVER back up past this toward the net. */
  maxAbsX: number;
  /** Hard inner |x| boundary: GK never wanders out into midfield. */
  minAbsX: number;
  /** Default neutral defending |x| (inside crease / 6-yard box). */
  restAbsX: number;
  /** Aggressive |x| when stepping out to narrow the shooting angle on a live shot. */
  challengeAbsX: number;
  /** Step-up |x| when own team controls play in the opponent's half. */
  sweeperAbsX: number;
  /** |x| where a saved shot meets the GK's gloves/pads (strictly in front of goalLineAbsX). */
  saveAbsX: number;
  /** Max lateral |z| post-to-post excursion (strictly inside the goal posts). */
  maxLateralZ: number;
  /** Open-play lateral tracking fraction of ball.z. */
  lateralTrackFactor: number;
  /** Shot-anticipation lateral tracking fraction of shotZ before shot release. */
  shotAnticipateFactor: number;
}

const NO_GOALIE_3D: SportGoalieZone3D = {
  hasGoalie: false,
  goalLineAbsX: 0,
  maxAbsX: 0,
  minAbsX: 0,
  restAbsX: 0,
  challengeAbsX: 0,
  sweeperAbsX: 0,
  saveAbsX: 0,
  maxLateralZ: 0,
  lateralTrackFactor: 0,
  shotAnticipateFactor: 0,
};

export function sportHasGoalie(sportId: SportId): boolean {
  return (
    sportId === 'football' ||
    sportId === 'womens_football' ||
    sportId === 'ice_hockey' ||
    sportId === 'handball' ||
    sportId === 'water_polo'
  );
}

/**
 * Computes exact 3D goalkeeper crease / box bounds from the active arena dimensions.
 * Every offset is anchored to `goalLineAbsX` so the goalie is mathematically
 * guaranteed to stand IN FRONT of the goal line and NEVER inside the net.
 */
export function getSportGoalieZone3D(
  sportId: SportId,
  halfLen: number,
  goalLineInset: number
): SportGoalieZone3D {
  if (!sportHasGoalie(sportId)) return NO_GOALIE_3D;

  if (sportId === 'ice_hockey') {
    // Rink halfLen = 30m, red goal line at 26.0m (goalLineInset = 4.0m).
    // Net extends behind the goal line (26.0..27.15m); blue crease extends inward (26.0..24.17m).
    const goalLineAbsX = Math.max(4, halfLen - Math.max(0, goalLineInset));
    return {
      hasGoalie: true,
      goalLineAbsX,
      maxAbsX: goalLineAbsX - 0.72,       // 25.28m — 0.72m safety buffer ahead of red line
      restAbsX: goalLineAbsX - 0.95,      // 25.05m — centered squarely in the blue crease
      sweeperAbsX: goalLineAbsX - 1.15,   // 24.85m — poised in crease during offensive zone play
      challengeAbsX: goalLineAbsX - 1.45, // 24.55m — top of blue crease to cut down shooter angle
      minAbsX: goalLineAbsX - 2.1,        // 23.90m — never leaves crease zone
      saveAbsX: goalLineAbsX - 1.65,      // 24.35m — saved pucks rebound strictly in front of red line
      maxLateralZ: 0.8,                   // 1.83m goal mouth -> ±0.915m posts
      lateralTrackFactor: 0.14,
      shotAnticipateFactor: 0.22,
    };
  }

  if (sportId === 'handball') {
    // Court halfLen = 20m, goal line at 19.65m (inset 0.35m), 6m goalkeeper arc (13.65..19.65m).
    const goalLineAbsX = Math.max(4, halfLen - Math.max(0, goalLineInset));
    return {
      hasGoalie: true,
      goalLineAbsX,
      maxAbsX: goalLineAbsX - 0.95,       // 18.70m — never clips into net
      restAbsX: goalLineAbsX - 1.25,      // 18.40m — set just ahead of goal line
      challengeAbsX: goalLineAbsX - 2.05, // 17.60m — steps out inside 6m arc to narrow jump-shot angle
      sweeperAbsX: goalLineAbsX - 2.65,   // 17.00m — stays inside 6m goalkeeper arc
      minAbsX: goalLineAbsX - 4.2,        // 15.45m — always strictly inside 6m arc
      saveAbsX: goalLineAbsX - 2.25,      // 17.40m — saved throws meet GK hands ahead of line
      maxLateralZ: 1.25,                  // 3.0m goal mouth -> ±1.5m posts
      lateralTrackFactor: 0.22,
      shotAnticipateFactor: 0.35,
    };
  }

  if (sportId === 'water_polo') {
    // Pool halfLen = 12.5m. Custom GLB goal line is at 12.15m (inset 0.35m),
    // while procedural floating fallback goals sit at halfLen - 1.0 = 11.5m.
    // Anchor to the more conservative inset so the goalie NEVER clips either goal frame.
    const effectiveInset = Math.max(goalLineInset, 1.0);
    const goalLineAbsX = Math.max(4, halfLen - effectiveInset);
    return {
      hasGoalie: true,
      goalLineAbsX,
      maxAbsX: goalLineAbsX - 0.6,        // 10.90m — clears both floating and GLB goal frames
      restAbsX: goalLineAbsX - 0.85,      // 10.65m — treading water right in front of cage
      challengeAbsX: goalLineAbsX - 1.15, // 10.35m — rises & challenges shooter inside 2m line
      sweeperAbsX: goalLineAbsX - 1.45,   // 10.05m — stays inside 2m zone
      minAbsX: goalLineAbsX - 2.1,        // 9.40m  — stays near own goal
      saveAbsX: goalLineAbsX - 1.35,      // 10.15m — saved lobs/shots meet GK's raised hands
      maxLateralZ: 1.2,                   // 3.0m floating cage -> ±1.5m posts
      lateralTrackFactor: 0.22,
      shotAnticipateFactor: 0.35,
    };
  }

  // football & womens_football: pitch halfLen = 52.5m, goal line at 52.05m (inset 0.45m).
  const goalLineAbsX = Math.max(10, halfLen - Math.max(0, goalLineInset));
  return {
    hasGoalie: true,
    goalLineAbsX,
    maxAbsX: goalLineAbsX - 1.25,       // 50.80m — always strictly ahead of goal line
    restAbsX: goalLineAbsX - 2.35,      // 49.70m — authentic depth inside 6-yard box
    challengeAbsX: goalLineAbsX - 2.85, // 49.20m — steps out to cut down shot angle
    sweeperAbsX: goalLineAbsX - 5.75,   // 46.30m — realistic sweeper-keeper step-up when attacking far half
    minAbsX: goalLineAbsX - 8.5,        // 43.55m — stays inside penalty area
    saveAbsX: goalLineAbsX - 3.05,      // 49.00m — diving save strictly ahead of goal line
    maxLateralZ: 2.55,                  // safe inside both 7.32m GLB and 5.6m fallback goal mouths
    lateralTrackFactor: 0.26,
    shotAnticipateFactor: 0.42,
  };
}

/**
 * Computes open-play target `(x, z)` for a 3D goalkeeper:
 * - Tracks the ball laterally between the posts (`[-maxLateralZ, maxLateralZ]`).
 * - Steps slightly out to narrow the angle when play enters their defensive third.
 * - Steps toward `sweeperAbsX` when their own team is attacking in the far half.
 */
export function computeGoalieOpenPlayTarget3D(
  zone: SportGoalieZone3D,
  opts: {
    isHome: boolean;
    ballX: number;
    ballZ: number;
    halfLen: number;
    isOwnTeamAttacking: boolean;
  }
): { tx: number; tz: number } {
  const ownSign = opts.isHome ? -1 : 1;
  // 0 when ball is on own end, 1 when ball is on opponent's end
  const rawDepth = opts.isHome
    ? (opts.ballX + opts.halfLen) / Math.max(1, 2 * opts.halfLen)
    : (opts.halfLen - opts.ballX) / Math.max(1, 2 * opts.halfLen);
  const ballDepth01 = Math.max(0, Math.min(1, rawDepth));

  let absX = zone.restAbsX;
  if (ballDepth01 < 0.24) {
    // Ball in own danger area: edge forward toward challenge line to cut shooting angle
    const pressure = (0.24 - ballDepth01) / 0.24;
    absX = zone.restAbsX + (zone.challengeAbsX - zone.restAbsX) * (0.45 * pressure);
  } else if (ballDepth01 > 0.45) {
    // Ball in midfield / opponent half: smooth sweeper step-up
    const farFrac = (ballDepth01 - 0.45) / 0.55;
    const attackWeight = opts.isOwnTeamAttacking ? 1.0 : 0.45;
    absX = zone.restAbsX + (zone.sweeperAbsX - zone.restAbsX) * farFrac * attackWeight;
  }

  const tx = ownSign * Math.max(zone.minAbsX, Math.min(zone.maxAbsX, absX));
  const tz = Math.max(
    -zone.maxLateralZ,
    Math.min(zone.maxLateralZ, opts.ballZ * zone.lateralTrackFactor)
  );
  return { tx, tz };
}

/**
 * Computes active shot-defense target `(x, z)` for a 3D goalkeeper during a live
 * highlight (`final_pass`, `carry_to_shot`, `shot_flight`, `rebound`).
 */
export function computeGoalieShotDefenseTarget3D(
  zone: SportGoalieZone3D,
  opts: {
    isHome: boolean;
    shotZ: number;
    goalZ: number;
    isShotInFlightOrRebound: boolean;
  }
): { tx: number; tz: number } {
  const ownSign = opts.isHome ? -1 : 1;
  const tx = ownSign * Math.max(zone.minAbsX, Math.min(zone.maxAbsX, zone.challengeAbsX));
  const rawZ = opts.isShotInFlightOrRebound
    ? opts.goalZ
    : opts.shotZ * zone.shotAnticipateFactor;
  const tz = Math.max(-zone.maxLateralZ, Math.min(zone.maxLateralZ, rawZ));
  return { tx, tz };
}

/**
 * Hard safety clamp applied to both steering target and integrated world position
 * so a goalkeeper can NEVER cross behind the goal line into the net or clip posts.
 */
export function clampGoaliePosition3D(
  zone: SportGoalieZone3D,
  isHome: boolean,
  x: number,
  z: number
): { x: number; z: number } {
  if (!zone.hasGoalie) return { x, z };
  const clampedX = isHome
    ? Math.max(-zone.maxAbsX, Math.min(-zone.minAbsX, x))
    : Math.max(zone.minAbsX, Math.min(zone.maxAbsX, x));
  const clampedZ = Math.max(-zone.maxLateralZ, Math.min(zone.maxLateralZ, z));
  return { x: clampedX, z: clampedZ };
}

/**
 * 2D TV Broadcast canvas goalkeeper zone (in canvas pixels, measured from `pad` / `W - pad`).
 */
export interface SportGoalieZone2D {
  hasGoalie: boolean;
  /** Inset from outer canvas border (`pad`) to the drawn goal line. */
  goalLineInset: number;
  /** Minimum inset from `pad`: GK can NEVER go closer to the end wall/net than this. */
  minSafeInset: number;
  /** Maximum inset from `pad`: GK never wanders out into midfield. */
  maxSafeInset: number;
  /** Default standing inset from `pad`. */
  restInset: number;
  /** Shot-challenge inset from `pad`. */
  challengeInset: number;
  /** Saved-shot stop inset from `pad` (strictly greater than goalLineInset). */
  saveInset: number;
  /** Scoring-shot final resting inset from `pad` (inside the goal mouth behind goalLineInset). */
  goalInsideInset: number;
  /** Max vertical excursion around `H / 2`. */
  maxLateralY: number;
}

const NO_GOALIE_2D: SportGoalieZone2D = {
  hasGoalie: false,
  goalLineInset: 0,
  minSafeInset: 0,
  maxSafeInset: 0,
  restInset: 0,
  challengeInset: 0,
  saveInset: 0,
  goalInsideInset: 0,
  maxLateralY: 0,
};

export function getSportGoalieZone2D(
  sportId: SportId,
  fieldHeight: number
): SportGoalieZone2D {
  if (!sportHasGoalie(sportId)) return NO_GOALIE_2D;

  if (sportId === 'ice_hockey') {
    // 2D rink draws red goal line at pad + 38, net behind it (26..38), blue crease inward (38..56)
    return {
      hasGoalie: true,
      goalLineInset: 38,
      goalInsideInset: 32,
      minSafeInset: 46,
      restInset: 48,
      challengeInset: 54,
      maxSafeInset: 62,
      saveInset: 56,
      maxLateralY: 18,
    };
  }

  if (sportId === 'handball') {
    return {
      hasGoalie: true,
      goalLineInset: 0,
      goalInsideInset: 4,
      minSafeInset: 18,
      restInset: 24,
      challengeInset: 34,
      maxSafeInset: 48,
      saveInset: 38,
      maxLateralY: Math.min(26, fieldHeight * 0.11),
    };
  }

  if (sportId === 'water_polo') {
    return {
      hasGoalie: true,
      goalLineInset: 0,
      goalInsideInset: 4,
      minSafeInset: 18,
      restInset: 24,
      challengeInset: 30,
      maxSafeInset: 42,
      saveInset: 34,
      maxLateralY: Math.min(24, fieldHeight * 0.11),
    };
  }

  // football & womens_football
  return {
    hasGoalie: true,
    goalLineInset: 0,
    goalInsideInset: 4,
    minSafeInset: 18,
    restInset: 26,
    challengeInset: 32,
    maxSafeInset: 58,
    saveInset: 36,
    maxLateralY: Math.min(34, fieldHeight * 0.13),
  };
}

export function clampGoaliePosition2D(
  zone: SportGoalieZone2D,
  isHome: boolean,
  x: number,
  y: number,
  W: number,
  H: number,
  pad: number
): { x: number; y: number } {
  if (!zone.hasGoalie) return { x, y };
  const clampedX = isHome
    ? Math.max(pad + zone.minSafeInset, Math.min(pad + zone.maxSafeInset, x))
    : Math.max(W - pad - zone.maxSafeInset, Math.min(W - pad - zone.minSafeInset, x));
  const clampedY = Math.max(H / 2 - zone.maxLateralY, Math.min(H / 2 + zone.maxLateralY, y));
  return { x: clampedX, y: clampedY };
}
