import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { SportId } from '../types/game';
import { markSharedAsset, resolveAssetUrl } from './renderCore';

/**
 * Exact asset catalog matching the user's `public/models/players/`, `public/models/stadiums/`,
 * and `public/models/baked/` folders across all 8 sports.
 */
export type AppearanceBand = 'white' | 'black' | 'asian' | 'north_african';

export interface PlayerModelEntry {
  key: string;
  path: string;
  lodPath?: string;
  band: AppearanceBand;
  gender: 'male' | 'female';
}

const SOCCER_MALE_MODELS: PlayerModelEntry[] = [
  { key: 'white-soccer-m', path: 'models/players/white-soccer-male-model.glb', band: 'white', gender: 'male' },
  { key: 'white2-soccer-m', path: 'models/players/white2-soccer-male-model.glb', band: 'white', gender: 'male' },
  { key: 'black-soccer-m', path: 'models/players/black-soccer-male-model.glb', band: 'black', gender: 'male' },
  { key: 'black2-soccer-m', path: 'models/players/black2-soccer-male-model.glb', band: 'black', gender: 'male' },
  { key: 'asian-soccer-m', path: 'models/players/asian-soccer-male-model.glb', band: 'asian', gender: 'male' },
  { key: 'asian2-soccer-m', path: 'models/players/asian2-soccer-male-model.glb', band: 'asian', gender: 'male' },
  { key: 'na-soccer-m', path: 'models/players/north-african-soccer-male-model.glb', band: 'north_african', gender: 'male' },
];

const SOCCER_FEMALE_MODELS: PlayerModelEntry[] = [
  { key: 'white-soccer-f', path: 'models/players/white-soccer-female-model.glb', band: 'white', gender: 'female' },
  { key: 'black-soccer-f', path: 'models/players/black-soccer-female-model.glb', band: 'black', gender: 'female' },
];

const BASKETBALL_MALE_MODELS: PlayerModelEntry[] = [
  { key: 'white-bball-m', path: 'models/players/white-basketball-male-model.glb', band: 'white', gender: 'male' },
  { key: 'white2-bball-m', path: 'models/players/white2-basketball-male-model.glb', band: 'white', gender: 'male' },
  { key: 'white3-bball-m', path: 'models/players/white3-basketball-male-model.glb', band: 'white', gender: 'male' },
  { key: 'black-bball-m', path: 'models/players/black-basketball-male-model.glb', band: 'black', gender: 'male' },
  { key: 'black2-bball-m', path: 'models/players/black2-basketball-male-model.glb', band: 'black', gender: 'male' },
  { key: 'asian-bball-m', path: 'models/players/asian-basketball-male-model.glb', band: 'asian', gender: 'male' },
  { key: 'asian2-bball-m', path: 'models/players/asian2-basketball-male-model.glb', band: 'asian', gender: 'male' },
];

const HOCKEY_MALE_MODELS: PlayerModelEntry[] = [
  { key: 'white-hockey-m', path: 'models/players/white-hockey-male-model.glb', band: 'white', gender: 'male' },
  { key: 'white2-hockey-m', path: 'models/players/white2-hockey-male-model.glb', band: 'white', gender: 'male' },
  { key: 'black-hockey-m', path: 'models/players/black-hockey-male-model.glb', band: 'black', gender: 'male' },
  { key: 'black2-hockey-m', path: 'models/players/black2-hockey-male-model.glb', band: 'black', gender: 'male' },
  { key: 'asian-hockey-m', path: 'models/players/asian-hockey-male-model.glb', band: 'asian', gender: 'male' },
  { key: 'asian2-hockey-m', path: 'models/players/asian2-hockey-male-model.glb', band: 'asian', gender: 'male' },
];

const WATERPOLO_MALE_MODELS: PlayerModelEntry[] = [
  { key: 'white-wp-m', path: 'models/players/white-waterpolo-male-model.glb', band: 'white', gender: 'male' },
  { key: 'white2-wp-m', path: 'models/players/white2-waterpolo-male-model.glb', band: 'white', gender: 'male' },
  { key: 'white3-wp-m', path: 'models/players/white3-waterpolo-male-model.glb', band: 'white', gender: 'male' },
];

export const SPORT_PLAYER_MODEL_POOLS: Record<SportId, PlayerModelEntry[]> = {
  football: SOCCER_MALE_MODELS,
  womens_football: SOCCER_FEMALE_MODELS,
  basketball: BASKETBALL_MALE_MODELS,
  ice_hockey: HOCKEY_MALE_MODELS,
  water_polo: WATERPOLO_MALE_MODELS,
  // Court sports cleanly reuse sleeveless/athletic court models
  handball: BASKETBALL_MALE_MODELS,
  volleyball: BASKETBALL_MALE_MODELS,
  tennis: SOCCER_MALE_MODELS,
};

export const BAKED_SET_PATHS = {
  pressStudio: 'models/baked/press-studio-baked.glb',
  trophyPodium: 'models/baked/trophy-podium-baked.glb',
  matchOutdoor: 'models/baked/match-stadium-outdoor.glb',
  matchIndoor: 'models/baked/match-arena-indoor.glb',
  matchAquatic: 'models/baked/match-aquatic-hall.glb',
  venueOutdoor: 'models/venues/venue-outdoor.glb',
  venueIndoor: 'models/venues/venue-indoor.glb',
  venueAquatic: 'models/venues/venue-aquatic.glb',
  stadiumGrandstand: 'models/stadiums/stadium-grandstand.glb',
  indoorGrandstand: 'models/stadiums/indoor-grandstand.glb',
  soccerStadiumRaw: 'models/stadiums/soccer-stadium.glb',
  multipurposeArenaRaw: 'models/stadiums/multipurpose-arena.glb',
  aquaticCenterRaw: 'models/stadiums/aquatic-center.glb',
  crowdFan1: 'models/baked/crowd-fan-1.glb',
  crowdFan2: 'models/baked/crowd-fan-2.glb',
  crowdFan3: 'models/baked/crowd-fan-3.glb',
  soccerGoalClean: 'models/baked/soccer-goal-clean.glb',
  tennisNetClean: 'models/baked/tennis-net-clean.glb',
  basketballHoopClean: 'models/baked/basketball-hoop-clean.glb',
  handballGoalClean: 'models/baked/handball-goal-clean.glb',
  volleyballNetClean: 'models/baked/volleyball-net-clean.glb',
  hockeyRinkClean: 'models/baked/hockey-rink-clean.glb',
  trophyPrimary: 'models/stadiums/trophy.glb',
  trophyFallback: 'models/cinematics/trophy.glb',
} as const;

const ANIMATION_PACK_CANDIDATES = [
  'models/players/animations.glb',
  'models/cinematics/cheering-signing-kicking-kneeing-animations.glb',
  'models/all_soccer_animations.glb',
];

const LEGACY_ATHLETE_FALLBACKS: Record<'male' | 'female', string[]> = {
  male: ['models/athlete.glb'],
  female: ['models/athlete_women.glb', 'models/athlete.glb'],
};

interface PlayerPBRMaps {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

interface BaseSourcePBRData {
  w: number;
  h: number;
  srcPixels: Uint8ClampedArray;
  /** 0 = transparent, 1 = skin, 2 = dark hair/shoes, 3 = light kit fabric, 4 = other */
  kindMask: Uint8Array;
  lumArr: Float32Array;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const sharedLoader = new GLTFLoader();
const gltfCache = new Map<string, Promise<GLTF | null>>();
let sharedAnimPackPromise: Promise<THREE.AnimationClip[]> | null = null;
const baseSourcePbrCache = new Map<string, BaseSourcePBRData>();
const tintedPbrCache = new Map<string, PlayerPBRMaps>();
const skeletonMetaCache = new WeakMap<
  THREE.Object3D,
  { boneNames: Set<string>; targetPrefix: string }
>();

function getActiveModelPool(
  effectiveSport: SportId,
  genderOverride?: 'male' | 'female'
): PlayerModelEntry[] {
  const isFemale =
    genderOverride === 'female' || (!genderOverride && effectiveSport === 'womens_football');
  if (isFemale) {
    return SOCCER_FEMALE_MODELS;
  }
  return SPORT_PLAYER_MODEL_POOLS[effectiveSport] ?? SOCCER_MALE_MODELS;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const ASIAN_CODES_AND_NAMES = new Set([
  'JP', 'JAPAN',
  'KR', 'SOUTH KOREA', 'KOREA',
  'CN', 'CHINA',
  'TW', 'TAIWAN',
  'HK', 'HONG KONG',
  'TH', 'THAILAND',
  'VN', 'VIETNAM',
  'ID', 'INDONESIA',
  'MY', 'MALAYSIA',
  'PH', 'PHILIPPINES',
  'SG', 'SINGAPORE',
  'IN', 'INDIA',
]);

const NORTH_AFRICAN_CODES_AND_NAMES = new Set([
  'EG', 'EGYPT',
  'MA', 'MOROCCO',
  'DZ', 'ALGERIA',
  'TN', 'TUNISIA',
  'LY', 'LIBYA',
  'SA', 'SAUDI ARABIA',
  'AE', 'UAE',
  'QA', 'QATAR',
  'TR', 'TURKEY', 'TURKIYE',
  'IR', 'IRAN',
  'MX', 'MEXICO',
  'CO', 'COLOMBIA',
]);

const AFRICAN_DIASPORA_CODES_AND_NAMES = new Set([
  'NG', 'NIGERIA',
  'SN', 'SENEGAL',
  'GH', 'GHANA',
  'CM', 'CAMEROON',
  'CI', 'IVORY COAST', 'COTE D\'IVOIRE',
  'KE', 'KENYA',
  'ZA', 'SOUTH AFRICA',
  'ML', 'MALI',
  'CD', 'DR CONGO', 'CONGO',
  'BF', 'BURKINA FASO',
  'GN', 'GUINEA',
  'JM', 'JAMAICA',
  'TT', 'TRINIDAD AND TOBAGO',
  'AO', 'ANGOLA',
]);

const EUROPEAN_AND_WHITE_CODES_AND_NAMES = new Set([
  'HR', 'CROATIA',
  'RS', 'SERBIA',
  'SI', 'SLOVENIA',
  'BA', 'BOSNIA', 'BOSNIA AND HERZEGOVINA',
  'ME', 'MONTENEGRO',
  'MK', 'NORTH MACEDONIA',
  'GR', 'GREECE',
  'PL', 'POLAND',
  'CZ', 'CZECHIA', 'CZECH REPUBLIC',
  'SK', 'SLOVAKIA',
  'HU', 'HUNGARY',
  'RO', 'ROMANIA',
  'BG', 'BULGARIA',
  'UA', 'UKRAINE',
  'ES', 'SPAIN',
  'PT', 'PORTUGAL',
  'IT', 'ITALY',
  'DE', 'GERMANY',
  'AT', 'AUSTRIA',
  'CH', 'SWITZERLAND',
  'NL', 'NETHERLANDS',
  'BE', 'BELGIUM',
  'FR', 'FRANCE',
  'GB', 'UK', 'ENGLAND', 'SCOTLAND', 'WALES',
  'IE', 'IRELAND',
  'SE', 'SWEDEN',
  'NO', 'NORWAY',
  'DK', 'DENMARK',
  'FI', 'FINLAND',
  'IS', 'ICELAND',
  'AR', 'ARGENTINA',
  'UY', 'URUGUAY',
  'AU', 'AUSTRALIA',
  'NZ', 'NEW ZEALAND',
  'CA', 'CANADA',
]);

export function inferAppearanceBand(nationality?: string): AppearanceBand | null {
  if (!nationality) return null;
  const key = nationality.trim().toUpperCase();
  if (ASIAN_CODES_AND_NAMES.has(key)) return 'asian';
  if (NORTH_AFRICAN_CODES_AND_NAMES.has(key)) return 'north_african';
  if (AFRICAN_DIASPORA_CODES_AND_NAMES.has(key)) return 'black';
  if (EUROPEAN_AND_WHITE_CODES_AND_NAMES.has(key)) return 'white';
  return null;
}

/**
 * Picks a deterministic player `.glb` from the sport's active pool (including MPFB2 library if present),
 * strictly respecting an explicit portrait `appearanceBand` or `nationality` so 3D models match the player card.
 */
export function pickPlayerModelEntry(
  sportId: SportId | 'pvp',
  seed: string,
  nationality?: string,
  opts?: { appearanceBand?: AppearanceBand; gender?: 'male' | 'female' }
): PlayerModelEntry {
  const effectiveSport: SportId = sportId === 'pvp' ? 'football' : sportId;
  const pool = getActiveModelPool(effectiveSport, opts?.gender);
  const preferredBand = opts?.appearanceBand ?? inferAppearanceBand(nationality);
  if (preferredBand) {
    const bandMatches = pool.filter((m) => m.band === preferredBand);
    if (bandMatches.length > 0) {
      return bandMatches[hashString(seed) % bandMatches.length];
    }
    // Olive/Mediterranean fallback: if a sport pool lacks `north_african`, stay close (`white`) rather than jumping to another band
    if (preferredBand === 'north_african') {
      const whiteMatches = pool.filter((m) => m.band === 'white');
      if (whiteMatches.length > 0) {
        return whiteMatches[hashString(seed) % whiteMatches.length];
      }
    }
  }
  return pool[hashString(seed) % pool.length];
}

/**
 * Returns distinct player models for a squad lineup or trophy ceremony using a deterministic
 * Fisher-Yates shuffle without replacement — guarantees ZERO duplicate faces whenever
 * the active pool size >= squad count (e.g. 36M / 24F MPFB2 library).
 */
export function pickSquadModelEntries(
  sportId: SportId | 'pvp',
  count: number,
  seedPrefix = 'squad'
): PlayerModelEntry[] {
  const effectiveSport: SportId = sportId === 'pvp' ? 'football' : sportId;
  const pool = [...getActiveModelPool(effectiveSport)];
  if (pool.length === 0) return [];

  // Deterministic Fisher-Yates shuffle (LCG PRNG)
  let rng = (hashString(seedPrefix) || 1) >>> 0;
  const nextRand = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const list: PlayerModelEntry[] = [];
  for (let i = 0; i < count; i++) {
    list.push(pool[i % pool.length]);
  }
  return list;
}

function markGltfSceneShared(gltf: GLTF): GLTF {
  gltf.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) markSharedAsset(mesh.geometry);
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        markSharedAsset(m);
        const std = m as THREE.MeshStandardMaterial;
        markSharedAsset(std.map);
        markSharedAsset(std.normalMap);
        markSharedAsset(std.roughnessMap);
        markSharedAsset(std.metalnessMap);
        markSharedAsset(std.emissiveMap);
        markSharedAsset(std.aoMap);
      }
    }
  });
  return gltf;
}

/**
 * Loads and caches any GLB by relative path under `public/` (resolved with BASE_URL).
 * Never rejects—returns `null` if the file does not exist on disk so fallbacks work silently.
 */
export function loadCachedGLB(relativePath: string): Promise<GLTF | null> {
  const url = resolveAssetUrl(relativePath);
  const existing = gltfCache.get(url);
  if (existing) return existing;

  const promise = new Promise<GLTF | null>((resolve) => {
    sharedLoader.load(
      url,
      (gltf) => resolve(markGltfSceneShared(gltf)),
      undefined,
      () => resolve(null)
    );
  });
  gltfCache.set(url, promise);
  return promise;
}

/**
 * Loads a GLB directly from a blob/object URL (used for user-uploaded custom `.glb` override).
 */
export function loadDirectGLBUrl(url: string): Promise<GLTF | null> {
  const existing = gltfCache.get(url);
  if (existing) return existing;

  const promise = new Promise<GLTF | null>((resolve) => {
    sharedLoader.load(
      url,
      (gltf) => resolve(markGltfSceneShared(gltf)),
      undefined,
      () => resolve(null)
    );
  });
  gltfCache.set(url, promise);
  return promise;
}

/**
 * Sanitizes an AnimationClip on load:
 * - Removes ALL `.scale` tracks (prevents giant/tiny rig distortion)
 * - Removes ALL `.position` tracks EXCEPT root hips (`/hips/i`) unless `stripAllPosition` is true
 * - Keeps all `.quaternion` tracks intact
 */
export function sanitizeAnimationClip(
  rawClip: THREE.AnimationClip,
  opts?: { stripAllPosition?: boolean }
): THREE.AnimationClip {
  const clip = rawClip.clone();
  clip.tracks = clip.tracks.filter((track) => {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx < 0) return true;
    const boneName = track.name.slice(0, dotIdx);
    const prop = track.name.slice(dotIdx + 1);
    if (prop === 'scale') return false;
    if (prop === 'position') {
      if (opts?.stripAllPosition) return false;
      return /hips/i.test(boneName);
    }
    return true;
  });
  return clip;
}

/**
 * Loads and caches `public/models/players/animations.glb` (with automatic fallback to legacy packs)
 * and sanitizes every clip once on load.
 */
export function loadSharedAnimationClips(): Promise<THREE.AnimationClip[]> {
  if (sharedAnimPackPromise) return sharedAnimPackPromise;

  sharedAnimPackPromise = (async () => {
    const allClips: THREE.AnimationClip[] = [];
    const seen = new Set<string>();

    for (const candidate of ANIMATION_PACK_CANDIDATES) {
      const gltf = await loadCachedGLB(candidate);
      if (!gltf || !gltf.animations?.length) continue;
      for (const raw of gltf.animations) {
        const key = `${raw.name}_${Math.round(raw.duration * 100)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        allClips.push(sanitizeAnimationClip(raw));
      }
      // Once primary `models/players/animations.glb` loads with clips, no need to fetch legacy packs
      if (candidate === 'models/players/animations.glb' && allClips.length > 0) {
        break;
      }
    }
    return allClips;
  })();

  return sharedAnimPackPromise;
}

export type SemanticAnimRole =
  | 'idle'
  | 'walk'
  | 'jog'
  | 'run'
  | 'swimming'
  | 'sitting_talking'
  | 'waving'
  | 'clapping'
  | 'cheering'
  | 'victory'
  | 'kick'
  | 'knee';

const ANIM_PATTERNS: Record<SemanticAnimRole, RegExp[]> = {
  idle: [/^idle$/i, /idle|stand|breath|wait/i],
  walk: [/^walk$/i, /walk|stride/i],
  jog: [/^jog$/i, /jog|trot|dribble/i],
  run: [/^run$/i, /sprint|run|fast/i],
  swimming: [/swim/i, /tread|water/i],
  sitting_talking: [/sitting.?talk/i, /sit|chair|talk|sign|press|write|desk/i],
  waving: [/wav/i, /salute|greet|hello/i],
  clapping: [/clap|applau/i, /cheer/i],
  cheering: [/cheering.?1|cheer/i, /celebrat|fist|pump|joy/i],
  victory: [/victory.?2|victory/i, /trophy|triumph|cheer/i],
  kick: [/strike|kick|shoot|penalty|pass|juggl/i],
  knee: [/knee|kneel|slide/i],
};

/**
 * Finds all matching clips for a semantic role (useful for giving squad members varied celebration clips).
 */
export function findMatchingClips(
  clips: THREE.AnimationClip[],
  roles: SemanticAnimRole[]
): THREE.AnimationClip[] {
  const matched: THREE.AnimationClip[] = [];
  const used = new Set<THREE.AnimationClip>();
  for (const role of roles) {
    const patterns = ANIM_PATTERNS[role];
    for (const pat of patterns) {
      for (const clip of clips) {
        if (!used.has(clip) && pat.test(clip.name || '')) {
          used.add(clip);
          matched.push(clip);
        }
      }
    }
  }
  return matched;
}

export function findBestClip(
  clips: THREE.AnimationClip[],
  role: SemanticAnimRole,
  fallbackIndex = 0
): THREE.AnimationClip | null {
  if (clips.length === 0) return null;
  const matches = findMatchingClips(clips, [role]);
  if (matches.length > 0) return matches[0];
  return clips[fallbackIndex % clips.length] ?? null;
}

/**
 * Retargets a sanitized clip onto a cloned skeleton's exact bone prefix (`mixamorig:` vs `mixamorig` vs plain).
 */
export function bindClipToSkeleton(
  rawClip: THREE.AnimationClip,
  targetRoot: THREE.Object3D,
  opts?: { stripAllPosition?: boolean }
): THREE.AnimationClip {
  let meta = skeletonMetaCache.get(targetRoot);
  if (!meta) {
    const boneNames = new Set<string>();
    let targetPrefix = 'mixamorig';
    targetRoot.traverse((obj) => {
      if (obj.name) {
        boneNames.add(obj.name);
        const m = obj.name.match(/^(mixamorig\d*:?)Hips$/i);
        if (m) targetPrefix = m[1];
      }
    });
    meta = { boneNames, targetPrefix };
    skeletonMetaCache.set(targetRoot, meta);
  }
  const { boneNames, targetPrefix } = meta;

  const clip = sanitizeAnimationClip(rawClip, opts);
  const remapped: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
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

    if (boneNames.has(resolvedBone)) {
      const clonedTrack = track.clone();
      clonedTrack.name = `${resolvedBone}.${prop}`;
      remapped.push(clonedTrack);
    }
  }

  return new THREE.AnimationClip(
    `${clip.name}_bound`,
    clip.duration,
    remapped.length > 0 ? remapped : clip.tracks
  );
}

/**
 * Smoothly cross-fades between AnimationActions.
 */
export function crossFadeAction(
  from: THREE.AnimationAction | null,
  to: THREE.AnimationAction | null,
  duration = 0.28
): THREE.AnimationAction | null {
  if (!to) return from;
  if (from === to) return to;
  to.reset().setEffectiveTimeScale(to.getEffectiveTimeScale() || 1).setEffectiveWeight(1).play();
  if (from) {
    from.crossFadeTo(to, duration, false);
  }
  return to;
}

export type HairToneHint = 'dark' | 'brown' | 'blonde';
type AccessoryStyle = 'none' | 'wristbands' | 'wrist_tape' | 'shooter_sleeve' | 'armband';

interface PlayerIdentityProfile {
  variantIdx: number;
  hairHex: string | null;
  hairBlend: number;
  hairLift: number;
  skinBrightness: number;
  skinWarmth: number;
  cleatHex: string;
  buildWidth: number;
  buildDepth: number;
  accessory: AccessoryStyle;
  accessorySide: 'left' | 'right' | 'both';
  accessoryColorHex: string;
}

const BAND_IDENTITY_PRESETS: Record<
  AppearanceBand,
  { hairHex: string | null; hairBlend: number; hairLift: number; skinBrightness: number; skinWarmth: number }[]
> = {
  white: [
    { hairHex: null, hairBlend: 0, hairLift: 0, skinBrightness: 1.0, skinWarmth: 0.0 },
    { hairHex: '#5C3A21', hairBlend: 0.46, hairLift: 0.08, skinBrightness: 0.96, skinWarmth: 0.02 },
    { hairHex: '#C29B61', hairBlend: 0.56, hairLift: 0.22, skinBrightness: 1.04, skinWarmth: -0.01 },
    { hairHex: '#7A4628', hairBlend: 0.48, hairLift: 0.12, skinBrightness: 0.93, skinWarmth: 0.025 },
  ],
  north_african: [
    { hairHex: null, hairBlend: 0, hairLift: 0, skinBrightness: 1.0, skinWarmth: 0.0 },
    { hairHex: '#3B2618', hairBlend: 0.36, hairLift: 0.05, skinBrightness: 0.94, skinWarmth: 0.02 },
    { hairHex: '#4E3422', hairBlend: 0.4, hairLift: 0.07, skinBrightness: 1.05, skinWarmth: 0.01 },
    { hairHex: null, hairBlend: 0, hairLift: 0, skinBrightness: 0.91, skinWarmth: 0.025 },
  ],
  asian: [
    { hairHex: null, hairBlend: 0, hairLift: 0, skinBrightness: 1.0, skinWarmth: 0.0 },
    { hairHex: '#3A271B', hairBlend: 0.34, hairLift: 0.05, skinBrightness: 1.04, skinWarmth: -0.01 },
    { hairHex: '#553B29', hairBlend: 0.4, hairLift: 0.08, skinBrightness: 0.95, skinWarmth: 0.02 },
    { hairHex: null, hairBlend: 0, hairLift: 0, skinBrightness: 0.97, skinWarmth: 0.015 },
  ],
  black: [
    { hairHex: null, hairBlend: 0, hairLift: 0, skinBrightness: 1.0, skinWarmth: 0.0 },
    { hairHex: '#4A3422', hairBlend: 0.28, hairLift: 0.05, skinBrightness: 1.06, skinWarmth: 0.015 },
    { hairHex: '#281B12', hairBlend: 0.22, hairLift: 0.02, skinBrightness: 0.92, skinWarmth: 0.01 },
    { hairHex: '#84643A', hairBlend: 0.34, hairLift: 0.1, skinBrightness: 0.98, skinWarmth: 0.02 },
  ],
};

const PRO_CLEAT_COLORS = ['#F8FAFC', '#1E293B', '#A3E635', '#EF4444', '#38BDF8', '#F97316'];
const BUILD_PROFILES: [number, number][] = [
  [0.93, 0.94], // lean agile winger / guard
  [1.0, 1.0],   // balanced pro athlete
  [1.06, 1.04], // broad-shouldered center / defender
  [0.97, 1.02], // compact strong midfielder
];

function resolvePlayerIdentityProfile(
  seed: string,
  band: AppearanceBand,
  sportId: SportId,
  primaryColor?: string,
  secondaryColor?: string,
  hairHint?: HairToneHint
): PlayerIdentityProfile {
  const h = hashString(`${seed}_${band}`);
  const presets = BAND_IDENTITY_PRESETS[band] ?? BAND_IDENTITY_PRESETS.white;

  let variantIdx = h % presets.length;
  if (hairHint) {
    if (hairHint === 'blonde' && band === 'white') variantIdx = 2;
    else if (hairHint === 'brown') variantIdx = 1;
    else if (hairHint === 'dark') variantIdx = 0;
  }
  const preset = presets[variantIdx] ?? presets[0];

  const [buildWidth, buildDepth] = BUILD_PROFILES[(h >> 3) % BUILD_PROFILES.length];
  const cleatHex = PRO_CLEAT_COLORS[(h >> 5) % PRO_CLEAT_COLORS.length];

  // Authentic pro athletic accessories (skipped for ice hockey gloves & water polo swimmers)
  let accessory: AccessoryStyle = 'none';
  let accessorySide: 'left' | 'right' | 'both' = 'both';
  let accessoryColorHex = '#F8FAFC';

  if (sportId !== 'ice_hockey' && sportId !== 'water_polo') {
    const accRoll = (h >> 7) % 10;
    const isCourtArmSport =
      sportId === 'basketball' || sportId === 'handball' || sportId === 'volleyball';
    if (accRoll < 5) {
      accessory = 'none';
    } else if (accRoll === 5 || accRoll === 6) {
      accessory = 'wrist_tape';
      accessorySide = accRoll === 5 ? 'right' : 'both';
      accessoryColorHex = '#F8FAFC';
    } else if (accRoll === 7) {
      accessory = 'wristbands';
      accessorySide = sportId === 'tennis' ? 'both' : 'left';
      accessoryColorHex = primaryColor || '#F8FAFC';
    } else if (accRoll === 8) {
      accessory = isCourtArmSport ? 'shooter_sleeve' : 'wristbands';
      accessorySide = (h >> 11) % 2 === 0 ? 'right' : 'left';
      accessoryColorHex = isCourtArmSport
        ? secondaryColor || '#0F172A'
        : primaryColor || '#F8FAFC';
    } else {
      accessory = sportId === 'tennis' ? 'wristbands' : 'armband';
      accessorySide = 'left';
      accessoryColorHex = '#FACC15';
    }
  }

  return {
    variantIdx,
    hairHex: preset.hairHex,
    hairBlend: preset.hairBlend,
    hairLift: preset.hairLift,
    skinBrightness: preset.skinBrightness,
    skinWarmth: preset.skinWarmth,
    cleatHex,
    buildWidth,
    buildDepth,
    accessory,
    accessorySide,
    accessoryColorHex,
  };
}

function getBaseSourcePBRData(
  sourceTex: THREE.Texture,
  maxDim: number
): BaseSourcePBRData | null {
  const baseKey = `${sourceTex.uuid}_${maxDim}`;
  const cached = baseSourcePbrCache.get(baseKey);
  if (cached) return cached;

  const img = sourceTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || !('width' in img) || !img.width || !img.height) return null;

  try {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(16, Math.round(img.width * scale));
    const h = Math.max(16, Math.round(img.height * scale));
    const pixelCount = w * h;

    const decodeCanvas = document.createElement('canvas');
    decodeCanvas.width = w;
    decodeCanvas.height = h;
    const dCtx = decodeCanvas.getContext('2d');
    if (!dCtx) return null;
    dCtx.drawImage(img as CanvasImageSource, 0, 0, w, h);
    const srcPixels = dCtx.getImageData(0, 0, w, h).data;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = w;
    roughCanvas.height = h;
    const rCtx = roughCanvas.getContext('2d');
    if (!rCtx) return null;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = w;
    bumpCanvas.height = h;
    const bCtx = bumpCanvas.getContext('2d');
    if (!bCtx) return null;

    const roughData = rCtx.createImageData(w, h);
    const rBuf = roughData.data;
    const bumpData = bCtx.createImageData(w, h);
    const bBuf = bumpData.data;

    const kindMask = new Uint8Array(pixelCount);
    const lumArr = new Float32Array(pixelCount);
    const inv255 = 1 / 255;

    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        const pIdx = rowOff + x;
        const i = pIdx * 4;
        if (srcPixels[i + 3] < 20) {
          kindMask[pIdx] = 0;
          rBuf[i] = rBuf[i + 1] = rBuf[i + 2] = 178;
          rBuf[i + 3] = 255;
          bBuf[i] = bBuf[i + 1] = bBuf[i + 2] = 128;
          bBuf[i + 3] = 255;
          continue;
        }

        const r = srcPixels[i] * inv255;
        const g = srcPixels[i + 1] * inv255;
        const b = srcPixels[i + 2] * inv255;

        const maxC = r >= g ? (r >= b ? r : b) : g >= b ? g : b;
        const minC = r <= g ? (r <= b ? r : b) : g <= b ? g : b;
        const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        lumArr[pIdx] = lum;

        // Classify skin (including deep warm shadows on darker skin tones), dark hair, and light kit fabric
        const isSkin = r > 0.18 && r > g * 1.07 && g > b * 1.04 && sat > 0.14 && sat < 0.72;
        let roughVal = 0.76;
        let bumpVal = 128;

        if (isSkin) {
          kindMask[pIdx] = 1;
          roughVal = 0.48 + ((x * 13 + y * 7) % 5) * 0.01;
          bumpVal = 124 + Math.round(lum * 10);
        } else if (lum < 0.22) {
          kindMask[pIdx] = 2;
          roughVal = lum < 0.12 ? 0.74 : 0.44;
          bumpVal = 120 + ((x * 5 + y * 11) % 16);
        } else {
          kindMask[pIdx] = sat < 0.24 && lum > 0.42 ? 3 : 4;
          // Matte athletic knit fabric with micro-weave checker
          const weave = (x & 1) ^ (y & 1) ? 1 : -1;
          roughVal = 0.82 + weave * 0.02;
          bumpVal = 128 + weave * 18 + Math.round((lum - 0.5) * 22);
        }

        const rByte = Math.max(60, Math.min(242, Math.round(roughVal * 255)));
        const bByte = Math.max(0, Math.min(255, bumpVal));
        rBuf[i] = rBuf[i + 1] = rBuf[i + 2] = rByte;
        rBuf[i + 3] = 255;
        bBuf[i] = bBuf[i + 1] = bBuf[i + 2] = bByte;
        bBuf[i + 3] = 255;
      }
    }

    rCtx.putImageData(roughData, 0, 0);
    bCtx.putImageData(bumpData, 0, 0);

    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.flipY = sourceTex.flipY;
    roughnessMap.colorSpace = THREE.NoColorSpace;
    roughnessMap.needsUpdate = true;
    markSharedAsset(roughnessMap);

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.flipY = sourceTex.flipY;
    bumpMap.colorSpace = THREE.NoColorSpace;
    bumpMap.needsUpdate = true;
    markSharedAsset(bumpMap);

    const base: BaseSourcePBRData = {
      w,
      h,
      srcPixels,
      kindMask,
      lumArr,
      roughnessMap,
      bumpMap,
    };
    baseSourcePbrCache.set(baseKey, base);
    return base;
  } catch {
    return null;
  }
}

/**
 * Generates a cached PBR texture trio (`map`, `roughnessMap`, `bumpMap`) from an athlete's
 * diffuse map, reusing the cached per-model `roughnessMap`, `bumpMap`, and pixel classification
 * mask so team-color & hair/skin identity variants build in a fraction of the time:
 * - Preserves warm skin tones (including darker skin shadows) with subtle per-player undertone shifts
 *   and soft athletic specular sheen (`roughness ~0.48`)
 * - Applies natural band-authentic hair color variation so teammates never look like clones
 * - Tints neutral/light kit panels to `primaryHex` with matte woven athletic fabric (`roughness ~0.84`)
 *   plus subtle micro-weave `bumpMap` detail so jerseys never look like shiny plastic
 */
function getEnhancedPlayerPBRMaps(
  sourceTex: THREE.Texture,
  cacheKey: string,
  primaryHex?: string,
  identity?: PlayerIdentityProfile,
  maxDim = 512
): PlayerPBRMaps | null {
  const existing = tintedPbrCache.get(cacheKey);
  if (existing) return existing;

  const base = getBaseSourcePBRData(sourceTex, maxDim);
  if (!base) return null;

  try {
    const { w, h, srcPixels, kindMask, lumArr, roughnessMap, bumpMap } = base;
    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = w;
    albedoCanvas.height = h;
    const ctx = albedoCanvas.getContext('2d');
    if (!ctx) return null;

    const imgData = ctx.createImageData(w, h);
    const data = imgData.data;
    data.set(srcPixels);

    const target = primaryHex ? new THREE.Color(primaryHex) : null;
    const tr = (target?.r ?? 1) * 255;
    const tg = (target?.g ?? 1) * 255;
    const tb = (target?.b ?? 1) * 255;

    const hairCol = identity?.hairHex ? new THREE.Color(identity.hairHex) : null;
    const hr = (hairCol?.r ?? 0) * 255;
    const hg = (hairCol?.g ?? 0) * 255;
    const hb = (hairCol?.b ?? 0) * 255;
    const hairBlend = identity?.hairBlend ?? 0;
    const invHairBlend = 1 - hairBlend;
    const hairLift = identity?.hairLift ?? 0;
    const skinBright = identity?.skinBrightness ?? 1.0;
    const skinWarmth = identity?.skinWarmth ?? 0.0;
    const doSkin = skinBright !== 1.0 || skinWarmth !== 0.0;
    const doHair = Boolean(hairCol && hairBlend > 0);
    const doKit = Boolean(target);

    if (doSkin || doHair || doKit) {
      const pixelCount = w * h;
      const warmR = skinWarmth * 255;
      const warmG = skinWarmth * 0.45 * 255;
      const warmB = -skinWarmth * 0.35 * 255;

      for (let pIdx = 0; pIdx < pixelCount; pIdx++) {
        const kind = kindMask[pIdx];
        if (kind === 0 || kind === 4) continue;
        const i = pIdx * 4;

        if (kind === 1) {
          if (doSkin) {
            const sr = data[i] * skinBright + warmR;
            const sg = data[i + 1] * skinBright + warmG;
            const sb = data[i + 2] * skinBright + warmB;
            data[i] = sr < 0 ? 0 : sr > 255 ? 255 : (sr + 0.5) | 0;
            data[i + 1] = sg < 0 ? 0 : sg > 255 ? 255 : (sg + 0.5) | 0;
            data[i + 2] = sb < 0 ? 0 : sb > 255 ? 255 : (sb + 0.5) | 0;
          }
        } else if (kind === 2) {
          if (doHair) {
            const lum = lumArr[pIdx];
            if (lum > 0.025) {
              const strandShade = lum * 2.4 + hairLift;
              const sClamped = strandShade > 1.15 ? 1.15 : strandShade;
              const nr = data[i] * invHairBlend + hr * sClamped * hairBlend;
              const ng = data[i + 1] * invHairBlend + hg * sClamped * hairBlend;
              const nb = data[i + 2] * invHairBlend + hb * sClamped * hairBlend;
              data[i] = nr > 255 ? 255 : (nr + 0.5) | 0;
              data[i + 1] = ng > 255 ? 255 : (ng + 0.5) | 0;
              data[i + 2] = nb > 255 ? 255 : (nb + 0.5) | 0;
            }
          }
        } else if (kind === 3 && doKit) {
          const lum = lumArr[pIdx];
          const shadeRaw = lum * 1.05;
          const shade = shadeRaw > 1.08 ? 1.08 : shadeRaw;
          const nr = data[i] * 0.22 + tr * shade * 0.78;
          const ng = data[i + 1] * 0.22 + tg * shade * 0.78;
          const nb = data[i + 2] * 0.22 + tb * shade * 0.78;
          data[i] = nr > 255 ? 255 : (nr + 0.5) | 0;
          data[i + 1] = ng > 255 ? 255 : (ng + 0.5) | 0;
          data[i + 2] = nb > 255 ? 255 : (nb + 0.5) | 0;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    const map = new THREE.CanvasTexture(albedoCanvas);
    map.flipY = sourceTex.flipY;
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    markSharedAsset(map);

    const result: PlayerPBRMaps = { map, roughnessMap, bumpMap };
    tintedPbrCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Wraps a lightweight athletic band/sleeve coaxially around `parentBone -> childBone` using the
 * child bone's exact local vector and inverse world scale — works identically on cm-scaled (0.01)
 * and m-scaled (1.0) Mixamo rigs without ever floating, clipping, or distorting animations.
 */
function attachLimbBand(
  parentBone: THREE.Object3D | null,
  childBone: THREE.Object3D | null,
  cfg: {
    tStart: number;
    tEnd: number;
    radiusBottomM: number;
    radiusTopM: number;
    colorHex: string;
  }
): void {
  if (!parentBone || !childBone || childBone.parent !== parentBone) return;
  const childLocal = childBone.position.clone();
  const localLen = childLocal.length();
  if (localLen < 1e-4) return;

  const worldScale = new THREE.Vector3();
  parentBone.getWorldScale(worldScale);
  const avgWorldScale = (worldScale.x + worldScale.y + worldScale.z) / 3;
  if (avgWorldScale < 1e-5) return;
  const invScale = 1 / avgWorldScale;

  const segLenLocal = Math.max(localLen * Math.abs(cfg.tEnd - cfg.tStart), 0.025 * invScale);
  const rTop = cfg.radiusTopM * invScale;
  const rBot = cfg.radiusBottomM * invScale;
  const geo = new THREE.CylinderGeometry(rTop, rBot, segLenLocal, 12, 1, false);
  const mat = new THREE.MeshStandardMaterial({
    color: cfg.colorHex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(childLocal).multiplyScalar((cfg.tStart + cfg.tEnd) * 0.5);
  mesh.quaternion.setFromUnitVectors(UP_AXIS, childLocal.clone().normalize());
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parentBone.add(mesh);
}

export interface NormalizedPlayerRig {
  container: THREE.Group;
  modelRoot: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  modelKey: string;
  height: number;
  rightHandBone: THREE.Object3D | null;
  leftHandBone: THREE.Object3D | null;
  headBone: THREE.Object3D | null;
  neckBone: THREE.Object3D | null;
  spineBone: THREE.Object3D | null;
}

/**
 * Adds a lightweight organic secondary-motion layer AFTER `mixer.update(dt)` on hero cinematics:
 * subtle chest breathing (`Spine1`) and gentle camera engagement (`Neck`/`Head`) so athletes
 * look alive and responsive instead of stiffly looping raw clips.
 */
export function applyOrganicHeroMotion(
  rig: NormalizedPlayerRig | null,
  sec: number,
  opts?: { phaseOffset?: number; headLookYaw?: number; breatheAmp?: number }
): void {
  if (!rig) return;
  const phase = opts?.phaseOffset ?? 0;
  const breathe = Math.sin(sec * 1.9 + phase);
  const breatheAmp = opts?.breatheAmp ?? 1.0;

  if (rig.spineBone) {
    rig.spineBone.rotation.x += breathe * 0.018 * breatheAmp;
    rig.spineBone.rotation.z += Math.sin(sec * 0.85 + phase) * 0.01 * breatheAmp;
  }
  if (rig.neckBone) {
    rig.neckBone.rotation.y +=
      Math.sin(sec * 0.72 + phase * 1.3) * 0.045 + (opts?.headLookYaw ?? 0) * 0.45;
    rig.neckBone.rotation.x += Math.sin(sec * 1.15 + phase) * 0.02;
  }
  if (rig.headBone) {
    rig.headBone.rotation.y +=
      Math.sin(sec * 0.65 + phase * 0.7) * 0.04 + (opts?.headLookYaw ?? 0) * 0.55;
  }
}

/**
 * Instantiates a cleanly normalized, grounded, proportion-tuned rigged athlete:
 * - Strictly uses `SkeletonUtils.clone` after `updateMatrixWorld(true)`
 * - Runs `skeleton.update()` and `frustumCulled = false` on every `SkinnedMesh`
 * - Measures rig height strictly from Bone world positions (`(maxY - minY) * 1.08`) to prevent 100x scaling glitches
 * - Normalizes to `1.80m` (with optional height variance & athletic build diversity)
 * - Grounds boot soles flush on `y = 0`
 * - Applies skin-safe PBR albedo + per-player hair/skin/cleat identity variations + bone-locked pro accessories
 */
export async function instantiateNormalizedPlayer(opts: {
  sportId: SportId | 'pvp';
  seed: string;
  nationality?: string;
  appearanceBand?: AppearanceBand;
  hairHint?: HairToneHint;
  gender?: 'male' | 'female';
  modelEntry?: PlayerModelEntry;
  qualityTier?: 'hero' | 'match';
  primaryColor?: string;
  secondaryColor?: string;
  heightVariance?: number;
  targetHeight?: number;
  castShadow?: boolean;
  customGlbUrl?: string | null;
}): Promise<NormalizedPlayerRig | null> {
  const effectiveSport: SportId = opts.sportId === 'pvp' ? 'football' : opts.sportId;
  const entry =
    opts.modelEntry ??
    pickPlayerModelEntry(effectiveSport, opts.seed, opts.nationality, {
      appearanceBand: opts.appearanceBand,
      gender: opts.gender,
    });

  const identity = resolvePlayerIdentityProfile(
    opts.seed,
    opts.appearanceBand ?? entry.band,
    effectiveSport,
    opts.primaryColor,
    opts.secondaryColor,
    opts.hairHint
  );

  let gltf: GLTF | null = null;
  let usedKey = entry.key;

  if (opts.customGlbUrl) {
    gltf = await loadDirectGLBUrl(opts.customGlbUrl);
    if (gltf) usedKey = 'custom_glb';
  }
  if (!gltf && opts.qualityTier === 'match' && entry.lodPath) {
    gltf = await loadCachedGLB(entry.lodPath);
    if (gltf) usedKey = `${entry.key}_lod`;
  }
  if (!gltf) {
    gltf = await loadCachedGLB(entry.path);
  }
  if (!gltf) {
    const fallbacks = LEGACY_ATHLETE_FALLBACKS[entry.gender];
    for (const fb of fallbacks) {
      gltf = await loadCachedGLB(fb);
      if (gltf) {
        usedKey = fb;
        break;
      }
    }
  }
  if (!gltf) return null;

  // CRITICAL: updateMatrixWorld BEFORE cloning to guarantee clean bind poses
  gltf.scene.updateMatrixWorld(true);
  const cloned = cloneSkinned(gltf.scene);
  cloned.updateMatrixWorld(true);

  const bones: THREE.Bone[] = [];
  let headBone: THREE.Object3D | null = null;
  let neckBone: THREE.Object3D | null = null;
  let spineBone: THREE.Object3D | null = null;
  let leftArmBone: THREE.Object3D | null = null;
  let leftForeArmBone: THREE.Object3D | null = null;
  let rightForeArmBone: THREE.Object3D | null = null;
  let rightHandBone: THREE.Object3D | null = null;
  let leftHandBone: THREE.Object3D | null = null;

  cloned.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      bones.push(obj as THREE.Bone);
      const cleanBone = obj.name
        .toLowerCase()
        .replace(/^(mixamorig|bip01|armature|rig)[:_\s]?/i, '')
        .replace(/[^a-z0-9]/g, '');
      if (cleanBone === 'head') {
        headBone = obj;
      } else if (cleanBone === 'neck') {
        neckBone = obj;
      } else if (cleanBone === 'spine1' || (!spineBone && cleanBone === 'spine')) {
        spineBone = obj;
      } else if (cleanBone === 'leftarm' || cleanBone === 'upperarml') {
        leftArmBone = obj;
      } else if (cleanBone === 'leftforearm' || cleanBone === 'lowerarml') {
        leftForeArmBone = obj;
      } else if (cleanBone === 'rightforearm' || cleanBone === 'lowerarmr') {
        rightForeArmBone = obj;
      } else if (cleanBone === 'righthand' || cleanBone === 'handr' || cleanBone === 'rhand') {
        rightHandBone = obj;
      } else if (cleanBone === 'lefthand' || cleanBone === 'handl' || cleanBone === 'lhand') {
        leftHandBone = obj;
      }
    }
    const skinned = obj as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) {
      skinned.frustumCulled = false;
      skinned.castShadow = Boolean(opts.castShadow);
      skinned.receiveShadow = false;
      if (skinned.skeleton) {
        skinned.skeleton.update();
      }
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.material) {
      if (opts.castShadow) mesh.castShadow = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const nextMats = mats.map((m, idx) => {
        const mat = m.clone() as THREE.MeshStandardMaterial;
        mat.roughness = Math.max(0.45, mat.roughness ?? 0.65);
        mat.metalness = Math.min(0.12, mat.metalness ?? 0.04);
        const nameLower = `${mesh.name} ${mat.name}`.toLowerCase();

        // Preserve skin/hair/eyes, apply per-player hair/skin variety, tint kit panels, and add PBR roughness/bump
        if (mat.map && !/eye|teeth|tongue|lash/i.test(nameLower)) {
          const isShoeMesh = /shoe|boot|cleat|sneaker|footwear/i.test(nameLower);
          const tintHex = isShoeMesh ? identity.cleatHex : opts.primaryColor;
          const pbrDim = opts.qualityTier === 'match' ? 256 : 512;
          const cacheKey = `${usedKey}_${mesh.name}_${idx}_${tintHex ?? 'raw'}_v${identity.variantIdx}_${pbrDim}`;
          const pbr = getEnhancedPlayerPBRMaps(
            mat.map,
            cacheKey,
            tintHex,
            isShoeMesh ? undefined : identity,
            pbrDim
          );
          if (pbr) {
            mat.map = pbr.map;
            mat.roughness = 1.0;
            mat.roughnessMap = pbr.roughnessMap;
            mat.bumpMap = pbr.bumpMap;
            mat.bumpScale = 0.008;
            mat.envMapIntensity = 0.82;
            mat.needsUpdate = true;
          }
        } else if (
          opts.primaryColor &&
          !mat.map &&
          /jersey|shirt|top|kit|torso|uniform/i.test(nameLower)
        ) {
          mat.color.set(opts.primaryColor);
          mat.roughness = 0.84;
        } else if (
          opts.secondaryColor &&
          !mat.map &&
          /short|trim|collar|sock/i.test(nameLower)
        ) {
          mat.color.set(opts.secondaryColor);
          mat.roughness = 0.82;
        } else if (!mat.map && /shoe|boot|cleat|sneaker/i.test(nameLower)) {
          mat.color.set(identity.cleatHex);
          mat.roughness = 0.42;
        } else if (!mat.map && identity.hairHex && /hair|beard|brow/i.test(nameLower)) {
          mat.color.set(identity.hairHex);
          mat.roughness = 0.72;
        }
        return mat;
      });
      mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
    }
  });

  // Measure height strictly from Bone world positions to prevent 100x SkinnedMesh bounding-box explosions
  const tmpPos = new THREE.Vector3();
  let minY = Infinity;
  let maxY = -Infinity;
  if (bones.length >= 4) {
    for (const b of bones) {
      b.getWorldPosition(tmpPos);
      if (tmpPos.y < minY) minY = tmpPos.y;
      if (tmpPos.y > maxY) maxY = tmpPos.y;
    }
  } else {
    const box = new THREE.Box3().setFromObject(cloned);
    minY = box.min.y;
    maxY = box.max.y;
  }

  const rawHeight = Math.max(0.01, (maxY - minY) * 1.08);
  const desiredHeight = opts.targetHeight ?? 1.8;
  const normScale = desiredHeight / rawHeight;
  cloned.scale.multiplyScalar(normScale);
  cloned.updateMatrixWorld(true);

  // Re-measure bone minY and ground boot soles flush on y = 0 (~5.2cm below lowest toe/foot bone)
  let groundedMinY = Infinity;
  if (bones.length >= 4) {
    for (const b of bones) {
      b.getWorldPosition(tmpPos);
      if (tmpPos.y < groundedMinY) groundedMinY = tmpPos.y;
    }
    if (Number.isFinite(groundedMinY)) {
      cloned.position.y -= groundedMinY - 0.052;
    }
  } else {
    groundedMinY = new THREE.Box3().setFromObject(cloned).min.y;
    if (Number.isFinite(groundedMinY)) {
      cloned.position.y -= groundedMinY;
    }
  }

  // Mount bone-locked pro athletic accessories (wrist tape, wristbands, shooter sleeves, captain armband)
  cloned.updateMatrixWorld(true);
  if (identity.accessory === 'wrist_tape') {
    if (identity.accessorySide === 'left' || identity.accessorySide === 'both') {
      attachLimbBand(leftForeArmBone, leftHandBone, {
        tStart: 0.84,
        tEnd: 0.96,
        radiusBottomM: 0.038,
        radiusTopM: 0.036,
        colorHex: identity.accessoryColorHex,
      });
    }
    if (identity.accessorySide === 'right' || identity.accessorySide === 'both') {
      attachLimbBand(rightForeArmBone, rightHandBone, {
        tStart: 0.84,
        tEnd: 0.96,
        radiusBottomM: 0.038,
        radiusTopM: 0.036,
        colorHex: identity.accessoryColorHex,
      });
    }
  } else if (identity.accessory === 'wristbands') {
    if (identity.accessorySide === 'left' || identity.accessorySide === 'both') {
      attachLimbBand(leftForeArmBone, leftHandBone, {
        tStart: 0.78,
        tEnd: 0.94,
        radiusBottomM: 0.041,
        radiusTopM: 0.039,
        colorHex: identity.accessoryColorHex,
      });
    }
    if (identity.accessorySide === 'right' || identity.accessorySide === 'both') {
      attachLimbBand(rightForeArmBone, rightHandBone, {
        tStart: 0.78,
        tEnd: 0.94,
        radiusBottomM: 0.041,
        radiusTopM: 0.039,
        colorHex: identity.accessoryColorHex,
      });
    }
  } else if (identity.accessory === 'shooter_sleeve') {
    const sleeveForearm = identity.accessorySide === 'left' ? leftForeArmBone : rightForeArmBone;
    const sleeveHand = identity.accessorySide === 'left' ? leftHandBone : rightHandBone;
    attachLimbBand(sleeveForearm, sleeveHand, {
      tStart: 0.14,
      tEnd: 0.88,
      radiusBottomM: 0.048,
      radiusTopM: 0.037,
      colorHex: identity.accessoryColorHex,
    });
  } else if (identity.accessory === 'armband') {
    attachLimbBand(leftArmBone, leftForeArmBone, {
      tStart: 0.48,
      tEnd: 0.64,
      radiusBottomM: 0.059,
      radiusTopM: 0.056,
      colorHex: identity.accessoryColorHex,
    });
  }

  // Athletic proportion polish (subtly trims oversized default heads/hands on generated rigs)
  if (headBone) {
    (headBone as THREE.Object3D).scale.multiplyScalar(0.88);
  }
  if (rightHandBone) {
    (rightHandBone as THREE.Object3D).scale.multiplyScalar(0.86);
  }
  if (leftHandBone) {
    (leftHandBone as THREE.Object3D).scale.multiplyScalar(0.86);
  }

  const container = new THREE.Group();
  container.add(cloned);

  // Sport-tuned athletic build + per-player shoulder/chest silhouette + height variance
  const variance = opts.heightVariance ?? 1.0;
  if (effectiveSport === 'basketball') {
    container.scale.set(
      0.94 * variance * identity.buildWidth,
      1.09 * variance,
      0.94 * variance * identity.buildDepth
    );
  } else {
    container.scale.set(
      0.95 * variance * identity.buildWidth,
      1.05 * variance,
      0.95 * variance * identity.buildDepth
    );
  }

  const mixer = new THREE.AnimationMixer(cloned);

  return {
    container,
    modelRoot: cloned,
    mixer,
    modelKey: usedKey,
    height: desiredHeight * (effectiveSport === 'basketball' ? 1.09 : 1.05) * variance,
    rightHandBone,
    leftHandBone,
    headBone,
    neckBone,
    spineBone,
  };
}

/**
 * Loads `public/models/stadiums/trophy.glb` (falling back to `public/models/cinematics/trophy.glb`),
 * normalizes it to `targetHeight` meters tall, grounds its base to `y = 0`, and boosts metallic sheen.
 */
export async function loadNormalizedTrophyGLB(targetHeight = 0.95): Promise<THREE.Group | null> {
  let gltf = await loadCachedGLB(BAKED_SET_PATHS.trophyPrimary);
  if (!gltf) {
    gltf = await loadCachedGLB(BAKED_SET_PATHS.trophyFallback);
  }
  if (!gltf) return null;

  const clone = gltf.scene.clone(true);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = targetHeight / Math.max(0.05, size.y);
  clone.scale.setScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

  clone.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      const std = m as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        std.metalness = Math.max(std.metalness ?? 0.75, 0.85);
        std.roughness = Math.min(std.roughness ?? 0.35, 0.24);
        std.envMapIntensity = 1.45;
      }
    });
  });

  const group = new THREE.Group();
  group.add(clone);
  return group;
}

/**
 * Fires parallel GLB downloads/parses for the unique player models in a squad list so
 * subsequent time-sliced `instantiateNormalizedPlayer` calls resolve from warm cache.
 */
export function preloadPlayerModels(
  entries: PlayerModelEntry[],
  qualityTier: 'hero' | 'match' = 'match'
): Promise<void> {
  const uniquePaths = new Set<string>();
  for (const entry of entries) {
    if (qualityTier === 'match' && entry.lodPath) {
      uniquePaths.add(entry.lodPath);
    }
    uniquePaths.add(entry.path);
  }
  return Promise.all(Array.from(uniquePaths).map((p) => loadCachedGLB(p))).then(() => undefined);
}

let prewarmStarted = false;

/**
 * Gently pre-fetches & parses core shared 3D GLBs one-by-one during browser idle time after
 * initial app boot so opening 3D Match, Trophy Lift, or Star Signing hits warm parse caches
 * instead of stalling on cold binary glTF parsing + image decoding.
 */
export function prewarmShared3DAssets(): void {
  if (prewarmStarted || typeof window === 'undefined') return;
  prewarmStarted = true;

  const queue: (() => Promise<unknown>)[] = [
    () => loadSharedAnimationClips(),
    () => loadCachedGLB(BAKED_SET_PATHS.crowdFan1),
    () => loadCachedGLB(BAKED_SET_PATHS.crowdFan2),
    () => loadCachedGLB(BAKED_SET_PATHS.crowdFan3),
    () => loadCachedGLB(BAKED_SET_PATHS.stadiumGrandstand),
    () => loadCachedGLB(BAKED_SET_PATHS.indoorGrandstand),
    () => loadCachedGLB(BAKED_SET_PATHS.trophyPrimary),
    () => loadCachedGLB(BAKED_SET_PATHS.trophyPodium),
    () => loadCachedGLB(BAKED_SET_PATHS.pressStudio),
  ];

  const scheduleIdle = (cb: () => void) => {
    const win = window as Window & {
      requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(cb, { timeout: 2500 });
    } else {
      window.setTimeout(cb, 180);
    }
  };

  let idx = 0;
  const runNext = () => {
    if (idx >= queue.length) return;
    const task = queue[idx++];
    void task()
      .catch(() => {})
      .finally(() => {
        if (idx < queue.length) {
          window.setTimeout(() => scheduleIdle(runNext), 260);
        }
      });
  };

  window.setTimeout(() => scheduleIdle(runNext), 1800);
}

