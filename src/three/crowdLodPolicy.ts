import type { GraphicsQuality } from './renderCore';

/**
 * Pure, deterministic 3D crowd LOD & spatial frustum-culling policy.
 *
 * Strategy:
 * - Always render 100% REAL textured artist-modeled 3D fans (`crowd-fan-1/2/3.glb`)
 *   across the entire stadium whenever fan geometry is within normal crowd polygon weight
 *   (`<= 4,500` tris/fan), hitting 60 FPS on mobile via:
 *     1. Fast `MeshLambertMaterial` + stadium floodlight wrap (eliminating PBR/IBL overhead)
 *     2. Spatial chunking + tight bounding spheres (`im.frustumCulled = true`, culling ~55% off-screen)
 *     3. Balanced mobile seat density in `customArenaLoader.ts`
 * - Only fall back to the compact sculpted 3D human LOD for upper tiers when an un-decimated
 *   high-poly rigged player mesh (`> 4,500` tris/fan) is used on mobile, or if no GLBs exist.
 */
export interface CrowdLodPlan {
  /** Number of lowest-elevation (pitch-side) seats using full-detail GLB meshes. */
  glbSeatBudget: number;
  /** Number of spatial frustum-culling chunks along X for North & South stands. */
  xChunks: number;
  /** Number of spatial frustum-culling chunks along Z for West & East stands. */
  zChunks: number;
  /** Whether the camera-behind South stand uses compact 3D LOD exclusively (only for ultra-heavy meshes). */
  useCompactLodForSouth: boolean;
  /** Estimated triangles for a single compact sculpted 3D human LOD fan. */
  compactLodTrisPerFan: number;
  /** Estimated total scene crowd triangles across all active seats. */
  estimatedTotalTris: number;
  /** Estimated visible crowd triangles on a typical broadcast camera frame after frustum culling. */
  estimatedVisibleTris: number;
}

export const COMPACT_3D_FAN_LOD_TRIS = 210;

/** Fan GLBs at or below this triangle count render across 100% of seats as real textured 3D fans. */
export const REAL_GLB_FULL_STADIUM_MAX_TRIS = 4500;

export function computeCrowdLodPlan(params: {
  halfL: number;
  halfW: number;
  totalSeats: number;
  glbTrisPerFan: number;
  isMobile: boolean;
  quality: GraphicsQuality;
  isHomeCeremony: boolean;
}): CrowdLodPlan {
  const { halfL, halfW, totalSeats, isMobile, quality, isHomeCeremony } = params;
  const safeSeats = Math.max(0, Math.floor(totalSeats));
  const safeGlbTris = Math.max(1, Math.round(params.glbTrisPerFan));

  // Spatial frustum-culling chunks along each stand axis:
  // Football (halfL=52.5, halfW=34): 4 X-chunks on North/South, 2 Z-chunks on East/West -> culls ~55% off-screen!
  // Mid arenas (Hockey/Handball, halfL=20..30): 3 X-chunks, 1 Z-chunk.
  // Compact courts (Basketball/Volleyball/Water Polo/Tennis): 2 X-chunks, 1 Z-chunk.
  const xChunks = halfL >= 35 ? 4 : halfL >= 18 ? 3 : 2;
  const zChunks = halfW >= 22 ? 2 : 1;

  const visibleFraction = halfL >= 35 ? 0.45 : halfL >= 18 ? 0.58 : 0.72;

  // Normal crowd GLBs (e.g. `crowd-fan-1/2/3.glb`): keep 100% REAL textured 3D fans everywhere!
  // GPU savings come from MeshLambertMaterial + 4-chunk frustum culling + tuned seat density.
  if (safeGlbTris <= REAL_GLB_FULL_STADIUM_MAX_TRIS || !isMobile) {
    const estimatedTotalTris = safeSeats * safeGlbTris;
    return {
      glbSeatBudget: safeSeats,
      xChunks,
      zChunks,
      useCompactLodForSouth: false,
      compactLodTrisPerFan: COMPACT_3D_FAN_LOD_TRIS,
      estimatedTotalTris,
      estimatedVisibleTris: Math.round(estimatedTotalTris * visibleFraction),
    };
  }

  // Ultra-heavy fallback (e.g., 8k–15k tri full player rig used on mobile when crowd-fan GLBs are missing):
  // Keep full-detail GLBs on the front/lower bowl within mobile GPU budget, compact 3D LOD on distant upper rows.
  const glbTriBudget =
    quality === 'high'
      ? isHomeCeremony
        ? 2_200_000
        : 1_500_000
      : isHomeCeremony
        ? 1_400_000
        : 900_000;

  const glbSeatBudget = Math.min(safeSeats, Math.floor(glbTriBudget / safeGlbTris));
  const compactSeats = Math.max(0, safeSeats - glbSeatBudget);
  const estimatedTotalTris =
    glbSeatBudget * safeGlbTris + compactSeats * COMPACT_3D_FAN_LOD_TRIS;

  return {
    glbSeatBudget,
    xChunks,
    zChunks,
    useCompactLodForSouth: !isHomeCeremony,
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
 * Computes the elevation (`y`) cutoff so the `glbSeatBudget` lowest-elevation
 * (closest pitch-side front-row) seats receive full-detail GLB fans while any
 * remaining upper rows use compact 3D LOD.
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
