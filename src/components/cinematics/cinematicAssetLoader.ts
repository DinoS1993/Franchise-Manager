import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { SportId } from '../../types/game';
import type { TrophyCategory } from '../../engine/trophies';

export type CinematicClipBucket = 'cheer' | 'sign' | 'kick' | 'knee';

export const CINEMATIC_MODEL_PATHS = {
  maleAthlete: '/models/athlete.glb',
  femaleAthlete: '/models/athlete_women.glb',
  managerModel: '/models/cinematics/manager.glb',
  cinematicAnims: '/models/cinematics/cheering-signing-kicking-kneeing-animations.glb',
  fallbackSoccerAnims: '/models/all_soccer_animations.glb',
  trophyModel: '/models/cinematics/trophy.glb',
} as const;

const HAIR_TONES = [0x1e1b18, 0x3b2a1e, 0x5c3e26, 0x8b6239, 0x111827, 0x4b5563];

/**
 * Candidate HD video paths checked in priority order (Option 3: HD Video -> Realistic GLB 3D -> Fallback).
 */
export function getTrophyVideoCandidates(
  category: TrophyCategory,
  sportId: SportId | 'pvp'
): string[] {
  const bases = [
    `/videos/trophy_${category}_${sportId}`,
    `/videos/trophy_${sportId}`,
    `/videos/trophy_${category}`,
    '/videos/trophy',
  ];
  const urls: string[] = [];
  for (const base of bases) {
    urls.push(`${base}.mp4`, `${base}.webm`);
  }
  return urls;
}

export function getSigningVideoCandidates(sportId: SportId): string[] {
  const bases = [`/videos/signing_${sportId}`, '/videos/signing'];
  const urls: string[] = [];
  for (const base of bases) {
    urls.push(`${base}.mp4`, `${base}.webm`);
  }
  return urls;
}

const videoProbeCache = new Map<string, boolean>();

/**
 * Probes candidate video URLs via HTTP HEAD and ensures the response has a real `video/*`
 * Content-Type (avoiding false positives from Vite's SPA HTML fallback).
 * Results are cached per URL so repeated cinematic opens never saturate HTTP connections.
 */
export async function probeFirstAvailableVideo(
  candidates: string[],
  signal?: AbortSignal
): Promise<string | null> {
  if (typeof fetch !== 'function') return null;
  for (const url of candidates) {
    const cached = videoProbeCache.get(url);
    if (cached === true) return url;
    if (cached === false) continue;
    try {
      const res = await fetch(url, { method: 'HEAD', signal });
      if (!res.ok) {
        videoProbeCache.set(url, false);
        continue;
      }
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.startsWith('video/') || contentType === 'application/octet-stream') {
        videoProbeCache.set(url, true);
        return url;
      }
      videoProbeCache.set(url, false);
    } catch {
      if (signal?.aborted) return null;
    }
  }
  return null;
}

/**
 * Classifies Mixamo / GLB animation clip names from `cheering-signing-kicking-kneeing-animations.glb`
 * into semantic cinematic roles.
 */
export function classifyCinematicClipName(clipName: string): CinematicClipBucket | null {
  const n = clipName.toLowerCase();
  if (/cheer|victor|celebrat|clap|fist|trophy|happy|salut|applau|pump|wave|joy/i.test(n)) {
    return 'cheer';
  }
  if (/sign|writ|contract|desk|sit|handshake|shake|press|talk|pen|type|agree/i.test(n)) {
    return 'sign';
  }
  if (/knee|kneel|slide|thigh|bow/i.test(n)) {
    return 'knee';
  }
  if (/kick|juggl|dribbl|pass|shoot|shot|volley|strike|ball|soccer|foot|skill/i.test(n)) {
    return 'kick';
  }
  return null;
}

/**
 * Maps an array of animation clips into our 4 cinematic buckets.
 * Uses semantic name matching first, and if an exporter used generic names (`mixamo.com`, `Action`, etc.),
 * assigns remaining clips in the pack's canonical order: `['cheer', 'sign', 'kick', 'knee']`.
 */
export function mapCinematicClipBuckets<T extends { name: string }>(
  clips: T[]
): Partial<Record<CinematicClipBucket, T[]>> {
  const buckets: Partial<Record<CinematicClipBucket, T[]>> = {};
  const unmatched: T[] = [];

  for (const clip of clips) {
    const role = classifyCinematicClipName(clip.name || '');
    if (role) {
      if (!buckets[role]) buckets[role] = [];
      buckets[role]!.push(clip);
    } else {
      unmatched.push(clip);
    }
  }

  // Fallback mapping for generic Mixamo clip names (`mixamo.com`, `mixamo.com.001`, etc.)
  const canonicalOrder: CinematicClipBucket[] = ['cheer', 'sign', 'kick', 'knee'];
  let idx = 0;
  for (const role of canonicalOrder) {
    if ((!buckets[role] || buckets[role]!.length === 0) && idx < unmatched.length) {
      buckets[role] = [unmatched[idx++]];
    }
  }

  return buckets;
}

/**
 * Inspects a loaded GLB hierarchy to collect all bone/node names and detect its Mixamo bone prefix
 * (`mixamorig:`, `mixamorig`, `mixamorig1:`, etc.).
 */
export function extractSkeletonMeta(root: THREE.Object3D): {
  boneNames: Set<string>;
  prefix: string;
} {
  const boneNames = new Set<string>();
  let prefix = 'mixamorig';
  root.traverse((obj) => {
    if (obj.name) {
      boneNames.add(obj.name);
      const m = obj.name.match(/^(mixamorig\d*:?)Hips$/i);
      if (m) prefix = m[1];
    }
  });
  return { boneNames, prefix };
}

/**
 * Retargets an external Mixamo AnimationClip onto our target athlete skeleton:
 * - Aligns bone prefixes (`mixamorig:` vs `mixamorig` vs plain bone names)
 * - Strips `.scale` tracks (prevents distortion)
 * - Strips `.position` tracks (keeps feet grounded & prevents height mismatches or root drift)
 */
export function retargetMixamoClip(
  rawClip: THREE.AnimationClip,
  targetBoneNames: Set<string>,
  targetPrefix: string
): THREE.AnimationClip {
  const clip = rawClip.clone();
  const filtered: THREE.KeyframeTrack[] = [];

  for (const origTrack of clip.tracks) {
    const dotIdx = origTrack.name.indexOf('.');
    const bonePart = dotIdx > 0 ? origTrack.name.slice(0, dotIdx) : origTrack.name;
    const propPart = dotIdx > 0 ? origTrack.name.slice(dotIdx) : '';

    if (propPart === '.position' || propPart === '.scale') {
      continue;
    }

    const track = origTrack.clone();
    if (dotIdx > 0 && !targetBoneNames.has(bonePart)) {
      const stripped = bonePart.replace(/^mixamorig\d*:?/i, '');
      const remapped = `${targetPrefix}${stripped}`;
      if (targetBoneNames.has(remapped)) {
        track.name = remapped + propPart;
      } else if (targetBoneNames.has(stripped)) {
        track.name = stripped + propPart;
      }
    }

    filtered.push(track);
  }

  clip.tracks = filtered;
  return clip;
}

/**
 * Clones a loaded GLB human athlete, normalizes height, applies the club's live kit colors
 * (or formal dark suit for the Club Manager), and returns useful Mixamo hand bones for prop attachment.
 */
export function instantiateRealisticAthlete(options: {
  sourceScene: THREE.Group;
  targetHeight: number;
  jerseyHex: string;
  shortHex: string;
  variantIdx: number;
  formalSuit?: boolean;
}): {
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  rightHandBone: THREE.Object3D | null;
  leftHandBone: THREE.Object3D | null;
  headBone: THREE.Object3D | null;
} {
  const box = new THREE.Box3().setFromObject(options.sourceScene);
  const size = new THREE.Vector3();
  box.getSize(size);
  const normScale = size.y > 0.05 ? options.targetHeight / size.y : 1;

  const cloned = cloneSkinned(options.sourceScene);
  const heightVar = 0.96 + ((options.variantIdx * 13) % 9) * 0.01;
  cloned.scale.setScalar(normScale * heightVar);

  // Align feet cleanly to y = 0
  cloned.updateMatrixWorld(true);
  const clonedBox = new THREE.Box3().setFromObject(cloned);
  if (Number.isFinite(clonedBox.min.y)) {
    cloned.position.y -= clonedBox.min.y;
  }

  const jerseyColor = new THREE.Color(options.formalSuit ? '#111827' : options.jerseyHex);
  const shortColor = new THREE.Color(options.formalSuit ? '#0B1120' : options.shortHex);
  const hairColor = new THREE.Color(
    options.formalSuit ? 0x475569 : HAIR_TONES[options.variantIdx % HAIR_TONES.length]
  );

  let rightHandBone: THREE.Object3D | null = null;
  let leftHandBone: THREE.Object3D | null = null;
  let headBone: THREE.Object3D | null = null;

  cloned.traverse((node) => {
    const nLower = (node.name || '').toLowerCase();
    if (!rightHandBone && /righthand$/i.test(node.name || '')) rightHandBone = node;
    if (!leftHandBone && /lefthand$/i.test(node.name || '')) leftHandBone = node;
    if (!headBone && /head$/i.test(node.name || '')) headBone = node;

    if ((node as THREE.Mesh).isMesh) {
      const mesh = node as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (mesh.material) {
        const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).clone();
        const std = mat as THREE.MeshStandardMaterial;
        const lname = `${nLower} ${(std.name ?? '').toLowerCase()}`;
        if ('color' in std) {
          if (/shirt|jersey|torso|top|cloth|uniform|kit|surface|sweater|tank|jacket|hoodie|vest|blouse|dress/i.test(lname)) {
            std.map = null;
            std.color.copy(jerseyColor);
            std.emissive = jerseyColor.clone().multiplyScalar(options.formalSuit ? 0.03 : 0.1);
            std.roughness = options.formalSuit ? 0.62 : 0.48;
            std.needsUpdate = true;
          } else if (/short|pant|bottom|joint|skirt|trouser|tight|legging|jean/i.test(lname)) {
            std.map = null;
            std.color.copy(shortColor);
            std.roughness = 0.62;
            std.needsUpdate = true;
          } else if (/hair|ponytail|braid|bang/i.test(lname)) {
            std.color.lerp(hairColor, 0.55);
            std.needsUpdate = true;
          } else if (!std.map && !/head|face|skin|eye|shoe|boot|body/i.test(lname)) {
            std.color.lerp(jerseyColor, 0.72);
          }
        }
        mesh.material = std;
      }
    }
  });

  const mixer = new THREE.AnimationMixer(cloned);
  return { model: cloned, mixer, rightHandBone, leftHandBone, headBone };
}

/**
 * Loads `/models/cinematics/trophy.glb` and normalizes it to a realistic 0.78m height with
 * bottom centered at (0, 0, 0) and gleaming PBR reflections.
 */
export function loadRealisticTrophyGLB(
  loader: GLTFLoader,
  targetHeight = 0.78
): Promise<THREE.Group | null> {
  return new Promise((resolve) => {
    loader.load(
      CINEMATIC_MODEL_PATHS.trophyModel,
      (gltf) => {
        const root = new THREE.Group();
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const scale = size.y > 0.001 ? targetHeight / size.y : 1;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

        model.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) {
            const mesh = node as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              const std = m as THREE.MeshStandardMaterial;
              if (std && 'metalness' in std) {
                std.metalness = Math.max(std.metalness ?? 0.5, 0.78);
                std.roughness = Math.min(std.roughness ?? 0.3, 0.24);
                std.needsUpdate = true;
              }
            }
          }
        });

        root.add(model);
        resolve(root);
      },
      undefined,
      () => resolve(null)
    );
  });
}

export function loadGLBOptional(
  loader: GLTFLoader,
  url: string
): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] } | null> {
  return new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      () => resolve(null)
    );
  });
}

/**
 * Loads the realistic athlete GLB (female model for women's divisions, male model otherwise, with cross-fallback).
 */
export async function loadPreferredAthleteGLB(
  loader: GLTFLoader,
  sportId: SportId | 'pvp'
): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[]; isFemale: boolean } | null> {
  const isFemale = sportId === 'womens_football' || sportId === 'volleyball';
  const primary = isFemale ? CINEMATIC_MODEL_PATHS.femaleAthlete : CINEMATIC_MODEL_PATHS.maleAthlete;
  const fallback = isFemale ? CINEMATIC_MODEL_PATHS.maleAthlete : CINEMATIC_MODEL_PATHS.femaleAthlete;

  const first = await loadGLBOptional(loader, primary);
  if (first) return { ...first, isFemale };
  const second = await loadGLBOptional(loader, fallback);
  if (second) return { ...second, isFemale: !isFemale };
  return null;
}

/**
 * Loads the user's cinematic animation bundle (`/models/cinematics/cheering-signing-kicking-kneeing-animations.glb`)
 * plus optional secondary soccer pack, returning retargeted AnimationClip buckets.
 */
export async function loadCinematicAnimationBuckets(
  loader: GLTFLoader,
  targetBoneNames: Set<string>,
  targetPrefix: string
): Promise<{
  buckets: Partial<Record<CinematicClipBucket, THREE.AnimationClip[]>>;
  totalLoaded: number;
  clipNames: string[];
}> {
  const rawClips: THREE.AnimationClip[] = [];

  const mainPack = await loadGLBOptional(loader, CINEMATIC_MODEL_PATHS.cinematicAnims);
  if (mainPack?.animations?.length) {
    rawClips.push(...mainPack.animations);
  }

  // Also grab any extra celebration/kick clips from all_soccer_animations.glb if needed
  if (rawClips.length < 2) {
    const soccerPack = await loadGLBOptional(loader, CINEMATIC_MODEL_PATHS.fallbackSoccerAnims);
    if (soccerPack?.animations?.length) {
      rawClips.push(...soccerPack.animations);
    }
  }

  const mapped = mapCinematicClipBuckets(rawClips);
  const buckets: Partial<Record<CinematicClipBucket, THREE.AnimationClip[]>> = {};
  let totalLoaded = 0;

  for (const key of Object.keys(mapped) as CinematicClipBucket[]) {
    const list = mapped[key] || [];
    buckets[key] = list.map((c) => retargetMixamoClip(c, targetBoneNames, targetPrefix));
    totalLoaded += list.length;
  }

  return {
    buckets,
    totalLoaded,
    clipNames: rawClips.map((c) => c.name || 'unnamed'),
  };
}
