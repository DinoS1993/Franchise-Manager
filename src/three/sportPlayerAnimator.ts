import * as THREE from 'three';
import type { SportId } from '../types/game';
import { loadCachedGLB, loadSharedAnimationClips, sanitizeAnimationClip } from './playerAssetManager';

/**
 * Sport-Specific Animation Registry & Zero-Allocation 3-Tier Mobile Animator (`SportPlayerAnimator`).
 *
 * Plug-and-play sport animation packs:
 * - Drop sport-specific animation GLBs into `public/models/players/animations/`:
 *     `football_anims.glb`, `basketball_anims.glb`, `volleyball_anims.glb`,
 *     `handball_anims.glb`, `waterpolo_anims.glb`, `tennis_anims.glb`, `hockey_anims.glb`
 * - Specialized action states (`Dribble`, `JumpShot`, `Dunk`, `Block`, `Spike`, `Dig`, `Serve`,
 *   `Forehand`, `Backhand`, `SlapShot`, `Skate`, `SwimTread`, `WaterThrow`, `JumpThrow`, `GK_Dive`)
 *   automatically resolve to matching clips in the sport pack and fall back seamlessly to core
 *   locomotion/action clips in `public/models/players/animations.glb` whenever a pack is absent.
 *
 * Mobile 50–60 FPS Optimizations:
 * 1. Zero-allocation update loop (all scratch math vectors/quaternions/spheres pre-allocated at module scope).
 * 2. 3-Tier Distance & Relevance Mixer Throttling:
 *    - Tier 1 (ball/puck carrier + nearest 2–3 interacting players): 60Hz (every frame).
 *    - Tier 2 (on-screen supporting players): 30Hz (every 2nd frame, accumulating dt).
 *    - Tier 3 (distant/stationary or off-frustum): every 3rd–4th frame or skipped completely off-frustum.
 * 3. Shared Keyframe Track & Clip Deduplication across all cloned skeletons with identical bone prefixes.
 * 4. Bone-Trim Compatibility: silently filters out missing finger/toe/face tracks on stripped ~25-bone mobile rigs.
 */

export type SportActionState =
  | 'Idle'
  | 'Jog'
  | 'Run'
  | 'Dribble'
  | 'Pass'
  | 'Shoot'
  | 'Tackle'
  | 'Celebrate'
  | 'GK_Idle'
  | 'GK_Dive'
  | 'JumpShot'
  | 'Dunk'
  | 'Block'
  | 'Spike'
  | 'Dig'
  | 'Serve'
  | 'Forehand'
  | 'Backhand'
  | 'SlapShot'
  | 'Skate'
  | 'SwimTread'
  | 'WaterThrow'
  | 'JumpThrow';

export interface SportAnimationManifestEntry {
  packPaths: string[];
  statePatterns: Partial<Record<SportActionState, RegExp[]>>;
  fallbackMap: Partial<Record<SportActionState, SportActionState>>;
}

const ANIM_DIR = 'models/players/animations';

export const SPORT_ANIMATION_MANIFEST: Record<SportId, SportAnimationManifestEntry> = {
  football: {
    packPaths: [`${ANIM_DIR}/football_anims.glb`, 'models/players/football_anims.glb'],
    statePatterns: {
      Dribble: [/dribbl|ball.?control/i],
      Pass: [/pass|chip|cross/i],
      Shoot: [/shoot|strike|kick|volley|penalty/i],
      Tackle: [/tackl|slide|intercept/i],
      GK_Idle: [/gk.?idle|keeper.?ready|goalkeep.?idle/i],
      GK_Dive: [/gk.?dive|keeper.?dive|save|diving/i],
    },
    fallbackMap: {
      Dribble: 'Jog',
      Pass: 'Shoot',
      GK_Idle: 'Idle',
      GK_Dive: 'Tackle',
    },
  },
  womens_football: {
    packPaths: [`${ANIM_DIR}/football_anims.glb`, 'models/players/football_anims.glb'],
    statePatterns: {
      Dribble: [/dribbl|ball.?control/i],
      Pass: [/pass|chip|cross/i],
      Shoot: [/shoot|strike|kick|volley|penalty/i],
      Tackle: [/tackl|slide|intercept/i],
      GK_Idle: [/gk.?idle|keeper.?ready/i],
      GK_Dive: [/gk.?dive|keeper.?dive|save/i],
    },
    fallbackMap: {
      Dribble: 'Jog',
      Pass: 'Shoot',
      GK_Idle: 'Idle',
      GK_Dive: 'Tackle',
    },
  },
  basketball: {
    packPaths: [`${ANIM_DIR}/basketball_anims.glb`, 'models/players/basketball_anims.glb'],
    statePatterns: {
      Dribble: [/bball.?dribbl|dribbl/i],
      JumpShot: [/jump.?shot|three.?point|shoot/i],
      Dunk: [/dunk|slam|layup/i],
      Block: [/block|rebound|contest/i],
      Pass: [/chest.?pass|pass/i],
    },
    fallbackMap: {
      Dribble: 'Jog',
      JumpShot: 'Shoot',
      Dunk: 'Shoot',
      Block: 'Tackle',
      Pass: 'Shoot',
    },
  },
  volleyball: {
    packPaths: [`${ANIM_DIR}/volleyball_anims.glb`, 'models/players/volleyball_anims.glb'],
    statePatterns: {
      Spike: [/spike|smash|hit/i],
      Dig: [/dig|dive|bump|receive/i],
      Block: [/block|jump.?block/i],
      Serve: [/serve|toss/i],
      Pass: [/set|volley.?pass/i],
    },
    fallbackMap: {
      Spike: 'Shoot',
      Dig: 'Tackle',
      Block: 'Tackle',
      Serve: 'Shoot',
      Pass: 'Jog',
    },
  },
  handball: {
    packPaths: [`${ANIM_DIR}/handball_anims.glb`, 'models/players/handball_anims.glb'],
    statePatterns: {
      JumpThrow: [/jump.?throw|handball.?shot|throw/i],
      Dribble: [/dribbl/i],
      Block: [/block|defend/i],
      GK_Dive: [/gk.?dive|keeper.?save|save/i],
    },
    fallbackMap: {
      JumpThrow: 'Shoot',
      Dribble: 'Jog',
      Block: 'Tackle',
      GK_Idle: 'Idle',
      GK_Dive: 'Tackle',
    },
  },
  water_polo: {
    packPaths: [`${ANIM_DIR}/waterpolo_anims.glb`, 'models/players/waterpolo_anims.glb'],
    statePatterns: {
      SwimTread: [/swim|tread|eggbeater|water/i],
      WaterThrow: [/water.?throw|throw|shoot/i],
      GK_Dive: [/gk.?dive|water.?save|save/i],
    },
    fallbackMap: {
      SwimTread: 'Run',
      WaterThrow: 'Shoot',
      GK_Idle: 'SwimTread',
      GK_Dive: 'Tackle',
    },
  },
  tennis: {
    packPaths: [`${ANIM_DIR}/tennis_anims.glb`, 'models/players/tennis_anims.glb'],
    statePatterns: {
      Serve: [/serve|overhead/i],
      Forehand: [/forehand|swing/i],
      Backhand: [/backhand|slice/i],
    },
    fallbackMap: {
      Serve: 'Shoot',
      Forehand: 'Shoot',
      Backhand: 'Pass',
    },
  },
  ice_hockey: {
    packPaths: [`${ANIM_DIR}/hockey_anims.glb`, 'models/players/hockey_anims.glb'],
    statePatterns: {
      Skate: [/skat|glide/i],
      SlapShot: [/slap.?shot|wrist.?shot|hockey.?shoot/i],
      Tackle: [/body.?check|check|poke/i],
      GK_Dive: [/goalie|butterfly|save/i],
    },
    fallbackMap: {
      Skate: 'Run',
      SlapShot: 'Shoot',
      GK_Idle: 'Idle',
      GK_Dive: 'Tackle',
    },
  },
};

const CORE_STATE_PATTERNS: Record<SportActionState, RegExp[]> = {
  Idle: [/^idle$/i, /idle|stand|breath|wait/i],
  Jog: [/^jog$/i, /jog|trot|dribbl/i],
  Run: [/^run$/i, /sprint|run|fast|swim|skat/i],
  Dribble: [/dribbl|jog/i],
  Pass: [/pass|kick|throw/i],
  Shoot: [/strike|kick|shoot|penalty|throw|spike|swing/i],
  Tackle: [/tackl|slide|knee|block|dive/i],
  Celebrate: [/cheering|victory|celebrat|clap|wav/i],
  GK_Idle: [/gk.?idle|idle|ready/i],
  GK_Dive: [/dive|save|block|knee/i],
  JumpShot: [/jump.?shot|shoot|strike/i],
  Dunk: [/dunk|slam|victory|shoot/i],
  Block: [/block|tackl|cheering/i],
  Spike: [/spike|shoot|strike/i],
  Dig: [/dig|knee|slide/i],
  Serve: [/serve|shoot|strike/i],
  Forehand: [/forehand|shoot|strike/i],
  Backhand: [/backhand|pass|shoot/i],
  SlapShot: [/slap.?shot|shoot|strike/i],
  Skate: [/skat|run|jog/i],
  SwimTread: [/swim|tread|run/i],
  WaterThrow: [/throw|shoot|strike/i],
  JumpThrow: [/jump.?throw|throw|shoot/i],
};

// Optional/stripped bone filter regex for low-poly ~25-bone mobile rigs (silently ignored when absent)
const OPTIONAL_DETAIL_BONE_RE = /(thumb|index|middle|ring|pinky|finger|toe|eye|jaw|eyelid|brow|lip|cheek)/i;

const sportClipPackCache = new Map<SportId, Promise<THREE.AnimationClip[]>>();
const sharedBoundClipCache = new Map<string, THREE.AnimationClip>();

/**
 * Loads sport-specific animation tracks (if dropped into `public/models/players/animations/`)
 * merged ahead of the core `animations.glb` clips, sanitized and cached once per sport.
 */
export function loadSportAnimationClips(sportId: SportId): Promise<THREE.AnimationClip[]> {
  const existing = sportClipPackCache.get(sportId);
  if (existing) return existing;

  const promise = (async () => {
    const manifest = SPORT_ANIMATION_MANIFEST[sportId] ?? SPORT_ANIMATION_MANIFEST.football;
    const merged: THREE.AnimationClip[] = [];
    const seen = new Set<string>();

    // 1. Priority: optional sport-specific animation pack
    for (const path of manifest.packPaths) {
      const gltf = await loadCachedGLB(path);
      if (!gltf || !gltf.animations?.length) continue;
      for (const raw of gltf.animations) {
        const key = `${raw.name}_${Math.round(raw.duration * 100)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(sanitizeAnimationClip(raw));
      }
      if (merged.length > 0) break;
    }

    // 2. Core shared fallback animations (`public/models/players/animations.glb`)
    const shared = await loadSharedAnimationClips();
    for (const clip of shared) {
      const key = `${clip.name}_${Math.round(clip.duration * 100)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(clip);
    }

    return merged;
  })();

  sportClipPackCache.set(sportId, promise);
  return promise;
}

/**
 * Resolves the best available clip for a sport-specific action state with automatic fallback.
 */
export function resolveSportActionClip(
  sportId: SportId,
  state: SportActionState,
  clips: THREE.AnimationClip[]
): THREE.AnimationClip | null {
  if (clips.length === 0) return null;
  const manifest = SPORT_ANIMATION_MANIFEST[sportId] ?? SPORT_ANIMATION_MANIFEST.football;
  const sportPatterns = manifest.statePatterns[state] ?? [];
  for (const pat of sportPatterns) {
    const hit = clips.find((c) => pat.test(c.name || ''));
    if (hit) return hit;
  }
  const corePatterns = CORE_STATE_PATTERNS[state] ?? [];
  for (const pat of corePatterns) {
    const hit = clips.find((c) => pat.test(c.name || ''));
    if (hit) return hit;
  }
  const fallbackState = manifest.fallbackMap[state];
  if (fallbackState && fallbackState !== state) {
    return resolveSportActionClip(sportId, fallbackState, clips);
  }
  return clips[0] ?? null;
}

/**
 * Shared Keyframe Track & Clip Deduplication + Bone-Trim Compatibility:
 * Builds and caches a single retargeted `AnimationClip` per `(clip, targetPrefix, hasDetailBones)`
 * so all cloned squad skeletons share the exact same immutable KeyframeTrack arrays and never
 * spam console warnings when playing on ~25-bone stripped mobile rigs.
 */
export function getSharedBoundClip(
  rawClip: THREE.AnimationClip,
  targetRoot: THREE.Object3D,
  opts?: { stripAllPosition?: boolean }
): THREE.AnimationClip {
  const boneNames = new Set<string>();
  let targetPrefix = 'mixamorig';
  let hasDetailBones = false;

  targetRoot.traverse((obj) => {
    if (!obj.name) return;
    boneNames.add(obj.name);
    const m = obj.name.match(/^(mixamorig\d*:?)Hips$/i);
    if (m) targetPrefix = m[1];
    if (!hasDetailBones && OPTIONAL_DETAIL_BONE_RE.test(obj.name)) {
      hasDetailBones = true;
    }
  });

  const cacheKey = `${rawClip.uuid}|${targetPrefix}|${hasDetailBones ? 1 : 0}|${opts?.stripAllPosition ? 1 : 0}|${boneNames.size}`;
  const cached = sharedBoundClipCache.get(cacheKey);
  if (cached) return cached;

  const clean = sanitizeAnimationClip(rawClip, opts);
  const remapped: THREE.KeyframeTrack[] = [];

  for (const track of clean.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx < 0) continue;
    const rawBone = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);

    let resolvedBone = rawBone;
    if (!boneNames.has(resolvedBone)) {
      const bare = rawBone.replace(/^mixamorig\d*:?/i, '');
      const candidates = [
        `${targetPrefix}${bare}`,
        `mixamorig${bare}`,
        `mixamorig:${bare}`,
        bare,
      ];
      const match = candidates.find((c) => boneNames.has(c));
      if (match) resolvedBone = match;
    }

    // Silently omit tracks for bones stripped from low-poly mobile rigs (fingers/toes/face)
    if (!boneNames.has(resolvedBone)) {
      continue;
    }

    const clonedTrack = track.clone();
    clonedTrack.name = `${resolvedBone}.${prop}`;
    remapped.push(clonedTrack);
  }

  const bound = new THREE.AnimationClip(
    `${clean.name}_shared`,
    clean.duration,
    remapped.length > 0 ? remapped : clean.tracks
  );
  sharedBoundClipCache.set(cacheKey, bound);
  return bound;
}

// ---------------------------------------------------------------------------
// 3-Tier Distance & Relevance Mixer Throttler (Zero Per-Frame Heap Allocation)
// ---------------------------------------------------------------------------

export interface ThrottledMixerAgent {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  _animAccumDt?: number;
  _animFramePhase?: number;
}

export type MixerUpdateTier = 1 | 2 | 3;

const _scratchSphere = new THREE.Sphere(new THREE.Vector3(), 2.8);

export class SportPlayerAnimator {
  private frameCounter = 0;

  public beginFrame(): void {
    this.frameCounter = (this.frameCounter + 1) & 0x7fffffff;
  }

  /**
   * Computes relevance tier for an athlete without allocating any objects:
   * - Tier 1 (60Hz): active carrier or within `tier1RadiusSq` of the ball/puck.
   * - Tier 2 (30Hz): on-screen supporting players inside `tier2RadiusSq`.
   * - Tier 3 (15–20Hz on-screen, 0Hz off-frustum): distant/stationary or off-camera athletes.
   */
  public classifyTier(
    playerX: number,
    playerZ: number,
    focusX: number,
    focusZ: number,
    isCarrierOrActive: boolean,
    speedPerSec: number,
    tier1RadiusSq = 81, // 9m
    tier2RadiusSq = 484 // 22m
  ): MixerUpdateTier {
    if (isCarrierOrActive) return 1;
    const dx = playerX - focusX;
    const dz = playerZ - focusZ;
    const distSq = dx * dx + dz * dz;
    if (distSq <= tier1RadiusSq) return 1;
    if (distSq <= tier2RadiusSq && speedPerSec >= 0.35) return 2;
    return 3;
  }

  /**
   * Advances `agent.mixer` according to its 3-tier budget and camera frustum visibility.
   * Accumulates skipped `dt` so 30Hz / 15Hz agents stay phase-accurate with zero slowdown.
   */
  public updateAgentMixer(
    agent: ThrottledMixerAgent,
    dt: number,
    tier: MixerUpdateTier,
    camFrustum: THREE.Frustum,
    agentIdx: number
  ): boolean {
    const mixer = agent.mixer;
    if (!mixer) return false;

    _scratchSphere.center.set(agent.root.position.x, 1.0, agent.root.position.z);
    const inFrustum = camFrustum.intersectsSphere(_scratchSphere);

    if (!inFrustum) {
      // Off-frustum athletes skip skinning work completely while world transforms keep updating
      agent._animAccumDt = 0;
      return false;
    }

    const accum = (agent._animAccumDt ?? 0) + dt;

    if (tier === 1) {
      agent._animAccumDt = 0;
      mixer.update(Math.min(0.12, accum));
      return true;
    }

    const stride = tier === 2 ? 2 : 4;
    if (((this.frameCounter + agentIdx) % stride) === 0) {
      agent._animAccumDt = 0;
      mixer.update(Math.min(0.16, accum));
      return true;
    }

    agent._animAccumDt = accum;
    return false;
  }
}
