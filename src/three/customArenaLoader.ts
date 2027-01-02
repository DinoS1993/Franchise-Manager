import * as THREE from 'three';
import { type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SportId, StadiumThemeId } from '../types/game';
import type { GrandstandLayoutData, WorldSeatSlot } from './crowd3D';
import { allocateStandBudgets } from './crowdLodPolicy';
import {
  createConfiguredGltfLoader,
  ensurePlanarScreenUVs,
  getGraphicsQuality,
  isLikelyMobileDevice,
  resolveAssetUrl,
  yieldToMainFrame,
} from './renderCore';
import {
  createWaterPoloPool3D,
  type WaterPool3DHandle,
  type WaterRippleSource,
} from './waterPool3D';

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
  /** Tuned RoomEnvironment IBL intensity so ice/hardwood/water/glass reflect cleanly without washing out */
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
    envIntensity: 0.56,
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
    envIntensity: 0.56,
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
    // Crisp NHL snow-white ice with clean rink line contrast (no gray tint, no bloom washout)
    envIntensity: 0.52,
    goalLineInset: 4.0,
    camera: {
      broadcastY: 15.0,
      broadcastZ: 22.0,
      broadcastFollowX: 0.66,
      broadcastFollowZ: 0.36,
      tacticalY: 26,
      tacticalZ: 19,
      endzoneOffsetX: 9.0,
      endzoneY: 11.2,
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
    envIntensity: 0.65,
    goalLineInset: 1.575,
    camera: {
      broadcastY: 10.2,
      broadcastZ: 14.2,
      broadcastFollowX: 0.52,
      broadcastFollowZ: 0.32,
      tacticalY: 17.5,
      tacticalZ: 11.2,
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
    envIntensity: 0.64,
    goalLineInset: 0.35,
    camera: {
      broadcastY: 13.0,
      broadcastZ: 17.5,
      broadcastFollowX: 0.6,
      broadcastFollowZ: 0.34,
      tacticalY: 22.5,
      tacticalZ: 14.5,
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
    ceremonyOffset: [4.6, 0, 0],
    isIndoor: true,
    isOutdoor: false,
    envIntensity: 0.64,
    goalLineInset: 0,
    camera: {
      broadcastY: 7.8,
      broadcastZ: 10.8,
      broadcastFollowX: 0.42,
      broadcastFollowZ: 0.25,
      tacticalY: 13.5,
      tacticalZ: 8.4,
      endzoneOffsetX: 6.5,
      endzoneY: 6.2,
    },
  },
  water_polo: {
    fileName: 'waterpolo_arena.glb',
    length: 25,
    width: 20,
    uniformScale: 1.0,
    // GLB water surface is at Y = -0.18; lifting root by +0.18 aligns interactive GLSL pool water cleanly to Y = 0
    yOffset: 0.18,
    rotationY: 0,
    // Slight +Z shift keeps the South stand behind the ceremony camera (+14m) while dry deck covers z=-4.2..+11.2
    ceremonyOffset: [0, 0.14, 1.5],
    isIndoor: true,
    isOutdoor: false,
    envIntensity: 0.54,
    goalLineInset: 0.35,
    camera: {
      broadcastY: 11.4,
      broadcastZ: 16.5,
      broadcastFollowX: 0.5,
      broadcastFollowZ: 0.34,
      tacticalY: 18.5,
      tacticalZ: 13.5,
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
    ceremonyOffset: [5.4, 0, 0],
    isIndoor: false,
    isOutdoor: true,
    envIntensity: 0.6,
    goalLineInset: 0,
    camera: {
      broadcastY: 9.2,
      broadcastZ: 13.4,
      broadcastFollowX: 0.46,
      broadcastFollowZ: 0.28,
      tacticalY: 18.2,
      tacticalZ: 11.0,
      endzoneOffsetX: 12.5,
      endzoneY: 12.0,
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
const MAX_CACHED_ARENA_BUFFERS = 2;
const arenaBinaryCache = new Map<string, Promise<ArrayBuffer | null>>();

// Pure numeric coordinate cache for sampled seat slots so repeat opens spend 0.0ms sampling geometry!
const arenaSeatLayoutCache = new Map<string, GrandstandLayoutData | null>();

function getArenaUrl(sportId: SportId): string {
  const spec = CUSTOM_ARENA_SPECS[sportId];
  return resolveAssetUrl(`models/all_stadiums_and_arenas/${spec.fileName}`);
}

function fetchArenaBinary(sportId: SportId): Promise<ArrayBuffer | null> {
  const url = getArenaUrl(sportId);
  const existing = arenaBinaryCache.get(url);
  if (existing) {
    arenaBinaryCache.delete(url);
    arenaBinaryCache.set(url, existing);
    return existing;
  }

  const promise = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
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
 * with zero GPU VRAM cost.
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
    cameraMode?: 'broadcast' | 'tactical' | 'endzone' | 'close'
  ) => void;
  /** Feeds live swimmer & ball splash ripples into the embedded interactive GLSL Water Polo pool */
  updateWaterRipples: (timeSec: number, dt: number, ripples?: WaterRippleSource[]) => void;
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
  ceremonyMode?: boolean;
  ceremonyHeadline?: string;
  isDisposed?: () => boolean;
}

export function resolveOutdoorTimeOfDay(theme?: StadiumThemeId, explicit?: OutdoorTimeOfDay): OutdoorTimeOfDay {
  if (explicit) return explicit;
  if (theme === 'champions_gold' || theme === 'sunset_derby') return 'dusk';
  if (theme === 'classic_night' || theme === 'cyber_arena') return 'night';
  return 'day';
}

export function resolveTennisSurface(theme?: StadiumThemeId, explicit?: TennisSurfacePreset): TennisSurfacePreset {
  if (explicit) return explicit;
  if (theme === 'champions_gold' || theme === 'sunset_derby') return 'clay';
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

function createCenterCourtCrestDecal(
  sportId: SportId,
  primaryHex: string,
  secondaryHex: string,
  homeTeamName?: string
): THREE.Mesh | null {
  // Real-life Football pitches, Tennis courts, and Water Polo pools never paint a club logo in the center
  if (
    sportId === 'football' ||
    sportId === 'womens_football' ||
    sportId === 'tennis' ||
    sportId === 'water_polo'
  ) {
    return null;
  }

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

    const bg = ctx.createLinearGradient(0, 0, 0, 256);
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
 * Ultra-fast async area-proportional barycentric triangle sampler for `M_Seats_Lower` / `M_Seats_Upper`.
 * Runs in ~3–8ms total (yielding cleanly every 5ms so animations NEVER hitch!), fills Football
 * stadiums densely across every tier, keeps indoor arenas cleanly balanced, and caches coordinates
 * per `(sportId, mode)` so repeat opens spend 0.0ms!
 */
async function sampleSeatsFromCustomArenaAsync(
  arenaRoot: THREE.Object3D,
  sportId: SportId,
  spec: CustomArenaSpec,
  ceremonyMode: boolean,
  isDisposed?: () => boolean
): Promise<GrandstandLayoutData | null> {
  const gfxQuality = getGraphicsQuality();
  const isHighGfx = gfxQuality === 'high';
  const isMobileGpu = isLikelyMobileDevice();
  const cacheKey = `${sportId}_${ceremonyMode ? 'ceremony' : 'match'}_${gfxQuality}_${isMobileGpu ? 'm' : 'd'}_v8`;
  if (arenaSeatLayoutCache.has(cacheKey)) {
    return arenaSeatLayoutCache.get(cacheKey) ?? null;
  }

  arenaRoot.updateMatrixWorld(true);
  const halfL = spec.length * 0.5;
  const halfW = spec.width * 0.5;
  const [offX, , offZ] = ceremonyMode ? spec.ceremonyOffset : [0, 0, 0];
  const isFootball = sportId === 'football' || sportId === 'womens_football';

  // Tight shoulder-to-shoulder sold-out stadium & arena seat sampling (front bowl uses full 3D GLBs,
  // mid/upper tiers overflow into 2-tri real-GLB impostor cards so mobile stays locked at 60 FPS!)
  const cellSpacing = isFootball
    ? ceremonyMode
      ? 0.52
      : 0.56
    : ceremonyMode
      ? 0.54
      : 0.56;
  const cellArea = cellSpacing * cellSpacing;
  const dedupCell = cellSpacing * 0.72;
  const cellY = 0.42;

  const maxFans = isMobileGpu
    ? isFootball
      ? ceremonyMode
        ? isHighGfx
          ? 4400
          : 3600
        : isHighGfx
          ? 5400
          : 4200
      : ceremonyMode
        ? isHighGfx
          ? 2800
          : 2200
        : spec.length >= 40
          ? isHighGfx
            ? 3200
            : 2600
          : isHighGfx
            ? 2800
            : 2200
    : isFootball
      ? ceremonyMode
        ? 5600
        : 6800
      : ceremonyMode
        ? spec.length >= 40
          ? 4000
          : 3400
        : spec.length >= 40
          ? 4400
          : 3800;

  const seatMeshes: THREE.Mesh[] = [];
  arenaRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const matNames = mats.map((m) => m?.name ?? '').join(' ');
    if (/M_Seats_Lower|M_Seats_Upper/i.test(matNames) || /seats?_?(lower|upper)/i.test(mesh.name)) {
      seatMeshes.push(mesh);
    }
  });

  if (seatMeshes.length === 0) {
    arenaSeatLayoutCache.set(cacheKey, null);
    return null;
  }

  const buckets = new Map<string, { x: number; y: number; z: number }>();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const normal = new THREE.Vector3();

  // Fast deterministic R2 low-discrepancy sequence for uniform zero-clumping barycentric points
  const G1 = 0.7548776662466927;
  const G2 = 0.5698402909980532;
  let seqIdx = 1;
  let sliceStart = performance.now();

  for (let mi = 0; mi < seatMeshes.length; mi++) {
    const mesh = seatMeshes[mi];
    const pos = mesh.geometry.getAttribute('position');
    if (!pos || pos.count < 3) continue;
    const index = mesh.geometry.getIndex();
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
    // Visit 100% of triangles up to 18k; if a huge mesh exceeds that, use an ODD stride so
    // quad pairs (tread + riser) never alias out an entire stand on shifted triangle parity!
    const rawStride = Math.max(1, Math.floor(triCount / 18000));
    const triStride = rawStride > 1 && rawStride % 2 === 0 ? rawStride + 1 : rawStride;

    for (let t = 0; t < triCount; t += triStride) {
      if ((t & 63) === 0 && performance.now() - sliceStart >= 5) {
        await yieldToMainFrame();
        if (isDisposed?.()) return null;
        sliceStart = performance.now();
      }

      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      normal.crossVectors(ab, ac);
      const area2 = normal.length();
      if (area2 < 0.08) continue;
      // Keep upward-facing seat deck faces (including steeper end-zone tiers) while skipping vertical risers
      if (Math.abs(normal.y) / area2 < 0.26) continue;

      const maxY = Math.max(a.y, b.y, c.y);
      if (maxY < 0.35) continue;
      if (ceremonyMode && Math.min(a.z, b.z, c.z) > 6.5) continue;

      const area = area2 * 0.5;
      // Large low-poly seating tier quads can exceed 200m² — allow up to 1400 seats per triangle!
      const nSamples = Math.min(1400, Math.max(1, Math.round((area * triStride) / cellArea)));

      for (let s = 0; s < nSamples; s++) {
        let u = (seqIdx * G1) % 1;
        let v = (seqIdx * G2) % 1;
        seqIdx++;
        if (u + v > 1) {
          u = 1 - u;
          v = 1 - v;
        }
        const w = 1 - u - v;
        const px = a.x * w + b.x * u + c.x * v;
        const py = a.y * w + b.y * u + c.y * v;
        const pz = a.z * w + b.z * u + c.z * v;

        if (py < 0.35) continue;
        if (ceremonyMode && pz > 6.5) continue;

        const relX = px - offX;
        const relZ = pz - offZ;
        if (Math.abs(relX) < halfL + 0.8 && Math.abs(relZ) < halfW + 0.8) continue;

        const gx = Math.round(px / dedupCell);
        const gz = Math.round(pz / dedupCell);
        const gy = Math.round(py / cellY);
        const key = `${gx}_${gy}_${gz}`;
        const prev = buckets.get(key);
        if (!prev || py > prev.y) {
          buckets.set(key, { x: px, y: py, z: pz });
        }
      }
    }
  }

  if (buckets.size === 0) {
    arenaSeatLayoutCache.set(cacheKey, null);
    return null;
  }

  // Partition sampled seats cleanly by stand (`north`, `west`, `east`, `south`) so every visible stand
  // gets balanced, row-ordered coverage (preventing East/right stand starvation when raw mesh area varies!)
  const northPoints: WorldSeatSlot[] = [];
  const westPoints: WorldSeatSlot[] = [];
  const eastPoints: WorldSeatSlot[] = [];
  const southPoints: WorldSeatSlot[] = [];
  const lookX = ceremonyMode ? 0 : offX;
  const lookZ = ceremonyMode ? 0 : offZ;

  buckets.forEach((pt) => {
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
    const slot: WorldSeatSlot = {
      sideKey,
      x: pt.x,
      y: pt.y,
      z: pt.z,
      yaw: Math.atan2(lookX - pt.x, lookZ - pt.z),
    };
    if (sideKey === 'north') northPoints.push(slot);
    else if (sideKey === 'west') westPoints.push(slot);
    else if (sideKey === 'east') eastPoints.push(slot);
    else southPoints.push(slot);
  });

  // Sort each stand by elevation row band then along-stand axis so striding fills EVERY row uniformly
  const sortStand = (arr: WorldSeatSlot[], axis: 'x' | 'z') => {
    arr.sort((p, q) => {
      const rowDiff = Math.round(p.y / 0.45) - Math.round(q.y / 0.45);
      if (rowDiff !== 0) return rowDiff;
      return axis === 'x' ? p.x - q.x : p.z - q.z;
    });
  };
  sortStand(northPoints, 'x');
  sortStand(westPoints, 'z');
  sortStand(eastPoints, 'z');
  sortStand(southPoints, 'x');

  const worldSeats: WorldSeatSlot[] = [];
  // Broadcast camera hides South (`sides.south.visible = isEndzoneCam`) while Endzone camera hides West
  // (`sides.west.visible = !isEndzoneCam`), so at most 3 stands are EVER rendered at once!
  // Give North/West/East the full `maxFans` budget AND give South exact 1:1 parity with North so the
  // right side of Endzone view is just as wall-to-wall packed as the left side at 0% Broadcast FPS cost!
  const visibleBudgets = allocateStandBudgets(
    {
      north: northPoints.length,
      west: westPoints.length,
      east: eastPoints.length,
      south: 0,
    },
    {
      north: spec.length,
      west: spec.width,
      east: spec.width * 1.08,
      south: 0,
    },
    maxFans
  );
  const southBudget = ceremonyMode ? 0 : Math.min(southPoints.length, visibleBudgets.north);

  const pushStrided = (src: WorldSeatSlot[], budget: number) => {
    if (src.length === 0 || budget <= 0) return;
    const step = src.length > budget ? src.length / budget : 1;
    let added = 0;
    for (let fi = 0; fi < src.length && added < budget; fi += step) {
      worldSeats.push(src[Math.floor(fi)]);
      added++;
    }
  };

  pushStrided(northPoints, visibleBudgets.north);
  pushStrided(westPoints, visibleBudgets.west);
  pushStrided(eastPoints, visibleBudgets.east);
  pushStrided(southPoints, southBudget);

  const layout: GrandstandLayoutData = {
    bays: [],
    seatSlots: [],
    bayWidth: 0,
    bayDepth: 0,
    worldSeats,
  };
  arenaSeatLayoutCache.set(cacheKey, layout);
  return layout;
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
 * `public/models/all_stadiums_and_arenas/`, yielding cleanly between heavy phases so
 * both desktop and mobile browsers stay stutter-free!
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
    const loader = createConfiguredGltfLoader();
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

  await yieldToMainFrame();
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
  const floodlightHalos: THREE.Object3D[] = [];
  const overheadRoofNodes = new Set<THREE.Object3D>();
  let roofCenterCap: THREE.Object3D | null = null;
  let arenaJumbotron: THREE.Object3D | null = null;

  const surfacePreset = resolveTennisSurface(theme, tennisSurface);
  const tennisPalette = TENNIS_SURFACE_PALETTES[surfacePreset];
  const activeTimeOfDay = resolveOutdoorTimeOfDay(theme, timeOfDay);

  const processedMaterials = new Set<THREE.Material>();

  model.updateMatrixWorld(true);
  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();

  model.traverse((obj) => {
    const nameLower = obj.name.toLowerCase();
    if (obj.name === 'Floodlight_Glow_Halos' || /floodlight_glow_halos/i.test(obj.name)) {
      floodlightHalos.push(obj);
    }
    if (obj.name === 'Arena_Roof_Center_Cap' || /arena_roof_center_cap/i.test(obj.name)) {
      roofCenterCap = obj;
      overheadRoofNodes.add(obj);
    }
    if (obj.name === 'Arena_Jumbotron' || /arena_jumbotron|jumbotron/i.test(obj.name)) {
      arenaJumbotron = obj;
    }

    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    mesh.castShadow = false;
    mesh.receiveShadow = enableFloorShadows && FLOOR_RECEIVE_SHADOW_NAMES.has(mesh.name);

    const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const matNamesCombined = matList.map((m) => m?.name ?? '').join(' ');

    // Remove stray football/handball/hockey goal frames & netting from non-goal arenas
    // (Basketball, Volleyball, Tennis) while strictly preserving hoops, stanchions, backboards & center nets.
    const isNonGoalSport =
      sportId === 'basketball' || sportId === 'volleyball' || sportId === 'tennis';
    if (isNonGoalSport) {
      const isLegitBasketballHoop =
        sportId === 'basketball' &&
        /hoop|stanchion|backboard|rim|basket|shot_?clock|pad|support|boom|mast/i.test(
          `${nameLower} ${matNamesCombined}`
        );
      const isLegitCenterNet =
        (sportId === 'volleyball' || sportId === 'tennis') &&
        /volley|tennis|center_?net|court_?net|antenna/i.test(`${nameLower} ${matNamesCombined}`);
      const isStrayGoalByName =
        !isLegitBasketballHoop &&
        !isLegitCenterNet &&
        /(soccer|football|handball|hockey|waterpolo)?_?goal(post|frame|net|_|$)|crossbar|goal_cage/i.test(
          `${nameLower} ${matNamesCombined}`
        );

      let isStrayBasketballBaselineGoal = false;
      if (
        sportId === 'basketball' &&
        !isStrayGoalByName &&
        !isLegitBasketballHoop &&
        !/M_Seats_|M_Court_|M_Roof_|M_Exterior_|M_LED_|M_Scoreboard_|M_Club_|M_Steel_|M_Glass/i.test(
          matNamesCombined
        ) &&
        !FLOOR_RECEIVE_SHADOW_NAMES.has(mesh.name)
      ) {
        tmpBox.setFromObject(mesh);
        if (!tmpBox.isEmpty()) {
          tmpBox.getCenter(tmpCenter);
          const spanZ = tmpBox.max.z - tmpBox.min.z;
          const spanY = tmpBox.max.y - tmpBox.min.y;
          const onBaselineZone =
            Math.abs(tmpCenter.x) >= spec.length * 0.41 &&
            Math.abs(tmpCenter.x) <= spec.length * 0.57 &&
            Math.abs(tmpCenter.z) <= 2.6;
          // Football/handball goal frame sits on the floor (min.y near 0, height ~1.4–2.65m, width ~2.2–4.2m)
          // directly in front of the basketball stanchion, whereas the hoop rim/net sits at y > 2.65m.
          const looksLikeFloorGoalNet =
            onBaselineZone &&
            tmpBox.min.y <= 0.35 &&
            tmpBox.max.y >= 1.35 &&
            tmpBox.max.y <= 2.75 &&
            spanY >= 1.15 &&
            spanZ >= 1.85 &&
            spanZ <= 4.6;
          if (looksLikeFloorGoalNet) {
            isStrayBasketballBaselineGoal = true;
          }
        }
      }

      if (isStrayGoalByName || isStrayBasketballBaselineGoal) {
        mesh.visible = false;
        return;
      }
    }

    // For Water Polo, hide the flat static water plane so our interactive GLSL caustic/ripple pool shines inside the new natatorium!
    if (
      sportId === 'water_polo' &&
      (mesh.name === 'WaterPolo_Water_Surface' || /M_Pool_Water/i.test(matNamesCombined))
    ) {
      mesh.visible = false;
    }

    if (spec.isIndoor) {
      const isSeatOrFloor =
        /M_Seats_|M_Court_|M_Ice_|M_Pool_|M_Boards|M_Plexiglass/i.test(matNamesCombined) ||
        FLOOR_RECEIVE_SHADOW_NAMES.has(mesh.name);
      if (!isSeatOrFloor) {
        const isNamedRoof =
          /roof|ceiling|canopy|truss|rafter|catwalk|overhead|skylight/i.test(nameLower) ||
          /M_Roof_Panels|M_Roof|M_Ceiling/i.test(matNamesCombined);
        if (isNamedRoof) {
          overheadRoofNodes.add(mesh);
        } else {
          tmpBox.setFromObject(mesh);
          if (!tmpBox.isEmpty()) {
            tmpBox.getCenter(tmpCenter);
            const roofThresholdY = Math.max(8.5, spec.width * 0.42);
            const overCourt =
              Math.abs(tmpCenter.x) < spec.length * 0.65 && Math.abs(tmpCenter.z) < spec.width * 0.65;
            if (tmpBox.min.y >= roofThresholdY && overCourt) {
              overheadRoofNodes.add(mesh);
            }
          }
        }
      }
    }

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
          mat.emissiveIntensity = Math.max(mat.emissiveIntensity ?? 0, 1.05);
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
        ensurePlanarScreenUVs(mesh, true);
        mat.map = scoreboardCtrl.texture;
        mat.emissiveMap = scoreboardCtrl.texture;
        mat.color.set('#FFFFFF');
        if (mat.emissive) {
          mat.emissive.set('#FFFFFF');
          mat.emissiveIntensity = 0.85;
        }
        mat.roughness = 0.28;
        mat.metalness = 0.05;
        mat.needsUpdate = true;
      } else if (matName === 'M_Ice_Surface') {
        // Crisp bright snow-white NHL/IIHF ice: emissiveMap preserves red/blue rink lines while lifting gray albedo to true white!
        mat.color.set('#FFFFFF');
        if (mat.emissive) {
          mat.emissive.set('#EBF4FF');
          if (mat.map) mat.emissiveMap = mat.map;
          mat.emissiveIntensity = 0.38;
        }
        mat.roughness = 0.14;
        mat.metalness = 0.02;
        mat.envMapIntensity = 0.55;
        mat.needsUpdate = true;
      } else if (matName === 'M_Plexiglass') {
        mat.envMapIntensity = 0.48;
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

  // Mount our interactive GLSL caustic/ripple Water Polo pool directly inside `waterpolo_arena.glb`!
  // Swimmers & ball generate live concentric wakes and sit genuinely submerged in deep Olympic blue water!
  let embeddedWaterPool: WaterPool3DHandle | null = null;
  if (sportId === 'water_polo') {
    embeddedWaterPool = createWaterPoloPool3D({
      length: 30.8,
      width: 21.8,
      depth: 1.65,
      deckBorder: 0,
      showZones: true,
    });
    // Positioned at y = -0.18 inside `model` -> maps to exact world y = 0.0 in match mode!
    embeddedWaterPool.group.position.set(0, -0.18, 0);
    model.add(embeddedWaterPool.group);
  }

  root.updateMatrixWorld(true);
  let roofHideY = 12.5;
  if (roofCenterCap) {
    const box = new THREE.Box3().setFromObject(roofCenterCap);
    if (!box.isEmpty()) roofHideY = Math.min(roofHideY, box.min.y - 2.0);
  } else if (overheadRoofNodes.size > 0) {
    let minRoofY = Infinity;
    overheadRoofNodes.forEach((node) => {
      const b = new THREE.Box3().setFromObject(node);
      if (!b.isEmpty() && b.min.y < minRoofY) minRoofY = b.min.y;
    });
    if (Number.isFinite(minRoofY)) {
      roofHideY = Math.max(8.5, minRoofY - 2.0);
    }
  }

  const jumbotronPos = new THREE.Vector3(0, 11, 0);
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

  let hockeyLampLeft: THREE.MeshStandardMaterial | null = null;
  let hockeyLampRight: THREE.MeshStandardMaterial | null = null;
  let hockeyLampLeftTimer = 0;
  let hockeyLampRightTimer = 0;

  if (!ceremonyMode && sportId === 'ice_hockey') {
    const halfL = spec.length * 0.5;
    // Measure the actual rink end dasher boards (`M_Boards`) so each goal beacon mounts solidly
    // onto the top rail of the end boards behind the glass (NEVER floating mid-air behind the net!).
    const boardsBox = new THREE.Box3();
    const tmpBoardBox = new THREE.Box3();
    model.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const matNames = mats.map((mt) => mt?.name ?? '').join(' ');
      if (/M_Boards/i.test(matNames) || /dasher|rink_?board/i.test(m.name)) {
        tmpBoardBox.setFromObject(m);
        if (!tmpBoardBox.isEmpty()) boardsBox.union(tmpBoardBox);
      }
    });

    const boardTopY =
      !boardsBox.isEmpty() && boardsBox.max.y >= 0.85 && boardsBox.max.y <= 1.65
        ? boardsBox.max.y
        : 1.08;
    const beaconX =
      !boardsBox.isEmpty() && boardsBox.max.x >= halfL - 0.5 && boardsBox.max.x <= halfL + 1.2
        ? boardsBox.max.x - 0.06
        : halfL + 0.08;

    // Realistic NHL/IIHF goal light (~16cm red beacon dome + housing + steel mounting post anchored into board top)
    const postH = 0.28;
    const postGeo = new THREE.CylinderGeometry(0.022, 0.028, postH, 8);
    const baseGeo = new THREE.CylinderGeometry(0.092, 0.098, 0.045, 12);
    const lampGeo = new THREE.CylinderGeometry(0.072, 0.084, 0.12, 12);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.45,
      metalness: 0.5,
    });
    hockeyLampLeft = new THREE.MeshStandardMaterial({
      color: '#450A0A',
      emissive: new THREE.Color('#FF1E1E'),
      emissiveIntensity: 0.08,
      roughness: 0.2,
    });
    hockeyLampRight = hockeyLampLeft.clone();

    const makeGoalBeacon = (x: number, mat: THREE.MeshStandardMaterial) => {
      const beacon = new THREE.Group();
      // Post extends 0.10m below `boardTopY` into the end dasher cap so there is zero gap from any camera angle
      const post = new THREE.Mesh(postGeo, baseMat);
      post.position.y = postH * 0.5 - 0.1;
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = postH - 0.08;
      const dome = new THREE.Mesh(lampGeo, mat);
      dome.position.y = postH;
      beacon.add(post, base, dome);
      beacon.position.set(x, boardTopY, 0);
      return beacon;
    };

    root.add(makeGoalBeacon(-beaconX, hockeyLampLeft), makeGoalBeacon(beaconX, hockeyLampRight));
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

  const seatLayout = await sampleSeatsFromCustomArenaAsync(
    model,
    sportId,
    spec,
    ceremonyMode,
    isDisposed
  );
  if (isDisposed?.()) {
    embeddedWaterPool?.dispose();
    scoreboardCtrl.texture.dispose();
    disposeArena(root);
    return null;
  }

  // Freeze static stadium/arena transforms so Three.js skips redundant per-frame matrix recomputation on mobile
  root.updateMatrixWorld(true);
  model.traverse((obj) => {
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  });

  const tmpCamToCourt = new THREE.Vector3();
  const tmpCamToJumbo = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  let animClock = 0;

  return {
    root,
    spec,
    seatLayout,
    updateScoreboard: (data: ScoreboardData) => scoreboardCtrl.update(data),
    updateWaterRipples: (timeSec: number, dt: number, ripples?: WaterRippleSource[]) => {
      embeddedWaterPool?.update(timeSec, dt, ripples);
    },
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

      if (spec.isIndoor && camera) {
        const hideRoof = cameraMode === 'tactical' || camera.position.y >= roofHideY;
        overheadRoofNodes.forEach((node) => {
          node.visible = !hideRoof;
        });

        if (arenaJumbotron) {
          if (cameraMode === 'tactical' || camera.position.y >= jumbotronPos.y - 2.0) {
            arenaJumbotron.visible = false;
          } else {
            tmpCamToCourt.set(0, 1.0, 0).sub(camera.position);
            tmpCamToJumbo.copy(jumbotronPos).sub(camera.position);
            const courtDist = tmpCamToCourt.length();
            const jumboDist = tmpCamToJumbo.length();
            let blocksView = false;
            if (jumboDist < courtDist * 1.1 && jumboDist > 0.1) {
              tmpProj.copy(jumbotronPos).project(camera);
              const inFrustum =
                Math.abs(tmpProj.x) < 0.96 && Math.abs(tmpProj.y) < 0.96 && tmpProj.z > -1 && tmpProj.z < 1;
              if (inFrustum && tmpProj.y < 0.65) {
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
      if (embeddedWaterPool) {
        if (embeddedWaterPool.group.parent) {
          embeddedWaterPool.group.parent.remove(embeddedWaterPool.group);
        }
        embeddedWaterPool.dispose();
        embeddedWaterPool = null;
      }
      scoreboardCtrl.texture.dispose();
      disposeArena(root);
    },
  };
}
