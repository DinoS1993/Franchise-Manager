import * as THREE from 'three';
import type { TrophyCategory } from '../engine/trophies';
import type { SportId } from '../types/game';
import { BAKED_SET_PATHS, loadCachedGLB } from './playerAssetManager';

/**
 * Multi-Sport & Per-Cup 3D Trophy Model Registry (`public/models/trophies/`).
 *
 * Plug-and-play pipeline:
 * - Drop custom sport/cup `.glb` files into `public/models/trophies/` matching the registry
 *   filenames below and both the 3D Trophy Lift Cinematic and the Trophy Museum 3D viewer
 *   will load, auto-scale, pivot-center, and shade them automatically.
 * - Any trophy whose dedicated `.glb` has not been added yet seamlessly falls back to
 *   `public/models/trophies/default_trophy.glb` -> `public/models/stadiums/trophy.glb`
 *   with sport/tier-specific metallic accents (platinum/gold/silver/bronze).
 */

export type TrophyCompetitionType = TrophyCategory | 'continental';
export type TrophyMetalTier = 'platinum' | 'gold' | 'silver' | 'bronze';

export interface TrophyModelResolution {
  primaryPath: string;
  candidatePaths: string[];
  metalTier: TrophyMetalTier;
  accentHex: string;
  metalTintHex: string;
}

const TROPHY_DIR = 'models/trophies';

const SPORT_TROPHY_FILES: Record<
  SportId | 'pvp',
  {
    league: string;
    cup: string;
    continental?: string;
    legend?: string;
    accentHex: string;
  }
> = {
  football: {
    league: `${TROPHY_DIR}/football_league.glb`,
    cup: `${TROPHY_DIR}/football_cup.glb`,
    continental: `${TROPHY_DIR}/football_continental.glb`,
    accentHex: '#FBBF24',
  },
  womens_football: {
    league: `${TROPHY_DIR}/womens_football_league.glb`,
    cup: `${TROPHY_DIR}/womens_football_cup.glb`,
    continental: `${TROPHY_DIR}/football_continental.glb`,
    accentHex: '#F59E0B',
  },
  basketball: {
    league: `${TROPHY_DIR}/basketball_league.glb`,
    cup: `${TROPHY_DIR}/basketball_cup.glb`,
    continental: `${TROPHY_DIR}/basketball_cup.glb`,
    accentHex: '#FB923C',
  },
  volleyball: {
    league: `${TROPHY_DIR}/volleyball_league.glb`,
    cup: `${TROPHY_DIR}/volleyball_cup.glb`,
    accentHex: '#38BDF8',
  },
  handball: {
    league: `${TROPHY_DIR}/handball_league.glb`,
    cup: `${TROPHY_DIR}/handball_cup.glb`,
    accentHex: '#34D399',
  },
  water_polo: {
    league: `${TROPHY_DIR}/waterpolo_league.glb`,
    cup: `${TROPHY_DIR}/waterpolo_cup.glb`,
    accentHex: '#22D3EE',
  },
  tennis: {
    league: `${TROPHY_DIR}/tennis_major.glb`,
    cup: `${TROPHY_DIR}/tennis_cup.glb`,
    continental: `${TROPHY_DIR}/tennis_major.glb`,
    accentHex: '#A3E635',
  },
  ice_hockey: {
    league: `${TROPHY_DIR}/hockey_cup.glb`,
    cup: `${TROPHY_DIR}/hockey_cup.glb`,
    accentHex: '#E2E8F0',
  },
  pvp: {
    league: `${TROPHY_DIR}/pvp_legend.glb`,
    cup: `${TROPHY_DIR}/pvp_legend.glb`,
    legend: `${TROPHY_DIR}/pvp_legend.glb`,
    accentHex: '#FDE047',
  },
};

export const DEFAULT_TROPHY_GLB_PATH = `${TROPHY_DIR}/default_trophy.glb`;

const METAL_TIER_TINTS: Record<TrophyMetalTier, { hex: string; metalness: number; roughness: number }> = {
  platinum: { hex: '#E2E8F0', metalness: 0.94, roughness: 0.16 },
  gold: { hex: '#FACC15', metalness: 0.9, roughness: 0.2 },
  silver: { hex: '#CBD5E1', metalness: 0.88, roughness: 0.22 },
  bronze: { hex: '#D97706', metalness: 0.82, roughness: 0.28 },
};

export function resolveTrophyMetalTier(
  competitionType: TrophyCompetitionType,
  divisionTier = 1
): TrophyMetalTier {
  if (competitionType === 'legend' || competitionType === 'continental') return 'platinum';
  if (divisionTier >= 3 || competitionType === 'league') return 'gold';
  if (competitionType === 'cup' && divisionTier >= 2) return 'silver';
  return divisionTier <= 1 && competitionType === 'cup' ? 'silver' : 'bronze';
}

/**
 * Pure registry lookup mapping `(sportId, competitionType, divisionTier)` to ordered GLB paths
 * and fallback metallic styling.
 */
export function resolveTrophyModelSpec(
  sportId: SportId | 'pvp',
  competitionType: TrophyCompetitionType,
  divisionTier = 1
): TrophyModelResolution {
  const sportSpec = SPORT_TROPHY_FILES[sportId] ?? SPORT_TROPHY_FILES.football;
  const primaryPath =
    competitionType === 'continental'
      ? sportSpec.continental ?? sportSpec.cup
      : competitionType === 'legend'
        ? sportSpec.legend ?? `${TROPHY_DIR}/pvp_legend.glb`
        : competitionType === 'cup'
          ? sportSpec.cup
          : sportSpec.league;

  const metalTier = resolveTrophyMetalTier(competitionType, divisionTier);
  const candidates: string[] = [primaryPath];
  if (sportId === 'womens_football') {
    candidates.push(
      competitionType === 'cup' ? `${TROPHY_DIR}/football_cup.glb` : `${TROPHY_DIR}/football_league.glb`
    );
  }
  candidates.push(
    DEFAULT_TROPHY_GLB_PATH,
    BAKED_SET_PATHS.trophyPrimary,
    BAKED_SET_PATHS.trophyFallback
  );

  // Deduplicate while preserving priority order
  const uniqueCandidates = Array.from(new Set(candidates));

  return {
    primaryPath,
    candidatePaths: uniqueCandidates,
    metalTier,
    accentHex: sportSpec.accentHex,
    metalTintHex: METAL_TIER_TINTS[metalTier].hex,
  };
}

// Reusable scratch math objects (zero per-call temporary allocations during normalization)
const _trophyBox = new THREE.Box3();
const _trophySize = new THREE.Vector3();
const _trophyCenter = new THREE.Vector3();
const _tintColor = new THREE.Color();

export interface LoadedTrophyModel {
  group: THREE.Group;
  resolvedPath: string;
  usedFallback: boolean;
  metalTier: TrophyMetalTier;
}

/**
 * Loads the first available trophy `.glb` from `TrophyModelRegistry`, auto-normalizing
 * bounding-box scale to `targetHeight` meters, grounding its base pivot flush on `y = 0`,
 * and applying tier-tuned metallic PBR accents when falling back to `default_trophy.glb`.
 */
export async function loadTrophyFromRegistry(opts: {
  sportId: SportId | 'pvp';
  competitionType: TrophyCompetitionType;
  divisionTier?: number;
  targetHeight?: number;
}): Promise<LoadedTrophyModel | null> {
  const spec = resolveTrophyModelSpec(opts.sportId, opts.competitionType, opts.divisionTier ?? 1);
  const targetHeight = opts.targetHeight ?? 0.95;

  let loadedGltf = null;
  let resolvedPath = spec.primaryPath;

  for (const path of spec.candidatePaths) {
    const gltf = await loadCachedGLB(path);
    if (gltf) {
      loadedGltf = gltf;
      resolvedPath = path;
      break;
    }
  }

  if (!loadedGltf) return null;

  const usedFallback = resolvedPath !== spec.primaryPath;
  const clone = loadedGltf.scene.clone(true);
  clone.updateMatrixWorld(true);

  _trophyBox.setFromObject(clone);
  _trophyBox.getSize(_trophySize);
  _trophyBox.getCenter(_trophyCenter);

  const safeHeight = Math.max(0.05, _trophySize.y);
  const scale = targetHeight / safeHeight;
  clone.scale.setScalar(scale);
  clone.position.set(
    -_trophyCenter.x * scale,
    -_trophyBox.min.y * scale,
    -_trophyCenter.z * scale
  );

  const metalProfile = METAL_TIER_TINTS[spec.metalTier];
  _tintColor.set(metalProfile.hex);

  clone.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = srcMats.map((m) => {
      const mat = m.clone() as THREE.MeshStandardMaterial;
      if (mat.isMeshStandardMaterial) {
        mat.metalness = Math.max(mat.metalness ?? 0.75, metalProfile.metalness);
        mat.roughness = Math.min(mat.roughness ?? 0.35, metalProfile.roughness);
        mat.envMapIntensity = 1.48;
        // Apply subtle tier metallic accent when reusing the default shared trophy model
        if (usedFallback && !/base|wood|plinth|marble|stone|black/i.test(`${mesh.name} ${mat.name}`)) {
          mat.color.lerp(_tintColor, spec.metalTier === 'gold' ? 0.25 : 0.45);
        }
        mat.needsUpdate = true;
      }
      return mat;
    });
    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });

  const group = new THREE.Group();
  group.name = `Trophy_${opts.sportId}_${opts.competitionType}`;
  group.add(clone);

  return {
    group,
    resolvedPath,
    usedFallback,
    metalTier: spec.metalTier,
  };
}
