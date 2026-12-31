import type { GraphicsQuality } from './renderCore';

/**
 * Pure, deterministic 3D crowd LOD & spatial frustum-culling policy.
 *
 * Keeps stadiums visually packed with true volumetric 3D spectators while
 * capping per-frame crowd triangles strictly within mobile 60 FPS GPU budgets
 * (Adreno / Mali / Apple GPU) across Football and all indoor/outdoor sports.
 */
export interface CrowdLodPlan {
  /** Maximum number of lowest-elevation (pitch-side front-row) fans using full-detail GLB meshes. */
  glbSeatBudget: number;
  /** Number of spatial frustum-culling chunks along X for North & South stands. */
  xChunks: number;
  /** Number of spatial frustum-culling chunks along Z for West & East stands. */
  zChunks: number;
  /** Whether the camera-behind South stand uses compact 3D LOD exclusively (saves memory/GPU on mobile). */
  useCompactLodForSouth: boolean;
  /** Estimated triangles for a single compact sculpted 3D human LOD fan. */
  compactLodTrisPerFan: number;
  /** Estimated total scene crowd triangles across all active seats. */
  estimatedTotalTris: number;
  /** Estimated visible crowd triangles on a typical broadcast camera frame after frustum culling. */
  estimatedVisibleTris: number;
}

export const COMPACT_3D_FAN_LOD_TRIS = 200;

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

  // Triangle budget allocated specifically to front-row full-detail GLB fans.
  // Remaining mid/upper-tier seats seamlessly use the ~200-tri sculpted 3D human LOD.
  const glbTriBudget = isMobile
    ? quality === 'high'
      ? isHomeCeremony
        ? 520_000
        : 360_000
      : isHomeCeremony
        ? 300_000
        : 180_000
    : quality === 'high'
      ? isHomeCeremony
        ? 1_600_000
        : 1_100_000
      : 600_000;

  let glbSeatBudget = Math.min(safeSeats, Math.floor(glbTriBudget / safeGlbTris));

  // Cap front-row GLB share on mobile live matches when GLB fan models are heavy (>600 tris)
  // so upper decks stay fast even on large 105m football stadiums.
  if (isMobile && !isHomeCeremony && safeGlbTris > 600) {
    const maxShare = quality === 'high' ? 0.35 : 0.22;
    glbSeatBudget = Math.min(glbSeatBudget, Math.floor(safeSeats * maxShare));
  }

  // If the GLB fan model is extremely heavy (e.g. >5,000 tris runtime player rig on mobile Performance)
  // and fewer than 32 fans fit the budget, use uniform compact 3D LOD instead of a tiny mismatched patch.
  if (isMobile && !isHomeCeremony && glbSeatBudget < 32 && safeGlbTris > 3500) {
    glbSeatBudget = 0;
  }

  const compactSeats = Math.max(0, safeSeats - glbSeatBudget);
  const estimatedTotalTris =
    glbSeatBudget * safeGlbTris + compactSeats * COMPACT_3D_FAN_LOD_TRIS;

  // Approximate broadcast visible fraction after spatial frustum culling + south-stand hiding
  const visibleFraction = halfL >= 35 ? 0.45 : halfL >= 18 ? 0.58 : 0.72;
  const estimatedVisibleTris = Math.round(estimatedTotalTris * visibleFraction);

  return {
    glbSeatBudget,
    xChunks,
    zChunks,
    useCompactLodForSouth: isMobile && !isHomeCeremony,
    compactLodTrisPerFan: COMPACT_3D_FAN_LOD_TRIS,
    estimatedTotalTris,
    estimatedVisibleTris,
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
 * (closest pitch-side front-row) seats receive full-detail GLB fans while all
 * higher mid/upper-tier rows smoothly transition to the compact 3D human LOD.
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
