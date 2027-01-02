import type { GraphicsQuality } from './renderCore';

/**
 * Pure, deterministic 3D crowd spatial frustum-culling & budget policy.
 *
 * Keeps 100% visual parity between PC and mobile: whenever real textured 3D fan
 * GLBs are available (`crowd-fan-1/2/3.glb` or baked `players/*.glb`), EVERY seat
 * uses those real 3D fans (never mixing low-poly primitive dummies into the same stands).
 * Mobile 60 FPS performance is achieved cleanly via:
 *   1. Fast `MeshLambertMaterial` + stadium floodlight wrap (eliminating PBR/IBL overhead)
 *   2. Spatial chunking + tight bounding spheres (`im.frustumCulled = true`, culling ~55% off-screen)
 *   3. Balanced mobile seat density in `customArenaLoader.ts`
 */
export interface CrowdLodPlan {
  /** Number of front/lower-bowl seats using full 3D GLB fan meshes. */
  glbSeatBudget: number;
  /** Number of mid/upper-bowl seats using 2-tri real-GLB impostor cards (baked from the loaded GLB fans). */
  impostorSeatBudget: number;
  /** Number of spatial frustum-culling chunks along X for North & South stands. */
  xChunks: number;
  /** Number of spatial frustum-culling chunks along Z for West & East stands. */
  zChunks: number;
  /** Reserved: never splits South stand into a mismatched primitive style when real GLBs exist. */
  useCompactLodForSouth: boolean;
  /** Estimated triangles for a single fallback compact 3D fan (used only if zero GLBs exist on disk). */
  compactLodTrisPerFan: number;
  /** Estimated total scene crowd triangles across all active seats. */
  estimatedTotalTris: number;
  /** Estimated visible crowd triangles on a typical broadcast camera frame after frustum culling. */
  estimatedVisibleTris: number;
}

export const COMPACT_3D_FAN_LOD_TRIS = 210;
export const IMPOSTOR_CARD_TRIS = 2;

export function computeCrowdLodPlan(params: {
  halfL: number;
  halfW: number;
  totalSeats: number;
  glbTrisPerFan: number;
  isMobile: boolean;
  quality: GraphicsQuality;
  isHomeCeremony: boolean;
}): CrowdLodPlan {
  const { halfL, halfW, totalSeats, isMobile, quality } = params;
  const safeSeats = Math.max(0, Math.floor(totalSeats));
  const safeGlbTris = Math.max(1, Math.round(params.glbTrisPerFan));

  // Spatial frustum-culling chunks along each stand axis:
  // Football (halfL=52.5, halfW=34): 4 X-chunks on North/South, 2 Z-chunks on East/West -> culls ~55% off-screen!
  // Mid arenas (Hockey/Handball, halfL=20..30): 3 X-chunks, 1 Z-chunk.
  // Compact courts (Basketball/Volleyball/Water Polo/Tennis): 2 X-chunks, 1 Z-chunk.
  const isLargeStadium = halfL >= 35;
  const isMidArena = halfL >= 18;
  const xChunks = isLargeStadium ? 4 : isMidArena ? 3 : 2;
  const zChunks = halfW >= 22 ? 2 : 1;

  // Keep full 3D GLB mesh count inside the proven 60 FPS GPU vertex budget on mobile & desktop;
  // route every additional upper/mid-bowl seat into 2-tri real-GLB impostor cards for 3-4x density at ~0% FPS cost!
  const glbCap = isMobile
    ? quality === 'high'
      ? isLargeStadium
        ? 1500
        : 1050
      : isLargeStadium
        ? 1150
        : 800
    : isLargeStadium
      ? 2600
      : isMidArena
        ? 2000
        : 1700;

  const glbSeatBudget = Math.min(safeSeats, glbCap);
  const impostorSeatBudget = Math.max(0, safeSeats - glbSeatBudget);

  const visibleFraction = isLargeStadium ? 0.45 : isMidArena ? 0.58 : 0.72;
  const estimatedTotalTris =
    glbSeatBudget * safeGlbTris + impostorSeatBudget * IMPOSTOR_CARD_TRIS;

  return {
    glbSeatBudget,
    impostorSeatBudget,
    xChunks,
    zChunks,
    useCompactLodForSouth: false,
    compactLodTrisPerFan: COMPACT_3D_FAN_LOD_TRIS,
    estimatedTotalTris,
    estimatedVisibleTris: Math.round(estimatedTotalTris * visibleFraction),
  };
}

/**
 * Deterministically assigns a seat `(x, z)` on a given stadium side to a spatial chunk
 * index `0 .. chunkCount - 1` so Three.js frustum culling skips off-screen stands.
 */
export function assignSpatialChunkIndex(
  sideKey: 'north' | 'south' | 'west' | 'east',
  x: number,
  z: number,
  halfL: number,
  halfW: number,
  xChunks: number,
  zChunks: number
): number {
  if (sideKey === 'north' || sideKey === 'south') {
    if (xChunks <= 1) return 0;
    const span = Math.max(1, halfL * 2 + 12);
    const t = Math.max(0, Math.min(0.9999, (x + span * 0.5) / span));
    return Math.floor(t * xChunks);
  }
  if (zChunks <= 1) return 0;
  const span = Math.max(1, halfW * 2 + 10);
  const t = Math.max(0, Math.min(0.9999, (z + span * 0.5) / span));
  return Math.floor(t * zChunks);
}

/**
 * Computes the elevation (`y`) cutoff for front-row selection.
 */
export function computeFrontRowCutoffY(
  seatElevationsY: readonly number[],
  glbSeatBudget: number
): number {
  if (glbSeatBudget <= 0 || seatElevationsY.length === 0) return -Infinity;
  if (glbSeatBudget >= seatElevationsY.length) return Infinity;
  const sorted = Float32Array.from(seatElevationsY).sort();
  return sorted[Math.min(sorted.length - 1, glbSeatBudget - 1)];
}

export type CrowdStandSide = 'north' | 'west' | 'east' | 'south';
export type StandCounts = Record<CrowdStandSide, number>;

const STAND_SIDES: readonly CrowdStandSide[] = ['north', 'west', 'east', 'south'];

/**
 * Allocates a total seat or GLB budget across stadium stands according to target weights,
 * capping each stand at its available seat count and redistributing any unused surplus
 * cleanly to stands with remaining capacity.
 */
export function allocateStandBudgets(
  available: StandCounts,
  weights: StandCounts,
  totalBudget: number
): StandCounts {
  const result: StandCounts = { north: 0, west: 0, east: 0, south: 0 };
  const cap: StandCounts = {
    north: Math.max(0, Math.floor(available.north)),
    west: Math.max(0, Math.floor(available.west)),
    east: Math.max(0, Math.floor(available.east)),
    south: Math.max(0, Math.floor(available.south)),
  };
  let remaining = Math.min(
    Math.max(0, Math.floor(totalBudget)),
    cap.north + cap.west + cap.east + cap.south
  );

  for (let pass = 0; pass < 4 && remaining > 0; pass++) {
    let activeWeightSum = 0;
    for (let i = 0; i < STAND_SIDES.length; i++) {
      const side = STAND_SIDES[i];
      if (result[side] < cap[side] && weights[side] > 0) {
        activeWeightSum += weights[side];
      }
    }
    if (activeWeightSum <= 0) break;

    let assignedThisPass = 0;
    for (let i = 0; i < STAND_SIDES.length; i++) {
      const side = STAND_SIDES[i];
      const room = cap[side] - result[side];
      if (room <= 0 || weights[side] <= 0) continue;
      const share = Math.min(room, Math.floor((remaining * weights[side]) / activeWeightSum));
      result[side] += share;
      assignedThisPass += share;
    }

    remaining -= assignedThisPass;
    if (assignedThisPass === 0) {
      // Distribute leftover rounding remainder one seat at a time to highest-weight stands with room
      const ordered = [...STAND_SIDES]
        .filter((side) => result[side] < cap[side] && weights[side] > 0)
        .sort((a, b) => weights[b] - weights[a]);
      if (ordered.length === 0) break;
      for (let i = 0; i < ordered.length && remaining > 0; i++) {
        result[ordered[i]]++;
        remaining--;
      }
    }
  }

  return result;
}
