import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SportId, StadiumThemeId } from '../types/game';
import type { GrandstandLayoutData, WorldSeatSlot } from './crowd3D';
import { resolveAssetUrl } from './renderCore';

export type OutdoorTimeOfDay = 'day' | 'dusk' | 'night';
export type TennisSurfacePreset = 'hard' | 'clay' | 'grass';

export interface ArenaCameraPreset {
  broadcastY: number;
  broadcastZ: number;
  broadcastFollowX: number;
  broadcastFollowZ: number;
  tacticalY: number;
  tacticalZ: number;
  endzoneOffsetX: number;
  endzoneY: number;
}

export interface CustomArenaSpec {
  fileName: string;
  /** Real-world playing field length along X (meters) */
  length: number;
  /** Real-world playing field width along Z (meters) */
  width: number;
  /** Uniform scale applied to the loaded arena root (1.0 = true 1:1 meters) */
  uniformScale: number;
  /** Vertical offset applied to the loaded arena root (e.g. +0.18m for Water Polo so water sits at Y=0) */
  yOffset: number;
  /** Rotation around Y in radians (0 = playing length along X, matching our match engine) */
  rotationY: number;
  /** Ceremony root translation so (0,0,0) podium/hero clears nets/water and frames the main grandstand closely */
  ceremonyOffset: [number, number, number];
  isIndoor: boolean;
  isOutdoor: boolean;
  /** Tuned RoomEnvironment IBL intensity so ice/hardwood/water/glass reflect cleanly without washing out turf */
  envIntensity: number;
  /** Goal line inset from halfLen along X */
  goalLineInset: number;
  camera: ArenaCameraPreset;
}

export const CUSTOM_ARENA_SPECS: Record<SportId, CustomArenaSpec> = {
  football: {
    fileName: 'soccer_stadium.glb',
    length: 105,
    width: 68,
    uniformScale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ceremonyOffset: [0, 0, 12],
    isIndoor: false,
    isOutdoor: true,
    envIntensity: 0.58,
    goalLineInset: 0.45,
    camera: {
      broadcastY: 22,
      broadcastZ: 34,
      broadcastFollowX: 0.72,
      broadcastFollowZ: 0.42,
      tacticalY: 54,
      tacticalZ: 38,
      endzoneOffsetX: 11.5,
      endzoneY: 14.5,
    },
  },
  womens_football: {
    fileName: 'soccer_stadium.glb',
    length: 105,
    width: 68,
    uniformScale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ceremonyOffset: [0, 0, 12],
    isIndoor: false,
    isOutdoor: true,
    envIntensity: 0.58,
    goalLineInset: 0.45,
    camera: {
      broadcastY: 22,
      broadcastZ: 34,
      broadcastFollowX: 0.72,
      broadcastFollowZ: 0.42,
      tacticalY: 54,
      tacticalZ: 38,
      endzoneOffsetX: 11.5,
      endzoneY: 14.5,
    },
  },
  ice_hockey: {
    fileName: 'hockey_arena.glb',
    length: 60,
    width: 30,
    uniformScale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ceremonyOffset: [0, 0, 3.5],
    isIndoor: true,
    isOutdoor: false,
    envIntensity: 0.72,
    goalLineInset: 4.0,
    camera: {
      broadcastY: 15.5,
      broadcastZ: 22.5,
      broadcastFollowX: 0.66,
      broadcastFollowZ: 0.36,
      tacticalY: 34,
      tacticalZ: 21,
      endzoneOffsetX: 9.0,
      endzoneY: 11.5,
    },
  },
  basketball: {
    fileName: 'basketball_arena.glb',
    length: 28,
    width: 15,
    uniformScale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ceremonyOffset: [0, 0, 0],
    isIndoor: true,
    isOutdoor: false,
    envIntensity: 0.72,
    goalLineInset: 1.575,
    camera: {
      broadcastY: 10.2,
      broadcastZ: 14.2,
      broadcastFollowX: 0.52,
      broadcastFollowZ: 0.32,
      tacticalY: 20.5,
      tacticalZ: 12.0,
      endzoneOffsetX: 7.5,
      endzoneY: 7.8,
    },
  },
  handball: {
    fileName: 'handball_arena.glb',
    length: 40,
    width: 20,
    uniformScale: 1.0,
    yOffset: 0,
    rotationY: 0,
    ceremonyOffset: [0, 0, 0],
    isIndoor: true,
    isOutdoor: false,
    envIntensity: 0.7,
    goalLineInset: 0.35,
    camera: {
      broadcastY: 13.0,
      broadcastZ: 17.5,
      broadcastFollowX: 0.6,
      broadcastFollowZ: 0.34,
      tacticalY: 27,
      tacticalZ: 16,
      endzoneOffsetX: 8.5,
      endzoneY: 9.2,
    },
  },
  volleyball: {
    fileName: 'volleyball_arena.glb',
    length: 18,
    width: 9,
    uniformScale: 1.0,
    yOffset: 0,
    rotationY: 0,
    // Offset X so (0,0,0) podium/hero stands cleanly on the open half-court clear of the X=0 net
    ceremonyOffset: [4.6, 0, 0],
    isIndoor: true,
    isOutdoor: false,
    envIntensity: 0.7,
    goalLineInset: 0,
    camera: {
      broadcastY: 7.8,
      broadcastZ: 10.8,
      broadcastFollowX: 0.42,
      broadcastFollowZ: 0.25,
      tacticalY: 15.0,
      tacticalZ: 8.8,
      endzoneOffsetX: 6.5,
      endzoneY: 6.2,
    },
  },
  water_polo: {
    fileName: 'waterpolo_arena.glb',
    length: 25,
    width: 20,
    uniformScale: 1.0,
    // GLB water surface is at Y = -0.18; lifting root by +0.18 aligns water cleanly to Y = 0
    yOffset: 0.18,
    rotationY: 0,
    // Shift behind the dry poolside ceremony deck so the pool & stands frame behind (0,0,0)
    ceremonyOffset: [0, 0, -14.8],
    isIndoor: true,
    isOutdoor: false,
    envIntensity: 0.74,
    goalLineInset: 0.35,
    camera: {
      broadcastY: 11.4,
      broadcastZ: 16.5,
      broadcastFollowX: 0.5,
      broadcastFollowZ: 0.34,
      tacticalY: 22.5,
      tacticalZ: 15.0,
      endzoneOffsetX: 8.2,
      endzoneY: 8.5,
    },
  },
  tennis: {
    fileName: 'tennis_arena.glb',
    length: 23.77,
    width: 10.97,
    uniformScale: 1.0,
    yOffset: 0,
    rotationY: 0,
    // Offset X so (0,0,0) podium/hero stands cleanly on open half-court clear of the X=0 net
    ceremonyOffset: [5.4, 0, 0],
    isIndoor: false,
    isOutdoor: true,
    envIntensity: 0.65,
    goalLineInset: 0,
    camera: {
      broadcastY: 9.2,
      broadcastZ: 13.4,
      broadcastFollowX: 0.46,
      broadcastFollowZ: 0.28,
      tacticalY: 18.2,
      tacticalZ: 11.0,
      endzoneOffsetX: 7.8,
      endzoneY: 7.2,
    },
  },
};

const FLOOR_RECEIVE_SHADOW_NAMES = new Set([
  'Pitch_Turf',
  'Hockey_Ice_Surface',
  'Basketball_Court_Floor',
  'Volleyball_Court_Floor',
  'Handball_Court_Floor',
  'Tennis_Court_Floor',
  'WaterPolo_Water_Surface',
]);

const TENNIS_SURFACE_PALETTES: Record<TennisSurfacePreset, { main: string; apron: string }> = {
  hard: { main: '#2b6cb0', apron: '#2f855a' },
  clay: { main: '#c05621', apron: '#9c4221' },
  grass: { main: '#2f7d32', apron: '#1b5e20' },
};

// Bounded 2-entry LRU binary cache (JS heap only — ZERO GPU VRAM retained across sports!)
// Makes switching from 2D Broadcast -> 3D Engine or Act 1 -> Act 3 instant (0ms network wait).
const MAX_CACHED_ARENA_BUFFERS = 2;
const arenaBinaryCache = new Map<string, Promise<ArrayBuffer | null>>();

function getArenaUrl(sportId: SportId): string {
  const spec = CUSTOM_ARENA_SPECS[sportId];
  return resolveAssetUrl(`models/all_stadiums_and_arenas/${spec.fileName}`);
}

function fetchArenaBinary(sportId: SportId): Promise<ArrayBuffer | null> {
  const url = getArenaUrl(sportId);
  const existing = arenaBinaryCache.get(url);
  if (existing) {
    // Refresh LRU recency
    arenaBinaryCache.delete(url);
    arenaBinaryCache.set(url, existing);
    return existing;
  }

  const promise = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      // Validate glTF binary magic header ('glTF' = 0x46546C67) so Vite SPA HTML fallbacks never parse as GLB
      if (buf.byteLength < 12) return null;
      const view = new DataView(buf);
      if (view.getUint32(0, true) !== 0x46546c67) return null;
      return buf;
    } catch {
      return null;
    }
  })().then((buf) => {
    if (!buf) {
      arenaBinaryCache.delete(url);
    }
    return buf;
  });

  arenaBinaryCache.set(url, promise);
  while (arenaBinaryCache.size > MAX_CACHED_ARENA_BUFFERS) {
    const oldestKey = arenaBinaryCache.keys().next().value;
    if (oldestKey) arenaBinaryCache.delete(oldestKey);
    else break;
  }
  return promise;
}

/**
 * Warms the browser fetch + JS binary buffer for a sport's custom 3D arena GLB ahead of time
 * (e.g. when opening MatchCenterModal or starting Star Signing Act 1) with zero GPU VRAM cost.
 */
export function preloadCustomArena(sportId: SportId | 'pvp'): void {
  const resolved: SportId = sportId === 'pvp' ? 'football' : sportId;
  void fetchArenaBinary(resolved);
}

export interface ScoreboardData {
  homeName: string;
  awayName: string;
  homeColor: string;
  awayColor: string;
  homeScore: number;
  awayScore: number;
  clock: string;
}

export interface CustomArenaHandle {
  root: THREE.Group;
  spec: CustomArenaSpec;
  seatLayout: GrandstandLayoutData | null;
  updateScoreboard: (data: ScoreboardData) => void;
  updateFrame: (
    dt: number,
    camera?: THREE.PerspectiveCamera,
    cameraMode?: 'broadcast' | 'tactical' | 'endzone'
  ) => void;
  triggerGoalLamp: (side: -1 | 1) => void;
  triggerBuzzerFlash: () => void;
  setOutdoorTimeOfDay: (preset: OutdoorTimeOfDay) => void;
  dispose: () => void;
}

export interface LoadCustomArenaParams {
  sportId: SportId;
  primaryColor: string;
  secondaryColor?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  awayColor?: string;
  theme?: StadiumThemeId;
  timeOfDay?: OutdoorTimeOfDay;
  tennisSurface?: TennisSurfacePreset;
  enableFloorShadows?: boolean;
  /** Optimizes placement, scoreboard banner, and packed north/side crowd sampling for 3D cinematics */
  ceremonyMode?: boolean;
  ceremonyHeadline?: string;
  isDisposed?: () => boolean;
}

export function resolveOutdoorTimeOfDay(theme?: StadiumThemeId, explicit?: OutdoorTimeOfDay): OutdoorTimeOfDay {
  if (explicit) return explicit;
  if (theme === 'champions_gold') return 'dusk';
  if (theme === 'classic_night' || theme === 'cyber_arena') return 'night';
  return 'day';
}

export function resolveTennisSurface(theme?: StadiumThemeId, explicit?: TennisSurfacePreset): TennisSurfacePreset {
  if (explicit) return explicit;
  if (theme === 'champions_gold') return 'clay';
  if (theme === 'cyber_arena') return 'hard';
  return 'hard';
}

function deriveSecondaryColor(primaryHex: string, secondaryHex?: string, darkenForIndoor = false): THREE.Color {
  if (secondaryHex) {
    const col = new THREE.Color(secondaryHex);
    if (darkenForIndoor) col.multiplyScalar(0.84);
    return col;
  }
  return new THREE.Color(primaryHex).multiplyScalar(darkenForIndoor ? 0.74 : 0.8);
}

function extractClubInitials(name?: string): string {
  if (!name) return 'FC';
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (parts.length === 0) return 'FC';
  if (parts.length === 1) return parts[0].slice(0, 3).toUpperCase();
  return parts
    .slice(0, 3)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

/**
 * Generates a lightweight gradient sky dome (Day, Dusk, or Night) for outdoor venues
 * so low-angle replays never expose a black void above the stadium roof.
 */
function createOutdoorSkyDome(preset: OutdoorTimeOfDay): {
  mesh: THREE.Mesh;
  updatePreset: (next: OutdoorTimeOfDay) => void;
} {
  const geo = new THREE.SphereGeometry(210, 24, 16);
  const posAttr = geo.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const paintDome = (mode: OutdoorTimeOfDay) => {
    const zenith = new THREE.Color(
      mode === 'day' ? '#1d4ed8' : mode === 'dusk' ? '#0f172a' : '#020617'
    );
    const mid = new THREE.Color(
      mode === 'day' ? '#60a5fa' : mode === 'dusk' ? '#4338ca' : '#0b1934'
    );
    const horizon = new THREE.Color(
      mode === 'day' ? '#dbeafe' : mode === 'dusk' ? '#f59e0b' : '#172554'
    );
    const tmp = new THREE.Color();
    const colAttr = geo.getAttribute('color') as THREE.BufferAttribute;

    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i);
      const h = THREE.MathUtils.clamp((y + 20) / 210, 0, 1);
      if (h < 0.35) {
        tmp.copy(horizon).lerp(mid, h / 0.35);
      } else {
        tmp.copy(mid).lerp(zenith, (h - 0.35) / 0.65);
      }
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;
  };

  paintDome(preset);

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'FM_Outdoor_Sky_Dome';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  return { mesh, updatePreset: paintDome };
}

/**
 * Generates a single 2-triangle transparent center-court / center-ice club crest decal
 * hovering 0.015m above (0, 0). On Hockey ice, opacity = 0.72 makes it appear glazed beneath the ice.
 */
function createCenterCourtCrestDecal(
  sportId: SportId,
  primaryHex: string,
  secondaryHex: string,
  homeTeamName?: string
): THREE.Mesh | null {
  if (sportId === 'water_polo') return null;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.fillStyle = primaryHex;
  ctx.globalAlpha = 0.22;
  ctx.fill();
  ctx.globalAlpha = 0.88;
  ctx.lineWidth = 14;
  ctx.strokeStyle = primaryHex;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy - 156);
  ctx.lineTo(cx + 128, cy - 102);
  ctx.lineTo(cx + 112, cy + 44);
  ctx.quadraticCurveTo(cx + 88, cy + 126, cx, cy + 168);
  ctx.quadraticCurveTo(cx - 88, cy + 126, cx - 112, cy + 44);
  ctx.lineTo(cx - 128, cy - 102);
  ctx.closePath();

  const grad = ctx.createLinearGradient(cx - 120, cy - 150, cx + 120, cy + 150);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(1, secondaryHex);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#F8FAFC';
  ctx.stroke();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(cx - 160, cy + 40);
  ctx.lineTo(cx + 160, cy - 110);
  ctx.lineTo(cx + 160, cy - 45);
  ctx.lineTo(cx - 160, cy + 105);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const initials = extractClubInitials(homeTeamName);
  ctx.globalAlpha = 0.96;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 116px "DejaVu Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.fillText(initials, cx, cy + 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const isIce = sportId === 'ice_hockey';
  const decalSize =
    sportId === 'football' || sportId === 'womens_football'
      ? 6.6
      : sportId === 'ice_hockey'
        ? 5.2
        : sportId === 'handball'
          ? 4.0
          : sportId === 'basketball'
            ? 3.4
            : 2.6;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: isIce ? 0.72 : 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(decalSize, decalSize), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.015, 0);
  mesh.name = 'FM_Center_Club_Decal';
  mesh.renderOrder = 2;
  return mesh;
}

/**
 * Shared 512×256 live stadium scoreboard texture (`flipY = false`, `SRGBColorSpace`).
 * Redraws ONLY when score, clock, or club identity changes.
 */
function createLiveScoreboardController(): {
  texture: THREE.CanvasTexture;
  update: (data: ScoreboardData) => void;
  renderCeremonyBanner: (clubName: string, headline: string, primaryHex: string) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  let lastKey = '';

  const update = (data: ScoreboardData) => {
    const key = `${data.homeName}|${data.awayName}|${data.homeScore}|${data.awayScore}|${data.clock}|${data.homeColor}|${data.awayColor}`;
    if (key === lastKey) return;
    lastKey = key;

    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#070D1B');
    bg.addColorStop(1, '#0F172A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < 256; y += 8) {
      ctx.fillRect(0, y, 512, 2);
    }

    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, 512, 54);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(0, 52, 512, 3);

    ctx.font = '800 22px "DejaVu Sans", Arial, sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('FRANCHISE ARENA LIVE', 20, 27);

    ctx.fillStyle = '#FBBF24';
    ctx.font = '900 26px "DejaVu Sans", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(data.clock || 'LIVE', 492, 27);

    ctx.fillStyle = data.homeColor || '#2563EB';
    ctx.fillRect(16, 74, 14, 152);
    ctx.fillStyle = data.awayColor || '#DC2626';
    ctx.fillRect(482, 74, 14, 152);

    const homeLabel = (data.homeName || 'HOME').toUpperCase().slice(0, 10);
    const awayLabel = (data.awayName || 'AWAY').toUpperCase().slice(0, 10);

    ctx.textAlign = 'center';
    ctx.font = '800 22px "DejaVu Sans", Arial, sans-serif';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(homeLabel, 128, 102);
    ctx.fillText(awayLabel, 384, 102);

    ctx.font = '900 92px "DejaVu Sans", monospace';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(String(data.homeScore), 128, 178);
    ctx.fillText(String(data.awayScore), 384, 178);

    ctx.fillStyle = '#FBBF24';
    ctx.font = '900 64px "DejaVu Sans", monospace';
    ctx.fillText('-', 256, 172);

    texture.needsUpdate = true;
  };

  const renderCeremonyBanner = (clubName: string, headline: string, primaryHex: string) => {
    const key = `CEREMONY|${clubName}|${headline}|${primaryHex}`;
    if (key === lastKey) return;
    lastKey = key;

    const bg = ctx.createLinearGradient(0, 0, 512, 256);
    bg.addColorStop(0, '#070D1B');
    bg.addColorStop(0.5, primaryHex || '#1D4ED8');
    bg.addColorStop(1, '#070D1B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(14, 14, 484, 228);

    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(14, 14, 484, 8);
    ctx.fillRect(14, 234, 484, 8);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 24px "DejaVu Sans", Arial, sans-serif';
    ctx.fillStyle = '#FDE047';
    ctx.fillText(`★ ${(clubName || 'FRANCHISE CLUB').toUpperCase().slice(0, 22)} ★`, 256, 76);

    ctx.font = '900 38px "DejaVu Sans", Arial, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText((headline || 'OFFICIAL CEREMONY').toUpperCase().slice(0, 20), 256, 148);

    ctx.font = '700 18px "DejaVu Sans", Arial, sans-serif';
    ctx.fillStyle = '#38BDF8';
    ctx.fillText('LIVE ARENA CELEBRATION', 256, 204);

    texture.needsUpdate = true;
  };

  return { texture, update, renderCeremonyBanner };
}

/**
 * Samples world-space spectator seat positions directly from the loaded GLB's
 * `M_Seats_Lower` / `M_Seats_Upper` meshes so our instanced 3D human crowd sits cleanly
 * on the custom arena's actual tiered seating geometry!
 */
function sampleSeatsFromCustomArena(
  arenaRoot: THREE.Object3D,
  spec: CustomArenaSpec,
  ceremonyMode = false
): GrandstandLayoutData | null {
  arenaRoot.updateMatrixWorld(true);
  const halfL = spec.length * 0.5;
  const halfW = spec.width * 0.5;
  const [offX, , offZ] = ceremonyMode ? spec.ceremonyOffset : [0, 0, 0];

  // Tighter cell size in ceremony mode gives denser packed stands behind the hero / trophy podium!
  const cellXZ = ceremonyMode
    ? spec.length >= 80
      ? 1.75
      : spec.length >= 50
        ? 1.45
        : 1.15
    : spec.length >= 80
      ? 2.3
      : spec.length >= 50
        ? 1.8
        : 1.32;
  const cellY = 0.52;
  const buckets = new Map<string, { x: number; y: number; z: number }>();
  const tmp = new THREE.Vector3();

  arenaRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const matNames = mats.map((m) => m?.name ?? '').join(' ');
    const isSeatMesh =
      /M_Seats_Lower|M_Seats_Upper/i.test(matNames) || /seats?_?(lower|upper)/i.test(mesh.name);
    if (!isSeatMesh) return;

    const pos = mesh.geometry.getAttribute('position');
    if (!pos || pos.count === 0) return;
    const step = Math.max(1, Math.floor(pos.count / (ceremonyMode ? 14000 : 9500)));

    for (let i = 0; i < pos.count; i += step) {
      tmp.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (tmp.y < 0.35) continue;
      // Check against the arena's shifted playing field bounds
      const relX = tmp.x - offX;
      const relZ = tmp.z - offZ;
      if (Math.abs(relX) < halfL + 0.85 && Math.abs(relZ) < halfW + 0.85) continue;
      // In ceremonies, skip seats behind the camera (+Z south stand) so 100% of fan budget packs visible stands!
      if (ceremonyMode && tmp.z > 6.5) continue;

      const gx = Math.round(tmp.x / cellXZ);
      const gz = Math.round(tmp.z / cellXZ);
      const gy = Math.round(tmp.y / cellY);
      const key = `${gx}_${gy}_${gz}`;
      const prev = buckets.get(key);
      if (!prev || tmp.y > prev.y) {
        buckets.set(key, { x: tmp.x, y: tmp.y, z: tmp.z });
      }
    }
  });

  if (buckets.size === 0) return null;

  const maxFans = ceremonyMode
    ? spec.length >= 80
      ? 1750
      : spec.length >= 50
        ? 1350
        : 1050
    : spec.length >= 80
      ? 1350
      : spec.length >= 50
        ? 1050
        : 850;
  const allPoints = Array.from(buckets.values());
  const stride = Math.max(1, Math.ceil(allPoints.length / maxFans));

  const worldSeats: WorldSeatSlot[] = [];
  for (let i = 0; i < allPoints.length; i += stride) {
    const pt = allPoints[i];
    const relX = pt.x - offX;
    const relZ = pt.z - offZ;
    const nx = Math.abs(relX) / Math.max(1, halfL);
    const nz = Math.abs(relZ) / Math.max(1, halfW);

    let sideKey: WorldSeatSlot['sideKey'];
    if (nz >= nx) {
      sideKey = relZ < 0 ? 'north' : 'south';
    } else {
      sideKey = relX < 0 ? 'west' : 'east';
    }
    // Face cleanly inward toward the center stage (ceremony) or center pitch (match)
    const lookX = ceremonyMode ? 0 : offX;
    const lookZ = ceremonyMode ? 0 : offZ;
    const yaw = Math.atan2(lookX - pt.x, lookZ - pt.z);
    worldSeats.push({
      sideKey,
      x: pt.x,
      y: pt.y,
      z: pt.z,
      yaw,
    });
  }

  return {
    bays: [],
    seatSlots: [],
    bayWidth: 0,
    bayDepth: 0,
    worldSeats,
  };
}

/**
 * Thoroughly disposes every geometry, material, texture, dynamic scoreboard texture,
 * sky dome, and decal under an arena root so switching sports never leaks mobile VRAM.
 */
export function disposeArena(arenaRoot: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  arenaRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of matList) {
        if (!mat) continue;
        materials.add(mat);
        const rec = mat as unknown as Record<string, unknown>;
        for (const key of Object.keys(rec)) {
          const val = rec[key];
          if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
            textures.add(val as THREE.Texture);
          }
        }
      }
    }
  });

  for (const tex of textures) tex.dispose();
  for (const mat of materials) mat.dispose();
  for (const geo of geometries) geo.dispose();

  if (arenaRoot.parent) {
    arenaRoot.parent.remove(arenaRoot);
  }
}

/**
 * Loads and configures one of the 7 custom 3D venue GLBs from
 * `public/models/all_stadiums_and_arenas/`, supporting both Live Matches and 3D Cinematics.
 * Uses the zero-VRAM binary preloader so pre-fetched arenas parse & mount nearly instantaneously.
 */
export async function loadCustomArena(
  params: LoadCustomArenaParams
): Promise<CustomArenaHandle | null> {
  const {
    sportId,
    primaryColor,
    secondaryColor,
    homeTeamName,
    awayTeamName,
    awayColor,
    theme,
    timeOfDay,
    tennisSurface,
    enableFloorShadows = false,
    ceremonyMode = false,
    ceremonyHeadline,
    isDisposed,
  } = params;

  const spec = CUSTOM_ARENA_SPECS[sportId];
  const binary = await fetchArenaBinary(sportId);
  if (!binary || isDisposed?.()) return null;

  let gltf: GLTF;
  try {
    const loader = new GLTFLoader();
    gltf = await new Promise<GLTF>((resolve, reject) => {
      loader.parse(binary.slice(0), '', resolve, reject);
    });
  } catch {
    return null;
  }

  if (isDisposed?.()) {
    disposeArena(gltf.scene);
    return null;
  }

  const root = new THREE.Group();
  root.name = `CustomArena_${sportId}`;

  const model = gltf.scene;
  model.scale.setScalar(spec.uniformScale);
  model.rotation.y = spec.rotationY;
  if (ceremonyMode) {
    const [cx, cy, cz] = spec.ceremonyOffset;
    model.position.set(cx, cy, cz);
  } else {
    model.position.set(0, spec.yOffset, 0);
  }
  root.add(model);

  const primaryCol = new THREE.Color(primaryColor || '#2563EB');
  const secondaryCol = deriveSecondaryColor(primaryColor || '#2563EB', secondaryColor, spec.isIndoor);
  const facadeTint = new THREE.Color('#E2E8F0').lerp(primaryCol, 0.16);
  const roofTint = new THREE.Color('#CBD5E1').lerp(primaryCol, 0.12);

  const scoreboardCtrl = createLiveScoreboardController();
  if (ceremonyMode) {
    scoreboardCtrl.renderCeremonyBanner(
      homeTeamName ?? 'FRANCHISE CLUB',
      ceremonyHeadline ?? 'OFFICIAL CEREMONY',
      primaryColor || '#2563EB'
    );
  } else {
    scoreboardCtrl.update({
      homeName: homeTeamName ?? 'HOME',
      awayName: awayTeamName ?? 'AWAY',
      homeColor: primaryColor || '#2563EB',
      awayColor: awayColor || '#DC2626',
      homeScore: 0,
      awayScore: 0,
      clock: '00:00',
    });
  }

  const ledMaterials: THREE.MeshStandardMaterial[] = [];
  const waterMaterials: THREE.MeshStandardMaterial[] = [];
  const floodlightHalos: THREE.Object3D[] = [];
  let roofCenterCap: THREE.Object3D | null = null;
  let arenaJumbotron: THREE.Object3D | null = null;

  const surfacePreset = resolveTennisSurface(theme, tennisSurface);
  const tennisPalette = TENNIS_SURFACE_PALETTES[surfacePreset];
  const activeTimeOfDay = resolveOutdoorTimeOfDay(theme, timeOfDay);

  const processedMaterials = new Set<THREE.Material>();

  model.traverse((obj) => {
    if (obj.name === 'Floodlight_Glow_Halos' || /Floodlight_Glow_Halos/i.test(obj.name)) {
      floodlightHalos.push(obj);
    }
    if (obj.name === 'Arena_Roof_Center_Cap' || /Arena_Roof_Center_Cap/i.test(obj.name)) {
      roofCenterCap = obj;
    }
    if (obj.name === 'Arena_Jumbotron' || /Arena_Jumbotron/i.test(obj.name)) {
      arenaJumbotron = obj;
    }

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    mesh.castShadow = false;
    mesh.receiveShadow = enableFloorShadows && FLOOR_RECEIVE_SHADOW_NAMES.has(mesh.name);

    const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of matList) {
      if (!rawMat || processedMaterials.has(rawMat)) continue;
      processedMaterials.add(rawMat);

      const mat = rawMat as THREE.MeshStandardMaterial;
      const matName = mat.name ?? '';

      if (mesh.geometry?.getAttribute('color')) {
        mat.vertexColors = true;
      }

      if (matName === 'M_Seats_Lower') {
        mat.color.copy(primaryCol);
      } else if (matName === 'M_Seats_Upper') {
        mat.color.copy(secondaryCol);
      } else if (matName === 'M_Club_Banners') {
        mat.color.copy(primaryCol);
      } else if (matName === 'M_LED_Ribbon') {
        mat.color.copy(primaryCol);
        if (mat.emissive) {
          mat.emissive.copy(primaryCol);
          mat.emissiveIntensity = Math.max(mat.emissiveIntensity ?? 0, 1.15);
        }
        if (mat.map) {
          mat.map.wrapS = THREE.RepeatWrapping;
          mat.map.wrapT = THREE.RepeatWrapping;
          mat.map.needsUpdate = true;
        }
        if (mat.emissiveMap) {
          mat.emissiveMap.wrapS = THREE.RepeatWrapping;
          mat.emissiveMap.wrapT = THREE.RepeatWrapping;
          mat.emissiveMap.needsUpdate = true;
        }
        ledMaterials.push(mat);
      } else if (matName === 'M_Exterior_Facade') {
        mat.color.copy(facadeTint);
      } else if (matName === 'M_Roof_Panels') {
        mat.color.copy(roofTint);
      } else if (matName === 'M_Scoreboard_Screen') {
        mat.map = scoreboardCtrl.texture;
        mat.emissiveMap = scoreboardCtrl.texture;
        mat.color.set('#FFFFFF');
        if (mat.emissive) {
          mat.emissive.set('#FFFFFF');
          mat.emissiveIntensity = 0.9;
        }
        mat.roughness = 0.28;
        mat.metalness = 0.05;
        mat.needsUpdate = true;
      } else if (matName === 'M_Pool_Water') {
        if (mat.map) {
          mat.map.wrapS = THREE.RepeatWrapping;
          mat.map.wrapT = THREE.RepeatWrapping;
          mat.map.needsUpdate = true;
        }
        if (mat.normalMap) {
          mat.normalMap.wrapS = THREE.RepeatWrapping;
          mat.normalMap.wrapT = THREE.RepeatWrapping;
          mat.normalMap.needsUpdate = true;
        }
        waterMaterials.push(mat);
      } else if (matName === 'M_Court_Hardwood' && sportId === 'basketball') {
        mat.color.set('#FFFFFF');
      } else if (matName === 'M_Court_Paint') {
        if (sportId === 'basketball') {
          mat.color.copy(primaryCol);
        } else if (sportId === 'handball') {
          mat.color.set('#1e3a8a');
        }
      } else if (matName === 'M_Court_Main') {
        if (sportId === 'volleyball') {
          mat.color.set('#dd7b3c');
        } else if (sportId === 'handball') {
          mat.color.set('#3b82f6');
        } else if (sportId === 'tennis') {
          mat.color.set(tennisPalette.main);
        }
      } else if (matName === 'M_Court_Apron') {
        if (sportId === 'basketball') {
          mat.color.copy(secondaryCol).multiplyScalar(0.78);
        } else if (sportId === 'volleyball') {
          mat.color.set('#2563eb');
        } else if (sportId === 'handball') {
          mat.color.set('#dc2626');
        } else if (sportId === 'tennis') {
          mat.color.set(tennisPalette.apron);
        }
      }
    }
  });

  root.updateMatrixWorld(true);
  let roofHideY = 14;
  if (roofCenterCap) {
    const box = new THREE.Box3().setFromObject(roofCenterCap);
    if (!box.isEmpty()) roofHideY = box.min.y - 1.5;
  }
  const jumbotronPos = new THREE.Vector3(0, 12, 0);
  if (arenaJumbotron) {
    const box = new THREE.Box3().setFromObject(arenaJumbotron);
    if (!box.isEmpty()) box.getCenter(jumbotronPos);
  }

  let skyDome: { mesh: THREE.Mesh; updatePreset: (next: OutdoorTimeOfDay) => void } | null = null;
  if (spec.isOutdoor) {
    skyDome = createOutdoorSkyDome(activeTimeOfDay);
    root.add(skyDome.mesh);
  }
  const applyTimeOfDay = (preset: OutdoorTimeOfDay) => {
    skyDome?.updatePreset(preset);
    const halosVisible = preset === 'dusk' || preset === 'night';
    for (const h of floodlightHalos) {
      h.visible = halosVisible;
    }
  };
  applyTimeOfDay(activeTimeOfDay);

  // Center-court / center-ice club crest decal (attached to model so it stays aligned with court center)
  if (!ceremonyMode) {
    const centerDecal = createCenterCourtCrestDecal(
      sportId,
      primaryColor || '#2563EB',
      `#${secondaryCol.getHexString()}`,
      homeTeamName
    );
    if (centerDecal) {
      model.add(centerDecal);
    }
  }

  // Match Event FX: Hockey Red Goal Lamps & Basketball Buzzer Rim Flash
  let hockeyLampLeft: THREE.MeshStandardMaterial | null = null;
  let hockeyLampRight: THREE.MeshStandardMaterial | null = null;
  let hockeyLampLeftTimer = 0;
  let hockeyLampRightTimer = 0;

  if (!ceremonyMode && sportId === 'ice_hockey') {
    const halfL = spec.length * 0.5;
    const lampGeo = new THREE.SphereGeometry(0.24, 12, 10);
    hockeyLampLeft = new THREE.MeshStandardMaterial({
      color: '#450A0A',
      emissive: new THREE.Color('#FF1E1E'),
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });
    hockeyLampRight = hockeyLampLeft.clone();

    const leftMesh = new THREE.Mesh(lampGeo, hockeyLampLeft);
    leftMesh.position.set(-(halfL - spec.goalLineInset + 1.45), 1.75, 0);
    const rightMesh = new THREE.Mesh(lampGeo, hockeyLampRight);
    rightMesh.position.set(halfL - spec.goalLineInset + 1.45, 1.75, 0);
    root.add(leftMesh, rightMesh);
  }

  let buzzerMat: THREE.MeshStandardMaterial | null = null;
  let buzzerTimer = 0;
  if (!ceremonyMode && sportId === 'basketball') {
    const halfL = spec.length * 0.5;
    buzzerMat = new THREE.MeshStandardMaterial({
      color: '#7F1D1D',
      emissive: new THREE.Color('#FF1E1E'),
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0,
      roughness: 0.25,
    });
    const bbW = 1.84;
    const bbH = 1.08;
    const barThick = 0.045;
    const topGeo = new THREE.BoxGeometry(0.05, barThick, bbW);
    const sideGeo = new THREE.BoxGeometry(0.05, bbH, barThick);

    for (const side of [-1, 1]) {
      const frame = new THREE.Group();
      const topBar = new THREE.Mesh(topGeo, buzzerMat);
      topBar.position.set(0, bbH / 2, 0);
      const botBar = new THREE.Mesh(topGeo, buzzerMat);
      botBar.position.set(0, -bbH / 2, 0);
      const lBar = new THREE.Mesh(sideGeo, buzzerMat);
      lBar.position.set(0, 0, -bbW / 2);
      const rBar = new THREE.Mesh(sideGeo, buzzerMat);
      rBar.position.set(0, 0, bbW / 2);
      frame.add(topBar, botBar, lBar, rBar);
      frame.position.set(side * (halfL - 1.22), 3.42, 0);
      root.add(frame);
    }
  }

  const seatLayout = sampleSeatsFromCustomArena(model, spec, ceremonyMode);

  const tmpCamToCourt = new THREE.Vector3();
  const tmpCamToJumbo = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  let animClock = 0;

  return {
    root,
    spec,
    seatLayout,
    updateScoreboard: (data: ScoreboardData) => scoreboardCtrl.update(data),
    triggerGoalLamp: (side: -1 | 1) => {
      if (side < 0) hockeyLampLeftTimer = 2.4;
      else hockeyLampRightTimer = 2.4;
    },
    triggerBuzzerFlash: () => {
      buzzerTimer = 1.65;
    },
    setOutdoorTimeOfDay: applyTimeOfDay,
    updateFrame: (dt, camera, cameraMode = 'broadcast') => {
      animClock += dt;

      if (ledMaterials.length > 0) {
        const scrollStep = dt * 0.14;
        for (const mat of ledMaterials) {
          if (mat.map) mat.map.offset.x = (mat.map.offset.x + scrollStep) % 1;
          if (mat.emissiveMap && mat.emissiveMap !== mat.map) {
            mat.emissiveMap.offset.x = (mat.emissiveMap.offset.x + scrollStep) % 1;
          }
        }
      }

      if (waterMaterials.length > 0) {
        for (const mat of waterMaterials) {
          if (mat.map) {
            mat.map.offset.x = (mat.map.offset.x + dt * 0.028) % 1;
            mat.map.offset.y = (mat.map.offset.y + dt * 0.017) % 1;
          }
          if (mat.normalMap) {
            mat.normalMap.offset.x = (mat.normalMap.offset.x - dt * 0.022) % 1;
            mat.normalMap.offset.y = (mat.normalMap.offset.y + dt * 0.031) % 1;
          }
        }
      }

      if (spec.isIndoor && camera) {
        if (roofCenterCap) {
          roofCenterCap.visible = camera.position.y < roofHideY;
        }
        if (arenaJumbotron) {
          if (cameraMode === 'tactical' || camera.position.y >= jumbotronPos.y - 1.5) {
            arenaJumbotron.visible = false;
          } else {
            tmpCamToCourt.set(0, 1.0, 0).sub(camera.position);
            tmpCamToJumbo.copy(jumbotronPos).sub(camera.position);
            const courtDist = tmpCamToCourt.length();
            const jumboDist = tmpCamToJumbo.length();
            let blocksView = false;
            if (jumboDist < courtDist * 1.05 && jumboDist > 0.1) {
              tmpProj.copy(jumbotronPos).project(camera);
              const inFrustum =
                Math.abs(tmpProj.x) < 0.92 && Math.abs(tmpProj.y) < 0.92 && tmpProj.z > -1 && tmpProj.z < 1;
              if (inFrustum && tmpProj.y < 0.55) {
                blocksView = true;
              }
            }
            arenaJumbotron.visible = !blocksView;
          }
        }
      }

      if (hockeyLampLeft && hockeyLampLeftTimer > 0) {
        hockeyLampLeftTimer = Math.max(0, hockeyLampLeftTimer - dt);
        hockeyLampLeft.emissiveIntensity =
          hockeyLampLeftTimer > 0 ? 1.8 + Math.sin(animClock * 24) * 1.4 : 0.08;
      }
      if (hockeyLampRight && hockeyLampRightTimer > 0) {
        hockeyLampRightTimer = Math.max(0, hockeyLampRightTimer - dt);
        hockeyLampRight.emissiveIntensity =
          hockeyLampRightTimer > 0 ? 1.8 + Math.sin(animClock * 24) * 1.4 : 0.08;
      }

      if (buzzerMat && buzzerTimer > 0) {
        buzzerTimer = Math.max(0, buzzerTimer - dt);
        const active = buzzerTimer > 0;
        const flash = active ? 0.65 + 0.35 * Math.sin(animClock * 28) : 0;
        buzzerMat.emissiveIntensity = active ? 2.6 * flash : 0;
        buzzerMat.opacity = active ? 0.95 : 0;
      }
    },
    dispose: () => {
      scoreboardCtrl.texture.dispose();
      disposeArena(root);
    },
  };
}
