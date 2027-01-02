import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getFormationPreset } from '../../engine/tactics';
import {
  findBestClip,
  instantiateNormalizedPlayer,
  pickSquadModelEntries,
  preloadPlayerModels,
} from '../../three/playerAssetManager';
import { createReal3DInstancedCrowd, mountReal3DGrandstands, type GrandstandLayoutData } from '../../three/crowd3D';
import {
  CUSTOM_ARENA_SPECS,
  loadCustomArena,
  resolveOutdoorTimeOfDay,
  type CustomArenaHandle,
  type OutdoorTimeOfDay,
  type TennisSurfacePreset,
} from '../../three/customArenaLoader';
import {
  attachWebGLContextGuards,
  compileSceneSafe,
  createConfiguredGltfLoader,
  createStudioEnvironment,
  getDeveloperModeEnabled,
  getGraphicsQuality,
  getPerfDebugEnabled,
  isLikelyMobileDevice,
  makeContactShadow,
  markSharedAsset,
  subscribeDeveloperMode,
  subscribePerfDebug,
  yieldToMainFrame,
} from '../../three/renderCore';
import {
  getSharedBoundClip,
  loadSportAnimationClips,
  resolveSportActionClip,
  SportPlayerAnimator,
  type SportActionState,
} from '../../three/sportPlayerAnimator';
import {
  clampGoaliePosition3D,
  computeGoalieOpenPlayTarget3D,
  computeGoalieShotDefenseTarget3D,
  getSportGoalieZone3D,
} from '../../three/goalieZone';
import {
  mountArenaJumbotron3D,
  mountBasketballHoops3D,
  mountSportGoals3D,
  type StadiumFixtureHandle,
} from '../../three/stadiumFixtures';
import { createWaterPoloPool3D, type WaterPool3DHandle, type WaterRippleSource } from '../../three/waterPool3D';
import { getCameraShakeEnabled, subscribeCameraShake } from '../../services/feedbackBus';
import { telemetryService } from '../../services/telemetryService';
import type { MatchEvent, SportId, StadiumThemeId, TacticStyle } from '../../types/game';

export type CameraMode = 'broadcast' | 'tactical' | 'endzone' | 'close';

// Session-wide parsed GLTF cache so /models/*.glb files load ONCE and clone instantaneously every match
const sharedGltfLoader = createConfiguredGltfLoader();
const gltfCache = new Map<string, Promise<GLTF>>();

function loadCachedGltf(url: string): Promise<GLTF> {
  const existing = gltfCache.get(url);
  if (existing) return existing;
  const promise = new Promise<GLTF>((resolve, reject) => {
    sharedGltfLoader.load(url, resolve, undefined, (err) => {
      gltfCache.delete(url);
      reject(err);
    });
  });
  gltfCache.set(url, promise);
  return promise;
}

// Persistent IndexedDB store for user-selected custom .glb files (survives match close & browser reload)
const CUSTOM_GLB_DB = 'fm-custom-glb-cache-v1';
const CUSTOM_GLB_STORE = 'models';
const CUSTOM_GLB_KEY = 'athlete_custom';
let cachedCustomBlobUrl: string | null = null;
let customGlbLookupPromise: Promise<string | null> | null = null;

function openGlbDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(CUSTOM_GLB_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(CUSTOM_GLB_STORE)) {
          req.result.createObjectStore(CUSTOM_GLB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function persistCustomGlb(buffer: ArrayBuffer): Promise<void> {
  const db = await openGlbDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CUSTOM_GLB_STORE, 'readwrite');
      tx.objectStore(CUSTOM_GLB_STORE).put(buffer, CUSTOM_GLB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function getPersistedCustomGlbUrl(): Promise<string | null> {
  if (cachedCustomBlobUrl) return Promise.resolve(cachedCustomBlobUrl);
  if (customGlbLookupPromise) return customGlbLookupPromise;
  customGlbLookupPromise = (async () => {
    const db = await openGlbDb();
    if (!db) return null;
    const buffer = await new Promise<ArrayBuffer | null>((resolve) => {
      try {
        const tx = db.transaction(CUSTOM_GLB_STORE, 'readonly');
        const req = tx.objectStore(CUSTOM_GLB_STORE).get(CUSTOM_GLB_KEY);
        req.onsuccess = () => resolve((req.result as ArrayBuffer | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (!buffer) return null;
    cachedCustomBlobUrl = URL.createObjectURL(new Blob([buffer], { type: 'model/gltf-binary' }));
    return cachedCustomBlobUrl;
  })();
  return customGlbLookupPromise;
}

interface Match3DSceneProps {
  sportId: SportId;
  homeColor: string;
  homeSecondaryColor?: string;
  awayColor: string;
  homeTeamName?: string;
  awayTeamName?: string;
  homeScore?: number;
  awayScore?: number;
  clockLabel?: string;
  isFinished?: boolean;
  userIsHome: boolean;
  userTactic: TacticStyle;
  userFormation?: string;
  activeShout?: 'push_forward' | 'tighten_up' | 'demand_more' | 'calm_control' | null;
  cameraMode: CameraMode;
  cameraZoom?: number;
  theme: StadiumThemeId;
  timeOfDay?: OutdoorTimeOfDay;
  tennisSurface?: TennisSurfacePreset;
  latestEvent: MatchEvent | null;
  sidesSwapped?: boolean;
  isPlaying: boolean;
  playbackSpeed?: number;
  onLowFpsDetected?: () => void;
  onWebGLFallbackTo2D?: (reason: 'context_lost' | 'init_error') => void;
  suppressLoadingOverlay?: boolean;
}

interface VenueDimensions {
  length: number;
  width: number;
  playersPerSide: number;
  ballRadius: number;
  ballColor: number;
  hasNetCenter: boolean;
  hasHoops: boolean;
  hasGoals: boolean;
  isPool: boolean;
  isIce: boolean;
  isIndoor: boolean;
}

function getVenueDimensions(sportId: SportId): VenueDimensions {
  const spec = CUSTOM_ARENA_SPECS[sportId];
  switch (sportId) {
    case 'basketball':
      return { length: spec.length, width: spec.width, playersPerSide: 5, ballRadius: 0.145, ballColor: 0xea580c, hasNetCenter: false, hasHoops: true, hasGoals: false, isPool: false, isIce: false, isIndoor: true };
    case 'volleyball':
      return { length: spec.length, width: spec.width, playersPerSide: 6, ballRadius: 0.125, ballColor: 0xfef08a, hasNetCenter: true, hasHoops: false, hasGoals: false, isPool: false, isIce: false, isIndoor: true };
    case 'handball':
      return { length: spec.length, width: spec.width, playersPerSide: 7, ballRadius: 0.11, ballColor: 0xf59e0b, hasNetCenter: false, hasHoops: false, hasGoals: true, isPool: false, isIce: false, isIndoor: true };
    case 'water_polo':
      return { length: spec.length, width: spec.width, playersPerSide: 7, ballRadius: 0.125, ballColor: 0xfacc15, hasNetCenter: false, hasHoops: false, hasGoals: true, isPool: true, isIce: false, isIndoor: true };
    case 'tennis':
      return { length: spec.length, width: spec.width, playersPerSide: 2, ballRadius: 0.075, ballColor: 0xbef264, hasNetCenter: true, hasHoops: false, hasGoals: false, isPool: false, isIce: false, isIndoor: false };
    case 'ice_hockey':
      return { length: spec.length, width: spec.width, playersPerSide: 6, ballRadius: 0.11, ballColor: 0x0f172a, hasNetCenter: false, hasHoops: false, hasGoals: true, isPool: false, isIce: true, isIndoor: true };
    default:
      return { length: spec.length, width: spec.width, playersPerSide: 11, ballRadius: 0.18, ballColor: 0xffffff, hasNetCenter: false, hasHoops: false, hasGoals: true, isPool: false, isIce: false, isIndoor: false };
  }
}

const highResSurfaceCache = new Map<string, THREE.CanvasTexture>();
let cachedLedBoardTex: THREE.CanvasTexture | null = null;

/**
 * Ultra-crisp 4K (4096x2048 when GPU supports it, else 2048x1024) procedural PBR playing-surface
 * texture with true sRGB color space, max anisotropic filtering, fine maple hardwood planks,
 * mowed stadium turf grain, aquatic caustics, clay grit, or brushed ice.
 * Cached (bounded LRU of 2) so repeated matches open instantaneously without redrawing 4K Canvas2D.
 */
function createHighResSurfaceTexture(
  sportId: SportId,
  homeColor: string,
  maxTexSize = 4096,
  maxAniso = 16
): THREE.CanvasTexture {
  const hiRes = maxTexSize >= 4096;
  const cacheKey = `${sportId}_${homeColor}_${hiRes ? '4k' : '2k'}`;
  const cached = highResSurfaceCache.get(cacheKey);
  if (cached) {
    // Refresh LRU recency
    highResSurfaceCache.delete(cacheKey);
    highResSurfaceCache.set(cacheKey, cached);
    return cached;
  }

  const scale = hiRes ? 2 : 1;
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  if (sportId === 'basketball') {
    // Rich varnished Olympic / EuroLeague maple hardwood floor planks
    ctx.fillStyle = '#C98F4F';
    ctx.fillRect(0, 0, w, h);
    const plankH = 14;
    for (let row = 0; row * plankH < h; row++) {
      const y = row * plankH;
      const offset = ((row * 73) % 180) - 180;
      for (let px = offset; px < w; px += 190) {
        const seed = Math.abs(Math.sin(row * 12.9898 + px * 78.233) * 43758.5453) % 1;
        const lum = Math.round(186 + (seed - 0.5) * 32);
        const r = Math.min(235, lum + 18);
        const g = Math.min(185, Math.round(lum * 0.75));
        const b = Math.min(125, Math.round(lum * 0.43));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(px, y, 189, plankH - 0.8);
        // Subtle fine longitudinal maple wood grain
        ctx.strokeStyle = seed > 0.5 ? 'rgba(110, 56, 16, 0.11)' : 'rgba(255, 232, 195, 0.1)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(px + 4, y + plankH * 0.35);
        ctx.lineTo(px + 184, y + plankH * 0.42);
        ctx.moveTo(px + 8, y + plankH * 0.72);
        ctx.lineTo(px + 180, y + plankH * 0.68);
        ctx.stroke();
        // Crisp plank end-joint bevel
        ctx.fillStyle = 'rgba(78, 38, 10, 0.24)';
        ctx.fillRect(px + 188.2, y, 1.2, plankH);
      }
      ctx.fillStyle = 'rgba(84, 42, 12, 0.16)';
      ctx.fillRect(0, y + plankH - 0.9, w, 0.9);
    }

    // Subtle courtside dark-stained apron border outside playing lines
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillRect(0, h - 46, w, 46);
    ctx.fillRect(0, 46, 52, h - 92);
    ctx.fillRect(w - 52, 46, 52, h - 92);

    // Rich club-colored painted keys & center jump circle
    ctx.fillStyle = homeColor;
    ctx.globalAlpha = 0.78;
    ctx.fillRect(54, h * 0.31, 310, h * 0.38);
    ctx.fillRect(w - 364, h * 0.31, 310, h * 0.38);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Crisp white FIBA/NBA court markings
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 7;
    ctx.strokeRect(54, 48, w - 108, h - 96);
    ctx.strokeRect(54, h * 0.31, 310, h * 0.38);
    ctx.strokeRect(w - 364, h * 0.31, 310, h * 0.38);
    ctx.beginPath();
    ctx.moveTo(w / 2, 48);
    ctx.lineTo(w / 2, h - 48);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
    ctx.stroke();

    // 3PT arcs with tangent-matched straight corner-three wings, free-throw circles, restricted-area arcs & lane marks
    const arcR = 332;
    const cornerYOff = Math.round(Math.sin(Math.PI * 0.44) * arcR); // exact Y tangent (326px) so corners connect cleanly!
    const leftArcStartX = 135 + Math.cos(Math.PI * 0.44) * arcR;
    ctx.beginPath();
    ctx.moveTo(54, h / 2 - cornerYOff);
    ctx.lineTo(leftArcStartX, h / 2 - cornerYOff);
    ctx.arc(135, h / 2, arcR, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.lineTo(54, h / 2 + cornerYOff);
    ctx.stroke();

    const rightArcStartX = w - 135 - Math.cos(Math.PI * 0.44) * arcR;
    ctx.beginPath();
    // Canvas 2D Y-down clockwise arc from 0.56*PI (bottom) -> PI (left apex) -> 1.44*PI (top)
    ctx.moveTo(w - 54, h / 2 + cornerYOff);
    ctx.lineTo(rightArcStartX, h / 2 + cornerYOff);
    ctx.arc(w - 135, h / 2, arcR, Math.PI * 0.56, Math.PI * 1.44);
    ctx.lineTo(w - 54, h / 2 - cornerYOff);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(364, h / 2, 95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 364, h / 2, 95, 0, Math.PI * 2);
    ctx.stroke();

    // Restricted-area charge arcs right beneath both hoops + free-throw lane tick marks
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(130, h / 2, 68, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 130, h / 2, 68, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    for (const hx of [165, 220, 270, 315]) {
      for (const hy of [h * 0.31 - 14, h * 0.69]) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(hx, hy, 7, 14);
        ctx.fillRect(w - hx - 7, hy, 7, 14);
      }
    }
  } else if (sportId === 'water_polo') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0369A1');
    grad.addColorStop(0.5, '#0EA5E9');
    grad.addColorStop(1, '#0284C7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Subtle aquatic caustic shimmer lines
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.2)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 42; i++) {
      ctx.beginPath();
      ctx.ellipse((i * 197) % w, (i * 131) % h, 90, 28, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 6;
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(40, (h / 6) * i);
      ctx.lineTo(w - 40, (h / 6) * i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(210, 30);
    ctx.lineTo(210, h - 30);
    ctx.moveTo(w - 210, 30);
    ctx.lineTo(w - 210, h - 30);
    ctx.stroke();
    ctx.strokeStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(450, 30);
    ctx.lineTo(450, h - 30);
    ctx.moveTo(w - 450, 30);
    ctx.lineTo(w - 450, h - 30);
    ctx.stroke();
  } else if (sportId === 'ice_hockey') {
    ctx.fillStyle = '#E6F0FA';
    ctx.fillRect(0, 0, w, h);
    // Subtle skate-blade ice texture
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 160; i++) {
      const sx = (i * 173) % w;
      const sy = (i * 97) % h;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 65, sy + ((i % 2) * 16 - 8));
      ctx.stroke();
    }
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(w / 2, 36);
    ctx.lineTo(w / 2, h - 36);
    ctx.stroke();
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(w * 0.34, 36);
    ctx.lineTo(w * 0.34, h - 36);
    ctx.moveTo(w * 0.66, 36);
    ctx.lineTo(w * 0.66, h - 36);
    ctx.stroke();
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 6;
    const circles: [number, number][] = [
      [w / 2, h / 2],
      [w * 0.2, h * 0.28],
      [w * 0.2, h * 0.72],
      [w * 0.8, h * 0.28],
      [w * 0.8, h * 0.72],
    ];
    for (const [cx, cy] of circles) {
      ctx.beginPath();
      ctx.arc(cx, cy, 108, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Red goal lines aligned with the compact 3D NHL/IIHF goals & blue creases
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(135, 36);
    ctx.lineTo(135, h - 36);
    ctx.moveTo(w - 135, 36);
    ctx.lineTo(w - 135, h - 36);
    ctx.stroke();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.44)';
    ctx.beginPath();
    ctx.arc(135, h / 2, 74, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w - 135, h / 2, 74, Math.PI / 2, -Math.PI / 2);
    ctx.fill();
  } else if (sportId === 'tennis') {
    ctx.fillStyle = '#1E40AF';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#C25934';
    ctx.fillRect(110, 88, w - 220, h - 176);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.strokeRect(110, 88, w - 220, h - 176);
    ctx.strokeRect(110, 188, w - 220, h - 376);
    ctx.beginPath();
    ctx.moveTo(w / 2, 88);
    ctx.lineTo(w / 2, h - 88);
    ctx.moveTo(w * 0.28, 188);
    ctx.lineTo(w * 0.28, h - 188);
    ctx.moveTo(w * 0.72, 188);
    ctx.lineTo(w * 0.72, h - 188);
    ctx.moveTo(w * 0.28, h / 2);
    ctx.lineTo(w * 0.72, h / 2);
    ctx.stroke();
  } else if (sportId === 'volleyball') {
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#D97706';
    ctx.fillRect(140, 100, w - 280, h - 200);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.strokeRect(140, 100, w - 280, h - 200);
    ctx.beginPath();
    ctx.moveTo(w / 2, 100);
    ctx.lineTo(w / 2, h - 100);
    ctx.moveTo(w * 0.36, 100);
    ctx.lineTo(w * 0.36, h - 100);
    ctx.moveTo(w * 0.64, 100);
    ctx.lineTo(w * 0.64, h - 100);
    ctx.stroke();
  } else if (sportId === 'handball') {
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(64, 56, w - 128, h - 112);
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.arc(64, h / 2, 230, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w - 64, h / 2, 230, Math.PI / 2, -Math.PI / 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.strokeRect(64, 56, w - 128, h - 112);
    ctx.beginPath();
    ctx.moveTo(w / 2, 56);
    ctx.lineTo(w / 2, h - 56);
    ctx.stroke();
  } else {
    // Ultra-crisp Champions League style mowed stadium pitch
    const stripes = 18;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#166534' : '#197A3E';
      ctx.fillRect((w / stripes) * i, 0, w / stripes + 2, h);
    }
    // Cross-cut mowing sheen + organic turf grain
    for (let r = 0; r < 10; r++) {
      ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(0, (h / 10) * r, w, h / 10);
    }
    // Subtle wear in goalmouths
    const wearL = ctx.createRadialGradient(110, h / 2, 10, 110, h / 2, 120);
    wearL.addColorStop(0, 'rgba(133, 105, 58, 0.25)');
    wearL.addColorStop(1, 'rgba(133, 105, 58, 0)');
    ctx.fillStyle = wearL;
    ctx.fillRect(0, h * 0.3, 250, h * 0.4);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 7;
    ctx.strokeRect(68, 54, w - 136, h - 108);
    ctx.beginPath();
    ctx.moveTo(w / 2, 54);
    ctx.lineTo(w / 2, h - 54);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 134, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 10, 0, Math.PI * 2);
    ctx.fill();

    // Penalty & 6-yard boxes + D-arcs + penalty spots
    ctx.strokeRect(68, h * 0.22, 270, h * 0.56);
    ctx.strokeRect(w - 338, h * 0.22, 270, h * 0.56);
    ctx.strokeRect(68, h * 0.36, 105, h * 0.28);
    ctx.strokeRect(w - 173, h * 0.36, 105, h * 0.28);
    ctx.beginPath();
    ctx.arc(255, h / 2, 118, -0.68, 0.68);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 255, h / 2, 118, Math.PI - 0.68, Math.PI + 0.68);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(255, h / 2, 8, 0, Math.PI * 2);
    ctx.arc(w - 255, h / 2, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  markSharedAsset(tex);
  highResSurfaceCache.set(cacheKey, tex);
  if (highResSurfaceCache.size > 2) {
    const oldestKey = highResSurfaceCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldestTex = highResSurfaceCache.get(oldestKey);
      highResSurfaceCache.delete(oldestKey);
      oldestTex?.dispose();
    }
  }
  return tex;
}

function createLedBoardTexture(maxAniso = 16): THREE.CanvasTexture {
  if (cachedLedBoardTex) return cachedLedBoardTex;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#050B16';
  ctx.fillRect(0, 0, 2048, 160);

  // Crisp broadcast LED sponsor panels strictly in vibrant Blue, Yellow, Green, and White!
  const banners = [
    {
      bgA: '#1D4ED8',
      bgB: '#2563EB',
      fg: '#FFFFFF',
      accent: '#FACC15',
      tag: 'OFFICIAL PARTNER',
      text: 'FRANCHISE MANAGER PRO',
    },
    {
      bgA: '#EAB308',
      bgB: '#FACC15',
      fg: '#0F172A',
      accent: '#1D4ED8',
      tag: 'GLOBAL AIRLINES',
      text: 'EUROAIRWAYS • FLY FIRST',
    },
    {
      bgA: '#047857',
      bgB: '#10B981',
      fg: '#FFFFFF',
      accent: '#FEF08A',
      tag: 'ARENA TECH',
      text: 'HELIOS FINTECH ARENA',
    },
    {
      bgA: '#FFFFFF',
      bgB: '#E2E8F0',
      fg: '#0F172A',
      accent: '#1D4ED8',
      tag: 'PRO GEAR',
      text: 'METROSPORT ATHLETICS',
    },
  ];
  const segW = 2048 / banners.length;
  banners.forEach((b, i) => {
    const x0 = i * segW;
    const grad = ctx.createLinearGradient(x0, 0, x0 + segW, 160);
    grad.addColorStop(0, b.bgA);
    grad.addColorStop(1, b.bgB);
    ctx.fillStyle = grad;
    ctx.fillRect(x0 + 6, 12, segW - 12, 136);

    // Crisp diagonal broadcast graphic stripe
    ctx.fillStyle = b.accent;
    ctx.beginPath();
    ctx.moveTo(x0 + 18, 12);
    ctx.lineTo(x0 + 54, 12);
    ctx.lineTo(x0 + 30, 148);
    ctx.lineTo(x0 + 6, 148);
    ctx.closePath();
    ctx.fill();

    // Subtle top/bottom LED bezel trim
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x0 + 6, 12, segW - 12, 4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(x0 + 6, 142, segW - 12, 6);

    // Small tag eyebrow + bold broadcast sponsor wordmark
    ctx.fillStyle = b.fg;
    ctx.globalAlpha = 0.78;
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.tag, x0 + segW / 2 + 12, 44);
    ctx.globalAlpha = 1;
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillText(b.text, x0 + segW / 2 + 12, 98);
  });

  // Subtle LED cabinet module seam lines
  ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
  for (let s = 0; s < 2048; s += 256) {
    ctx.fillRect(s - 2, 0, 4, 160);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = Math.min(16, maxAniso);
  markSharedAsset(tex);
  cachedLedBoardTex = tex;
  return tex;
}

type AnimState =
  | 'idle'
  | 'jog'
  | 'run'
  | 'dribble'
  | 'pass'
  | 'shoot'
  | 'tackle'
  | 'celebrate'
  | 'gk_idle'
  | 'gk_save';

interface ArticulatedPlayer {
  root: THREE.Group;
  fallbackGroup: THREE.Group;
  modelRoot: THREE.Object3D | null;
  racketHolder: THREE.Group | null;
  helmetHolder?: THREE.Group | null;
  headBone?: THREE.Object3D | null;
  rightHandBone?: THREE.Object3D | null;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  actionPools: Partial<Record<AnimState, THREE.AnimationAction[]>>;
  activeAction: THREE.AnimationAction | null;
  currentAnim: AnimState | null;
  actionLockUntilMs: number;
  lockedState: AnimState | null;
  swingImpulse: number;
  isGk: boolean;
  isLibero: boolean;
  playerIdx: number;
  baseX: number;
  baseZ: number;
  isHome: boolean;
  phase: number;
  prevX: number;
  prevZ: number;
  vx: number;
  vz: number;
  kickoffX: number;
  kickoffZ: number;
}

type SimPlayer = ArticulatedPlayer;

/**
 * Picks a high-contrast official Volleyball Libero jersey color that stands out cleanly
 * against both Home and Away team kits (and differs between Home Libero and Away Libero).
 */
function pickLiberoKitColor(homeHex: string, awayHex: string, isHome: boolean): string {
  const candidates = isHome
    ? ['#F8FAFC', '#FACC15', '#22D3EE', '#EC4899', '#84CC16']
    : ['#18181B', '#22D3EE', '#84CC16', '#F8FAFC', '#FACC15'];
  const cH = new THREE.Color(homeHex);
  const cA = new THREE.Color(awayHex);
  let best = candidates[0];
  let bestScore = -1;
  for (const hex of candidates) {
    const c = new THREE.Color(hex);
    const dH = Math.hypot(c.r - cH.r, c.g - cH.g, c.b - cH.b);
    const dA = Math.hypot(c.r - cA.r, c.g - cA.g, c.b - cA.b);
    const score = Math.min(dH, dA);
    if (score > bestScore) {
      bestScore = score;
      best = hex;
    }
  }
  return best;
}

const SKIN_TONES = [0xf2c9a0, 0xe0ac7e, 0xc68652, 0x8d5524, 0xf7d8ba];
const HAIR_TONES = [0x1e1b18, 0x4a3525, 0x7c532d, 0xd4a96a, 0x111827];

/**
 * Lightweight procedural 3D Tennis Racket (~60 tris) attached cleanly to right hand / forearm.
 */
function create3DTennisRacket(accentHex: string): THREE.Group {
  const racket = new THREE.Group();
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78 });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.28,
    metalness: 0.45,
  });
  const stringMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.42,
    wireframe: true,
    side: THREE.DoubleSide,
  });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 8), gripMat);
  handle.position.y = 0.12;
  racket.add(handle);

  const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.14, 6), frameMat);
  throat.position.y = 0.29;
  racket.add(throat);

  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.015, 8, 20), frameMat);
  hoop.scale.set(0.84, 1.15, 1);
  hoop.position.y = 0.52;
  racket.add(hoop);

  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.148, 12), stringMat);
  strings.scale.set(0.84, 1.15, 1);
  strings.position.y = 0.52;
  racket.add(strings);

  return racket;
}

function create3DHockeyHelmet(teamHex: string, isGoalie: boolean): THREE.Group {
  const helmet = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(teamHex),
    roughness: 0.28,
    metalness: 0.22,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.52,
    metalness: 0.15,
  });

  // Snug curved pro hockey helmet shell sized directly to 1.88m Mixamo athlete heads
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.122, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64),
    shellMat
  );
  dome.scale.set(0.95, 1.0, 1.1);
  dome.position.set(0, 0.016, -0.004);
  helmet.add(dome);

  // Side ear-guard shells & rear occipital guard
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.088, 0.088), shellMat);
    ear.position.set(side * 0.108, -0.016, -0.008);
    helmet.add(ear);
  }
  const backGuard = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.082, 0.032), trimMat);
  backGuard.position.set(0, -0.024, -0.118);
  helmet.add(backGuard);

  if (isGoalie) {
    // Contoured goalie chin shield + steel cat-eye face cage
    const chin = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.068, 0.06), shellMat);
    chin.position.set(0, -0.08, 0.1);
    helmet.add(chin);

    const cageMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.22,
      metalness: 0.85,
    });
    for (let i = -1; i <= 1; i++) {
      const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.098, 6), cageMat);
      vBar.position.set(i * 0.034, -0.024, 0.128);
      helmet.add(vBar);
    }
    for (const hy of [-0.044, -0.012]) {
      const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.115, 6), cageMat);
      hBar.rotation.z = Math.PI / 2;
      hBar.position.set(0, hy, 0.128);
      helmet.add(hBar);
    }
  } else {
    // Sleek polycarbonate half-visor across eyes
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.46,
      roughness: 0.12,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.056, 14, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
      visorMat
    );
    visor.position.set(0, -0.01, 0.01);
    helmet.add(visor);
  }
  return helmet;
}

function create3DHockeyStick(teamHex: string, isGoalie: boolean): THREE.Group {
  const stick = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.32,
  });
  const tapeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.78,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(teamHex),
    roughness: 0.35,
  });

  // Composite shaft extending cleanly down from palm grip (y = 0) to ice blade (y = -1.14)
  const shaftLen = 1.28;
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, shaftLen, 0.024),
    shaftMat
  );
  shaft.position.set(0, -shaftLen * 0.5 + 0.14, 0);
  stick.add(shaft);

  // White grip tape right at palm origin (y = 0) & team-colored accent wrap
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.028), tapeMat);
  grip.position.set(0, 0.04, 0);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.16, 0.026), accentMat);
  band.position.set(0, -0.44, 0);
  stick.add(grip, band);

  if (isGoalie) {
    // Wider flat goalie blocker paddle along lower shaft
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.48, 0.03), tapeMat);
    paddle.position.set(0, -0.84, 0);
    stick.add(paddle);
  }

  // Curved taped hockey blade leveled flat along the ice when shaft leans forward
  const bladeLen = isGoalie ? 0.4 : 0.32;
  const bladeH = isGoalie ? 0.105 : 0.08;
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, bladeH, bladeLen),
    tapeMat
  );
  blade.position.set(0, -1.12, bladeLen * 0.46);
  blade.rotation.set(0.52, -0.18, 0);
  stick.add(blade);

  return stick;
}

/**
 * Smooth sculpted anatomical silhouette (CapsuleGeometry limbs & tapered athletic torso)
 * with broadcast base halo. Automatically swapped for rigged GLB humans when /models/athlete.glb is present.
 */
function buildArticulatedAthlete(
  kitHex: string,
  shortHex: string,
  idx: number,
  isPool: boolean,
  isTennis: boolean,
  isIce = false,
  isGk = false
): Omit<
  ArticulatedPlayer,
  'baseX' | 'baseZ' | 'isHome' | 'phase' | 'prevX' | 'prevZ' | 'isGk' | 'isLibero' | 'playerIdx'
> {
  const root = new THREE.Group();
  const fallbackGroup = new THREE.Group();
  // Keep capsule placeholder hidden while rigged Mixamo GLB athletes load; revealed only on offline fallback
  fallbackGroup.visible = false;
  root.add(fallbackGroup);

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(kitHex),
    roughness: 0.36,
    metalness: 0.08,
  });
  const shortMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shortHex),
    roughness: 0.45,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: SKIN_TONES[idx % SKIN_TONES.length],
    roughness: 0.52,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: HAIR_TONES[idx % HAIR_TONES.length],
    roughness: 0.65,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32, metalness: 0.2 });

  // Ground shadow handled by soft radial makeContactShadow on GLB mount (skipped on water)
  if (!isPool) {
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.48, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    fallbackGroup.add(shadow);
  }

  // Smooth tapered athletic torso & shoulders (half-submerged cleanly for Water Polo!)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 8, 16), isPool ? skinMat : jerseyMat);
  torso.scale.set(1.18, 1, 0.78);
  torso.position.y = isPool ? -0.14 : 1.18;
  torso.castShadow = !isPool;
  fallbackGroup.add(torso);

  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.36, 6, 12), isPool ? skinMat : jerseyMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.y = isPool ? 0.06 : 1.41;
  shoulders.castShadow = !isPool;
  fallbackGroup.add(shoulders);

  // Pelvis / Shorts (submerged underwater for Water Polo)
  const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.32, 16), isPool ? jerseyMat : shortMat);
  shorts.scale.set(1.08, 1, 0.8);
  shorts.position.y = isPool ? -0.52 : 0.78;
  shorts.castShadow = !isPool;
  fallbackGroup.add(shorts);

  // Neck + Smooth Sculpted Head + Hair/Water Polo Cap/Hockey Helmet
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 12), skinMat);
  neck.position.y = isPool ? 0.18 : 1.54;
  fallbackGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 16), skinMat);
  head.scale.set(0.92, 1.06, 0.96);
  head.position.y = isPool ? 0.36 : 1.74;
  head.castShadow = true;
  fallbackGroup.add(head);

  if (isIce) {
    const helmet = create3DHockeyHelmet(kitHex, isGk);
    helmet.scale.setScalar(1.38);
    helmet.position.set(0, 1.78, 0);
    fallbackGroup.add(helmet);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      isPool ? jerseyMat : hairMat
    );
    hair.scale.set(0.94, 1.04, 0.98);
    hair.position.y = isPool ? 0.38 : 1.77;
    fallbackGroup.add(hair);
  }

  // Smooth Capsule Legs + Boots (fully underwater for Water Polo)
  const legGeo = new THREE.CapsuleGeometry(0.088, 0.46, 6, 12);
  const leftLeg = new THREE.Mesh(legGeo, isPool ? skinMat : bootMat);
  leftLeg.position.set(-0.13, isPool ? -0.82 : 0.34, 0);
  leftLeg.castShadow = !isPool;
  const rightLeg = new THREE.Mesh(legGeo, isPool ? skinMat : bootMat);
  rightLeg.position.set(0.13, isPool ? -0.82 : 0.34, 0);
  rightLeg.castShadow = !isPool;
  fallbackGroup.add(leftLeg, rightLeg);

  // Smooth Capsule Arms
  const armGeo = new THREE.CapsuleGeometry(0.068, 0.42, 6, 10);
  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-0.34, isPool ? -0.02 : 1.15, 0);
  const rightArm = new THREE.Mesh(armGeo, skinMat);
  rightArm.position.set(0.34, isPool ? -0.02 : 1.15, 0);
  fallbackGroup.add(leftArm, rightArm);

  let racketHolder: THREE.Group | null = null;
  if (isTennis) {
    racketHolder = create3DTennisRacket(kitHex);
    racketHolder.position.set(0.05, -0.22, 0.16);
    racketHolder.rotation.set(Math.PI * 0.38, 0, -0.18);
    rightArm.add(racketHolder);
  } else if (isIce) {
    racketHolder = create3DHockeyStick(kitHex, isGk);
    racketHolder.position.set(0.02, -0.14, 0.22);
    racketHolder.rotation.set(-0.42, 0.12, 0.12);
    rightArm.add(racketHolder);
  }

  return {
    root,
    fallbackGroup,
    modelRoot: null,
    racketHolder,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    mixer: null,
    actionPools: {},
    activeAction: null,
    currentAnim: null,
    actionLockUntilMs: 0,
    lockedState: null,
    swingImpulse: 0,
  };
}

export const Match3DScene: React.FC<Match3DSceneProps> = ({
  sportId,
  homeColor,
  homeSecondaryColor,
  awayColor,
  homeTeamName,
  awayTeamName,
  homeScore = 0,
  awayScore = 0,
  clockLabel = '00:00',
  isFinished = false,
  userIsHome,
  userTactic,
  userFormation,
  activeShout = null,
  cameraMode,
  cameraZoom = 1,
  theme,
  timeOfDay,
  tennisSurface,
  latestEvent,
  sidesSwapped = false,
  isPlaying,
  playbackSpeed = 1,
  onLowFpsDetected,
  onWebGLFallbackTo2D,
  suppressLoadingOverlay = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wipeOverlayRef = useRef<HTMLDivElement | null>(null);
  const perfReadoutRef = useRef<HTMLDivElement | null>(null);
  const [modelUrl, setModelUrl] = useState<string>('/models/athlete.glb');
  const [glbStatus, setGlbStatus] = useState<'checking' | 'loaded' | 'fallback'>('checking');
  const [arenaReady, setArenaReady] = useState<boolean>(false);
  const [loadedAnims, setLoadedAnims] = useState<string[]>([]);
  const [totalClipCount, setTotalClipCount] = useState<number>(0);
  const [devMode, setDevMode] = useState<boolean>(() => getDeveloperModeEnabled());
  const [perfDebugEnabled, setPerfDebugEnabled] = useState<boolean>(() => getPerfDebugEnabled());
  const [perfToggles, setPerfToggles] = useState({
    crowd: true,
    arena: true,
    players: true,
    fx: true,
    lowDpr: false,
  });

  useEffect(() => subscribeDeveloperMode(setDevMode), []);
  useEffect(() => subscribePerfDebug(setPerfDebugEnabled), []);

  const stateRef = useRef({
    userTactic,
    activeShout,
    cameraMode,
    cameraZoom,
    gestureZoom: 1,
    latestEvent,
    sidesSwapped,
    isPlaying,
    isFinished,
    playbackSpeed,
    homeTeamName: homeTeamName ?? 'HOME',
    awayTeamName: awayTeamName ?? 'AWAY',
    homeColor,
    awayColor,
    homeScore,
    awayScore,
    clockLabel,
    eventPulseAt: 0,
    lastEventId: '',
    onLowFpsDetected,
    onWebGLFallbackTo2D,
    perfDebugEnabled: devMode && perfDebugEnabled,
    perfToggles,
  });

  stateRef.current.userTactic = userTactic;
  stateRef.current.activeShout = activeShout;
  stateRef.current.cameraMode = cameraMode;
  if (stateRef.current.cameraZoom !== cameraZoom) {
    stateRef.current.cameraZoom = cameraZoom;
    stateRef.current.gestureZoom = 1;
  }
  stateRef.current.sidesSwapped = sidesSwapped;
  stateRef.current.isPlaying = isPlaying;
  stateRef.current.isFinished = isFinished;
  stateRef.current.playbackSpeed = playbackSpeed;
  stateRef.current.homeTeamName = homeTeamName ?? 'HOME';
  stateRef.current.awayTeamName = awayTeamName ?? 'AWAY';
  stateRef.current.homeColor = homeColor;
  stateRef.current.awayColor = awayColor;
  stateRef.current.homeScore = homeScore;
  stateRef.current.awayScore = awayScore;
  stateRef.current.clockLabel = clockLabel;
  stateRef.current.onLowFpsDetected = onLowFpsDetected;
  stateRef.current.onWebGLFallbackTo2D = onWebGLFallbackTo2D;
  stateRef.current.perfDebugEnabled = devMode && perfDebugEnabled;
  stateRef.current.perfToggles = perfToggles;
  if (latestEvent && latestEvent.id !== stateRef.current.lastEventId) {
    stateRef.current.lastEventId = latestEvent.id;
    stateRef.current.latestEvent = latestEvent;
    stateRef.current.eventPulseAt = performance.now();
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    const arenaSpec = CUSTOM_ARENA_SPECS[sportId];
    const dims = getVenueDimensions(sportId);
    const halfLen = dims.length / 2;
    const halfWid = dims.width / 2;
    const goalieZone = getSportGoalieZone3D(sportId, halfLen, arenaSpec.goalLineInset);

    const scene = new THREE.Scene();
    const bgHex =
      theme === 'champions_gold' ? 0x111224 : theme === 'cyber_arena' ? 0x05131f : 0x080f1d;
    scene.background = new THREE.Color(bgHex);
    scene.fog = arenaSpec.isOutdoor ? null : new THREE.FogExp2(bgHex, 0.0042);

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    // 37° broadcast telephoto lens eliminates wide-angle mobile fisheye and brings players/pitch closer
    const camera = new THREE.PerspectiveCamera(37, width / height, 0.5, 460);
    if (stateRef.current.cameraMode === 'endzone') {
      camera.position.set(
        -(dims.length * 0.5 + arenaSpec.camera.endzoneOffsetX),
        arenaSpec.camera.endzoneY,
        0
      );
      camera.lookAt(sportId === 'tennis' ? -1.4 : 0, sportId === 'tennis' ? 0.6 : 1.05, 0);
    } else {
      camera.position.set(0, arenaSpec.camera.broadcastY, arenaSpec.camera.broadcastZ);
    }

    const isMobileGpu = isLikelyMobileDevice();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isMobileGpu,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      telemetryService.logWebGLInitError('Match3DScene', err);
      telemetryService.logAutoFallbackTo2D('init_error', sportId);
      stateRef.current.onWebGLFallbackTo2D?.('init_error');
      return;
    }

    let contextLostPaused = false;
    const detachContextGuards = attachWebGLContextGuards(renderer, {
      surface: 'Match3DScene',
      sportId,
      restoreTimeoutMs: 2600,
      onContextLost: () => {
        contextLostPaused = true;
      },
      onContextRestored: () => {
        contextLostPaused = false;
        void compileSceneSafe(renderer, scene, camera);
      },
      onFallback: () => {
        if (!disposed) {
          stateRef.current.onWebGLFallbackTo2D?.('context_lost');
        }
      },
    });
    // Mobile DPR capped at 1.0 (Performance) / 1.35 (High); Desktop capped at 1.5
    const baseDpr = Math.min(
      window.devicePixelRatio || 1,
      isMobileGpu ? (getGraphicsQuality() === 'high' ? 1.35 : 1.0) : 1.5
    );
    let appliedLowDpr = stateRef.current.perfToggles.lowDpr;
    renderer.setPixelRatio(appliedLowDpr ? 0.85 : baseDpr);
    renderer.setSize(width, height);
    // Desktop High mode can use realtime player shadow map; mobile stays 100% zero-cost radial contact shadows
    const enableFloorShadows = !isMobileGpu && getGraphicsQuality() === 'high';
    renderer.shadowMap.enabled = enableFloorShadows;
    if (enableFloorShadows) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Single shared PMREM RoomEnvironment for crisp ice/hardwood/water/plexiglass/steel reflections
    const envRT = createStudioEnvironment(renderer, scene, arenaSpec.envIntensity);

    // Broadcast Contrast Lighting (bright focused key on court/pitch, moderate ambient so upper stands recede)
    const outdoorPreset = resolveOutdoorTimeOfDay(theme, timeOfDay);
    const hemi = new THREE.HemisphereLight(
      arenaSpec.isOutdoor && outdoorPreset === 'day'
        ? 0xe0f2fe
        : theme === 'champions_gold'
          ? 0xfef3c7
          : theme === 'cyber_arena'
            ? 0xbae6fd
            : 0xcbd5e1,
      0x020617,
      dims.isIce ? 0.48 : arenaSpec.isIndoor ? 0.36 : outdoorPreset === 'day' ? 0.58 : 0.42
    );
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(
      arenaSpec.isOutdoor && outdoorPreset === 'dusk'
        ? 0xfde68a
        : theme === 'champions_gold'
          ? 0xfde68a
          : theme === 'cyber_arena'
            ? 0x7dd3fc
            : 0xffffff,
      dims.isIce
        ? 1.32
        : dims.isPool
          ? 1.24
          : arenaSpec.isIndoor
            ? 1.38
            : outdoorPreset === 'day'
              ? 1.35
              : 1.15
    );
    sunLight.position.set(arenaSpec.isIndoor ? 8 : 22, arenaSpec.isIndoor ? 34 : 46, arenaSpec.isIndoor ? 12 : 26);
    if (enableFloorShadows) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      const shadowSpan = Math.min(58, Math.max(halfLen, halfWid) + 6);
      sunLight.shadow.camera.left = -shadowSpan;
      sunLight.shadow.camera.right = shadowSpan;
      sunLight.shadow.camera.top = shadowSpan;
      sunLight.shadow.camera.bottom = -shadowSpan;
      sunLight.shadow.camera.near = 4;
      sunLight.shadow.camera.far = 140;
      sunLight.shadow.bias = -0.0006;
    }
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, dims.isIce ? 0.24 : arenaSpec.isIndoor ? 0.22 : 0.28);
    fillLight.position.set(-24, 22, -20);
    scene.add(fillLight);

    // All legacy procedural venue elements live inside `legacyVenueGroup` and are ONLY built lazily
    // if the sport's custom 3D venue GLB (`public/models/all_stadiums_and_arenas/*.glb`) is missing!
    setArenaReady(false);
    setGlbStatus('checking');
    const legacyVenueGroup = new THREE.Group();
    legacyVenueGroup.name = 'LegacyProceduralVenue';
    legacyVenueGroup.visible = false;
    scene.add(legacyVenueGroup);

    const isTennis = sportId === 'tennis';
    const isVolleyball = sportId === 'volleyball';
    const isHandball = sportId === 'handball';

    let customArena: CustomArenaHandle | null = null;
    const customArenaPromise = loadCustomArena({
      sportId,
      primaryColor: homeColor,
      secondaryColor: homeSecondaryColor,
      homeTeamName,
      awayTeamName,
      awayColor,
      theme,
      timeOfDay,
      tennisSurface,
      enableFloorShadows,
      isDisposed: () => disposed,
    });

    // Nullable legacy fallback handles — zero CPU/GPU/network spent on them when the new GLB arena loads!
    let waterPool: WaterPool3DHandle | null = null;
    let realStands: ReturnType<typeof mountReal3DGrandstands> | null = null;
    let fallbackSouthGroup: THREE.Group | null = null;
    let fallbackWestGroup: THREE.Group | null = null;
    let ledBoardSouth: THREE.Mesh | null = null;
    let ledTex: THREE.CanvasTexture | null = null;
    let jumbotronFixture: StadiumFixtureHandle | null = null;
    const fixtureHandles: StadiumFixtureHandle[] = [];
    const standDisposables: (THREE.Material | THREE.BufferGeometry | THREE.Texture)[] = [];

    let legacyFallbackMounted = false;
    const mountLegacyFallbackVenue = (): Promise<GrandstandLayoutData | null> => {
      if (legacyFallbackMounted || disposed) {
        return realStands ? realStands.layout : Promise.resolve(null);
      }
      legacyFallbackMounted = true;
      legacyVenueGroup.visible = true;

      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(dims.length + 22, 0.8, dims.width + 20),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 })
      );
      apron.position.y = dims.isPool ? -2.08 : -0.42;
      legacyVenueGroup.add(apron);

      if (dims.isPool) {
        waterPool = createWaterPoloPool3D({
          length: dims.length,
          width: dims.width,
          depth: 1.65,
          deckBorder: 2.35,
          showZones: true,
        });
        legacyVenueGroup.add(waterPool.group);
      } else {
      const courtTex = createHighResSurfaceTexture(
        sportId,
        homeColor,
        renderer.capabilities.maxTextureSize,
        renderer.capabilities.getMaxAnisotropy()
      );
      const surface = new THREE.Mesh(
        new THREE.PlaneGeometry(dims.length, dims.width),
        new THREE.MeshStandardMaterial({
          map: courtTex,
          roughness: dims.isIce ? 0.16 : sportId === 'basketball' ? 0.24 : dims.isIndoor ? 0.36 : 0.84,
          metalness: dims.isIce ? 0.08 : sportId === 'basketball' ? 0.06 : 0.04,
        })
      );
      surface.rotation.x = -Math.PI / 2;
      legacyVenueGroup.add(surface);
    }

    // Real 3D Grandstands (`venue-*.glb` or `stadium-grandstand.glb` / `indoor-grandstand.glb`) — ZERO 2D billboards!
    const fallbackStandsGroup = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.86, metalness: 0.1 });
    const seatRowMat = new THREE.MeshStandardMaterial({ color: 0x0d1629, roughness: 0.78, metalness: 0.08 });
    const stairMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });
    const vomitoryMat = new THREE.MeshStandardMaterial({ color: 0x050914, roughness: 0.95 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.28, metalness: 0.85 });
    const midRibbonMat = new THREE.MeshStandardMaterial({
      color: homeColor,
      emissive: new THREE.Color(homeColor),
      emissiveIntensity: 0.95,
      roughness: 0.24,
    });
    standDisposables.push(concreteMat, seatRowMat, stairMat, vomitoryMat, railMat, midRibbonMat);

    // Clean 3D tiered concrete architectural fallback ONLY shown if no grandstand `.glb` exists on disk
    fallbackSouthGroup = new THREE.Group();
    fallbackWestGroup = new THREE.Group();
    fallbackStandsGroup.add(fallbackSouthGroup, fallbackWestGroup);

    for (let tier = 0; tier < 5; tier++) {
      const y = 0.72 + tier * 1.15;
      const zFar = -(halfWid + 3.0 + tier * 1.45);
      const zNear = halfWid + 3.0 + tier * 1.45;
      const mat = tier % 2 === 0 ? concreteMat : seatRowMat;
      const farGeo = new THREE.BoxGeometry(dims.length + 12, 1.1, 1.5);
      const sideGeo = new THREE.BoxGeometry(1.5, 1.1, dims.width + 10);
      standDisposables.push(farGeo, sideGeo);

      const stepFar = new THREE.Mesh(farGeo, mat);
      stepFar.position.set(0, y, zFar);
      fallbackStandsGroup.add(stepFar);

      const stepSouth = new THREE.Mesh(farGeo, mat);
      stepSouth.position.set(0, y, zNear);
      fallbackSouthGroup.add(stepSouth);

      const xSide = halfLen + 3.0 + tier * 1.45;
      const stepWest = new THREE.Mesh(sideGeo, mat);
      stepWest.position.set(-xSide, y, 0);
      fallbackWestGroup.add(stepWest);

      const stepEast = new THREE.Mesh(sideGeo, mat);
      stepEast.position.set(xSide, y, 0);
      fallbackStandsGroup.add(stepEast);
    }

    // Vertical concrete stair aisles & recessed vomitory entrances on fallback 3D tiers
    const aisleSpacing = Math.max(9.5, dims.length / 4.2);
    const aisleStepGeo = new THREE.BoxGeometry(1.05, 1.14, 1.54);
    const vomGeo = new THREE.BoxGeometry(2.3, 1.9, 1.2);
    standDisposables.push(aisleStepGeo, vomGeo);
    for (let ax = -halfLen; ax <= halfLen + 0.1; ax += aisleSpacing) {
      for (let tier = 0; tier < 5; tier++) {
        const st = new THREE.Mesh(aisleStepGeo, stairMat);
        st.position.set(ax, 0.75 + tier * 1.15, -(halfWid + 2.94 + tier * 1.45));
        fallbackStandsGroup.add(st);
      }
      if (Math.abs(ax) < halfLen - 2) {
        const vom = new THREE.Mesh(vomGeo, vomitoryMat);
        vom.position.set(ax, 3.6, -(halfWid + 6.0));
        fallbackStandsGroup.add(vom);
      }
    }

    // Front metallic tier railing + glowing mid-tier club LED fascia
    const frontRailGeo = new THREE.BoxGeometry(dims.length + 12, 0.08, 0.08);
    const midRibbonGeo = new THREE.BoxGeometry(dims.length + 14, 0.42, 0.16);
    standDisposables.push(frontRailGeo, midRibbonGeo);
    const frontRail = new THREE.Mesh(frontRailGeo, railMat);
    frontRail.position.set(0, 1.25, -(halfWid + 2.3));
    const midRibbon = new THREE.Mesh(midRibbonGeo, midRibbonMat);
    midRibbon.position.set(0, 6.2, -(halfWid + 9.2));
    fallbackStandsGroup.add(frontRail, midRibbon);
    legacyVenueGroup.add(fallbackStandsGroup);

    // Mount REAL 3D Artist-Modeled Grandstands on ALL 4 SIDES (`north`, `south`, `west`, `east`)
    realStands = mountReal3DGrandstands({
      sportId,
      halfL: halfLen,
      halfW: halfWid,
      clubPrimary: homeColor,
      includeSides: true,
      includeSouth: true,
      standGap: 3.5,
      targetCrowdRows: 6,
    });
    legacyVenueGroup.add(realStands.group);
    void realStands.loaded.then((hasReal) => {
      if (!disposed && hasReal) {
        fallbackStandsGroup.visible = false;
      }
    });

    // Sculpted 3D Team Benches, Courtside Scorer's Table & Technical Dugouts along Far Touchline
    {
      const benchGroup = new THREE.Group();
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.34, metalness: 0.78 });
      const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.4 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.24, metalness: 0.88 });
      const homeSeatMat = new THREE.MeshStandardMaterial({ color: homeColor, roughness: 0.48, metalness: 0.08 });
      const awaySeatMat = new THREE.MeshStandardMaterial({ color: awayColor, roughness: 0.48, metalness: 0.08 });
      const shelterGlassMat = new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.28,
        roughness: 0.12,
        metalness: 0.15,
      });
      const monitorGlowMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.1,
        roughness: 0.2,
      });
      const tableAccentMat = new THREE.MeshStandardMaterial({
        color: homeColor,
        emissive: new THREE.Color(homeColor),
        emissiveIntensity: 0.65,
        roughness: 0.28,
      });
      standDisposables.push(
        steelMat,
        darkTrimMat,
        chromeMat,
        homeSeatMat,
        awaySeatMat,
        shelterGlassMat,
        monitorGlowMat,
        tableAccentMat
      );

      const benchZ = -(halfWid + (dims.isPool ? 2.65 : 2.35));
      const seatCount = isTennis ? 2 : dims.isIndoor ? 6 : 7;
      const seatSpacing = 0.78;
      const benchW = seatCount * seatSpacing + 0.55;
      const benchOffsetX = isTennis ? 4.2 : Math.min(halfLen * 0.44, 7.2);

      // Shared seat geometries for crisp low-draw-call benches
      const baseBarGeo = new THREE.BoxGeometry(benchW, 0.12, 0.78);
      const seatCushionGeo = new THREE.BoxGeometry(0.56, 0.12, 0.52);
      const backrestGeo = new THREE.BoxGeometry(0.56, 0.68, 0.11);
      const headrestGeo = new THREE.BoxGeometry(0.38, 0.18, 0.12);
      const legGeo = new THREE.BoxGeometry(0.08, 0.42, 0.56);
      standDisposables.push(baseBarGeo, seatCushionGeo, backrestGeo, headrestGeo, legGeo);

      for (const side of [-1, 1]) {
        const isHomeBench = side < 0;
        const seatMat = isHomeBench ? homeSeatMat : awaySeatMat;
        const b = new THREE.Group();
        b.position.set(side * benchOffsetX, 0, benchZ);

        // Raised dark brushed-steel bench plinth so seats sit clearly visible above the courtside LED ribbon!
        const plinth = new THREE.Mesh(baseBarGeo, steelMat);
        plinth.position.set(0, 0.06, 0);
        b.add(plinth);

        const startX = -((seatCount - 1) * seatSpacing) * 0.5;
        for (let s = 0; s < seatCount; s++) {
          const sx = startX + s * seatSpacing;
          const leg = new THREE.Mesh(legGeo, darkTrimMat);
          leg.position.set(sx, 0.3, 0);
          const cushion = new THREE.Mesh(seatCushionGeo, seatMat);
          cushion.position.set(sx, 0.54, 0.04);
          const back = new THREE.Mesh(backrestGeo, seatMat);
          back.position.set(sx, 0.92, -0.2);
          back.rotation.x = -0.14;
          const headrest = new THREE.Mesh(headrestGeo, darkTrimMat);
          headrest.position.set(sx, 1.32, -0.25);
          headrest.rotation.x = -0.12;
          b.add(leg, cushion, back, headrest);
        }

        if (!dims.isIndoor && !isTennis) {
          // European Stadium curved glass-canopy technical dugout shelter for Football!
          const backWallGeo = new THREE.BoxGeometry(benchW + 0.2, 1.72, 0.06);
          const roofGeo = new THREE.BoxGeometry(benchW + 0.24, 0.07, 1.28);
          const sideWallGeo = new THREE.BoxGeometry(0.06, 1.72, 1.18);
          const ribGeo = new THREE.BoxGeometry(0.07, 1.76, 0.08);
          standDisposables.push(backWallGeo, roofGeo, sideWallGeo, ribGeo);

          const backWall = new THREE.Mesh(backWallGeo, shelterGlassMat);
          backWall.position.set(0, 0.94, -0.52);
          const roof = new THREE.Mesh(roofGeo, shelterGlassMat);
          roof.position.set(0, 1.82, -0.02);
          roof.rotation.x = 0.08;
          const sideL = new THREE.Mesh(sideWallGeo, shelterGlassMat);
          sideL.position.set(-(benchW * 0.5 + 0.1), 0.94, -0.02);
          const sideR = sideL.clone();
          sideR.position.x = benchW * 0.5 + 0.1;
          b.add(backWall, roof, sideL, sideR);

          for (const rx of [-(benchW * 0.5 + 0.1), 0, benchW * 0.5 + 0.1]) {
            const rib = new THREE.Mesh(ribGeo, chromeMat);
            rib.position.set(rx, 0.94, -0.52);
            b.add(rib);
          }
        } else if (dims.isIce) {
          // Crisp rinkside plexiglass safety shield behind Ice Hockey benches
          const shieldGeo = new THREE.BoxGeometry(benchW + 0.3, 1.15, 0.05);
          const postGeo = new THREE.BoxGeometry(0.06, 1.65, 0.07);
          standDisposables.push(shieldGeo, postGeo);
          const shield = new THREE.Mesh(shieldGeo, shelterGlassMat);
          shield.position.set(0, 1.25, -0.48);
          b.add(shield);
          for (const px of [-(benchW * 0.5 + 0.1), 0, benchW * 0.5 + 0.1]) {
            const post = new THREE.Mesh(postGeo, chromeMat);
            post.position.set(px, 0.95, -0.48);
            b.add(post);
          }
        }

        benchGroup.add(b);
      }

      // Center Courtside Scorer's / Official's Table (Indoor Arenas) or Tennis Umpire High Chair
      if (isTennis) {
        const chairTower = new THREE.Group();
        chairTower.position.set(0, 0, -(halfWid + 1.85));
        const legPostGeo = new THREE.CylinderGeometry(0.04, 0.045, 2.05, 8);
        const umpSeatGeo = new THREE.BoxGeometry(0.62, 0.12, 0.58);
        const umpBackGeo = new THREE.BoxGeometry(0.62, 0.58, 0.1);
        standDisposables.push(legPostGeo, umpSeatGeo, umpBackGeo);
        for (const lx of [-0.28, 0.28]) {
          for (const lz of [-0.25, 0.25]) {
            const lp = new THREE.Mesh(legPostGeo, chromeMat);
            lp.position.set(lx, 1.02, lz);
            chairTower.add(lp);
          }
        }
        const uSeat = new THREE.Mesh(umpSeatGeo, homeSeatMat);
        uSeat.position.set(0, 2.05, 0);
        const uBack = new THREE.Mesh(umpBackGeo, homeSeatMat);
        uBack.position.set(0, 2.36, -0.24);
        chairTower.add(uSeat, uBack);
        benchGroup.add(chairTower);
      } else if (dims.isIndoor) {
        const table = new THREE.Group();
        table.position.set(0, 0, -(halfWid + (dims.isPool ? 2.45 : 2.18)));
        const tBodyGeo = new THREE.BoxGeometry(3.8, 0.92, 0.84);
        const tTopGeo = new THREE.BoxGeometry(3.96, 0.08, 0.96);
        const tStripGeo = new THREE.BoxGeometry(3.72, 0.12, 0.04);
        const monGeo = new THREE.BoxGeometry(0.46, 0.3, 0.05);
        standDisposables.push(tBodyGeo, tTopGeo, tStripGeo, monGeo);

        const tBody = new THREE.Mesh(tBodyGeo, darkTrimMat);
        tBody.position.set(0, 0.46, 0);
        const tTop = new THREE.Mesh(tTopGeo, steelMat);
        tTop.position.set(0, 0.96, 0);
        const tStrip = new THREE.Mesh(tStripGeo, tableAccentMat);
        tStrip.position.set(0, 0.72, 0.43);
        table.add(tBody, tTop, tStrip);

        for (const mx of [-0.95, 0.95]) {
          const mon = new THREE.Mesh(monGeo, monitorGlowMat);
          mon.position.set(mx, 1.15, 0.05);
          mon.rotation.x = -0.22;
          table.add(mon);
        }
        benchGroup.add(table);
      }

      legacyVenueGroup.add(benchGroup);
    }

    // Floodlight Towers + Volumetric Glow Cones
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 });
    const lampHex =
      theme === 'champions_gold'
        ? 0xfef08a
        : theme === 'sunset_derby'
          ? 0xfb923c
          : theme === 'cyber_arena'
            ? 0x38bdf8
            : 0xffffff;
    const lampMat = new THREE.MeshBasicMaterial({ color: lampHex });
    const coneMat = new THREE.MeshBasicMaterial({
      color: lampHex,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    });
    const corners: [number, number][] = [
      [-halfLen - 4, -halfWid - 4],
      [halfLen + 4, -halfWid - 4],
      [-halfLen - 4, halfWid + 4],
      [halfLen + 4, halfWid + 4],
    ];
    for (const [cx, cz] of corners) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.35, 15, 8), pylonMat);
      pole.position.set(cx, 7.5, cz);
      legacyVenueGroup.add(pole);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.8), lampMat);
      bank.position.set(cx, 15.1, cz);
      bank.lookAt(0, 0, 0);
      legacyVenueGroup.add(bank);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(5.5, 16, 12, 1, true), coneMat);
      cone.position.set(cx * 0.72, 8.2, cz * 0.72);
      cone.lookAt(0, -4, 0);
      legacyVenueGroup.add(cone);
    }

    // Real artist-modeled Jumbotron (`/models/stadiums/jumbotron.glb`) shown cleanly ONLY in Endzone camera
    // so it NEVER obstructs Broadcast or Tactical camera sightlines!
    if (dims.isIndoor) {
      jumbotronFixture = mountArenaJumbotron3D({ isDisposed: () => disposed });
      legacyVenueGroup.add(jumbotronFixture.group);
      fixtureHandles.push(jumbotronFixture);
    }

    // Crisp Broadcast Perimeter LED Sponsor Boards (Blue, Yellow, Green & White panels in sleek matte-black cabinets!)
    ledTex = createLedBoardTexture(renderer.capabilities.getMaxAnisotropy());
    const ledBoardGeo = new THREE.BoxGeometry(dims.length + 2, 0.88, 0.26);
    const ledEndGeo = new THREE.BoxGeometry(dims.width + 1.4, 0.88, 0.26);
    const ledCabinetMat = new THREE.MeshStandardMaterial({ color: 0x070d19, roughness: 0.55, metalness: 0.5 });
    const ledScreenMat = new THREE.MeshBasicMaterial({ map: ledTex });
    const ledBoardMaterials = [
      ledCabinetMat,
      ledCabinetMat,
      ledCabinetMat,
      ledCabinetMat,
      ledScreenMat,
      ledCabinetMat,
    ];
    standDisposables.push(ledBoardGeo, ledEndGeo, ledCabinetMat, ledScreenMat);
    const ledBoardY = dims.isPool ? 0.68 : 0.44;
    const ledBoardZ = halfWid + (dims.isPool ? 1.85 : 1.18);
    const ledBoard = new THREE.Mesh(ledBoardGeo, ledBoardMaterials);
    ledBoard.position.set(0, ledBoardY, -ledBoardZ);
    legacyVenueGroup.add(ledBoard);

    ledBoardSouth = new THREE.Mesh(ledBoardGeo, ledBoardMaterials);
    ledBoardSouth.position.set(0, ledBoardY, ledBoardZ);
    ledBoardSouth.rotation.y = Math.PI;
    ledBoardSouth.visible = false;
    legacyVenueGroup.add(ledBoardSouth);

    // East endline LED sponsor board right behind the far goal/hoop (clearly visible in Endzone camera!)
    const ledBoardEast = new THREE.Mesh(ledEndGeo, ledBoardMaterials);
    ledBoardEast.position.set(halfLen + (dims.isPool ? 1.95 : 1.35), ledBoardY, 0);
    ledBoardEast.rotation.y = -Math.PI / 2;
    legacyVenueGroup.add(ledBoardEast);

    // Sport-Specific 3D Goals, Hoops, or Nets (auto-loads real GLB stadium models with crisp square-mesh fallbacks!)
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });

    if (dims.hasGoals) {
      if (dims.isIce) {
        // Pro NHL / IIHF Compact Hockey Goals: 2.15m wide x 1.32m tall x 1.05m deep,
        // iconic NHL red steel pipes, white bottom skirt, crisp square-mesh white netting (zero diagonal wireframe!)
        const goalW = 2.15;
        const goalH = 1.32;
        const goalD = 1.05;
        const redPipeMat = new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          roughness: 0.26,
          metalness: 0.52,
        });
        const goalNetCanvas = document.createElement('canvas');
        goalNetCanvas.width = 256;
        goalNetCanvas.height = 128;
        const gctx = goalNetCanvas.getContext('2d')!;
        gctx.clearRect(0, 0, 256, 128);
        gctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
        gctx.lineWidth = 2.6;
        for (let c = 0; c <= 22; c++) {
          const x = (c / 22) * 256;
          gctx.beginPath();
          gctx.moveTo(x, 0);
          gctx.lineTo(x, 128);
          gctx.stroke();
        }
        for (let r = 0; r <= 12; r++) {
          const y = (r / 12) * 128;
          gctx.beginPath();
          gctx.moveTo(0, y);
          gctx.lineTo(256, y);
          gctx.stroke();
        }
        const goalNetTex = new THREE.CanvasTexture(goalNetCanvas);
        goalNetTex.colorSpace = THREE.SRGBColorSpace;
        const hockeyNetMat = new THREE.MeshBasicMaterial({
          map: goalNetTex,
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
          depthWrite: false,
          alphaTest: 0.08,
        });
        standDisposables.push(redPipeMat, goalNetTex, hockeyNetMat);

        for (const side of [-1, 1]) {
          const frame = new THREE.Group();
          const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, goalH, 10), redPipeMat);
          postL.position.set(0, goalH / 2, -goalW / 2);
          const postR = postL.clone();
          postR.position.z = goalW / 2;
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, goalW + 0.08, 10), redPipeMat);
          bar.rotation.x = Math.PI / 2;
          bar.position.set(0, goalH, 0);

          // Rear base U-frame & white padded bottom skirt
          const backBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, goalW * 0.9, 8), redPipeMat);
          backBase.rotation.x = Math.PI / 2;
          backBase.position.set(side * goalD, 0.045, 0);
          const skirtBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, goalW * 0.92), whiteMat);
          skirtBack.position.set(side * goalD, 0.12, 0);
          const topDepthL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, goalD * 0.72, 8), redPipeMat);
          topDepthL.rotation.z = Math.PI / 2;
          topDepthL.position.set(side * goalD * 0.36, goalH - 0.04, -goalW * 0.46);
          const topDepthR = topDepthL.clone();
          topDepthR.position.z = goalW * 0.46;

          // Clean square-mesh back, top, and side net panels
          const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(goalW * 0.96, goalH * 0.94), hockeyNetMat);
          backPanel.rotation.y = Math.PI / 2;
          backPanel.position.set(side * goalD * 0.92, goalH * 0.5, 0);
          const topPanel = new THREE.Mesh(new THREE.PlaneGeometry(goalD * 0.92, goalW * 0.98), hockeyNetMat);
          topPanel.rotation.x = -Math.PI / 2;
          topPanel.position.set(side * goalD * 0.46, goalH - 0.02, 0);
          const sideNetL = new THREE.Mesh(new THREE.PlaneGeometry(goalD * 0.96, goalH * 0.96), hockeyNetMat);
          sideNetL.position.set(side * goalD * 0.48, goalH * 0.5, -goalW * 0.49);
          const sideNetR = sideNetL.clone();
          sideNetR.position.z = goalW * 0.49;

          frame.add(postL, postR, bar, backBase, skirtBack, topDepthL, topDepthR, backPanel, topPanel, sideNetL, sideNetR);
          // Positioned squarely on the painted red goal line & blue crease with behind-the-net skating space!
          frame.position.x = side * (halfLen - 2.5);
          legacyVenueGroup.add(frame);
        }
      } else {
        const goalSport: 'football' | 'womens_football' | 'handball' | 'water_polo' =
          sportId === 'handball'
            ? 'handball'
            : sportId === 'water_polo'
              ? 'water_polo'
              : sportId === 'womens_football'
                ? 'womens_football'
                : 'football';
        const goalsHandle = mountSportGoals3D({
          sportId: goalSport,
          halfLen,
          isDisposed: () => disposed,
        });
        legacyVenueGroup.add(goalsHandle.group);
        fixtureHandles.push(goalsHandle);
      }
    }

    if (dims.hasHoops) {
      const hoopsHandle = mountBasketballHoops3D({
        halfLen,
        homeColor,
        isDisposed: () => disposed,
      });
      legacyVenueGroup.add(hoopsHandle.group);
      fixtureHandles.push(hoopsHandle);
    }

    if (dims.hasNetCenter) {
      // Procedural crisp square-mesh cord texture (ZERO ugly diagonal wireframe triangles!)
      const netCanvas = document.createElement('canvas');
      netCanvas.width = 512;
      netCanvas.height = 128;
      const nctx = netCanvas.getContext('2d')!;
      nctx.clearRect(0, 0, 512, 128);
      nctx.strokeStyle = isVolleyball ? 'rgba(226, 232, 240, 0.82)' : 'rgba(30, 41, 59, 0.88)';
      nctx.lineWidth = isVolleyball ? 2.2 : 2.6;
      const cellCols = isVolleyball ? 44 : 48;
      const cellRows = isVolleyball ? 8 : 10;
      for (let c = 0; c <= cellCols; c++) {
        const x = (c / cellCols) * 512;
        nctx.beginPath();
        nctx.moveTo(x, 0);
        nctx.lineTo(x, 128);
        nctx.stroke();
      }
      for (let r = 0; r <= cellRows; r++) {
        const y = (r / cellRows) * 128;
        nctx.beginPath();
        nctx.moveTo(0, y);
        nctx.lineTo(512, y);
        nctx.stroke();
      }
      const squareNetTex = new THREE.CanvasTexture(netCanvas);
      squareNetTex.colorSpace = THREE.SRGBColorSpace;
      standDisposables.push(squareNetTex);

      const squareNetMat = new THREE.MeshBasicMaterial({
        map: squareNetTex,
        transparent: true,
        opacity: isVolleyball ? 0.9 : 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        alphaTest: 0.08,
      });
      standDisposables.push(squareNetMat);

      if (isVolleyball) {
        // Authentic Olympic Volleyball Net: 1.02m band suspended cleanly from y=1.42m to y=2.44m,
        // spanning the inner yellow court with white top/bottom tapes, side bands, red/white antennas & padded posts!
        const netSpan = dims.width * 0.85;
        const netH = 1.02;
        const netBottomY = 1.42;
        const netTopY = netBottomY + netH; // 2.44m official men's/pro net height
        const sidelineZ = dims.width * 0.402;

        const netMesh = new THREE.Mesh(new THREE.PlaneGeometry(netSpan, netH), squareNetMat);
        netMesh.rotation.y = Math.PI / 2;
        netMesh.position.set(0, netBottomY + netH / 2, 0);
        netMesh.renderOrder = 4;
        legacyVenueGroup.add(netMesh);

        // Crisp white top canvas headband & bottom tape
        const topTape = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.095, netSpan + 0.04), whiteMat);
        topTape.position.set(0, netTopY, 0);
        const botTape = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, netSpan + 0.04), whiteMat);
        botTape.position.set(0, netBottomY, 0);
        legacyVenueGroup.add(topTape, botTape);

        // Sideline vertical white tapes + red-and-white fiberglass antennas rising 0.80m above top tape
        const redAntMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
        const postPadMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55, metalness: 0.12 });
        const postSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.72 });
        standDisposables.push(redAntMat, postPadMat, postSteelMat);

        for (const side of [-1, 1]) {
          const sideBand = new THREE.Mesh(new THREE.BoxGeometry(0.065, netH + 0.06, 0.065), whiteMat);
          sideBand.position.set(0, netBottomY + netH / 2, side * sidelineZ);
          legacyVenueGroup.add(sideBand);

          // Red-and-white striped antenna (8 alternating segments above net tape)
          const antBaseY = netBottomY;
          const antTotalH = netH + 0.8;
          const segCount = 10;
          const segH = antTotalH / segCount;
          for (let s = 0; s < segCount; s++) {
            const seg = new THREE.Mesh(
              new THREE.CylinderGeometry(0.016, 0.016, segH, 6),
              s % 2 === 0 ? redAntMat : whiteMat
            );
            seg.position.set(0, antBaseY + (s + 0.5) * segH, side * sidelineZ);
            legacyVenueGroup.add(seg);
          }

          // Padded steel net post anchored cleanly in the teal apron outside the sidelines
          const postZ = side * (netSpan / 2 + 0.16);
          const steelPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 2.6, 10), postSteelMat);
          steelPost.position.set(0, 1.3, postZ);
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 2.05, 10), postPadMat);
          pad.position.set(0, 1.05, postZ);
          legacyVenueGroup.add(steelPost, pad);
        }
      } else {
        // Crisp Centre Court Tennis Net with square-mesh netting, white headband, center strap & dark metal posts
        const netH = 1.08;
        const netSpan = dims.width * 0.88;
        const centerNet = new THREE.Mesh(new THREE.PlaneGeometry(netSpan, netH), squareNetMat);
        centerNet.rotation.y = Math.PI / 2;
        centerNet.position.set(0, netH / 2, 0);
        centerNet.renderOrder = 4;
        legacyVenueGroup.add(centerNet);

        const tape = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, netSpan), whiteMat);
        tape.position.set(0, netH, 0);
        const centerStrap = new THREE.Mesh(new THREE.BoxGeometry(0.075, netH, 0.06), whiteMat);
        centerStrap.position.set(0, netH / 2, 0);
        const postGeo = new THREE.CylinderGeometry(0.06, 0.07, netH + 0.12, 10);
        const postMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.3 });
        standDisposables.push(postGeo, postMat);
        const postN = new THREE.Mesh(postGeo, postMat);
        postN.position.set(0, (netH + 0.12) / 2, -netSpan / 2);
        const postS = new THREE.Mesh(postGeo, postMat);
        postS.position.set(0, (netH + 0.12) / 2, netSpan / 2);
        legacyVenueGroup.add(tape, centerStrap, postN, postS);
      }
    }

      return realStands ? realStands.layout : Promise.resolve(null);
    };

    // Mount the custom GLB arena immediately when ready; ONLY build the legacy procedural venue if the GLB is absent!
    const crowdLayoutPromise: Promise<GrandstandLayoutData | null> = customArenaPromise.then((loaded) => {
      if (disposed) {
        loaded?.dispose();
        return null;
      }
      if (loaded) {
        customArena = loaded;
        scene.add(loaded.root);
        if (loaded.spec.isOutdoor) {
          // Clear exponential fog so the outdoor gradient sky dome shines cleanly behind stadium roofs
          scene.fog = null;
        }
        const cur = stateRef.current;
        loaded.updateScoreboard({
          homeName: cur.homeTeamName,
          awayName: cur.awayTeamName,
          homeColor: cur.homeColor,
          awayColor: cur.awayColor,
          homeScore: cur.homeScore,
          awayScore: cur.awayScore,
          clock: cur.clockLabel,
        });
        setArenaReady(true);
        return loaded.seatLayout ?? null;
      }
      const fallbackLayout = mountLegacyFallbackVenue();
      setArenaReady(true);
      return fallbackLayout;
    });

    // Mount REAL 3D Human Crowd snapped cleanly onto sampled custom arena seats (or lazy fallback grandstand seats)
    const realCrowd3D = createReal3DInstancedCrowd({
      halfL: halfLen,
      halfW: halfWid,
      homeColor,
      awayColor,
      rows: 6,
      includeSides: true,
      includeSouth: true,
      standGap: 3.5,
      fanHeight: 1.52,
      layoutPromise: crowdLayoutPromise,
      renderer,
    });
    scene.add(realCrowd3D.group);

    // Build Articulated 3D Athletes positioned from real Sport Formation Preset!
    const preset = getFormationPreset(sportId, userFormation);
    const homePlayers: ArticulatedPlayer[] = [];
    const awayPlayers: ArticulatedPlayer[] = [];

    const homeLiberoColor = pickLiberoKitColor(homeColor, awayColor, true);
    const awayLiberoColor = pickLiberoKitColor(homeColor, awayColor, false);

    const spawnFromPreset = (isHome: boolean) => {
      const kit = isHome ? homeColor : awayColor;
      const shorts = isHome ? '#0F172A' : '#F8FAFC';
      const hasGk = !dims.hasHoops && !dims.hasNetCenter;
      for (let i = 0; i < dims.playersPerSide; i++) {
        const isGk = hasGk && i === 0;
        // Official FIVB Volleyball Libero (back-row reception/dig specialist, index 4) wears a distinct contrasting jersey!
        const isLibero = isVolleyball && i === 4;
        const playerKit = isGk
          ? isHome
            ? '#84CC16'
            : '#F59E0B'
          : isLibero
            ? isHome
              ? homeLiberoColor
              : awayLiberoColor
            : kit;
        const slot = preset.slots[i % preset.slots.length];
        const normX = (slot.x / 100) * 0.85;
        let bx = isHome ? -halfLen + normX * dims.length : halfLen - normX * dims.length;
        let bz = ((slot.y - 50) / 50) * (halfWid * 0.86);
        if (isTennis) {
          // Player 0 = Singles/Baseline specialist; Player 1 = Doubles net specialist (active in Rubber 5)
          const sideSign = isHome ? -1 : 1;
          bx = i === 0 ? sideSign * (halfLen * 0.78) : sideSign * (halfLen * 0.34);
          bz = i === 0 ? (isHome ? 1.4 : -1.4) : isHome ? -2.0 : 2.0;
        } else if (isVolleyball) {
          // 6v6 Olympic Volleyball Rotation strictly on each team's own half of the net!
          // Front Row (0=Left Wing, 1=Middle/Setter, 2=Right Wing) at 3m line; Back Row (3, 4=Libero, 5) in deep defense!
          const sideSign = isHome ? -1 : 1;
          const isFront = i < 3;
          const lane = (i % 3) - 1; // -1, 0, +1
          bx = sideSign * (isFront ? 2.35 : 6.45);
          bz = lane * (halfWid * 0.46);
        } else if (isGk && goalieZone.hasGoalie) {
          // Stand squarely inside each sport's crease / goal area, strictly ahead of the goal line
          const sideSign = isHome ? -1 : 1;
          bx = sideSign * goalieZone.restAbsX;
          bz = 0;
        }
        const rig = buildArticulatedAthlete(
          playerKit,
          shorts,
          i + (isHome ? 0 : 12),
          dims.isPool,
          isTennis,
          dims.isIce,
          isGk
        );
        // Compute sport-authentic pre-kickoff / tip-off / face-off / throw-off position (strictly own half!)
        let startX = bx;
        let startZ = bz;
        if (!isTennis && !isVolleyball) {
          const ownSign = isHome ? -1 : 1;
          const isKickoffTaker = i === dims.playersPerSide - 1;
          const isSecondForward = i === dims.playersPerSide - 2;
          if (isGk && goalieZone.hasGoalie) {
            startX = ownSign * goalieZone.restAbsX;
            startZ = 0;
          } else if (dims.hasHoops) {
            // Basketball tip-off: centers inside jump circle, teammates around perimeter
            if (isKickoffTaker) {
              startX = ownSign * 0.95;
              startZ = 0;
            } else {
              const angle = ((i - 1) / Math.max(1, dims.playersPerSide - 2) - 0.5) * 2.1;
              startX = ownSign * (3.1 + (i % 2) * 1.4);
              startZ = Math.sin(angle) * (halfWid * 0.58);
            }
          } else if (dims.isIce) {
            // Ice Hockey center-ice faceoff
            if (isKickoffTaker) {
              startX = ownSign * 0.95;
              startZ = 0;
            } else if (i >= dims.playersPerSide - 3) {
              startX = ownSign * 2.6;
              startZ = i % 2 === 0 ? -4.8 : 4.8;
            } else {
              startX = ownSign * 7.8;
              startZ = i % 2 === 0 ? -4.2 : 4.2;
            }
          } else if (isHandball) {
            // Handball throw-off: home center stands at center spot, away defenders >=3.5m away
            if (isHome && isKickoffTaker) {
              startX = -0.65;
              startZ = 0;
            } else {
              const lane = ((i - 1) / Math.max(1, dims.playersPerSide - 2) - 0.5) * 2;
              startX = ownSign * (isHome ? 2.4 + (i % 2) * 2.0 : 3.8 + (i % 2) * 2.0);
              startZ = lane * (halfWid * 0.72);
            }
          } else if (dims.isPool) {
            // Water Polo swim-off: teams lined up on own half facing center-pool ball
            const lane = ((i - 1) / Math.max(1, dims.playersPerSide - 2) - 0.5) * 2;
            startX = ownSign * (isKickoffTaker ? halfLen * 0.45 : halfLen * 0.68);
            startZ = isKickoffTaker ? 0 : lane * (halfWid * 0.68);
          } else {
            // Football / Women's Football: Home #9 stands right at center spot, #10 beside circle, all others strictly own half!
            if (isHome && isKickoffTaker) {
              startX = -0.82;
              startZ = 0;
            } else if (isHome && isSecondForward) {
              startX = -1.75;
              startZ = 2.6;
            } else {
              // Compress formation strictly onto own half
              const rawOwnX = ownSign * Math.abs(bx);
              startX = isHome
                ? Math.min(-3.2, -Math.abs(bx) * 0.78 - 2.2)
                : Math.max(3.2, Math.abs(bx) * 0.78 + 2.2);
              startZ = bz * 0.88;
              // Keep defending/away players strictly outside the 9.15m center circle!
              if (!isHome && Math.hypot(startX, startZ) < 9.8) {
                const ang = Math.atan2(startZ || (i % 2 === 0 ? 1 : -1) * 0.4, Math.max(1, startX));
                startX = Math.max(3.5, Math.cos(ang) * 10.1);
                startZ = Math.sin(ang) * 10.1;
              }
              void rawOwnX;
            }
          }
        }
        rig.root.position.set(startX, 0, startZ);
        // Face cleanly toward center spot / opposing goal right from 00:00 pre-kickoff!
        rig.root.rotation.y = isHome ? Math.PI / 2 : -Math.PI / 2;
        if (isTennis && i > 0) {
          // Rubbers 1–4 are 1v1 Singles; Rubber 5 automatically reveals the 2v2 Doubles partners!
          rig.root.visible = false;
        }
        scene.add(rig.root);
        const entry: ArticulatedPlayer = {
          ...rig,
          isGk,
          isLibero,
          playerIdx: i + (isHome ? 0 : 12),
          baseX: bx,
          baseZ: bz,
          isHome,
          phase: i * 1.13 + (isHome ? 0 : 3.1),
          prevX: startX,
          prevZ: startZ,
          vx: 0,
          vz: 0,
          kickoffX: startX,
          kickoffZ: startZ,
        };
        if (isHome) homePlayers.push(entry);
        else awayPlayers.push(entry);
      }
    };
    spawnFromPreset(true);
    spawnFromPreset(false);
    const allPlayers = [...homePlayers, ...awayPlayers];

    let appliedSidesSwapped = Boolean(stateRef.current.sidesSwapped);
    const isLeftSide = (teamIsHome: boolean) => teamIsHome !== appliedSidesSwapped;
    const canonicalPos = new Map<
      SimPlayer,
      { baseX: number; baseZ: number; kickoffX: number; kickoffZ: number }
    >();
    for (const p of allPlayers) {
      canonicalPos.set(p, {
        baseX: p.baseX,
        baseZ: p.baseZ,
        kickoffX: p.kickoffX,
        kickoffZ: p.kickoffZ,
      });
    }
    const applySideOrientationToPlayers = (snapPositions: boolean) => {
      const sign = appliedSidesSwapped ? -1 : 1;
      for (const p of allPlayers) {
        const c = canonicalPos.get(p);
        if (!c) continue;
        p.baseX = c.baseX * sign;
        p.baseZ = c.baseZ * sign;
        p.kickoffX = c.kickoffX * sign;
        p.kickoffZ = c.kickoffZ * sign;
        if (snapPositions) {
          p.root.position.set(p.kickoffX, 0, p.kickoffZ);
          p.prevX = p.kickoffX;
          p.prevZ = p.kickoffZ;
          p.vx = 0;
          p.vz = 0;
          p.root.rotation.y = isLeftSide(p.isHome) ? Math.PI / 2 : -Math.PI / 2;
        }
      }
    };
    if (appliedSidesSwapped) {
      applySideOrientationToPlayers(true);
    }

    const switchPlayerAnim = (
      p: ArticulatedPlayer,
      desired: AnimState,
      timeScale = 1
    ) => {
      let resolvedState: AnimState = 'run';
      if (desired === 'tackle' && p.actionPools.tackle && p.actionPools.tackle.length > 0) {
        resolvedState = 'tackle';
      } else if (desired === 'celebrate' && p.actionPools.celebrate && p.actionPools.celebrate.length > 0) {
        resolvedState = 'celebrate';
      } else if (desired === 'idle' && p.actionPools.idle && p.actionPools.idle.length > 0) {
        resolvedState = 'idle';
      } else if (desired === 'jog' && p.actionPools.jog && p.actionPools.jog.length > 0) {
        resolvedState = 'jog';
      }
      const pool = p.actionPools[resolvedState] ?? p.actionPools.run;
      if (!pool || pool.length === 0) return;

      if (p.currentAnim === resolvedState && p.activeAction) {
        p.activeAction.setEffectiveTimeScale(timeScale);
        return;
      }

      const targetAction = pool[p.playerIdx % pool.length];
      targetAction.setEffectiveTimeScale(timeScale);
      const prevAction = p.activeAction;
      if (prevAction === targetAction) return;

      targetAction.reset().play();
      if (prevAction) {
        prevAction.crossFadeTo(targetAction, 0.18, false);
      }
      p.activeAction = targetAction;
      p.currentAnim = resolvedState;
    };

    const BANNED_CLIP_RX =
      /crouch|jump|dive|goal|keeper|gk|sit|kneel|fall|injur|flip|header|bicycle|dance|warm|stretch|cheer|celebrat|idle|stand|walk|backpedal|throw|turn|pass|shoot|shot|kick|dribbl/i;

    const classifyExternalClip = (clipName: string): AnimState | null => {
      const n = clipName.toLowerCase();
      // Only allow clean standing/sliding tackle clips from external packs!
      if (/tackl/i.test(n) && !/crouch|jump|dive|goal|keeper|gk|fall|injur|sit|kneel/i.test(n)) {
        return 'tackle';
      }
      if (!BANNED_CLIP_RX.test(n) && /^run$|^running$|^standard.*run$/i.test(n.trim())) {
        return 'run';
      }
      return null;
    };

    /**
     * Stabilizes Mixamo / soccer clips:
     * - Aligns bone prefixes (`mixamorig:` vs `mixamorig`).
     * - For external packs (`dropPositionTracks = true`), strips ALL `.position` tracks (keeping pure
     *   bone `.quaternion` rotations) so height mismatches NEVER cause floating, jumping, or crouching!
     * - For native athlete.glb running clips, locks Hips X/Z horizontal drift AND freezes Y jump spikes.
     */
    const prepareClipForTarget = (
      rawClip: THREE.AnimationClip,
      targetBoneNames: Set<string>,
      targetPrefix: string,
      dropPositionTracks: boolean
    ): THREE.AnimationClip => {
      const clip = rawClip.clone();
      const filteredTracks: THREE.KeyframeTrack[] = [];

      for (const origTrack of clip.tracks) {
        const dotIdx = origTrack.name.indexOf('.');
        const bonePart = dotIdx > 0 ? origTrack.name.slice(0, dotIdx) : origTrack.name;
        const propPart = dotIdx > 0 ? origTrack.name.slice(dotIdx) : '';

        if (dropPositionTracks && propPart === '.position') {
          continue;
        }
        if (propPart === '.scale') {
          continue;
        }

        const track = origTrack.clone();
        if (dotIdx > 0 && !targetBoneNames.has(bonePart)) {
          const stripped = bonePart.replace(/^mixamorig\d*:?/i, '');
          const remapped = `${targetPrefix}${stripped}`;
          if (targetBoneNames.has(remapped)) {
            track.name = remapped + propPart;
          }
        }

        // Keep Hips strictly grounded (lock X, Y, Z so players never jump/bob wildly!)
        if (/hips/i.test(bonePart) && propPart === '.position' && track.values.length >= 3) {
          const x0 = track.values[0];
          const y0 = track.values[1];
          const z0 = track.values[2];
          for (let i = 0; i < track.values.length; i += 3) {
            track.values[i] = x0;
            track.values[i + 1] = y0;
            track.values[i + 2] = z0;
          }
        }

        filteredTracks.push(track);
      }

      clip.tracks = filteredTracks;
      return clip;
    };

    const isFemaleSport = sportId === 'womens_football' || sportId === 'volleyball';
    const preferredUrl =
      modelUrl === '/models/athlete.glb' && isFemaleSport
        ? '/models/athlete_women.glb'
        : modelUrl;

    const bindClipsToAllPlayers = (
      clips: THREE.AnimationClip[],
      targetBoneNames: Set<string>,
      targetPrefix: string,
      isExternalPack: boolean
    ) => {
      if (clips.length === 0) return;
      const bucketLabels = new Set<string>();
      const accepted: { clip: THREE.AnimationClip; bucket: AnimState }[] = [];

      if (!isExternalPack) {
        // Primary athlete.glb: bind ONLY its clean running clip!
        const primaryRun =
          clips.find((c) => /run|jog|sprint/i.test(c.name)) ?? clips[0];
        if (primaryRun) {
          accepted.push({
            clip: prepareClipForTarget(primaryRun, targetBoneNames, targetPrefix, false),
            bucket: 'run',
          });
        }
      } else {
        // External pack (e.g. all_soccer_animations.glb): strictly keep Tackle clips only (up to 3 clean variants)
        for (const c of clips) {
          const bucket = classifyExternalClip(c.name);
          if (bucket === 'tackle' && accepted.filter((a) => a.bucket === 'tackle').length < 3) {
            accepted.push({
              clip: prepareClipForTarget(c, targetBoneNames, targetPrefix, true),
              bucket: 'tackle',
            });
          }
        }
      }

      if (accepted.length === 0) return;

      allPlayers.forEach((p) => {
        if (!p.mixer) return;
        for (const item of accepted) {
          const act = p.mixer.clipAction(item.clip);
          if (item.bucket === 'tackle') {
            act.setLoop(THREE.LoopOnce, 1);
            act.clampWhenFinished = false;
          }
          if (!p.actionPools[item.bucket]) p.actionPools[item.bucket] = [];
          p.actionPools[item.bucket]!.push(act);
          bucketLabels.add(item.bucket);
        }
      });

      setTotalClipCount((prev) => prev + accepted.length);
      setLoadedAnims((prev) => {
        const merged = new Set(prev);
        for (const b of bucketLabels) {
          merged.add(b === 'tackle' ? 'Tackle' : 'Run');
        }
        return Array.from(merged);
      });
    };

    const hydrateFromGltf = (gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }) => {
      if (disposed) return;
      const sourceScene = gltf.scene;
      const box = new THREE.Box3().setFromObject(sourceScene);
      const size = new THREE.Vector3();
      box.getSize(size);
      const baseTargetHeight = isFemaleSport ? 1.88 : 2.02;
      const baseNormScale = size.y > 0.05 ? baseTargetHeight / size.y : 1;

      const targetBoneNames = new Set<string>();
      let targetPrefix = 'mixamorig';
      sourceScene.traverse((obj) => {
        if (obj.name) {
          targetBoneNames.add(obj.name);
          const m = obj.name.match(/^(mixamorig\d*:?)Hips$/i);
          if (m) targetPrefix = m[1];
        }
      });

      allPlayers.forEach((p) => {
        const cloned = cloneSkinned(sourceScene);
        const heightVar = 0.94 + ((p.playerIdx * 17) % 13) * 0.01;
        const buildVar = 0.96 + ((p.playerIdx * 7) % 9) * 0.01;
        cloned.scale.set(
          baseNormScale * buildVar,
          baseNormScale * heightVar,
          baseNormScale * buildVar
        );
        if (dims.isPool) cloned.position.y = -1.04;

        const kitHex = p.isGk
          ? p.isHome
            ? '#84CC16'
            : '#F59E0B'
          : p.isLibero
            ? p.isHome
              ? homeLiberoColor
              : awayLiberoColor
            : p.isHome
              ? homeColor
              : awayColor;
        const teamTint = new THREE.Color(kitHex);
        const shortTint = new THREE.Color(p.isHome ? '#0F172A' : '#F8FAFC');
        const hairTint = new THREE.Color(HAIR_TONES[p.playerIdx % HAIR_TONES.length]);

        cloned.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) {
            const mesh = node as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            if (mesh.material) {
              const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).clone();
              const std = mat as THREE.MeshStandardMaterial;
              const lname = `${mesh.name} ${std.name ?? ''}`.toLowerCase();
              if ('color' in std) {
                if (/shirt|jersey|torso|top|cloth|uniform|kit|surface|sweater|tank|jacket|hoodie|vest|blouse|dress/i.test(lname)) {
                  std.map = null;
                  std.color.copy(teamTint);
                  std.emissive = teamTint.clone().multiplyScalar(0.12);
                  std.roughness = 0.54;
                  std.needsUpdate = true;
                } else if (/short|pant|bottom|joint|skirt|trouser|tight|legging|jean/i.test(lname)) {
                  std.map = null;
                  std.color.copy(shortTint);
                  std.roughness = 0.62;
                  std.needsUpdate = true;
                } else if (/hair|ponytail|braid|bang/i.test(lname)) {
                  std.color.lerp(hairTint, 0.58);
                  std.needsUpdate = true;
                } else if (!std.map && !/head|face|skin|eye|shoe|boot|body/i.test(lname)) {
                  std.color.lerp(teamTint, 0.75);
                }
              }
              mesh.material = std;
            }
          }
        });

        p.fallbackGroup.visible = false;
        p.modelRoot = cloned;
        p.root.add(cloned);
        p.mixer = new THREE.AnimationMixer(cloned);
      });

      setTotalClipCount(0);
      setLoadedAnims([]);
      if (gltf.animations.length > 0) {
        bindClipsToAllPlayers(gltf.animations, targetBoneNames, targetPrefix, false);
        allPlayers.forEach((p) => {
          switchPlayerAnim(p, 'run', 1);
          // Evaluate 1 pose frame immediately so models never freeze in T-pose if loaded while paused
          p.mixer?.update(0.016);
        });
      }
      setGlbStatus('loaded');

      // Pull ONLY clean Tackle animations from /models/all_soccer_animations.glb (cached per session)
      // (with .position tracks stripped so feet stay 100% grounded on the grass!)
      const extraPackUrl = '/models/all_soccer_animations.glb';
      if (extraPackUrl !== preferredUrl && extraPackUrl !== modelUrl) {
        void loadCachedGltf(extraPackUrl)
          .then((packGltf) => {
            if (disposed || !packGltf.animations || packGltf.animations.length === 0) return;
            bindClipsToAllPlayers(packGltf.animations, targetBoneNames, targetPrefix, true);
          })
          .catch(() => {
            /* Optional animation pack not present — safely skip */
          });
      }
    };

    const tmpBoneWorld = new THREE.Vector3();
    const syncHockeyGearToBones = (
      p: ArticulatedPlayer,
      stickPitchExtra = 0,
      stickYawExtra = 0
    ) => {
      if (!dims.isIce) return;
      if (p.helmetHolder && p.headBone) {
        p.headBone.updateWorldMatrix(true, false);
        p.headBone.getWorldPosition(tmpBoneWorld);
        p.root.worldToLocal(tmpBoneWorld);
        // Mixamo Head bone origin sits at skull base / top of neck; +0.072m seats helmet snugly on the skull!
        p.helmetHolder.position.set(tmpBoneWorld.x, tmpBoneWorld.y + 0.072, tmpBoneWorld.z + 0.008);
      }
      if (p.racketHolder && p.rightHandBone) {
        p.rightHandBone.updateWorldMatrix(true, false);
        p.rightHandBone.getWorldPosition(tmpBoneWorld);
        p.root.worldToLocal(tmpBoneWorld);
        // Glue palm grip directly to the live animated RightHand bone
        p.racketHolder.position.set(tmpBoneWorld.x, tmpBoneWorld.y, tmpBoneWorld.z);
        // Dynamically pitch shaft forward/downward so the taped blade skims cleanly on the ice (y ≈ 0.04m)
        const cosPitch = Math.max(0.28, Math.min(0.95, (tmpBoneWorld.y - 0.04) / 1.14));
        const basePitch = -Math.acos(cosPitch);
        const inwardRoll = tmpBoneWorld.x < 0 ? 0.18 : -0.18;
        p.racketHolder.rotation.set(basePitch + stickPitchExtra, stickYawExtra, inwardRoll);
      }
    };

    const syncTennisRacketToBone = (p: ArticulatedPlayer, swingImpulse = 0) => {
      if (!isTennis || !p.racketHolder) return;
      if (p.rightHandBone) {
        p.rightHandBone.updateWorldMatrix(true, false);
        p.rightHandBone.getWorldPosition(tmpBoneWorld);
        p.root.worldToLocal(tmpBoneWorld);
        // Lock grip directly to the animated RightHand palm bone — zero mid-air floating!
        p.racketHolder.position.set(tmpBoneWorld.x, tmpBoneWorld.y, tmpBoneWorld.z);
      }
      // Natural tennis forehand/ready angle: extended forward (~73° pitch) & slightly out, sweeping across on stroke!
      const swingArc = Math.sin(swingImpulse * Math.PI);
      p.racketHolder.rotation.set(
        1.28 - swingArc * 0.25,
        -0.28 + swingArc * 1.35,
        -0.36 + swingArc * 0.42
      );
    };

    void (async () => {
      // Auto-load chain:
      // 1. User-selected custom GLB override (session or IndexedDB)
      // 2. Diverse 24-model sport pool in `public/models/players/` + `animations.glb`
      // 3. Legacy `/models/athlete.glb` / `/models/athlete_women.glb` fallback
      const persistedCustom = await getPersistedCustomGlbUrl();
      if (disposed) return;

      const hasExplicitCustom = modelUrl !== '/models/athlete.glb' || Boolean(persistedCustom);

      if (!hasExplicitCustom) {
        const squadEntries = pickSquadModelEntries(sportId, allPlayers.length, `${sportId}_match`);
        const [sharedClips] = await Promise.all([
          loadSportAnimationClips(sportId),
          preloadPlayerModels(squadEntries, 'match'),
        ]);
        if (disposed) return;

        const runState: SportActionState = dims.isPool
          ? 'SwimTread'
          : dims.isIce
            ? 'Skate'
            : 'Run';
        const actionState: SportActionState =
          sportId === 'basketball'
            ? 'JumpShot'
            : sportId === 'volleyball'
              ? 'Spike'
              : sportId === 'handball'
                ? 'JumpThrow'
                : sportId === 'water_polo'
                  ? 'WaterThrow'
                  : sportId === 'tennis'
                    ? 'Forehand'
                    : sportId === 'ice_hockey'
                      ? 'SlapShot'
                      : 'Shoot';

        const runRaw =
          resolveSportActionClip(sportId, runState, sharedClips) ??
          findBestClip(sharedClips, dims.isPool ? 'swimming' : 'run', 0) ??
          sharedClips[0] ??
          null;
        const jogRaw = !dims.isPool
          ? resolveSportActionClip(sportId, 'Dribble', sharedClips) ??
            resolveSportActionClip(sportId, 'Jog', sharedClips)
          : null;
        const idleRaw = !dims.isPool
          ? resolveSportActionClip(sportId, 'Idle', sharedClips)
          : null;
        const kickRaw =
          resolveSportActionClip(sportId, actionState, sharedClips) ??
          findBestClip(sharedClips, 'kick', 0);
        const celebrateRaw = !dims.isPool
          ? resolveSportActionClip(sportId, 'Celebrate', sharedClips)
          : null;

        let loadedAny = false;
        let chunkStart = performance.now();
        let chunkCount = 0;

        for (let idx = 0; idx < allPlayers.length; idx++) {
          if (disposed) return;
          const p = allPlayers[idx];
          const kitHex = p.isGk
            ? p.isHome
              ? '#84CC16'
              : '#F59E0B'
            : p.isLibero
              ? p.isHome
                ? homeLiberoColor
                : awayLiberoColor
              : p.isHome
                ? homeColor
                : awayColor;
          const secHex = p.isHome ? '#0F172A' : '#F8FAFC';
          const rig = await instantiateNormalizedPlayer({
            sportId,
            seed: `${squadEntries[idx]?.key ?? 'p'}_${p.isHome ? 'H' : 'A'}_${p.playerIdx}`,
            modelEntry: squadEntries[idx],
            qualityTier: 'match',
            primaryColor: kitHex,
            secondaryColor: secHex,
            heightVariance: 0.94 + ((p.playerIdx * 17) % 13) * 0.01,
            targetHeight: isFemaleSport ? 1.78 : 1.88,
          });
          if (disposed) return;
          if (!rig) continue;

          loadedAny = true;
          if (dims.isPool) rig.container.position.y = -1.04;

          // Lightweight radial contact shadow under each athlete (zero shadow-map GPU overhead)
          if (!dims.isPool) {
            const footShadow = makeContactShadow(0.58, 0.62);
            p.root.add(footShadow);
          }

          p.headBone = rig.headBone;
          p.rightHandBone = rig.rightHandBone;

          if (isTennis) {
            const racketPivot = new THREE.Group();
            const racket = create3DTennisRacket(p.isHome ? homeColor : awayColor);
            racketPivot.add(racket);
            racketPivot.position.set(0.22, 0.92, 0.14);
            p.root.add(racketPivot);
            p.racketHolder = racketPivot;
          } else if (dims.isIce) {
            const gearColor = p.isGk
              ? p.isHome
                ? '#84CC16'
                : '#F59E0B'
              : p.isHome
                ? homeColor
                : awayColor;
            // Keep helmet & stick cleanly in meter-scale p.root space and track live animated Head & RightHand bones!
            const helmet = create3DHockeyHelmet(gearColor, p.isGk);
            helmet.position.set(0, rig.height - 0.18, 0.01);
            p.root.add(helmet);
            p.helmetHolder = helmet;

            const stickPivot = new THREE.Group();
            const stick = create3DHockeyStick(gearColor, p.isGk);
            stickPivot.add(stick);
            stickPivot.position.set(-0.22, 1.0, 0.16);
            stickPivot.rotation.set(-0.56, 0, 0.18);
            p.root.add(stickPivot);
            p.racketHolder = stickPivot;
          }

          p.fallbackGroup.visible = false;
          p.modelRoot = rig.container;
          p.root.add(rig.container);
          p.mixer = rig.mixer;

          if (runRaw) {
            const boundRun = getSharedBoundClip(runRaw, rig.modelRoot, { stripAllPosition: true });
            const runAct = rig.mixer.clipAction(boundRun);
            runAct.setLoop(THREE.LoopRepeat, Infinity);
            p.actionPools.run = [runAct];
          }
          if (jogRaw && jogRaw !== runRaw) {
            const boundJog = getSharedBoundClip(jogRaw, rig.modelRoot, { stripAllPosition: true });
            const jogAct = rig.mixer.clipAction(boundJog);
            jogAct.setLoop(THREE.LoopRepeat, Infinity);
            p.actionPools.jog = [jogAct];
          }
          if (idleRaw) {
            const boundIdle = getSharedBoundClip(idleRaw, rig.modelRoot, { stripAllPosition: true });
            const idleAct = rig.mixer.clipAction(boundIdle);
            idleAct.setLoop(THREE.LoopRepeat, Infinity);
            p.actionPools.idle = [idleAct];
          }
          if (kickRaw) {
            const boundKick = getSharedBoundClip(kickRaw, rig.modelRoot, { stripAllPosition: true });
            const kickAct = rig.mixer.clipAction(boundKick);
            kickAct.setLoop(THREE.LoopOnce, 1);
            kickAct.clampWhenFinished = false;
            p.actionPools.tackle = [kickAct];
          }
          if (celebrateRaw) {
            const boundCel = getSharedBoundClip(celebrateRaw, rig.modelRoot, { stripAllPosition: true });
            const celAct = rig.mixer.clipAction(boundCel);
            celAct.setLoop(THREE.LoopRepeat, Infinity);
            p.actionPools.celebrate = [celAct];
          }
          if (idleRaw && !stateRef.current.isPlaying) {
            switchPlayerAnim(p, 'idle', 0.85);
          } else if (runRaw) {
            switchPlayerAnim(p, 'run', 1);
          }
          rig.mixer.update(0.016);
          if (dims.isIce) {
            syncHockeyGearToBones(p);
          } else if (isTennis) {
            syncTennisRacketToBone(p, 0);
          }

          chunkCount++;
          if (idx + 1 < allPlayers.length && (chunkCount >= 3 || performance.now() - chunkStart >= 6)) {
            await yieldToMainFrame();
            chunkStart = performance.now();
            chunkCount = 0;
          }
        }

        if (disposed) return;
        if (loadedAny) {
          void compileSceneSafe(renderer, scene, camera);
          setTotalClipCount(sharedClips.length);
          setLoadedAnims(sharedClips.slice(0, 6).map((c) => c.name || 'Anim'));
          setGlbStatus('loaded');
          return;
        }
      }

      const candidates = [
        ...(modelUrl !== '/models/athlete.glb' ? [modelUrl] : []),
        ...(persistedCustom ? [persistedCustom] : []),
        preferredUrl,
        '/models/athlete.glb',
        '/models/all_soccer_animations.glb',
      ].filter((u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx);

      for (const candidateUrl of candidates) {
        try {
          const gltf = await loadCachedGltf(candidateUrl);
          if (disposed) return;
          hydrateFromGltf(gltf);
          return;
        } catch {
          // Try next cached/bundled candidate
        }
      }
      if (!disposed) {
        for (const p of allPlayers) {
          p.fallbackGroup.visible = true;
        }
        setGlbStatus('fallback');
      }
    })();

    // Patterned 3D Sport Ball / Puck Texture
    const ballCanvas = document.createElement('canvas');
    ballCanvas.width = 256;
    ballCanvas.height = 128;
    const bctx = ballCanvas.getContext('2d')!;
    if (sportId === 'basketball') {
      bctx.fillStyle = '#EA580C';
      bctx.fillRect(0, 0, 256, 128);
      bctx.strokeStyle = '#18181B';
      bctx.lineWidth = 4;
      bctx.beginPath();
      bctx.moveTo(0, 64);
      bctx.lineTo(256, 64);
      bctx.moveTo(128, 0);
      bctx.lineTo(128, 128);
      bctx.arc(64, 64, 48, 0, Math.PI * 2);
      bctx.stroke();
    } else if (sportId === 'tennis') {
      bctx.fillStyle = '#BEF264';
      bctx.fillRect(0, 0, 256, 128);
      bctx.strokeStyle = '#FFFFFF';
      bctx.lineWidth = 5;
      bctx.beginPath();
      bctx.arc(64, 64, 42, -Math.PI * 0.4, Math.PI * 0.4);
      bctx.moveTo(192, 22);
      bctx.arc(192, 64, 42, Math.PI * 0.6, Math.PI * 1.4);
      bctx.stroke();
    } else if (sportId === 'volleyball') {
      // Official FIVB / Olympic blue-yellow-white curved-panel volleyball
      bctx.fillStyle = '#FACC15';
      bctx.fillRect(0, 0, 256, 128);
      bctx.fillStyle = '#1D4ED8';
      bctx.fillRect(0, 0, 128, 64);
      bctx.fillRect(128, 64, 128, 64);
      // Curved Olympic seam bands
      bctx.strokeStyle = '#FFFFFF';
      bctx.lineWidth = 10;
      bctx.beginPath();
      bctx.moveTo(0, 64);
      bctx.bezierCurveTo(64, 24, 192, 104, 256, 64);
      bctx.moveTo(64, 0);
      bctx.bezierCurveTo(96, 48, 32, 80, 64, 128);
      bctx.moveTo(192, 0);
      bctx.bezierCurveTo(224, 48, 160, 80, 192, 128);
      bctx.stroke();
      bctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      bctx.lineWidth = 2;
      bctx.stroke();
    } else if (sportId === 'handball') {
      // Official IHF / EHF yellow-and-navy paneled resin handball
      bctx.fillStyle = '#F59E0B';
      bctx.fillRect(0, 0, 256, 128);
      bctx.fillStyle = '#1E3A8A';
      for (let gx = 16; gx < 256; gx += 48) {
        for (let gy = 18; gy < 128; gy += 40) {
          bctx.beginPath();
          bctx.arc(gx + (gy % 80 === 0 ? 20 : 0), gy, 10, 0, Math.PI * 2);
          bctx.fill();
        }
      }
      bctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      bctx.lineWidth = 3;
      for (let gx = 0; gx < 256; gx += 32) {
        bctx.beginPath();
        bctx.moveTo(gx, 0);
        bctx.lineTo(gx + 24, 128);
        bctx.stroke();
      }
    } else if (sportId === 'water_polo') {
      // Iconic FINA / Olympic bright yellow grippy ribbed water polo ball
      bctx.fillStyle = '#FACC15';
      bctx.fillRect(0, 0, 256, 128);
      bctx.strokeStyle = '#0F172A';
      bctx.lineWidth = 4;
      bctx.beginPath();
      bctx.moveTo(0, 64);
      bctx.lineTo(256, 64);
      for (let gx = 32; gx < 256; gx += 64) {
        bctx.moveTo(gx, 0);
        bctx.lineTo(gx, 128);
      }
      bctx.stroke();
      bctx.strokeStyle = '#1D4ED8';
      bctx.lineWidth = 6;
      bctx.beginPath();
      bctx.moveTo(0, 22);
      bctx.lineTo(256, 22);
      bctx.moveTo(0, 106);
      bctx.lineTo(256, 106);
      bctx.stroke();
    } else if (sportId === 'ice_hockey') {
      bctx.fillStyle = '#0F172A';
      bctx.fillRect(0, 0, 256, 128);
    } else {
      // Classic Champions-style patterned white/black football / handball
      bctx.fillStyle = '#F8FAFC';
      bctx.fillRect(0, 0, 256, 128);
      bctx.fillStyle = '#0F172A';
      for (let gx = 20; gx < 256; gx += 52) {
        for (let gy = 20; gy < 128; gy += 44) {
          bctx.beginPath();
          bctx.arc(gx + (gy % 88 === 0 ? 18 : 0), gy, 11, 0, Math.PI * 2);
          bctx.fill();
        }
      }
    }
    const ballTex = new THREE.CanvasTexture(ballCanvas);

    const ballRestY = dims.isIce ? 0.022 : dims.ballRadius;
    const ball = new THREE.Mesh(
      dims.isIce
        ? new THREE.CylinderGeometry(0.11, 0.11, 0.042, 20)
        : new THREE.SphereGeometry(dims.ballRadius, 24, 24),
      dims.isIce
        ? new THREE.MeshStandardMaterial({
            color: 0x0b1120,
            roughness: 0.42,
            metalness: 0.14,
          })
        : new THREE.MeshStandardMaterial({
            map: ballTex,
            roughness: 0.3,
            metalness: 0.08,
          })
    );
    ball.position.set(0, ballRestY, 0);
    ball.castShadow = !dims.isPool;
    scene.add(ball);

    const ballShadowRadius = Math.max(0.26, dims.ballRadius * 1.9);
    const ballContactShadow =
      !dims.isPool && !dims.isIce ? makeContactShadow(ballShadowRadius, 0.52) : null;
    if (ballContactShadow) {
      ballContactShadow.position.set(0, 0.025, 0);
      scene.add(ballContactShadow);
    }

    const carrierRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.9, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    );
    carrierRing.rotation.x = -Math.PI / 2;
    carrierRing.position.y = 0.06;
    carrierRing.renderOrder = 3;
    scene.add(carrierRing);

    // Expanding 3D Impact Shockwave Ring (Gold on Goal/Bucket, Cyan on Save/Tackle!)
    const impactRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const impactRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.15, 32), impactRingMat);
    impactRing.rotation.x = -Math.PI / 2;
    impactRing.position.y = 0.09;
    impactRing.renderOrder = 3;
    scene.add(impactRing);

    // 3D Glowing Ball Trajectory Trail so shots & lofted passes pop clearly!
    const TRAIL_LEN = 26;
    const trailPositions = new Float32Array(TRAIL_LEN * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const ballTrailLine = new THREE.Line(trailGeo, trailMat);
    ballTrailLine.frustumCulled = false;
    ballTrailLine.renderOrder = 3;
    scene.add(ballTrailLine);

    const goalFlash = new THREE.PointLight(0x38bdf8, 0, 75);
    goalFlash.position.set(0, 12, 0);
    scene.add(goalFlash);

    const camTarget = new THREE.Vector3();
    const lookTarget = new THREE.Vector3(0, 0.8, 0);
    const desiredLook = new THREE.Vector3();

    const easeOutCubic = (u: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3);
    const lerpAngle = (current: number, target: number, alpha: number) => {
      let diff = target - current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return current + diff * alpha;
    };

    type HighlightPhase =
      | 'turnover'
      | 'final_pass'
      | 'carry_to_shot'
      | 'shot_flight'
      | 'celebrate'
      | 'rebound'
      | 'inbound';

    interface ActivePlay3D {
      id: string;
      kind: 'score' | 'defense';
      attackHome: boolean;
      attackFromLeft: boolean;
      startSimMs: number;
      phase: HighlightPhase;
      phaseStartMs: number;
      phaseDurMs: number;
      passer: SimPlayer;
      shooter: SimPlayer;
      defender: SimPlayer;
      shotX: number;
      shotZ: number;
      goalX: number;
      goalY: number;
      goalZ: number;
      clearX: number;
      clearZ: number;
      shotOriginX: number;
      shotOriginY: number;
      shotOriginZ: number;
      reboundOriginX: number;
      reboundOriginY: number;
      reboundOriginZ: number;
      shotPoints?: number;
      wipeTriggered?: boolean;
    }

    interface BallFlight3D {
      fromX: number;
      fromY: number;
      fromZ: number;
      toX: number;
      toY: number;
      toZ: number;
      targetPlayer: SimPlayer | null;
      startMs: number;
      durMs: number;
      peakArc: number;
      trailColor: number;
      onArrive?: () => void;
    }

    interface BroadcastWipe3D {
      active: boolean;
      startRealMs: number;
      durMs: number;
      swapped: boolean;
      kickoffHome: boolean;
    }

    const homeOutfield = homePlayers.filter((p) => !p.isGk);
    const awayOutfield = awayPlayers.filter((p) => !p.isGk);
    const homeGk = homePlayers.find((p) => p.isGk) ?? homePlayers[0];
    const awayGk = awayPlayers.find((p) => p.isGk) ?? awayPlayers[0];

    // Sport-tuned real-world movement & passing physics (eliminates teleporting & robotic fixed-duration passes)
    const sportPhys = dims.isIce
      ? {
          jogSpeed: 6.8,
          sprintSpeed: 10.6,
          accel: 13.5,
          decel: 12.5,
          arriveDist: 2.6,
          passSpeed: 24.5,
          shotSpeed: 33.0,
          loftFactor: 0,
          minArc: 0,
          maxArc: 0,
          carryOffset: 0.92,
        }
      : dims.hasHoops
        ? {
            jogSpeed: 4.8,
            sprintSpeed: 7.2,
            accel: 17.5,
            decel: 21.0,
            arriveDist: 1.45,
            passSpeed: 14.5,
            shotSpeed: 14.5,
            loftFactor: 0.08,
            minArc: 0.35,
            maxArc: 1.35,
            carryOffset: 0.62,
          }
        : isHandball
          ? {
              jogSpeed: 5.0,
              sprintSpeed: 7.6,
              accel: 16.5,
              decel: 20.0,
              arriveDist: 1.55,
              passSpeed: 17.5,
              shotSpeed: 24.5,
              loftFactor: 0.045,
              minArc: 0.18,
              maxArc: 0.85,
              carryOffset: 0.52,
            }
          : dims.isPool
            ? {
                jogSpeed: 2.2,
                sprintSpeed: 3.4,
                accel: 6.5,
                decel: 8.5,
                arriveDist: 1.35,
                passSpeed: 13.5,
                shotSpeed: 20.5,
                loftFactor: 0.09,
                minArc: 0.45,
                maxArc: 1.35,
                carryOffset: 0.5,
              }
            : {
                // Football & Women's Football
                jogSpeed: 5.1,
                sprintSpeed: 8.5,
                accel: 14.0,
                decel: 18.0,
                arriveDist: 2.4,
                passSpeed: 19.5,
                shotSpeed: 28.5,
                loftFactor: 0.06,
                minArc: 0.12,
                maxArc: 2.0,
                carryOffset: 0.82,
              };

    const steerPlayer = (
      p: SimPlayer,
      tx: number,
      tz: number,
      useSprint: boolean,
      stepDt: number,
      speedMult = 1
    ): number => {
      let cx = tx;
      let cz = tz;
      const onLeft = isLeftSide(p.isHome);
      if (dims.hasNetCenter) {
        cx = onLeft
          ? Math.min(-1.5, Math.max(-halfLen + 1.4, cx))
          : Math.max(1.5, Math.min(halfLen - 1.4, cx));
      } else if (p.isGk && goalieZone.hasGoalie) {
        const clampedTarget = clampGoaliePosition3D(goalieZone, onLeft, cx, cz);
        cx = clampedTarget.x;
        cz = clampedTarget.z;
      } else {
        cx = Math.max(-halfLen + 1.25, Math.min(halfLen - 1.25, cx));
      }
      cz = Math.max(-halfWid + 1.05, Math.min(halfWid - 1.05, cz));

      const dx = cx - p.root.position.x;
      const dz = cz - p.root.position.z;
      const dist = Math.hypot(dx, dz);
      const maxSpd =
        (p.isGk
          ? sportPhys.sprintSpeed * 0.78
          : useSprint
            ? sportPhys.sprintSpeed
            : sportPhys.jogSpeed) * speedMult;

      let desVx = 0;
      let desVz = 0;
      if (dist > 0.08) {
        const ramp = Math.min(1, dist / sportPhys.arriveDist);
        const speed = maxSpd * ramp;
        desVx = (dx / dist) * speed;
        desVz = (dz / dist) * speed;
      }

      const dvx = desVx - p.vx;
      const dvz = desVz - p.vz;
      const dvMag = Math.hypot(dvx, dvz);
      const curSpd = Math.hypot(p.vx, p.vz);
      const desSpd = Math.hypot(desVx, desVz);
      const rate = desSpd < curSpd ? sportPhys.decel : sportPhys.accel;
      const maxDelta = rate * stepDt;
      if (dvMag > maxDelta && dvMag > 1e-5) {
        p.vx += (dvx / dvMag) * maxDelta;
        p.vz += (dvz / dvMag) * maxDelta;
      } else {
        p.vx = desVx;
        p.vz = desVz;
      }

      let nx = Math.max(
        -halfLen + 1.15,
        Math.min(halfLen - 1.15, p.root.position.x + p.vx * stepDt)
      );
      let nz = Math.max(
        -halfWid + 0.95,
        Math.min(halfWid - 0.95, p.root.position.z + p.vz * stepDt)
      );
      if (p.isGk && goalieZone.hasGoalie) {
        const clampedPos = clampGoaliePosition3D(goalieZone, onLeft, nx, nz);
        nx = clampedPos.x;
        nz = clampedPos.z;
      }
      p.root.position.x = nx;
      p.root.position.z = nz;
      p.prevX = nx;
      p.prevZ = nz;
      return Math.hypot(p.vx, p.vz);
    };

    let activePlay: ActivePlay3D | null = null;
    let attackingHome = true;
    const homeKickoffTaker: SimPlayer = homeOutfield[homeOutfield.length - 1] ?? allPlayers[0];
    const awayKickoffTaker: SimPlayer = awayOutfield[awayOutfield.length - 1] ?? allPlayers[allPlayers.length - 1];
    let carrier: SimPlayer = homeKickoffTaker;
    let ballInFlight = false;
    let ballFlight: BallFlight3D | null = null;
    let pendingTurnover: {
      winner: SimPlayer;
      startMs: number;
      durMs: number;
      targetHome: boolean;
    } | null = null;
    const pendingEventsQueue: MatchEvent[] = [];
    const broadcastWipe: BroadcastWipe3D = {
      active: false,
      startRealMs: 0,
      durMs: 380,
      swapped: false,
      kickoffHome: true,
    };
    let camFocusX = 0;
    let camFocusZ = 0;
    let ballVelX = 0;
    let ballVelZ = 0;
    carrierRing.position.set(carrier.root.position.x, 0.06, carrier.root.position.z);
    let kickoffExecuted = false;
    let nextBuildPassMs = 1150;

    const launchBallPass = (
      passer: SimPlayer | null,
      receiver: SimPlayer,
      nowMs: number,
      opts?: {
        trailColor?: number;
        speedMult?: number;
        minDurMs?: number;
        maxDurMs?: number;
        onArrive?: () => void;
      }
    ) => {
      const fromX = ball.position.x;
      const fromY = ball.position.y;
      const fromZ = ball.position.z;
      const dist = Math.hypot(receiver.root.position.x - fromX, receiver.root.position.z - fromZ);
      const effSpeed = sportPhys.passSpeed * (opts?.speedMult ?? 1);
      const durMs = Math.max(
        opts?.minDurMs ?? 280,
        Math.min(opts?.maxDurMs ?? 1080, (dist / Math.max(4, effSpeed)) * 1000)
      );
      const peakArc = dims.isIce
        ? 0
        : Math.max(sportPhys.minArc, Math.min(sportPhys.maxArc, dist * sportPhys.loftFactor));
      const baseRecvY = dims.hasHoops
        ? 1.18
        : isHandball
          ? 1.18
          : dims.isPool
            ? 0.62
            : ballRestY;
      if (passer && !passer.isGk && passer.actionLockUntilMs < nowMs - 250) {
        passer.lockedState = 'tackle';
        passer.actionLockUntilMs = nowMs + 320;
      }
      ballInFlight = true;
      ballFlight = {
        fromX,
        fromY,
        fromZ,
        toX: receiver.root.position.x,
        toY: baseRecvY,
        toZ: receiver.root.position.z,
        targetPlayer: receiver,
        startMs: nowMs,
        durMs,
        peakArc,
        trailColor: opts?.trailColor ?? 0x38bdf8,
        onArrive: () => {
          ballInFlight = false;
          carrier = receiver;
          opts?.onArrive?.();
        },
      };
    };

    // Dedicated Tennis Rally State Machine (NEVER passes between teammates; Rubbers 1–4 = 1v1 Singles, Rubber 5 = 2v2 Doubles!)
    interface TennisShot3D {
      fromHome: boolean;
      startMs: number;
      durMs: number;
      bounceU: number;
      bounced: boolean;
      bounceAtMs: number;
      fromX: number;
      fromY: number;
      fromZ: number;
      bounceX: number;
      bounceZ: number;
      targetX: number;
      targetZ: number;
      peakY: number;
      kind: 'serve' | 'rally' | 'lob' | 'winner' | 'ace';
      hitter: SimPlayer;
      receiver: SimPlayer;
      pointOverUntilMs: number;
    }

    let tennisShot: TennisShot3D | null = null;
    let tennisServeHome = true;
    let tennisServeDeuce = true;
    let tennisRallySeq = 0;
    let tennisScorePulseUntilMs = 0;
    let pendingTennisOutcome: {
      kind: 'winner' | 'ace' | 'lob';
      sideHome: boolean;
    } | null = null;

    const getTennisDoublesActive = (ev: MatchEvent | null) => (ev?.period ?? 1) >= 5;

    const launchTennisShot = (opts: {
      fromHome: boolean;
      kind: TennisShot3D['kind'];
      isDoubles: boolean;
      startMs: number;
      seed?: number;
    }): TennisShot3D => {
      tennisRallySeq++;
      const seq = (opts.seed ?? tennisRallySeq) + tennisRallySeq;
      const fromSide = opts.fromHome ? homePlayers : awayPlayers;
      const toSide = opts.fromHome ? awayPlayers : homePlayers;
      const dir = isLeftSide(opts.fromHome) ? 1 : -1;

      // Pick hitter: serves always come from baseline player 0; in Doubles, net player (1) occasionally hits volleys!
      const hitterIdx =
        opts.isDoubles && opts.kind === 'rally' && seq % 3 === 0 && fromSide.length > 1 ? 1 : 0;
      const hitter = fromSide[hitterIdx] ?? fromSide[0];

      // Pick receiver: in Doubles, deep balls go to baseline player (0) and shorter mid-court balls to net player (1)
      const receiverIdx =
        opts.isDoubles && opts.kind === 'rally' && seq % 4 === 1 && toSide.length > 1 ? 1 : 0;
      const receiver = toSide[receiverIdx] ?? toSide[0];

      const singlesMaxZ = halfWid * 0.54;
      const maxCourtZ = opts.isDoubles ? halfWid * 0.72 : singlesMaxZ;
      const isServeLike = opts.kind === 'serve' || opts.kind === 'ace';

      let fromX = hitter.root.position.x;
      let fromZ = hitter.root.position.z;
      let fromY = 1.05;

      if (isServeLike) {
        const serveSideSign = tennisServeDeuce ? 1 : -1;
        fromX = -dir * (halfLen * 0.82);
        fromZ = serveSideSign * (singlesMaxZ * 0.44);
        fromY = 2.1;
        hitter.root.position.x = fromX;
        hitter.root.position.z = fromZ;
      }

      // Compute authentic in-bounds bounce spot on the OPPOSITE side of the net!
      let bounceX = dir * (halfLen * 0.62);
      let bounceZ = (((seq * 37) % 11) / 5 - 1) * maxCourtZ * 0.85;
      let targetX = dir * (halfLen * 0.78);
      let targetZ = bounceZ * 1.08;
      let durMs = 880;
      let peakY = 2.05;
      let bounceU = 0.66;

      if (opts.kind === 'serve') {
        const serveSideSign = tennisServeDeuce ? 1 : -1;
        bounceX = dir * (halfLen * 0.34);
        bounceZ = -serveSideSign * (singlesMaxZ * 0.56);
        targetX = dir * (halfLen * 0.78);
        targetZ = bounceZ * 1.12;
        durMs = 740;
        peakY = 1.62;
        bounceU = 0.62;
        tennisServeDeuce = !tennisServeDeuce;
      } else if (opts.kind === 'ace') {
        const serveSideSign = tennisServeDeuce ? 1 : -1;
        bounceX = dir * (halfLen * 0.38);
        bounceZ = -serveSideSign * (singlesMaxZ * (seq % 2 === 0 ? 0.14 : 0.84));
        targetX = dir * (halfLen * 0.96);
        targetZ = bounceZ * 1.24;
        durMs = 600;
        peakY = 1.48;
        bounceU = 0.6;
        tennisServeDeuce = !tennisServeDeuce;
      } else if (opts.kind === 'winner') {
        // Blistering down-the-line or sharp cross-court winner painting the corner!
        const cornerSign = seq % 2 === 0 ? 1 : -1;
        bounceX = dir * (halfLen * 0.7);
        bounceZ = cornerSign * (maxCourtZ * 0.88);
        targetX = dir * (halfLen * 0.96);
        targetZ = bounceZ * 1.16;
        durMs = 640;
        peakY = 1.65;
        bounceU = 0.64;
      } else if (opts.kind === 'lob') {
        // Soaring high defensive lob deep to the opposing baseline
        bounceX = dir * (halfLen * 0.72);
        bounceZ = -Math.sign(fromZ || 1) * (maxCourtZ * 0.45);
        targetX = dir * (halfLen * 0.82);
        targetZ = bounceZ * 1.04;
        durMs = 1180;
        peakY = 4.6;
        bounceU = 0.72;
      } else {
        // Organic topspin rally variety: cross-court, down-the-line, or occasional short angle/drop shot
        const pattern = seq % 4;
        if (pattern === 0) {
          // Cross-court topspin drive
          bounceX = dir * (halfLen * 0.64);
          bounceZ = -Math.sign(fromZ || 1) * (maxCourtZ * 0.72);
        } else if (pattern === 1) {
          // Down-the-line strike
          bounceX = dir * (halfLen * 0.66);
          bounceZ = Math.sign(fromZ || 1) * (maxCourtZ * 0.68);
        } else if (pattern === 2 && !opts.isDoubles) {
          // Feathered shorter angle / approach shot
          bounceX = dir * (halfLen * 0.42);
          bounceZ = -Math.sign(fromZ || 1) * (maxCourtZ * 0.62);
          durMs = 820;
          peakY = 2.35;
        } else {
          // Heavy deep center-baseline rally ball
          bounceX = dir * (halfLen * 0.68);
          bounceZ = (seq % 2 === 0 ? 1 : -1) * (maxCourtZ * 0.28);
        }
        targetX =
          receiverIdx === 1
            ? dir * (halfLen * 0.34)
            : dir * Math.min(halfLen * 0.84, Math.abs(bounceX) + halfLen * 0.16);
        targetZ = Math.max(-maxCourtZ * 1.05, Math.min(maxCourtZ * 1.05, bounceZ * 1.06));
      }

      hitter.swingImpulse = 1.0;
      carrier = hitter;

      return {
        fromHome: opts.fromHome,
        startMs: opts.startMs,
        durMs,
        bounceU,
        bounced: false,
        bounceAtMs: 0,
        fromX,
        fromY,
        fromZ,
        bounceX,
        bounceZ,
        targetX,
        targetZ,
        peakY,
        kind: opts.kind,
        hitter,
        receiver,
        pointOverUntilMs: opts.kind === 'winner' || opts.kind === 'ace' ? opts.startMs + durMs + 950 : 0,
      };
    };

    // Dedicated 6v6 Olympic Volleyball 3-Touch Rally Engine (Serve -> Dig -> High Set -> Jump-Spike vs Block!)
    interface VolleyballArc3D {
      fromHome: boolean;
      touch: 'serve' | 'dig' | 'set' | 'spike' | 'kill' | 'block_win' | 'ace';
      startMs: number;
      durMs: number;
      fromX: number;
      fromY: number;
      fromZ: number;
      toX: number;
      toY: number;
      toZ: number;
      peakY: number;
      hitter: SimPlayer;
      receiver: SimPlayer;
      blocker: SimPlayer | null;
      landed: boolean;
      pointOverUntilMs: number;
    }

    let volleyArc: VolleyballArc3D | null = null;
    let volleyServeHome = true;
    let volleySeq = 0;
    let volleyScorePulseUntilMs = 0;
    let pendingVolleyOutcome: {
      kind: 'kill' | 'block_win' | 'ace';
      sideHome: boolean;
    } | null = null;

    const launchVolleyballArc = (opts: {
      fromHome: boolean;
      touch: VolleyballArc3D['touch'];
      startMs: number;
      fromPlayer?: SimPlayer;
      seed?: number;
    }): VolleyballArc3D => {
      volleySeq++;
      const seq = (opts.seed ?? volleySeq) + volleySeq;
      const fromTeam = opts.fromHome ? homePlayers : awayPlayers;
      const toTeam = opts.fromHome ? awayPlayers : homePlayers;
      const sideSign = isLeftSide(opts.fromHome) ? -1 : 1; // Left side is -X, Right side is +X
      const oppSign = -sideSign;
      const courtZMax = halfWid * 0.62;

      let hitter = opts.fromPlayer ?? fromTeam[4] ?? fromTeam[0];
      let receiver = toTeam[4] ?? toTeam[0];
      let blocker: SimPlayer | null = null;
      let fromX = hitter.root.position.x;
      let fromY = 1.65;
      let fromZ = hitter.root.position.z;
      let toX = receiver.baseX;
      let toY = 1.45;
      let toZ = receiver.baseZ;
      let peakY = 4.2;
      let durMs = 920;

      if (opts.touch === 'serve' || opts.touch === 'ace') {
        // Liberos (idx 4) never serve — back-row wings/opposites (3 or 5) serve!
        hitter = fromTeam[seq % 2 === 0 ? 3 : 5] ?? fromTeam[0];
        // Contrasting-jersey Libero (idx 4) anchors ~75% of serve-receive!
        const recvIdx = seq % 4 === 3 ? (Math.floor(seq / 4) % 2 === 0 ? 3 : 5) : 4;
        receiver = toTeam[recvIdx] ?? toTeam[0];
        fromX = sideSign * (halfLen * 0.82);
        fromY = 2.35;
        fromZ = ((seq % 3) - 1) * (courtZMax * 0.62);
        toX = oppSign * (opts.touch === 'ace' ? halfLen * 0.72 : Math.min(6.1, halfLen * 0.68));
        toY = opts.touch === 'ace' ? dims.ballRadius : 1.35;
        toZ = ((seq % 2 === 0 ? 1 : -1) * courtZMax * (opts.touch === 'ace' ? 0.82 : 0.44));
        peakY = opts.touch === 'ace' ? 3.55 : 4.25;
        durMs = opts.touch === 'ace' ? 760 : 980;
      } else if (opts.touch === 'dig') {
        // Touch 1: Libero / Back-row defender digs ball cleanly up to front-row Setter (idx 1) near 3m line
        receiver = fromTeam[1] ?? fromTeam[0];
        fromY = 1.15;
        toX = sideSign * 2.1;
        toY = 2.15;
        toZ = ((seq % 2 === 0 ? 1 : -1) * 1.15);
        peakY = 4.05;
        durMs = 760;
      } else if (opts.touch === 'set') {
        // Touch 2: Setter lofts a high arching set to Left Wing (idx 0) or Right Wing (idx 2) attacker
        const spikerIdx = seq % 2 === 0 ? 0 : 2;
        receiver = fromTeam[spikerIdx] ?? fromTeam[0];
        fromY = 2.25;
        toX = sideSign * 1.65;
        toY = 2.85;
        toZ = (spikerIdx === 0 ? -1 : 1) * (courtZMax * 0.72);
        peakY = 4.75;
        durMs = 820;
      } else if (opts.touch === 'block_win') {
        // Monster Stuff Block at the net bouncing straight back down onto attacker's floor!
        blocker = toTeam[seq % 3] ?? toTeam[1] ?? toTeam[0];
        receiver = hitter;
        fromX = sideSign * 0.45;
        fromY = 2.75;
        toX = sideSign * 2.8;
        toY = dims.ballRadius;
        toZ = Math.max(-courtZMax, Math.min(courtZMax, fromZ * 0.85));
        peakY = 3.1;
        durMs = 560;
      } else {
        // Touch 3: Jump-Spike cross-net attack (or unstoppable Kill slamming onto opponent's floor!)
        const isKill = opts.touch === 'kill';
        blocker = toTeam[fromZ < 0 ? 0 : 2] ?? toTeam[1] ?? toTeam[0];
        // Libero (idx 4) handles ~75% of defensive spike digs!
        const diggerIdx = seq % 4 === 2 ? (Math.floor(seq / 4) % 2 === 0 ? 3 : 5) : 4;
        receiver = toTeam[diggerIdx] ?? toTeam[0];
        fromX = sideSign * 1.55;
        fromY = 2.95;
        toX = oppSign * (isKill ? 4.4 + (seq % 3) * 1.1 : 6.25);
        toY = isKill ? dims.ballRadius : 1.25;
        toZ = (seq % 2 === 0 ? -1 : 1) * (courtZMax * (isKill ? 0.78 : 0.48));
        // Always clears the 2.44m top tape cleanly at x = 0!
        peakY = isKill ? 3.25 : 3.65;
        durMs = isKill ? 600 : 780;
      }

      carrier = hitter;
      return {
        fromHome: opts.fromHome,
        touch: opts.touch,
        startMs: opts.startMs,
        durMs,
        fromX,
        fromY,
        fromZ,
        toX,
        toY,
        toZ,
        peakY,
        hitter,
        receiver,
        blocker,
        landed: false,
        pointOverUntilMs:
          opts.touch === 'kill' || opts.touch === 'block_win' || opts.touch === 'ace'
            ? opts.startMs + durMs + 950
            : 0,
      };
    };

    const waterRipplesBuffer: WaterRippleSource[] = [];

    let simTimeMs = 0;
    let lastEventIdSeen = '';
    let prevFrameMs = performance.now();
    let rafId = 0;

    const resetTrailAt = (x: number, y: number, z: number) => {
      for (let i = 0; i < TRAIL_LEN; i++) {
        trailPositions[i * 3] = x;
        trailPositions[i * 3 + 1] = y;
        trailPositions[i * 3 + 2] = z;
      }
      trailGeo.attributes.position.needsUpdate = true;
    };
    resetTrailAt(0, dims.ballRadius, 0);

    const resetToKickoffFormation = (kickoffHome: boolean, nowMs: number) => {
      // Called silently at the exact opaque peak of Option A's TV broadcast wipe
      goalFlash.intensity = 0;
      impactRingMat.opacity = 0;

      if (isTennis) {
        const isDoublesNow = getTennisDoublesActive(stateRef.current.latestEvent);
        tennisServeHome = kickoffHome;
        for (const p of allPlayers) {
          p.root.position.set(p.baseX, 0, p.baseZ);
          p.prevX = p.baseX;
          p.prevZ = p.baseZ;
          p.vx = 0;
          p.vz = 0;
          p.swingImpulse = 0;
          p.root.rotation.y = isLeftSide(p.isHome) ? Math.PI / 2 : -Math.PI / 2;
        }
        let nextKind: TennisShot3D['kind'] = 'serve';
        if (pendingTennisOutcome && pendingTennisOutcome.kind === 'ace') {
          tennisServeHome = pendingTennisOutcome.sideHome;
          nextKind = 'ace';
          pendingTennisOutcome = null;
        }
        tennisShot = launchTennisShot({
          fromHome: tennisServeHome,
          kind: nextKind,
          isDoubles: isDoublesNow,
          startMs: nowMs,
        });
        ball.position.set(tennisShot.fromX, tennisShot.fromY, tennisShot.fromZ);
        resetTrailAt(tennisShot.fromX, tennisShot.fromY, tennisShot.fromZ);
        camFocusX = 0;
        camFocusZ = 0;
        return;
      }

      if (isVolleyball) {
        volleyServeHome = kickoffHome;
        for (const p of allPlayers) {
          p.root.position.set(p.baseX, 0, p.baseZ);
          p.prevX = p.baseX;
          p.prevZ = p.baseZ;
          p.vx = 0;
          p.vz = 0;
          p.root.rotation.y = isLeftSide(p.isHome) ? Math.PI / 2 : -Math.PI / 2;
        }
        let nextServeTouch: VolleyballArc3D['touch'] = 'serve';
        if (pendingVolleyOutcome && pendingVolleyOutcome.kind === 'ace') {
          volleyServeHome = pendingVolleyOutcome.sideHome;
          nextServeTouch = 'ace';
          pendingVolleyOutcome = null;
        }
        volleyArc = launchVolleyballArc({
          fromHome: volleyServeHome,
          touch: nextServeTouch,
          startMs: nowMs,
        });
        ball.position.set(volleyArc.fromX, volleyArc.fromY, volleyArc.fromZ);
        resetTrailAt(volleyArc.fromX, volleyArc.fromY, volleyArc.fromZ);
        camFocusX = 0;
        camFocusZ = 0;
        return;
      }

      attackingHome = kickoffHome;
      activePlay = null;
      ballFlight = null;
      ballInFlight = false;
      pendingTurnover = null;

      for (const p of allPlayers) {
        const onLeft = isLeftSide(p.isHome);
        const ownSign = onLeft ? -1 : 1;
        let rx = ownSign * Math.abs(p.kickoffX);
        let rz = p.kickoffZ;
        if (p.isGk) {
          rx = goalieZone.hasGoalie ? ownSign * goalieZone.restAbsX : ownSign * Math.abs(p.kickoffX);
          rz = 0;
        } else if (!dims.hasHoops && !dims.isIce && !isHandball && !dims.isPool) {
          const isKickTeam = p.isHome === kickoffHome;
          const teamOut = p.isHome ? homeOutfield : awayOutfield;
          const idx = teamOut.indexOf(p);
          const isTaker = idx === teamOut.length - 1;
          const isPartner = idx === teamOut.length - 2;
          if (isKickTeam && isTaker) {
            rx = ownSign * 0.82;
            rz = 0;
          } else if (isKickTeam && isPartner) {
            rx = ownSign * 1.75;
            rz = 2.5;
          } else {
            rx = onLeft
              ? Math.min(-3.2, -Math.abs(p.baseX) * 0.78 - 2.2)
              : Math.max(3.2, Math.abs(p.baseX) * 0.78 + 2.2);
            rz = p.baseZ * 0.88;
            if (!isKickTeam && Math.hypot(rx, rz) < 9.8) {
              const ang = Math.atan2(rz || (idx % 2 === 0 ? 1 : -1) * 0.4, Math.max(1, Math.abs(rx)));
              rx = ownSign * Math.max(3.5, Math.cos(ang) * 10.1);
              rz = Math.sin(ang) * 10.1;
            }
          }
        } else {
          rx = ownSign * Math.abs(p.kickoffX);
        }
        p.root.position.set(rx, 0, rz);
        p.prevX = rx;
        p.prevZ = rz;
        p.vx = 0;
        p.vz = 0;
        p.actionLockUntilMs = 0;
        p.lockedState = null;
        p.root.rotation.y = onLeft ? Math.PI / 2 : -Math.PI / 2;
      }

      ball.position.set(0, ballRestY, 0);
      ballVelX = 0;
      ballVelZ = 0;
      resetTrailAt(0, ballRestY, 0);

      // Snap broadcast camera cleanly to center circle while screen is dark at wipe peak
      camFocusX = 0;
      camFocusZ = 0;
      const camCfg = arenaSpec.camera;
      const zDiv = Math.max(0.8, Math.min(1.85, stateRef.current.cameraZoom * stateRef.current.gestureZoom));
      if (stateRef.current.cameraMode === 'broadcast') {
        camera.position.set(0, camCfg.broadcastY / zDiv, camCfg.broadcastZ / zDiv);
        lookTarget.set(0, 1.0, 0);
        camera.lookAt(lookTarget);
      }

      const taker = kickoffHome ? homeKickoffTaker : awayKickoffTaker;
      const teamOut = kickoffHome ? homeOutfield : awayOutfield;
      const recvIdx = Math.max(0, Math.floor(teamOut.length * 0.48));
      const recv = teamOut[recvIdx] !== taker ? teamOut[recvIdx] : teamOut[0] ?? taker;
      carrier = taker;
      carrierRing.position.set(taker.root.position.x, 0.06, taker.root.position.z);
      launchBallPass(taker, recv, nowMs + 140, { speedMult: 0.95 });
      nextBuildPassMs = nowMs + 1250;
    };

    const pushTrailPoint = (x: number, y: number, z: number) => {
      for (let i = 0; i < TRAIL_LEN - 1; i++) {
        trailPositions[i * 3] = trailPositions[(i + 1) * 3];
        trailPositions[i * 3 + 1] = trailPositions[(i + 1) * 3 + 1];
        trailPositions[i * 3 + 2] = trailPositions[(i + 1) * 3 + 2];
      }
      const last = (TRAIL_LEN - 1) * 3;
      trailPositions[last] = x;
      trailPositions[last + 1] = y;
      trailPositions[last + 2] = z;
      trailGeo.attributes.position.needsUpdate = true;
    };

    const startPlayForEvent = (ev: MatchEvent) => {
      if (isTennis) {
        const isDoubles = getTennisDoublesActive(ev);
        if (ev.type === 'score') {
          const winnerHome = ev.team === 'home';
          const isAce = /\bace\b/i.test(ev.text);
          if (isAce) {
            tennisServeHome = winnerHome;
            pendingTennisOutcome = null;
            tennisShot = launchTennisShot({
              fromHome: winnerHome,
              kind: 'ace',
              isDoubles,
              startMs: simTimeMs,
              seed: ev.id.charCodeAt(ev.id.length - 1),
            });
            resetTrailAt(tennisShot.fromX, tennisShot.fromY, tennisShot.fromZ);
          } else {
            // Queue a blistering Winner on the very next strike from the winning side!
            pendingTennisOutcome = { kind: 'winner', sideHome: winnerHome };
            if (!tennisShot) {
              tennisShot = launchTennisShot({
                fromHome: !winnerHome,
                kind: 'rally',
                isDoubles,
                startMs: simTimeMs,
              });
            }
          }
        } else if (ev.type === 'defense') {
          const defHome = ev.team === 'home';
          pendingTennisOutcome = { kind: 'lob', sideHome: defHome };
          if (!tennisShot) {
            tennisShot = launchTennisShot({
              fromHome: !defHome,
              kind: 'rally',
              isDoubles,
              startMs: simTimeMs,
            });
          }
        } else if (!tennisShot) {
          tennisShot = launchTennisShot({
            fromHome: tennisServeHome,
            kind: 'serve',
            isDoubles,
            startMs: simTimeMs,
          });
        }
        return;
      }

      if (isVolleyball) {
        const evText = `${ev.text ?? ''}`.toLowerCase();
        if (ev.type === 'score') {
          const winnerHome = ev.team === 'away' ? false : true;
          const isAceEv = /ace|serve/i.test(evText);
          const isBlockEv = /block|stuff|roof/i.test(evText);
          pendingVolleyOutcome = {
            kind: isAceEv ? 'ace' : isBlockEv ? 'block_win' : 'kill',
            sideHome: winnerHome,
          };
          if (!volleyArc) {
            volleyArc = launchVolleyballArc({
              fromHome: winnerHome,
              touch: isAceEv ? 'ace' : 'serve',
              startMs: simTimeMs,
              seed: ev.id.charCodeAt(ev.id.length - 1),
            });
            resetTrailAt(volleyArc.fromX, volleyArc.fromY, volleyArc.fromZ);
          }
        } else if (ev.type === 'defense') {
          const defHome = ev.team === 'home';
          pendingVolleyOutcome = { kind: 'block_win', sideHome: defHome };
        } else if (!volleyArc) {
          volleyArc = launchVolleyballArc({
            fromHome: volleyServeHome,
            touch: 'serve',
            startMs: simTimeMs,
          });
        }
        return;
      }

      const beginInvasionEvent = (nextEv: MatchEvent) => {
        if (nextEv.type === 'kickoff' || nextEv.type === 'period_end' || nextEv.type === 'full_time') {
          return;
        }
        const isDefense = nextEv.type === 'defense';
        const isScore = nextEv.type === 'score';
        const attHome =
          nextEv.team === 'neutral'
            ? attackingHome
            : isDefense
              ? nextEv.team === 'away'
                ? true
                : false
              : nextEv.team === 'home';

        const attPool = attHome
          ? homeOutfield.length
            ? homeOutfield
            : homePlayers
          : awayOutfield.length
            ? awayOutfield
            : awayPlayers;
        const defPool = attHome
          ? awayOutfield.length
            ? awayOutfield
            : awayPlayers
          : homeOutfield.length
            ? homeOutfield
            : homePlayers;

        if (!isScore && !isDefense) {
          // Routine event: NEVER interrupt a live pass or teleport the ball!
          if (attHome !== attackingHome && !ballInFlight && !pendingTurnover) {
            // Smooth contested turnover: nearest player on new attacking team closes in and wins the ball
            let winner = attPool[0];
            let bestD = Infinity;
            for (const cand of attPool) {
              const d = Math.hypot(
                cand.root.position.x - ball.position.x,
                cand.root.position.z - ball.position.z
              );
              if (d < bestD) {
                bestD = d;
                winner = cand;
              }
            }
            if (winner) {
              pendingTurnover = {
                winner,
                startMs: simTimeMs,
                durMs: 360,
                targetHome: attHome,
              };
            }
          }
          return;
        }

        const attFromLeft = isLeftSide(attHome);
        const evHash =
          nextEv.id.charCodeAt(nextEv.id.length - 1) +
          nextEv.id.charCodeAt(Math.max(0, nextEv.id.length - 2)) * 7;
        const sortedAtt = [...attPool].sort((a, b) =>
          attFromLeft ? b.baseX - a.baseX : a.baseX - b.baseX
        );
        // Rotate across top 3 attackers so different players finish highlights organically
        const topShooters = sortedAtt.slice(0, Math.min(3, sortedAtt.length));
        let shooter = topShooters[evHash % Math.max(1, topShooters.length)] ?? attPool[0];

        // Chain directly from whoever currently holds the ball (or closest teammate to live ball)
        let passer: SimPlayer = attPool[0];
        if (carrier.isHome === attHome && attPool.includes(carrier)) {
          passer = carrier;
          if (shooter === passer && topShooters.length > 1) {
            shooter = topShooters.find((cand) => cand !== passer) ?? shooter;
          }
        } else {
          let bestDist = Infinity;
          for (const cand of attPool) {
            if (cand === shooter && attPool.length > 1) continue;
            const d = Math.hypot(
              cand.root.position.x - ball.position.x,
              cand.root.position.z - ball.position.z
            );
            if (d < bestDist) {
              bestDist = d;
              passer = cand;
            }
          }
        }

        const defender =
          !dims.hasHoops && !dims.hasNetCenter
            ? attHome
              ? awayGk
              : homeGk
            : defPool[evHash % Math.max(1, defPool.length)] ?? defPool[0];

        const dir = attFromLeft ? 1 : -1;
        const laneSeed = (evHash % 3) - 1; // -1, 0, 1
        const heightSeed = evHash % 3; // 0, 1, 2
        const shotPoints = nextEv.points ?? 1;
        // Aim strictly DEEP INSIDE each sport's true goal mouth & beneath the crossbar (never beside the post!)
        const rimAbsX = halfLen - arenaSpec.goalLineInset;
        const goalX = dims.hasHoops
          ? dir * rimAbsX
          : dims.isIce
            ? dir * (halfLen - arenaSpec.goalLineInset + 0.72)
            : isHandball || dims.isPool
              ? dir * (halfLen + 0.65)
              : dir * (halfLen + 1.05);
        const goalY = dims.hasHoops
          ? 3.06
          : dims.isIce
            ? 0.24 + (heightSeed % 2) * 0.24
            : dims.isPool
              ? 0.36 + (heightSeed % 2) * 0.22
              : isHandball
                ? 0.72 + heightSeed * 0.26
                : 0.85 + heightSeed * 0.32;
        const goalZ = dims.hasHoops
          ? 0
          : dims.isIce
            ? laneSeed * 0.42
            : isHandball || dims.isPool
              ? laneSeed * 0.88
              : laneSeed * 2.15;

        let shotX: number;
        let shotZ: number;
        if (dims.hasHoops) {
          // Real FIBA 28×15m court: rim at ±12.425m, FT line 4.6m from rim, 3PT arc 6.75m from rim
          if (shotPoints === 1) {
            shotX = dir * (rimAbsX - 4.6);
            shotZ = 0;
          } else if (shotPoints === 3) {
            if (evHash % 5 === 4) {
              // Corner 3-pointer right outside corner arc
              shotX = dir * (rimAbsX - 1.15);
              shotZ = (laneSeed >= 0 ? 1 : -1) * Math.min(halfWid - 0.85, 6.55);
            } else if (laneSeed === 0) {
              // Top-of-key 3-pointer directly behind the 6.75m arc
              shotX = dir * (rimAbsX - 6.85);
              shotZ = 0;
            } else {
              // Wing 3-pointer along the 6.85m arc (sqrt(5.35^2 + 4.3^2) ≈ 6.86m)
              shotX = dir * (rimAbsX - 5.35);
              shotZ = laneSeed * 4.3;
            }
          } else {
            // 2PT: rim drive/dunk (2.0m), paint floater (3.3m), or elbow mid-range (4.6m)
            const twoPtVariant = evHash % 3;
            if (twoPtVariant === 0) {
              shotX = dir * (rimAbsX - 2.0);
              shotZ = laneSeed * 1.15;
            } else if (twoPtVariant === 1) {
              shotX = dir * (rimAbsX - 3.3);
              shotZ = laneSeed * 1.65;
            } else {
              shotX = dir * (rimAbsX - 4.6);
              shotZ = (laneSeed === 0 ? 1 : laneSeed) * 2.4;
            }
          }
        } else if (isHandball) {
          shotX = dir * (halfLen - 8.2);
          shotZ = laneSeed * (halfWid * 0.32);
        } else if (dims.isPool) {
          shotX = dir * (halfLen - 4.8);
          shotZ = laneSeed * (halfWid * 0.32);
        } else if (dims.isIce) {
          // Slot / faceoff circles (~6–8m from goal line)
          shotX = dir * (halfLen - arenaSpec.goalLineInset - (6.2 + (evHash % 3) * 1.1));
          shotZ = laneSeed * (halfWid * 0.28);
        } else {
          // Football & Women's Football (105×68m, penalty box = 16.5m): ~83% inside the box, rare edge-of-box curler
          const fbVariant = evHash % 6;
          if (fbVariant <= 1) {
            shotX = dir * (halfLen - 9.2);
            shotZ = laneSeed * 4.2;
          } else if (fbVariant <= 3) {
            shotX = dir * (halfLen - 12.0);
            shotZ = laneSeed * 6.0;
          } else if (fbVariant === 4) {
            shotX = dir * (halfLen - 14.5);
            shotZ = (laneSeed === 0 ? 1 : laneSeed) * 8.2;
          } else {
            shotX = dir * (halfLen - 17.5);
            shotZ = laneSeed * 5.2;
          }
        }

        // Prefer an advanced attacker already nearest the shooting zone so passes never force 40m sprints
        if (topShooters.length > 1) {
          const candidates = topShooters.filter((cand) => cand !== passer);
          if (candidates.length > 0) {
            candidates.sort(
              (a, b) =>
                Math.hypot(a.root.position.x - shotX, a.root.position.z - shotZ) -
                Math.hypot(b.root.position.x - shotX, b.root.position.z - shotZ)
            );
            shooter = candidates[0];
          }
        }

        const shooterCarryDist = Math.hypot(
          shooter.root.position.x - shotX,
          shooter.root.position.z - shotZ
        );
        const carryDurMs = dims.hasHoops
          ? Math.max(680, Math.min(1450, (shooterCarryDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 260))
          : Math.max(820, Math.min(1750, (shooterCarryDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 300));
        const clearX = dir * (halfLen * 0.22);
        const clearZ = -laneSeed * (halfWid * 0.42);

        const needsTurnover = carrier.isHome !== attHome;
        pendingTurnover = null;
        attackingHome = attHome;

        const playObj: ActivePlay3D = {
          id: nextEv.id,
          kind: isScore ? 'score' : 'defense',
          attackHome: attHome,
          attackFromLeft: attFromLeft,
          startSimMs: simTimeMs,
          phase: needsTurnover ? 'turnover' : passer === shooter ? 'carry_to_shot' : 'final_pass',
          phaseStartMs: simTimeMs,
          phaseDurMs: needsTurnover ? 380 : passer === shooter ? carryDurMs : 650,
          passer,
          shooter,
          defender,
          shotX,
          shotZ,
          goalX,
          goalY,
          goalZ,
          clearX,
          clearZ,
          shotOriginX: ball.position.x,
          shotOriginY: ball.position.y,
          shotOriginZ: ball.position.z,
          reboundOriginX: goalX,
          reboundOriginY: ballRestY,
          reboundOriginZ: goalZ,
          shotPoints,
          wipeTriggered: false,
        };
        activePlay = playObj;

        if (!needsTurnover && passer !== shooter) {
          // Launch assist/through-pass directly from live ball coordinates (ZERO ball teleport!)
          launchBallPass(passer, shooter, simTimeMs, {
            trailColor: 0x38bdf8,
            speedMult: 1.15,
            minDurMs: 280,
            maxDurMs: 780,
            onArrive: () => {
              if (activePlay === playObj && playObj.phase === 'final_pass') {
                const remDist = Math.hypot(
                  playObj.shooter.root.position.x - playObj.shotX,
                  playObj.shooter.root.position.z - playObj.shotZ
                );
                playObj.phase = 'carry_to_shot';
                playObj.phaseStartMs = simTimeMs;
                playObj.phaseDurMs = dims.hasHoops
                  ? Math.max(620, Math.min(1400, (remDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 240))
                  : Math.max(750, Math.min(1650, (remDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 260));
              }
            },
          });
        } else if (!needsTurnover && passer === shooter) {
          ballFlight = null;
          ballInFlight = false;
          carrier = shooter;
        }
      };

      // Queue incoming highlights instead of violently cutting active plays mid-shot!
      if (broadcastWipe.active || activePlay !== null) {
        const isImportant = ev.type === 'score' || ev.type === 'defense';
        if (isImportant) {
          pendingEventsQueue.push(ev);
          while (pendingEventsQueue.length > 2) {
            pendingEventsQueue.shift();
          }
        }
        return;
      }

      beginInvasionEvent(ev);
    };

    // Reusable zero-GC math scratch objects for broadcast quaternion slerp, sprint lean & 3-tier throttled mixers
    const camFrustum = new THREE.Frustum();
    const projScreenMatrix = new THREE.Matrix4();
    const UP_AXIS = new THREE.Vector3(0, 1, 0);
    const targetFacingQuat = new THREE.Quaternion();
    const prevEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    const sportAnimator = new SportPlayerAnimator();

    const applyBroadcastAnimPose = (
      p: ArticulatedPlayer,
      desiredYaw: number,
      speedPerSec: number,
      rotAlpha: number,
      dt: number,
      forcedState?: AnimState,
      customTempo?: number
    ) => {
      prevEuler.setFromQuaternion(p.root.quaternion, 'YXZ');
      const prevYaw = prevEuler.y;
      targetFacingQuat.setFromAxisAngle(UP_AXIS, desiredYaw);
      p.root.quaternion.slerp(targetFacingQuat, rotAlpha);

      // Subtle forward sprint lean & lateral turn banking on visual modelRoot (dry surfaces only)
      if (p.modelRoot && !dims.isPool) {
        let yawDiff = desiredYaw - prevYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        const targetPitch = Math.min(0.11, Math.max(0, (speedPerSec - 1.2) * 0.022));
        const targetRoll = Math.max(-0.14, Math.min(0.14, -yawDiff * Math.min(1, speedPerSec * 0.18) * 0.35));
        const leanAlpha = 1 - Math.exp(-9 * dt);
        p.modelRoot.rotation.x += (targetPitch - p.modelRoot.rotation.x) * leanAlpha;
        p.modelRoot.rotation.z += (targetRoll - p.modelRoot.rotation.z) * leanAlpha;
      }

      if (!p.mixer) return;
      const desiredState: AnimState =
        forcedState ??
        (dims.isPool
          ? 'run'
          : speedPerSec < 0.42
            ? 'idle'
            : speedPerSec < 2.65
              ? 'jog'
              : 'run');
      const tempo =
        customTempo ??
        (desiredState === 'idle'
          ? 0.9
          : desiredState === 'celebrate'
            ? 1.05
            : desiredState === 'tackle'
              ? 1.08
              : desiredState === 'jog'
                ? Math.max(0.65, Math.min(1.25, speedPerSec * 0.38))
                : dims.isPool
                  ? speedPerSec < 0.65
                    ? 0.48
                    : Math.max(0.62, Math.min(1.45, speedPerSec * 0.26))
                  : Math.max(0.75, Math.min(1.6, speedPerSec * 0.25)));

      switchPlayerAnim(p, desiredState, tempo);

      // 3-Tier Distance & Relevance AnimationMixer Throttling (60Hz carrier/nearby, 30Hz support, 15Hz distant / 0Hz off-frustum)
      const isActiveActor =
        forcedState === 'celebrate' ||
        forcedState === 'tackle' ||
        carrier === p ||
        activePlay?.shooter === p ||
        activePlay?.passer === p ||
        activePlay?.defender === p;
      const tier = sportAnimator.classifyTier(
        p.root.position.x,
        p.root.position.z,
        ball.position.x,
        ball.position.z,
        isActiveActor,
        speedPerSec
      );
      sportAnimator.updateAgentMixer(p, dt, tier, camFrustum, p.playerIdx);
    };

    // Capped, damped micro-camera-shake (zero allocations, toggleable in Settings)
    let shakeEnabled = getCameraShakeEnabled();
    const unsubCameraShake = subscribeCameraShake((next) => {
      shakeEnabled = next;
      if (!next) {
        shakeIntensity = 0;
      }
    });
    let shakeIntensity = 0;
    let shakePhase = 0;
    const triggerMicroCameraShake = (strength: number) => {
      if (!shakeEnabled) return;
      shakeIntensity = Math.min(0.42, Math.max(shakeIntensity, strength));
    };

    let perfFrames = 0;
    let perfSampleStart = performance.now();
    let lowFpsConsecutiveSec = 0;
    let lowFpsNotified = false;
    let lastAppliedPlayers = true;
    let lastAppliedFx = true;

    const animate = (timeMs: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (timeMs - prevFrameMs) / 1000));
      prevFrameMs = timeMs;
      if (contextLostPaused) return;
      sportAnimator.beginFrame();
      const cur = stateRef.current;

      // Refresh camera frustum once per frame for off-screen AnimationMixer culling
      camera.updateMatrixWorld();
      projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      camFrustum.setFromProjectionMatrix(projScreenMatrix);

      // Toggle camera-side stands & crowd so ALL 3 visible sides (Left, Far, Right) ALWAYS have
      // full 3D crowd while NEVER blocking the camera behind the viewer!
      const isEndzoneCam = cur.cameraMode === 'endzone';
      if (realStands) {
        realStands.sides.north.visible = true;
        realStands.sides.east.visible = true;
        realStands.sides.south.visible = isEndzoneCam;
        realStands.sides.west.visible = !isEndzoneCam;
      }
      realCrowd3D.sides.north.visible = true;
      realCrowd3D.sides.east.visible = true;
      realCrowd3D.sides.south.visible = isEndzoneCam;
      realCrowd3D.sides.west.visible = !isEndzoneCam;
      if (fallbackSouthGroup) fallbackSouthGroup.visible = isEndzoneCam;
      if (fallbackWestGroup) fallbackWestGroup.visible = !isEndzoneCam;
      if (ledBoardSouth) ledBoardSouth.visible = isEndzoneCam;
      if (jumbotronFixture) {
        jumbotronFixture.group.visible = isEndzoneCam;
      }

      // Keep Tennis Singles (Rubbers 1–4) vs Deciding Doubles (Rubber 5) court roster synced even while paused
      const isDoublesRubber = isTennis && getTennisDoublesActive(cur.latestEvent);
      if (isTennis) {
        if (homePlayers[1]) homePlayers[1].root.visible = isDoublesRubber;
        if (awayPlayers[1]) awayPlayers[1].root.visible = isDoublesRubber;
      }

      // Drive Option A's 0.38s TV broadcast wipe directly on DOM style (zero React re-renders!)
      if (broadcastWipe.active) {
        const wipeElapsed = timeMs - broadcastWipe.startRealMs;
        const fadeInMs = 140;
        const holdMs = 60;
        const fadeOutMs = 180;
        let opacity = 0;
        if (wipeElapsed < fadeInMs) {
          opacity = wipeElapsed / fadeInMs;
        } else if (wipeElapsed < fadeInMs + holdMs) {
          opacity = 1;
          if (!broadcastWipe.swapped) {
            broadcastWipe.swapped = true;
            resetToKickoffFormation(broadcastWipe.kickoffHome, simTimeMs);
          }
        } else if (wipeElapsed < fadeInMs + holdMs + fadeOutMs) {
          opacity = 1 - (wipeElapsed - fadeInMs - holdMs) / fadeOutMs;
        } else {
          opacity = 0;
          broadcastWipe.active = false;
        }
        if (wipeOverlayRef.current) {
          wipeOverlayRef.current.style.opacity = opacity.toFixed(3);
        }
      } else if (wipeOverlayRef.current && wipeOverlayRef.current.style.opacity !== '0') {
        wipeOverlayRef.current.style.opacity = '0';
      }

      // Apply official per-sport side switches BEFORE processing the new period/set/game event!
      const nextSidesSwapped = Boolean(cur.sidesSwapped);
      if (nextSidesSwapped !== appliedSidesSwapped) {
        appliedSidesSwapped = nextSidesSwapped;
        applySideOrientationToPlayers(false);
        pendingEventsQueue.length = 0;
        activePlay = null;
        ballFlight = null;
        ballInFlight = false;
        pendingTurnover = null;
        broadcastWipe.active = false;
        if (wipeOverlayRef.current) {
          wipeOverlayRef.current.style.opacity = '0';
        }
        resetToKickoffFormation(attackingHome, simTimeMs);
      }

      if (cur.latestEvent && cur.latestEvent.id !== lastEventIdSeen) {
        lastEventIdSeen = cur.latestEvent.id;
        startPlayForEvent(cur.latestEvent);
        if (cur.latestEvent.type === 'score') {
          triggerMicroCameraShake(0.32);
        } else if (cur.latestEvent.type === 'defense') {
          triggerMicroCameraShake(0.16);
        } else if (cur.latestEvent.type === 'drama') {
          triggerMicroCameraShake(0.2);
        }
      }

      // Drain queued key highlights cleanly once the active play & wipe finish
      if (
        cur.isPlaying &&
        !isTennis &&
        !isVolleyball &&
        !activePlay &&
        !broadcastWipe.active &&
        pendingEventsQueue.length > 0
      ) {
        const nextQueued = pendingEventsQueue.shift();
        if (nextQueued) {
          startPlayForEvent(nextQueued);
        }
      }

      const play = activePlay;
      const isScorePulse = isTennis
        ? Boolean(cur.isPlaying && simTimeMs < tennisScorePulseUntilMs)
        : isVolleyball
          ? Boolean(cur.isPlaying && simTimeMs < volleyScorePulseUntilMs)
          : Boolean(cur.isPlaying && play?.kind === 'score' && play.phase === 'celebrate');

      // Scroll legacy perimeter LED sponsor ads ONLY when legacy fallback venue is active
      if (ledTex) {
        ledTex.offset.x = (timeMs * 0.000045) % 1;
      }

      // Strictly freeze player movement & ball physics when paused
      if (cur.isPlaying) {
        const speedScale =
          isTennis || isVolleyball
            ? cur.playbackSpeed >= 4
              ? 1.85
              : cur.playbackSpeed >= 2
                ? 1.35
                : cur.playbackSpeed <= 0.5
                  ? 0.8
                  : 1.0
            : cur.playbackSpeed >= 4
              ? 2.15
              : cur.playbackSpeed >= 2
                ? 1.48
                : cur.playbackSpeed <= 0.5
                  ? 0.78
                  : 1.0;
        const simDt = dt * speedScale;
        simTimeMs += simDt * 1000;
        const t = simTimeMs * 0.001;

        const moveAlpha = 1 - Math.exp(-3.6 * dt);
        const sprintAlpha = 1 - Math.exp(-5.8 * dt);
        const rotAlpha = 1 - Math.exp(-9.5 * simDt);

        if (isTennis) {
          // =========================================================================
          // DEDICATED TENNIS 3D RALLY ENGINE (1v1 Singles R1–4, 2v2 Doubles R5)
          // Strictly cross-net strokes with authentic bounce arcs — ZERO team passes!
          // =========================================================================
          if (!tennisShot) {
            tennisShot = launchTennisShot({
              fromHome: tennisServeHome,
              kind: 'serve',
              isDoubles: isDoublesRubber,
              startMs: simTimeMs,
            });
            resetTrailAt(tennisShot.fromX, tennisShot.fromY, tennisShot.fromZ);
          }

          let bx = ball.position.x;
          let by = ball.position.y;
          let bz = ball.position.z;

          const shot = tennisShot;
          const uRaw = (simTimeMs - shot.startMs) / shot.durMs;
          const isPointEnding = shot.kind === 'winner' || shot.kind === 'ace';

          if (uRaw <= 1.0) {
            const u = Math.max(0, uRaw);
            if (u <= shot.bounceU) {
              // Phase 1: Strike -> Clears Net -> Dips to In-Bounds Court Bounce!
              const seg = u / shot.bounceU;
              bx = shot.fromX + (shot.bounceX - shot.fromX) * seg;
              bz = shot.fromZ + (shot.bounceZ - shot.fromZ) * seg;
              const baseLineY = shot.fromY * (1 - seg) + dims.ballRadius * seg;
              by = Math.max(dims.ballRadius, baseLineY + Math.sin(seg * Math.PI) * shot.peakY);
            } else {
              // Trigger crisp court-bounce ring exactly on first impact!
              if (!shot.bounced) {
                shot.bounced = true;
                shot.bounceAtMs = simTimeMs;
                impactRing.position.set(shot.bounceX, 0.07, shot.bounceZ);
                impactRingMat.color.setHex(
                  isPointEnding ? 0xfacc15 : shot.kind === 'lob' ? 0x38bdf8 : 0xf8fafc
                );
                if (isPointEnding) {
                  tennisScorePulseUntilMs = simTimeMs + 1600;
                  goalFlash.color.set(shot.fromHome ? homeColor : awayColor);
                  goalFlash.intensity = 5.5;
                  realCrowd3D.triggerReaction(1.3);
                }
              }
              // Phase 2: Post-bounce rise into receiver's strike zone (or roll-out on Winner/Ace)
              const seg = (u - shot.bounceU) / (1 - shot.bounceU);
              bx = shot.bounceX + (shot.targetX - shot.bounceX) * seg;
              bz = shot.bounceZ + (shot.targetZ - shot.bounceZ) * seg;
              if (isPointEnding) {
                by = dims.ballRadius + Math.sin(seg * Math.PI) * 0.72 * (1 - seg * 0.35);
              } else {
                const strikeH = 1.04;
                by = dims.ballRadius + (strikeH - dims.ballRadius) * Math.sin(seg * Math.PI * 0.52);
              }
            }

            trailMat.color.setHex(
              isPointEnding ? 0xfacc15 : shot.kind === 'lob' ? 0x38bdf8 : 0xbef264
            );
            carrier = u < 0.35 ? shot.hitter : shot.receiver;
          } else if (isPointEnding && simTimeMs < shot.pointOverUntilMs) {
            // Brief winner roll-out & crowd celebration before TV wipe to next set highlight
            const settle = 1 - Math.exp(-5 * dt);
            bx += (shot.targetX - bx) * settle;
            bz += (shot.targetZ - bz) * settle;
            by += (dims.ballRadius - by) * settle;
          } else {
            // Strike immediately back ACROSS THE NET (or crisp TV wipe into next set highlight's serve)!
            if (isPointEnding) {
              if (!broadcastWipe.active) {
                broadcastWipe.active = true;
                broadcastWipe.startRealMs = timeMs;
                broadcastWipe.durMs = 320;
                broadcastWipe.swapped = false;
                broadcastWipe.kickoffHome = !tennisServeHome;
              }
            } else {
              const nextFromHome = !shot.fromHome;
              let nextKind: TennisShot3D['kind'] = 'rally';
              if (pendingTennisOutcome && pendingTennisOutcome.sideHome === nextFromHome) {
                nextKind = pendingTennisOutcome.kind;
                pendingTennisOutcome = null;
              }
              tennisShot = launchTennisShot({
                fromHome: nextFromHome,
                kind: nextKind,
                isDoubles: isDoublesRubber,
                startMs: simTimeMs,
              });
              bx = tennisShot.fromX;
              by = tennisShot.fromY;
              bz = tennisShot.fromZ;
            }
          }

          // Animate court-bounce chalk/gold ring & goal flash decay
          goalFlash.intensity *= Math.exp(-3.4 * dt);
          if (tennisShot.bounced) {
            const age = (simTimeMs - tennisShot.bounceAtMs) / 1000;
            const maxAge = isPointEnding ? 1.15 : 0.48;
            if (age < maxAge) {
              const s = 0.55 + age * (isPointEnding ? 3.8 : 2.6);
              impactRing.scale.set(s, s, 1);
              impactRingMat.opacity = Math.max(0, (isPointEnding ? 0.92 : 0.55) * (1 - age / maxAge));
            } else {
              impactRingMat.opacity = 0;
            }
          } else {
            impactRingMat.opacity = 0;
          }

          // Move tennis athletes with authentic baseline / net footwork & cross-net facing
          const activeShot = tennisShot;
          const tennisMoveAlpha = 1 - Math.exp(-6.5 * dt);
          const tennisSprintAlpha = 1 - Math.exp(-9.2 * dt);

          for (const p of allPlayers) {
            if (!p.root.visible) continue;
            const onLeft = isLeftSide(p.isHome);
            const sideSign = onLeft ? -1 : 1;
            const isBaseline = p === homePlayers[0] || p === awayPlayers[0];
            let tx = isBaseline ? sideSign * (halfLen * 0.78) : sideSign * (halfLen * 0.32);
            let tz = isDoublesRubber
              ? isBaseline
                ? -Math.sign(activeShot.bounceZ || 1) * 1.4
                : Math.sign(activeShot.bounceZ || 1) * 2.1
              : 0;
            let sprinting = false;

            if (p === activeShot.receiver) {
              sprinting = true;
              if (activeShot.kind === 'winner' || activeShot.kind === 'ace') {
                // Defender sprints hard toward the corner but comes up slightly short on a Winner/Ace!
                tx = sideSign * (halfLen * 0.78);
                tz = activeShot.bounceZ * 0.58;
              } else {
                tx = activeShot.targetX;
                tz = activeShot.targetZ;
              }
            } else if (p === activeShot.hitter) {
              // Recover smoothly toward center-baseline after striking (authentic split-step recovery!)
              const sinceHit = (simTimeMs - activeShot.startMs) / 1000;
              if (sinceHit < 0.28) {
                tx = activeShot.fromX;
                tz = activeShot.fromZ;
              } else {
                tx = isBaseline ? sideSign * (halfLen * 0.78) : sideSign * (halfLen * 0.34);
                tz = isDoublesRubber ? (isBaseline ? -1.2 : 1.8) : activeShot.bounceZ * 0.16;
              }
            }

            tx = onLeft
              ? Math.min(-1.5, Math.max(-halfLen + 1.1, tx))
              : Math.max(1.5, Math.min(halfLen - 1.1, tx));
            tz = Math.max(-halfWid + 0.9, Math.min(halfWid - 0.9, tz));

            const k = sprinting ? tennisSprintAlpha : tennisMoveAlpha;
            const nx = p.root.position.x + (tx - p.root.position.x) * k;
            const nz = p.root.position.z + (tz - p.root.position.z) * k;
            const vx = nx - p.prevX;
            const vz = nz - p.prevZ;
            const speedPerSec = Math.hypot(vx, vz) / dt;

            p.root.position.x = nx;
            p.root.position.z = nz;
            p.root.position.y = 0;
            p.prevX = nx;
            p.prevZ = nz;

            // Tennis players ALWAYS face across the net toward the ball/opponent!
            const crossNetYaw = Math.atan2(
              (onLeft ? 1 : -1) * Math.max(4.5, Math.abs(bx - nx)),
              (bz - nz) * 0.55
            );

            // Crisp forehand/backhand 3D racket swing on ball impact
            if (p.swingImpulse > 0.001) {
              p.swingImpulse = Math.max(0, p.swingImpulse - dt * 3.8);
            }

            if (p.mixer) {
              const celebrateSide = isScorePulse && tennisShot && p.isHome === tennisShot.fromHome;
              applyBroadcastAnimPose(
                p,
                crossNetYaw,
                speedPerSec,
                rotAlpha,
                dt,
                celebrateSide ? 'celebrate' : undefined
              );
              syncTennisRacketToBone(p, p.swingImpulse);
            } else {
              p.root.rotation.y = lerpAngle(p.root.rotation.y, crossNetYaw, rotAlpha);
              if (p.racketHolder) {
                const swingArc = Math.sin(p.swingImpulse * Math.PI) * 1.15;
                p.racketHolder.rotation.x = 0.55 - swingArc;
                p.racketHolder.rotation.y = 0.18 + swingArc * 0.65;
              }
              const strideAmp = Math.min(0.65, speedPerSec * 0.1 + 0.05);
              const swing = Math.sin(t * 10.5 + p.phase) * strideAmp;
              p.leftLeg.rotation.x = swing;
              p.rightLeg.rotation.x = -swing;
              p.leftArm.rotation.x = -swing * 0.7;
              p.rightArm.rotation.x = -Math.sin(p.swingImpulse * Math.PI) * 1.2 + swing * 0.4;
            }
          }

          const ballDx = bx - ball.position.x;
          const ballDz = bz - ball.position.z;
          ball.position.set(bx, by, bz);
          ball.rotation.x += ballDz * 1.6;
          ball.rotation.z -= ballDx * 1.6;
          pushTrailPoint(bx, by, bz);

          carrierRing.position.x = carrier.root.position.x;
          carrierRing.position.z = carrier.root.position.z;

          if (isScorePulse) {
            realCrowd3D.triggerReaction(1.2);
          }
        } else if (isVolleyball) {
          // =========================================================================
          // DEDICATED 6v6 OLYMPIC VOLLEYBALL 3-TOUCH RALLY ENGINE
          // Serve -> Back-Row Dig -> High Set -> Jump-Spike vs Net Block (ZERO net crossings!)
          // =========================================================================
          if (!volleyArc) {
            volleyArc = launchVolleyballArc({
              fromHome: volleyServeHome,
              touch: 'serve',
              startMs: simTimeMs,
            });
            resetTrailAt(volleyArc.fromX, volleyArc.fromY, volleyArc.fromZ);
          }

          const arc = volleyArc;
          const uRaw = (simTimeMs - arc.startMs) / arc.durMs;
          const isPointEnding =
            arc.touch === 'kill' || arc.touch === 'block_win' || arc.touch === 'ace';

          let bx = ball.position.x;
          let by = ball.position.y;
          let bz = ball.position.z;

          if (uRaw <= 1.0) {
            const u = Math.max(0, uRaw);
            bx = arc.fromX + (arc.toX - arc.fromX) * u;
            bz = arc.fromZ + (arc.toZ - arc.fromZ) * u;
            const linearY = arc.fromY * (1 - u) + arc.toY * u;
            const arcLift = Math.max(0, arc.peakY - Math.max(arc.fromY, arc.toY) * 0.72);
            by = Math.max(dims.ballRadius, linearY + Math.sin(u * Math.PI) * arcLift);
            // Guarantee cross-net arcs ALWAYS clear the 2.44m top headband tape cleanly!
            if (
              (arc.touch === 'serve' || arc.touch === 'ace' || arc.touch === 'spike' || arc.touch === 'kill') &&
              Math.abs(bx) < 1.25
            ) {
              by = Math.max(by, 2.66);
            }
            trailMat.color.setHex(
              arc.touch === 'kill' || arc.touch === 'ace'
                ? 0xfacc15
                : arc.touch === 'block_win'
                  ? 0x38bdf8
                  : 0xfef08a
            );
            carrier = u < 0.35 ? arc.hitter : arc.receiver;
          } else if (isPointEnding && simTimeMs < arc.pointOverUntilMs) {
            if (!arc.landed) {
              arc.landed = true;
              impactRing.position.set(arc.toX, 0.07, arc.toZ);
              impactRingMat.color.setHex(arc.touch === 'block_win' ? 0x38bdf8 : 0xfacc15);
              volleyScorePulseUntilMs = simTimeMs + 1500;
              const winHome = arc.touch === 'block_win' ? !arc.fromHome : arc.fromHome;
              goalFlash.color.set(winHome ? homeColor : awayColor);
              goalFlash.intensity = 5.2;
              realCrowd3D.triggerReaction(1.3);
            }
            const settle = 1 - Math.exp(-5 * dt);
            bx += (arc.toX - bx) * settle;
            bz += (arc.toZ - bz) * settle;
            by += (dims.ballRadius - by) * settle;
          } else {
            // Advance cleanly through authentic 3-touch Volleyball sequence:
            // serve/spike -> opponent dig -> same-side set -> jump-spike/kill/block!
            if (isPointEnding) {
              if (!broadcastWipe.active) {
                const nextServeHome = arc.touch === 'block_win' ? !arc.fromHome : arc.fromHome;
                broadcastWipe.active = true;
                broadcastWipe.startRealMs = timeMs;
                broadcastWipe.durMs = 320;
                broadcastWipe.swapped = false;
                broadcastWipe.kickoffHome = nextServeHome;
              }
            } else if (arc.touch === 'serve' || arc.touch === 'spike') {
              // Receiver digs the ball up to their Setter!
              volleyArc = launchVolleyballArc({
                fromHome: !arc.fromHome,
                touch: 'dig',
                fromPlayer: arc.receiver,
                startMs: simTimeMs,
              });
            } else if (arc.touch === 'dig') {
              // Setter lofts high arching set to a Wing Spiker!
              volleyArc = launchVolleyballArc({
                fromHome: arc.fromHome,
                touch: 'set',
                fromPlayer: arc.receiver,
                startMs: simTimeMs,
              });
            } else {
              // Touch 3: Jump-Spike attack (or queued Kill / Stuff Block!)
              let nextAttack: VolleyballArc3D['touch'] = 'spike';
              if (pendingVolleyOutcome) {
                if (pendingVolleyOutcome.kind === 'kill' && pendingVolleyOutcome.sideHome === arc.fromHome) {
                  nextAttack = 'kill';
                  pendingVolleyOutcome = null;
                } else if (
                  pendingVolleyOutcome.kind === 'block_win' &&
                  pendingVolleyOutcome.sideHome !== arc.fromHome
                ) {
                  nextAttack = 'block_win';
                  pendingVolleyOutcome = null;
                }
              }
              volleyArc = launchVolleyballArc({
                fromHome: arc.fromHome,
                touch: nextAttack,
                fromPlayer: arc.receiver,
                startMs: simTimeMs,
              });
            }
          }

          // Animate all 12 Volleyball players strictly on their own side of the net, with real Spike & Block Jumps!
          const curArc = volleyArc;
          const uArc = Math.max(0, Math.min(1, (simTimeMs - curArc.startMs) / curArc.durMs));
          const isVolleyScorePulse = simTimeMs < volleyScorePulseUntilMs;

          for (const p of allPlayers) {
            const onLeft = isLeftSide(p.isHome);
            const sideSign = onLeft ? -1 : 1;
            let tx = p.baseX + Math.sin(t * 1.4 + p.phase) * 0.45;
            let tz = p.baseZ + Math.cos(t * 1.3 + p.phase) * 0.55;
            let jumpY = 0;

            if (p === curArc.receiver && curArc.touch !== 'block_win') {
              tx = curArc.toX;
              tz = curArc.toZ;
              // Spiker jumps right as the high Set arrives at the net!
              if (curArc.touch === 'set' && uArc > 0.52) {
                const ju = (uArc - 0.52) / 0.48;
                jumpY = Math.sin(ju * Math.PI * 0.72) * 0.92;
              }
            } else if (p === curArc.hitter) {
              tx = curArc.fromX;
              tz = curArc.fromZ;
              // Attacker descends cleanly from Spike/Jump-Serve apex
              if ((curArc.touch === 'spike' || curArc.touch === 'kill' || curArc.touch === 'ace') && uArc < 0.48) {
                const ju = uArc / 0.48;
                jumpY = Math.cos(ju * Math.PI * 0.5) * 0.9;
              }
            } else if (p === curArc.blocker) {
              // Opposing front-row blocker rushes the net and JUMPS to contest the spike!
              tx = sideSign * 1.32;
              tz = curArc.fromZ;
              if (uArc < 0.55) {
                const bu = uArc / 0.55;
                jumpY = Math.sin(bu * Math.PI) * 0.82;
              }
            }

            // Strictly lock every player to their own side of the net & inside court bounds!
            tx = onLeft
              ? Math.min(-1.28, Math.max(-halfLen + 1.5, tx))
              : Math.max(1.28, Math.min(halfLen - 1.5, tx));
            tz = Math.max(-halfWid * 0.74, Math.min(halfWid * 0.74, tz));

            const k = p === curArc.receiver || p === curArc.blocker ? sprintAlpha : moveAlpha;
            const nx = p.root.position.x + (tx - p.root.position.x) * k;
            const nz = p.root.position.z + (tz - p.root.position.z) * k;
            const speedPerSec = Math.hypot(nx - p.prevX, nz - p.prevZ) / dt;

            p.root.position.set(nx, jumpY, nz);
            p.prevX = nx;
            p.prevZ = nz;

            // Always face the net / ball cleanly
            const desiredYaw = Math.atan2(bx - nx, bz - nz);

            if (p.mixer) {
              const vbCelebrate = isScorePulse && curArc && p.isHome === curArc.fromHome;
              applyBroadcastAnimPose(
                p,
                desiredYaw,
                speedPerSec,
                rotAlpha,
                dt,
                vbCelebrate ? 'celebrate' : undefined,
                jumpY > 0.15 ? 0.3 : undefined
              );
            } else {
              p.root.rotation.y = lerpAngle(p.root.rotation.y, desiredYaw, rotAlpha);
              const swing = Math.sin(t * 9 + p.phase) * Math.min(0.6, speedPerSec * 0.15);
              p.leftLeg.rotation.x = swing;
              p.rightLeg.rotation.x = -swing;
              // Raise both arms overhead when jumping to spike or block!
              const armUp = jumpY > 0.1 ? -2.4 : -swing * 0.6;
              p.leftArm.rotation.x = armUp;
              p.rightArm.rotation.x = armUp;
            }
          }

          const ballDx = bx - ball.position.x;
          const ballDz = bz - ball.position.z;
          ball.position.set(bx, by, bz);
          ball.rotation.x += ballDz * 1.5;
          ball.rotation.z -= ballDx * 1.5;
          pushTrailPoint(bx, by, bz);

          carrierRing.position.x = carrier.root.position.x;
          carrierRing.position.z = carrier.root.position.z;

          if (isVolleyScorePulse) {
            realCrowd3D.triggerReaction(1.25);
          }
        } else {
          // =========================================================================
          // TEAM SPORTS 3D ENGINE (Football, Basketball, Handball, Hockey, Water Polo)
          // Velocity-steered movement, continuous ballistic passing & queued highlight director!
          // =========================================================================
          const shoutLineShift =
            cur.activeShout === 'push_forward'
              ? halfLen * 0.12
              : cur.activeShout === 'tighten_up'
                ? -halfLen * 0.12
                : cur.activeShout === 'demand_more'
                  ? halfLen * 0.07
                  : 0;
          const shoutPressBoost =
            cur.activeShout === 'demand_more' || cur.activeShout === 'push_forward'
              ? 0.12
              : cur.activeShout === 'calm_control'
                ? -0.06
                : 0;
          const tacticShift =
            (cur.userTactic === 'attacking'
              ? halfLen * 0.14
              : cur.userTactic === 'defensive'
                ? -halfLen * 0.12
                : 0) + shoutLineShift;

          // Execute authentic opening Kickoff / Tip-Off / Face-Off / Throw-Off on the first playing tick!
          if (!kickoffExecuted && !play) {
            kickoffExecuted = true;
            attackingHome = true;
            const receiverIdx = Math.max(0, Math.floor(homeOutfield.length * 0.48));
            const kickoffReceiver =
              homeOutfield[receiverIdx] !== homeKickoffTaker
                ? homeOutfield[receiverIdx]
                : homeOutfield[0] ?? homeKickoffTaker;
            carrier = homeKickoffTaker;
            launchBallPass(homeKickoffTaker, kickoffReceiver, simTimeMs, {
              speedMult: 0.96,
            });
            nextBuildPassMs = simTimeMs + 1300;
          }

          if (dims.isPool) {
            waterRipplesBuffer.length = 0;
          }

          // Advance smooth contested turnover for routine possession flips
          if (pendingTurnover && !play) {
            const toDist = Math.hypot(
              pendingTurnover.winner.root.position.x - ball.position.x,
              pendingTurnover.winner.root.position.z - ball.position.z
            );
            const toElapsed = simTimeMs - pendingTurnover.startMs;
            if (toDist < 1.55 || toElapsed >= pendingTurnover.durMs) {
              const winner = pendingTurnover.winner;
              attackingHome = pendingTurnover.targetHome;
              carrier = winner;
              ballInFlight = false;
              ballFlight = null;
              if (!winner.isGk) {
                winner.lockedState = 'tackle';
                winner.actionLockUntilMs = simTimeMs + 380;
              }
              pendingTurnover = null;
              // Immediately release a crisp outlet pass to an open teammate (zero ball snap!)
              const teamPool = attackingHome
                ? homeOutfield.length
                  ? homeOutfield
                  : homePlayers
                : awayOutfield.length
                  ? awayOutfield
                  : awayPlayers;
              const others = teamPool.filter((cand) => cand !== winner);
              const outlet = [...others].sort(
                (a, b) =>
                  Math.abs(
                    Math.hypot(a.root.position.x - winner.root.position.x, a.root.position.z - winner.root.position.z) -
                      (dims.length * 0.18)
                  ) -
                  Math.abs(
                    Math.hypot(b.root.position.x - winner.root.position.x, b.root.position.z - winner.root.position.z) -
                      (dims.length * 0.18)
                  )
              )[0];
              if (outlet) {
                launchBallPass(winner, outlet, simTimeMs, { speedMult: 1.02 });
                nextBuildPassMs = simTimeMs + (isHandball ? 980 : dims.hasHoops ? 1100 : 1350);
              }
            }
          }

          // Advance active highlight phase transitions cleanly
          if (play && !broadcastWipe.active) {
            const phaseElapsed = simTimeMs - play.phaseStartMs;
            if (play.phase === 'turnover') {
              const d = Math.hypot(
                play.passer.root.position.x - ball.position.x,
                play.passer.root.position.z - ball.position.z
              );
              if (d < 1.65 || phaseElapsed >= play.phaseDurMs) {
                carrier = play.passer;
                if (!play.passer.isGk) {
                  play.passer.lockedState = 'tackle';
                  play.passer.actionLockUntilMs = simTimeMs + 360;
                }
                if (play.passer === play.shooter) {
                  const remDist = Math.hypot(
                    play.shooter.root.position.x - play.shotX,
                    play.shooter.root.position.z - play.shotZ
                  );
                  play.phase = 'carry_to_shot';
                  play.phaseStartMs = simTimeMs;
                  play.phaseDurMs = dims.hasHoops
                    ? Math.max(620, Math.min(1400, (remDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 240))
                    : Math.max(750, Math.min(1650, (remDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 260));
                } else {
                  play.phase = 'final_pass';
                  play.phaseStartMs = simTimeMs;
                  play.phaseDurMs = 900;
                  launchBallPass(play.passer, play.shooter, simTimeMs, {
                    trailColor: 0x38bdf8,
                    speedMult: 1.15,
                    minDurMs: 280,
                    maxDurMs: 780,
                    onArrive: () => {
                      if (activePlay === play && play.phase === 'final_pass') {
                        const remDist = Math.hypot(
                          play.shooter.root.position.x - play.shotX,
                          play.shooter.root.position.z - play.shotZ
                        );
                        play.phase = 'carry_to_shot';
                        play.phaseStartMs = simTimeMs;
                        play.phaseDurMs = dims.hasHoops
                          ? Math.max(620, Math.min(1400, (remDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 240))
                          : Math.max(750, Math.min(1650, (remDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 260));
                      }
                    },
                  });
                }
              }
            } else if (play.phase === 'final_pass' && !ballFlight) {
              const remDist = Math.hypot(
                play.shooter.root.position.x - play.shotX,
                play.shooter.root.position.z - play.shotZ
              );
              play.phase = 'carry_to_shot';
              play.phaseStartMs = simTimeMs;
              play.phaseDurMs = dims.hasHoops
                ? Math.max(620, Math.min(1400, (remDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 240))
                : Math.max(750, Math.min(1650, (remDist / (sportPhys.sprintSpeed * 1.32)) * 1000 + 260));
              carrier = play.shooter;
              ballInFlight = false;
            } else if (play.phase === 'carry_to_shot') {
              const distToSpot = Math.hypot(
                play.shooter.root.position.x - play.shotX,
                play.shooter.root.position.z - play.shotZ
              );
              const distToGoal = Math.hypot(
                play.goalX - play.shooter.root.position.x,
                play.goalZ - play.shooter.root.position.z
              );
              // Never release a shot from half-court or midfield if the shooter is still driving into range
              const maxRealisticRange = dims.hasHoops
                ? play.shotPoints === 3
                  ? 7.5
                  : play.shotPoints === 1
                    ? 5.2
                    : 5.6
                : isHandball
                  ? 10.8
                  : dims.isPool
                    ? 7.2
                    : dims.isIce
                      ? 12.5
                      : 20.5;
              const inRealisticRange = distToGoal <= maxRealisticRange;
              const readyToShoot =
                distToSpot < 2.0 ||
                (phaseElapsed >= play.phaseDurMs && inRealisticRange) ||
                phaseElapsed >= 2450;
              if (readyToShoot) {
                // Launch shot from the ball's EXACT live world coordinates (ZERO shot teleport!)
                const startShotY = dims.hasHoops
                  ? 1.92
                  : isHandball
                    ? 1.58
                    : dims.isPool
                      ? 1.02
                      : ballRestY;
                play.shotOriginX = ball.position.x;
                play.shotOriginY = startShotY;
                play.shotOriginZ = ball.position.z;
                const saveStopAbsX = goalieZone.hasGoalie
                  ? goalieZone.saveAbsX
                  : halfLen - (dims.hasHoops ? 2.1 : 2.3);
                const stopX =
                  play.kind === 'defense'
                    ? play.attackFromLeft
                      ? saveStopAbsX
                      : -saveStopAbsX
                    : play.goalX;
                const shotDist = Math.hypot(stopX - play.shotOriginX, play.goalZ - play.shotOriginZ);
                play.phase = 'shot_flight';
                play.phaseStartMs = simTimeMs;
                play.phaseDurMs = Math.max(
                  380,
                  Math.min(780, (shotDist / Math.max(8, sportPhys.shotSpeed)) * 1000)
                );
                ballInFlight = true;
                if (!play.shooter.isGk) {
                  play.shooter.lockedState = 'tackle';
                  play.shooter.actionLockUntilMs = simTimeMs + 520;
                }
              }
            } else if (play.phase === 'shot_flight') {
              if (phaseElapsed >= play.phaseDurMs) {
                if (play.kind === 'score') {
                  if (dims.isIce) {
                    customArena?.triggerGoalLamp(play.attackFromLeft ? 1 : -1);
                  }
                  play.phase = 'celebrate';
                  play.phaseStartMs = simTimeMs;
                  play.phaseDurMs = dims.hasHoops ? 620 : 1120;
                  ballInFlight = false;
                } else {
                  play.reboundOriginX = ball.position.x;
                  play.reboundOriginY = ball.position.y;
                  play.reboundOriginZ = ball.position.z;
                  play.phase = 'rebound';
                  play.phaseStartMs = simTimeMs;
                  play.phaseDurMs = 660;
                  carrier = play.defender;
                  if (!play.defender.isGk) {
                    play.defender.lockedState = 'tackle';
                    play.defender.actionLockUntilMs = simTimeMs + 520;
                  }
                }
              }
            } else if (play.phase === 'celebrate') {
              const effectiveCelebrateMs =
                pendingEventsQueue.length > 0 ? Math.min(play.phaseDurMs, 580) : play.phaseDurMs;
              if (phaseElapsed >= effectiveCelebrateMs) {
                if (dims.hasHoops) {
                  // Basketball: fast, natural baseline inbound pass (zero wipe needed!)
                  const inboundHome = !play.attackHome;
                  const inbPool = inboundHome ? homeOutfield : awayOutfield;
                  const inbounder = inbPool[inbPool.length - 1] ?? inbPool[0];
                  const pg = inbPool[0] !== inbounder ? inbPool[0] : inbPool[1] ?? inbounder;
                  attackingHome = inboundHome;
                  play.phase = 'inbound';
                  play.phaseStartMs = simTimeMs;
                  play.phaseDurMs = 460;
                  carrier = inbounder;
                  launchBallPass(inbounder, pg, simTimeMs, {
                    trailColor: 0x38bdf8,
                    speedMult: 1.05,
                    minDurMs: 320,
                    maxDurMs: 620,
                    onArrive: () => {
                      if (activePlay === play) {
                        activePlay = null;
                        nextBuildPassMs = simTimeMs + 950;
                      }
                    },
                  });
                } else if (!play.wipeTriggered) {
                  // Option A: crisp 0.38s TV broadcast wipe straight into clean center-circle Kickoff Restart!
                  play.wipeTriggered = true;
                  broadcastWipe.active = true;
                  broadcastWipe.startRealMs = timeMs;
                  broadcastWipe.durMs = 380;
                  broadcastWipe.swapped = false;
                  broadcastWipe.kickoffHome = !play.attackHome;
                }
              }
            } else if (play.phase === 'rebound') {
              if (phaseElapsed >= play.phaseDurMs) {
                // Seamless post-save outlet pass to an open defender/midfielder — ZERO jump!
                const newAttHome = !play.attackHome;
                attackingHome = newAttHome;
                const newPool = newAttHome
                  ? homeOutfield.length
                    ? homeOutfield
                    : homePlayers
                  : awayOutfield.length
                    ? awayOutfield
                    : awayPlayers;
                const outlet =
                  [...newPool]
                    .filter((cand) => cand !== play.defender)
                    .sort(
                      (a, b) =>
                        Math.hypot(a.root.position.x - ball.position.x, a.root.position.z - ball.position.z) -
                        Math.hypot(b.root.position.x - ball.position.x, b.root.position.z - ball.position.z)
                    )[0] ?? newPool[0];
                activePlay = null;
                if (outlet) {
                  carrier = play.defender;
                  launchBallPass(play.defender, outlet, simTimeMs, {
                    trailColor: 0x38bdf8,
                    speedMult: 1.05,
                  });
                  nextBuildPassMs = simTimeMs + (isHandball ? 980 : dims.hasHoops ? 1100 : 1350);
                }
              }
            } else if (play.phase === 'inbound' && !ballFlight && phaseElapsed >= play.phaseDurMs) {
              activePlay = null;
              nextBuildPassMs = simTimeMs + 950;
            }
          }

          const livePlay = activePlay;
          const attDir = isLeftSide(attackingHome) ? 1 : -1;
          const attGoalX = attDir * halfLen;
          const attOutfield = attackingHome ? homeOutfield : awayOutfield;
          const defOutfield = attackingHome ? awayOutfield : homeOutfield;
          const activeTargetPlayer =
            livePlay && (livePlay.phase === 'carry_to_shot' || livePlay.phase === 'final_pass')
              ? livePlay.shooter
              : ballFlight?.targetPlayer ?? carrier;

          // Pick the closest defending outfielder to press the live ball/carrier + 2nd closest for diagonal cover
          let presser: SimPlayer | null = null;
          let coverDefender: SimPlayer | null = null;
          let bestPressD = Infinity;
          let secondPressD = Infinity;
          const pressRefX = ballInFlight ? ball.position.x : activeTargetPlayer.root.position.x;
          const pressRefZ = ballInFlight ? ball.position.z : activeTargetPlayer.root.position.z;
          for (const d of defOutfield) {
            const dist = Math.hypot(d.root.position.x - pressRefX, d.root.position.z - pressRefZ);
            if (dist < bestPressD) {
              secondPressD = bestPressD;
              coverDefender = presser;
              bestPressD = dist;
              presser = d;
            } else if (dist < secondPressD) {
              secondPressD = dist;
              coverDefender = d;
            }
          }

          // 1. Velocity-Steered Sport-Authentic Movement & Active Defending (Zero jitter, zero warping!)
          for (const p of allPlayers) {
            const isUserPlayer = p.isHome === userIsHome;
            const isAttackingTeam = p.isHome === attackingHome;
            const onLeft = isLeftSide(p.isHome);
            const dir = onLeft ? 1 : -1;
            const shift = isUserPlayer ? tacticShift * dir : 0;
            const sideOutfield = p.isHome ? homeOutfield : awayOutfield;
            const slotIdx = Math.max(0, sideOutfield.indexOf(p));
            const slotCount = Math.max(1, sideOutfield.length);
            const isPassReceiver = Boolean(ballFlight && ballFlight.targetPlayer === p);
            const isBallHolder = !ballInFlight && p === carrier;

            // Ultra-subtle purposeful support drift ONLY for off-ball players (zero nervous jitter!)
            const idleDriftX =
              isBallHolder || isPassReceiver ? 0 : Math.sin(t * 0.42 + p.phase) * 0.24;
            const idleDriftZ =
              isBallHolder || isPassReceiver ? 0 : Math.cos(t * 0.36 + p.phase) * 0.22;

            let tx = p.baseX;
            let tz = p.baseZ;
            let useSprint = false;

            if (p.isGk && goalieZone.hasGoalie) {
              const gkTarget = computeGoalieOpenPlayTarget3D(goalieZone, {
                isHome: onLeft,
                ballX: ball.position.x,
                ballZ: ball.position.z,
                halfLen,
                isOwnTeamAttacking: isAttackingTeam,
              });
              tx = gkTarget.tx;
              tz = gkTarget.tz;
            } else if (isHandball) {
              if (isAttackingTeam) {
                const horseshoe: [number, number][] = [
                  [attGoalX - attDir * 3.2, -(halfWid - 1.25)],
                  [attGoalX - attDir * 3.2, halfWid - 1.25],
                  [attGoalX - attDir * 6.6, Math.sin(t * 0.65) * 2.4],
                  [attGoalX - attDir * 10.6, -5.1],
                  [attGoalX - attDir * 11.4, 0],
                  [attGoalX - attDir * 10.6, 5.1],
                ];
                const spot = horseshoe[slotIdx % horseshoe.length];
                const stepIn = isBallHolder ? attDir * 1.4 : 0;
                tx = spot[0] + stepIn + idleDriftX;
                tz = spot[1] + idleDriftZ;
              } else {
                const wallFrac = slotCount > 1 ? slotIdx / (slotCount - 1) - 0.5 : 0;
                const arcAngle = wallFrac * 1.65;
                const ballBiasZ = Math.max(-2.2, Math.min(2.2, ball.position.z * 0.34));
                const wallRadius = 6.35;
                tx = attGoalX - attDir * (Math.cos(arcAngle) * wallRadius);
                tz = Math.sin(arcAngle) * wallRadius + ballBiasZ;
                if (p === presser) {
                  useSprint = true;
                  tx = pressRefX + attDir * 1.45;
                  tz = pressRefZ * 0.92;
                  if (Math.abs(attGoalX - tx) < 6.2) {
                    tx = attGoalX - attDir * 6.2;
                  }
                }
              }
            } else if (dims.hasHoops) {
              if (isAttackingTeam) {
                const hoopSpots: [number, number][] = [
                  [attGoalX - attDir * 7.8, Math.sin(t * 0.55) * 1.1],
                  [attGoalX - attDir * 6.0, -(halfWid - 1.6)],
                  [attGoalX - attDir * 6.0, halfWid - 1.6],
                  [attGoalX - attDir * 2.9, -(halfWid - 1.4)],
                  [attGoalX - attDir * 2.7, 2.2 + Math.sin(t * 0.7) * 0.75],
                ];
                const spot = hoopSpots[slotIdx % hoopSpots.length];
                const driveIn = isBallHolder ? attDir * 1.15 : 0;
                tx = spot[0] + driveIn + idleDriftX;
                tz = spot[1] + idleDriftZ;
              } else {
                const mark = attOutfield[slotIdx % attOutfield.length] ?? activeTargetPlayer;
                const toGoalX = attGoalX - attDir * 1.25 - mark.root.position.x;
                const toGoalZ = 0 - mark.root.position.z;
                const distGoal = Math.max(0.1, Math.hypot(toGoalX, toGoalZ));
                const isOnBall = mark === activeTargetPlayer || p === presser;
                const guardGap = isOnBall ? 1.35 : 2.1;
                tx = mark.root.position.x + (toGoalX / distGoal) * guardGap;
                tz = mark.root.position.z + (toGoalZ / distGoal) * guardGap;
                if (isOnBall) useSprint = true;
              }
            } else if (dims.isPool) {
              if (isAttackingTeam) {
                const umbrella: [number, number][] = [
                  [attGoalX - attDir * 2.5, 0],
                  [attGoalX - attDir * 3.6, -(halfWid * 0.66)],
                  [attGoalX - attDir * 3.6, halfWid * 0.66],
                  [attGoalX - attDir * 6.6, -(halfWid * 0.48)],
                  [attGoalX - attDir * 7.6, 0],
                  [attGoalX - attDir * 6.6, halfWid * 0.48],
                ];
                const spot = umbrella[slotIdx % umbrella.length];
                tx = spot[0] + idleDriftX;
                tz = spot[1] + idleDriftZ;
              } else {
                const mark = attOutfield[slotIdx % attOutfield.length] ?? activeTargetPlayer;
                const toGoalX = attGoalX - attDir * 0.8 - mark.root.position.x;
                const toGoalZ = 0 - mark.root.position.z;
                const distGoal = Math.max(0.1, Math.hypot(toGoalX, toGoalZ));
                const gap = slotIdx === 0 ? 0.95 : 1.35;
                tx = mark.root.position.x + (toGoalX / distGoal) * gap;
                tz = mark.root.position.z + (toGoalZ / distGoal) * gap;
              }
            } else if (dims.isIce) {
              if (isAttackingTeam) {
                const hockeyOff: [number, number][] = [
                  [attDir * (halfLen * 0.34), -6.4],
                  [attDir * (halfLen * 0.34), 6.4],
                  [attDir * (halfLen * 0.68), -7.2],
                  [attDir * (halfLen * 0.68), 7.2],
                  [attDir * (halfLen * 0.78), Math.sin(t * 0.8) * 2.1],
                ];
                const spot = hockeyOff[slotIdx % hockeyOff.length];
                tx = spot[0] + idleDriftX * 1.4;
                tz = spot[1] + idleDriftZ * 1.4;
              } else {
                const hockeyDef: [number, number][] = [
                  [attGoalX - attDir * 6.2, -2.6],
                  [attGoalX - attDir * 6.2, 2.6],
                  [attGoalX - attDir * 11.2, -5.6],
                  [attGoalX - attDir * 11.2, 5.6],
                  [attGoalX - attDir * 9.2, 0],
                ];
                if (p === presser) {
                  useSprint = true;
                  const toGoalX = attGoalX - attDir * 3.3 - pressRefX;
                  const toGoalZ = 0 - pressRefZ;
                  const d = Math.max(0.1, Math.hypot(toGoalX, toGoalZ));
                  tx = pressRefX + (toGoalX / d) * 1.6;
                  tz = pressRefZ + (toGoalZ / d) * 1.6;
                } else {
                  const spot = hockeyDef[slotIdx % hockeyDef.length];
                  tx = spot[0] + (ball.position.x - spot[0]) * 0.14;
                  tz = spot[1] + ball.position.z * 0.25;
                }
              }
            } else {
              // FOOTBALL & WOMEN'S FOOTBALL: Synchronized 3-Line Zonal Block + Goal-Side Press & Diagonal Cover
              const ballProgressX = Math.max(-halfLen * 0.68, Math.min(halfLen * 0.68, ball.position.x));
              const teamPush = isAttackingTeam ? halfLen * 0.12 * dir : -halfLen * 0.1 * dir;
              const blockShiftX = (ballProgressX - p.baseX) * (isAttackingTeam ? 0.25 : 0.3) + teamPush + shift;
              const compactZ = p.baseZ * 0.8 + ball.position.z * 0.28;

              if (!isAttackingTeam && p === presser) {
                useSprint = true;
                const ownGoalX = -dir * halfLen;
                const toOwnX = ownGoalX - pressRefX;
                const toOwnZ = 0 - pressRefZ;
                const distOwn = Math.max(0.1, Math.hypot(toOwnX, toOwnZ));
                const pressDist = Math.max(1.25, 1.65 - shoutPressBoost * 2.2);
                tx = pressRefX + (toOwnX / distOwn) * pressDist;
                tz = pressRefZ + (toOwnZ / distOwn) * pressDist;
              } else if (!isAttackingTeam && p === coverDefender) {
                const ownGoalX = -dir * halfLen;
                const toOwnX = ownGoalX - pressRefX;
                const toOwnZ = 0 - pressRefZ;
                const distOwn = Math.max(0.1, Math.hypot(toOwnX, toOwnZ));
                tx = pressRefX + (toOwnX / distOwn) * 4.4;
                tz = pressRefZ * 0.65 + (toOwnZ / distOwn) * 2.0;
              } else {
                tx = p.baseX + blockShiftX + idleDriftX;
                tz = compactZ + idleDriftZ;
              }
            }

            // Intentional pass reception: receiver steps subtly toward the incoming ball instead of drifting away!
            if (isPassReceiver && ballFlight) {
              const toBallX = ball.position.x - p.root.position.x;
              const toBallZ = ball.position.z - p.root.position.z;
              const toBallD = Math.max(0.1, Math.hypot(toBallX, toBallZ));
              if (toBallD > 1.2) {
                tx = p.root.position.x + (toBallX / toBallD) * Math.min(1.4, toBallD * 0.22);
                tz = p.root.position.z + (toBallZ / toBallD) * Math.min(1.4, toBallD * 0.22);
              } else {
                tx = p.root.position.x;
                tz = p.root.position.z;
              }
            }

            // Routine turnover challenger sprints cleanly into the live ball
            if (pendingTurnover && p === pendingTurnover.winner) {
              useSprint = true;
              tx = ball.position.x;
              tz = ball.position.z;
            }

            // Highlight role overrides (strictly velocity-steered — never jumps!)
            if (livePlay) {
              if (livePlay.phase === 'turnover' && p === livePlay.passer) {
                useSprint = true;
                tx = ball.position.x;
                tz = ball.position.z;
              } else if (p === livePlay.shooter) {
                useSprint = true;
                if (livePlay.phase === 'final_pass' || livePlay.phase === 'carry_to_shot') {
                  tx = livePlay.shotX;
                  tz = livePlay.shotZ;
                } else if (livePlay.phase === 'celebrate') {
                  tx = livePlay.shotX + (livePlay.attackFromLeft ? 2.6 : -2.6);
                  tz = livePlay.shotZ + (livePlay.shotZ >= 0 ? 2.8 : -2.8);
                } else {
                  tx = livePlay.shotX + (livePlay.attackFromLeft ? 1.0 : -1.0);
                  tz = livePlay.shotZ;
                }
              } else if (p === livePlay.defender) {
                useSprint = true;
                if (p.isGk && goalieZone.hasGoalie) {
                  const shotDef = computeGoalieShotDefenseTarget3D(goalieZone, {
                    isHome: onLeft,
                    shotZ: livePlay.shotZ,
                    goalZ: livePlay.goalZ,
                    isShotInFlightOrRebound:
                      livePlay.phase === 'shot_flight' || livePlay.phase === 'rebound',
                  });
                  tx = shotDef.tx;
                  tz = shotDef.tz;
                } else {
                  tx = livePlay.shotX + (livePlay.attackFromLeft ? 1.55 : -1.55);
                  tz = livePlay.shotZ;
                }
              }
            }

            const shooterDriveMult =
              livePlay &&
              p === livePlay.shooter &&
              (livePlay.phase === 'final_pass' || livePlay.phase === 'carry_to_shot')
                ? 1.38
                : 1;
            const speedPerSec = steerPlayer(p, tx, tz, useSprint, simDt, shooterDriveMult);
            const nx = p.root.position.x;
            const nz = p.root.position.z;
            p.root.position.y = dims.isPool ? Math.sin(t * 2.9 + p.phase) * 0.032 : 0;

            if (dims.isPool) {
              waterRipplesBuffer.push({
                x: nx,
                z: nz,
                intensity: 0.42 + Math.min(0.62, speedPerSec * 0.14),
                radius: 1.42,
              });
            }

            // Smooth shortest-arc quaternion slerp facing (goalkeepers, receivers & defenders ALWAYS face the ball!)
            const faceBall = p.isGk || !isAttackingTeam || isPassReceiver || speedPerSec <= 0.85;
            const faceX = faceBall ? ball.position.x - nx : p.vx;
            const faceZ = faceBall ? ball.position.z - nz : p.vz;
            const desiredYaw = Math.atan2(faceX, faceZ);

            const isTackling = p.actionLockUntilMs > simTimeMs && p.lockedState === 'tackle';
            const isCelebrating =
              isScorePulse && !dims.isPool && Boolean(livePlay && p.isHome === livePlay.attackHome);

            if (p.mixer) {
              const forced: AnimState | undefined = isTackling
                ? 'tackle'
                : isCelebrating
                  ? 'celebrate'
                  : undefined;
              applyBroadcastAnimPose(p, desiredYaw, speedPerSec, rotAlpha, simDt, forced);
            } else {
              p.root.rotation.y = lerpAngle(p.root.rotation.y, desiredYaw, rotAlpha);
              const strideAmp = isTackling ? 0.85 : Math.min(0.75, speedPerSec * 0.12 + 0.05);
              const swing = Math.sin(t * 9.5 + p.phase) * strideAmp;
              p.leftLeg.rotation.x = swing;
              p.rightLeg.rotation.x = -swing;
              p.leftArm.rotation.x = -swing * 0.85;
              p.rightArm.rotation.x = swing * 0.85;
            }

            // Sync 3D hockey helmet & stickhandling / slapshot windup
            if (dims.isIce) {
              let stickPitch = Math.sin(t * 6.8 + p.phase) * Math.min(0.12, speedPerSec * 0.02 + 0.025);
              let stickYaw = Math.cos(t * 5.2 + p.phase) * 0.08;
              if (isBallHolder && !p.isGk) {
                stickYaw = Math.sin(t * 13.5) * 0.24;
              }
              if (livePlay && p === livePlay.shooter) {
                const pel = (simTimeMs - livePlay.phaseStartMs) / 1000;
                if (livePlay.phase === 'carry_to_shot' && pel > 0.25) {
                  stickPitch = 0.65 * Math.min(1, (pel - 0.25) / 0.25);
                } else if (livePlay.phase === 'shot_flight' && pel < 0.36) {
                  stickPitch = 0.65 - 1.42 * Math.sin((pel / 0.36) * Math.PI * 0.5);
                }
              }
              if (p.headBone || p.rightHandBone) {
                syncHockeyGearToBones(p, stickPitch, stickYaw);
              } else if (p.racketHolder) {
                p.racketHolder.rotation.x += (-0.56 + stickPitch - p.racketHolder.rotation.x) * Math.min(1, simDt * 14);
                p.racketHolder.rotation.y += (stickYaw - p.racketHolder.rotation.y) * Math.min(1, simDt * 14);
              }
            }
          }

          // 2. Continuous Ball Physics (Distance-Based Ballistic Passes, Zero-Snap Shot Release, Facing-Vector Dribble)
          const carryBaseY = isHandball ? 1.18 : dims.isPool ? 0.62 : ballRestY;
          let bx = ball.position.x;
          let by = ball.position.y;
          let bz = ball.position.z;

          if (livePlay && livePlay.phase === 'shot_flight') {
            const rawU = Math.min(1, Math.max(0, (simTimeMs - livePlay.phaseStartMs) / Math.max(120, livePlay.phaseDurMs)));
            // Ballistic horizontal deceleration (crisp release off foot/hand, natural drag)
            const u = 1 - Math.pow(1 - rawU, 1.45);
            const saveStopAbsX = goalieZone.hasGoalie
              ? goalieZone.saveAbsX
              : halfLen - (dims.hasHoops ? 2.1 : 2.3);
            const stopX =
              livePlay.kind === 'defense'
                ? livePlay.attackFromLeft
                  ? saveStopAbsX
                  : -saveStopAbsX
                : livePlay.goalX;
            bx = livePlay.shotOriginX + (stopX - livePlay.shotOriginX) * u;
            bz = livePlay.shotOriginZ + (livePlay.goalZ - livePlay.shotOriginZ) * u;
            const peak = dims.hasHoops
              ? livePlay.shotPoints === 3
                ? 2.65
                : 1.55
              : dims.isIce
                ? 0.22
                : isHandball
                  ? 0.42
                  : dims.isPool
                    ? 0.48
                    : 1.15;
            const endY = livePlay.goalY;
            by = livePlay.shotOriginY + (endY - livePlay.shotOriginY) * rawU + Math.sin(rawU * Math.PI) * peak;
            trailMat.color.setHex(livePlay.kind === 'score' ? 0xfacc15 : 0x38bdf8);
            impactRingMat.opacity = 0;
            goalFlash.intensity *= Math.exp(-4 * simDt);
          } else if (livePlay && livePlay.phase === 'celebrate') {
            const settle = 1 - Math.exp(-(dims.hasHoops ? 9 : 6.5) * simDt);
            bx += (livePlay.goalX - bx) * settle;
            bz += (livePlay.goalZ - bz) * settle;
            by += (ballRestY - by) * settle;
            const age = (simTimeMs - livePlay.phaseStartMs) / 1000;
            goalFlash.intensity = Math.max(0, (1.4 - age) * 4.2);
            goalFlash.color.set(livePlay.attackHome ? homeColor : awayColor);
            impactRing.position.set(livePlay.goalX, 0.09, livePlay.goalZ);
            impactRingMat.color.setHex(0xfacc15);
            const s = 1 + age * 4.5;
            impactRing.scale.set(s, s, 1);
            impactRingMat.opacity = Math.max(0, 0.9 - age * 0.72);
          } else if (livePlay && livePlay.phase === 'rebound') {
            const rawU = Math.min(1, Math.max(0, (simTimeMs - livePlay.phaseStartMs) / Math.max(180, livePlay.phaseDurMs)));
            const u = easeOutCubic(rawU);
            bx = livePlay.reboundOriginX + (livePlay.clearX - livePlay.reboundOriginX) * u;
            bz = livePlay.reboundOriginZ + (livePlay.clearZ - livePlay.reboundOriginZ) * u;
            by = carryBaseY + Math.sin(rawU * Math.PI) * (dims.isIce ? 0.26 : isHandball ? 0.85 : dims.isPool ? 0.8 : 1.9);
            const age = (simTimeMs - livePlay.phaseStartMs) / 1000;
            impactRing.position.set(livePlay.reboundOriginX, 0.09, livePlay.reboundOriginZ);
            impactRingMat.color.setHex(0x38bdf8);
            const s = 1 + age * 3.8;
            impactRing.scale.set(s, s, 1);
            impactRingMat.opacity = Math.max(0, 0.85 - age * 0.9);
            goalFlash.intensity *= Math.exp(-4 * simDt);
          } else if (ballFlight) {
            // Distance-based ballistic pass (works identically for kickoff, buildup, assist, and outlet passes!)
            goalFlash.intensity *= Math.exp(-4 * simDt);
            impactRingMat.opacity = 0;
            trailMat.color.setHex(ballFlight.trailColor);
            const rawU = Math.min(1, Math.max(0, (simTimeMs - ballFlight.startMs) / Math.max(120, ballFlight.durMs)));
            const e = 1 - Math.pow(1 - rawU, 1.55); // Crisp launch + natural turf/air deceleration!
            const targetX = ballFlight.targetPlayer ? ballFlight.targetPlayer.root.position.x : ballFlight.toX;
            const targetZ = ballFlight.targetPlayer ? ballFlight.targetPlayer.root.position.z : ballFlight.toZ;
            bx = ballFlight.fromX + (targetX - ballFlight.fromX) * e;
            bz = ballFlight.fromZ + (targetZ - ballFlight.fromZ) * e;
            by =
              ballFlight.fromY +
              (ballFlight.toY - ballFlight.fromY) * rawU +
              Math.sin(rawU * Math.PI) * ballFlight.peakArc;
            if (rawU >= 1) {
              const doneCb = ballFlight.onArrive;
              ballFlight = null;
              ballInFlight = false;
              doneCb?.();
            }
          } else {
            // Live carry / dribble smoothly ahead of carrier's actual facing vector!
            goalFlash.intensity *= Math.exp(-4 * simDt);
            impactRingMat.opacity = 0;
            trailMat.color.setHex(livePlay?.kind === 'score' ? 0xfacc15 : 0x38bdf8);

            // Auto-launch natural same-team passes during buildup (never while a highlight or turnover is running!)
            if (!livePlay && !pendingTurnover && !broadcastWipe.active && simTimeMs >= nextBuildPassMs) {
              const teamPool = attackingHome
                ? homeOutfield.length
                  ? homeOutfield
                  : homePlayers
                : awayOutfield.length
                  ? awayOutfield
                  : awayPlayers;
              const others = teamPool.filter((cand) => cand !== carrier);
              const idealDist = dims.length * (isHandball || dims.hasHoops || dims.isPool ? 0.24 : 0.17);
              const ranked = [...others].sort((a, b) => {
                const da = Math.hypot(a.root.position.x - carrier.root.position.x, a.root.position.z - carrier.root.position.z);
                const db = Math.hypot(b.root.position.x - carrier.root.position.x, b.root.position.z - carrier.root.position.z);
                // Prefer forward / realistic medium-range passing lanes over 1m handoffs
                const scoreA = Math.abs(da - idealDist) - (a.root.position.x - carrier.root.position.x) * attDir * 0.18;
                const scoreB = Math.abs(db - idealDist) - (b.root.position.x - carrier.root.position.x) * attDir * 0.18;
                return scoreA - scoreB;
              });
              const poolLen = Math.min(3, ranked.length);
              const pickIdx = Math.floor(Math.abs(Math.sin(t * 3.17) * 997)) % Math.max(1, poolLen);
              const chosen = ranked[pickIdx] ?? ranked[0];
              if (chosen) {
                launchBallPass(carrier, chosen, simTimeMs);
                nextBuildPassMs =
                  simTimeMs + (isHandball ? 980 : dims.hasHoops ? 1120 : dims.isIce ? 1050 : 1380);
              }
            }

            // Smooth spring carry positioned cleanly in front of carrier's facing direction
            const follow = 1 - Math.exp(-13 * simDt);
            const carryYaw =
              Math.hypot(carrier.vx, carrier.vz) > 0.35
                ? Math.atan2(carrier.vx, carrier.vz)
                : isLeftSide(carrier.isHome)
                  ? Math.PI / 2
                  : -Math.PI / 2;
            const targetBx = carrier.root.position.x + Math.sin(carryYaw) * sportPhys.carryOffset;
            const targetBz = carrier.root.position.z + Math.cos(carryYaw) * sportPhys.carryOffset;
            bx += (targetBx - bx) * follow;
            bz += (targetBz - bz) * follow;
            const idleY = dims.hasHoops
              ? dims.ballRadius + Math.abs(Math.sin(t * 7.8)) * 0.88
              : isHandball
                ? 1.16 + Math.sin(t * 8.2) * 0.12
                : dims.isPool
                  ? 0.58 + Math.sin(t * 5.2) * 0.08
                  : ballRestY;
            by += (idleY - by) * follow;
          }

          const ballDx = bx - ball.position.x;
          const ballDz = bz - ball.position.z;
          ballVelX = ballDx / Math.max(0.001, simDt);
          ballVelZ = ballDz / Math.max(0.001, simDt);
          ball.position.set(bx, by, bz);
          if (dims.isIce) {
            ball.rotation.set(0, ball.rotation.y + Math.hypot(ballDx, ballDz) * 2.2, 0);
          } else {
            ball.rotation.x += ballDz * 1.4;
            ball.rotation.z -= ballDx * 1.4;
          }
          pushTrailPoint(bx, by, bz);

          if (dims.isPool && by < 0.75) {
            waterRipplesBuffer.push({
              x: bx,
              z: bz,
              intensity: 0.72,
              radius: 0.92,
            });
          }

          // Show carrier highlight ring ONLY while a player controls the ball (never teleports mid-pass!)
          carrierRing.visible =
            !ballInFlight &&
            !broadcastWipe.active &&
            (!livePlay ||
              livePlay.phase === 'carry_to_shot' ||
              livePlay.phase === 'turnover' ||
              livePlay.phase === 'inbound');
          carrierRing.position.x = carrier.root.position.x;
          carrierRing.position.z = carrier.root.position.z;

          if (isScorePulse) {
            realCrowd3D.triggerReaction(1.3);
          }
        }
      }

      // Keep 3D human stadium crowd visibly alive, swaying, and cheering even before Kick Off (00:00)!
      realCrowd3D.update(cur.isPlaying ? simTimeMs * 0.001 : timeMs * 0.001, dt);

      // Keep interactive GLSL Olympic pool glistening & rippling around EVERY swimmer & ball!
      if (dims.isPool) {
        const waterSec = cur.isPlaying ? simTimeMs * 0.001 : timeMs * 0.001;
        if (!cur.isPlaying) {
          waterRipplesBuffer.length = 0;
          for (const p of allPlayers) {
            waterRipplesBuffer.push({
              x: p.root.position.x,
              z: p.root.position.z,
              intensity: 0.42,
              radius: 1.32,
            });
          }
          waterRipplesBuffer.push({
            x: ball.position.x,
            z: ball.position.z,
            intensity: 0.48,
            radius: 0.85,
          });
        }
        if (customArena) {
          customArena.updateWaterRipples(waterSec, dt, waterRipplesBuffer);
        } else if (waterPool && legacyVenueGroup.visible) {
          waterPool.update(waterSec, dt, waterRipplesBuffer);
        }
      }

      if (ballContactShadow) {
        ballContactShadow.position.set(ball.position.x, 0.025, ball.position.z);
        const hNorm = Math.min(1, Math.max(0, (ball.position.y - ballRestY) / 4.5));
        const s = ballShadowRadius * (1 + hNorm * 0.55);
        ballContactShadow.scale.set(s, s, 1);
        (ballContactShadow.material as THREE.MeshBasicMaterial).opacity = 0.54 * (1 - hNorm * 0.55);
      }

      // Smooth velocity-damped broadcast camera tracking (clamped pan speed prevents camera whip on fast passes!)
      const camAlpha = 1 - Math.exp(-3.4 * dt);
      const lookAlpha = 1 - Math.exp(-4.6 * dt);
      const zoomDiv = Math.max(0.55, Math.min(1.85, cur.cameraZoom * cur.gestureZoom));
      const camCfg = arenaSpec.camera;
      const liveCamPlay = activePlay;
      const celebrateScorer =
        isScorePulse && liveCamPlay?.shooter && !isTennis && !isVolleyball
          ? liveCamPlay.shooter.root.position
          : null;
      const leadScale = isTennis || isVolleyball || celebrateScorer ? 0 : 0.22;
      const rawFocusX = celebrateScorer
        ? celebrateScorer.x
        : Math.max(-halfLen * 0.92, Math.min(halfLen * 0.92, ball.position.x + ballVelX * leadScale));
      const rawFocusZ = celebrateScorer
        ? celebrateScorer.z
        : Math.max(-halfWid * 0.85, Math.min(halfWid * 0.85, ball.position.z + ballVelZ * leadScale));
      const focusDx = rawFocusX - camFocusX;
      const focusDz = rawFocusZ - camFocusZ;
      const focusDist = Math.hypot(focusDx, focusDz);
      const maxCamPanSpeed = Math.max(12, dims.length * 0.28);
      const maxStep = maxCamPanSpeed * dt;
      const desiredStep = focusDist * (1 - Math.exp(-4.2 * dt));
      const stepDist = Math.min(desiredStep, maxStep);
      if (focusDist > 1e-4) {
        camFocusX += (focusDx / focusDist) * stepDist;
        camFocusZ += (focusDz / focusDist) * stepDist;
      }

      if (cur.cameraMode === 'tactical') {
        camTarget.set(
          camFocusX * 0.16,
          (camCfg.tacticalY * 1.12) / zoomDiv,
          (camCfg.tacticalZ * 1.12) / zoomDiv
        );
        desiredLook.set(camFocusX * 0.18, 0.8, camFocusZ * 0.12);
      } else if (cur.cameraMode === 'endzone') {
        if (isTennis) {
          // Authentic real-world TV Tennis angle: steady high behind-baseline view showing both baselines & players
          camTarget.set(
            -(halfLen + camCfg.endzoneOffsetX / zoomDiv),
            camCfg.endzoneY / zoomDiv,
            camFocusZ * 0.16
          );
          desiredLook.set(-1.4 + camFocusX * 0.12, 0.6, camFocusZ * 0.16);
        } else {
          camTarget.set(
            -(halfLen + camCfg.endzoneOffsetX / zoomDiv),
            camCfg.endzoneY / zoomDiv,
            camFocusZ * 0.42
          );
          desiredLook.set(camFocusX * 0.34, 1.05, camFocusZ * 0.35);
        }
      } else if (cur.cameraMode === 'close') {
        const closeFollowX = Math.min(0.92, camCfg.broadcastFollowX + 0.16);
        camTarget.set(
          camFocusX * closeFollowX,
          (camCfg.broadcastY * 0.64) / zoomDiv,
          (camCfg.broadcastZ * 0.66) / zoomDiv + camFocusZ * camCfg.broadcastFollowZ * 0.45
        );
        desiredLook.set(
          camFocusX * Math.min(0.94, closeFollowX + 0.04),
          1.15,
          camFocusZ * Math.min(0.9, camCfg.broadcastFollowZ + 0.12)
        );
      } else {
        const isShotWindow = Boolean(
          liveCamPlay &&
            (liveCamPlay.phase === 'carry_to_shot' || liveCamPlay.phase === 'shot_flight')
        );
        const scoreZoom = celebrateScorer ? 0.78 : isScorePulse ? 0.84 : isShotWindow ? 0.91 : 1.0;
        camTarget.set(
          camFocusX * (celebrateScorer ? Math.min(0.88, camCfg.broadcastFollowX + 0.14) : camCfg.broadcastFollowX),
          (camCfg.broadcastY * scoreZoom) / zoomDiv,
          (camCfg.broadcastZ * scoreZoom) / zoomDiv + camFocusZ * camCfg.broadcastFollowZ * 0.35
        );
        desiredLook.set(
          camFocusX * (celebrateScorer ? 0.92 : Math.min(0.82, camCfg.broadcastFollowX + 0.08)),
          celebrateScorer ? 1.25 : 1.0,
          camFocusZ * (celebrateScorer ? 0.85 : camCfg.broadcastFollowZ)
        );
      }
      camera.position.lerp(camTarget, camAlpha);
      lookTarget.lerp(desiredLook, lookAlpha);
      if (shakeEnabled && shakeIntensity > 0.002) {
        shakePhase += dt * 48;
        const amp = shakeIntensity * (dims.length > 45 ? 0.55 : 0.32);
        camera.position.x += Math.sin(shakePhase * 1.13) * amp;
        camera.position.y += Math.cos(shakePhase * 1.47) * amp * 0.72;
        shakeIntensity *= Math.exp(-9.5 * dt);
        if (shakeIntensity < 0.002) shakeIntensity = 0;
      }
      camera.lookAt(lookTarget);

      // Update live custom arena scoreboard, scrolling LED ribbons, drifting pool water, roof/jumbotron auto-hide & event FX
      if (customArena) {
        customArena.updateScoreboard({
          homeName: cur.homeTeamName,
          awayName: cur.awayTeamName,
          homeColor: cur.homeColor,
          awayColor: cur.awayColor,
          homeScore: cur.homeScore,
          awayScore: cur.awayScore,
          clock: cur.clockLabel,
        });
        if (dims.hasHoops) {
          const evPeriod = cur.latestEvent?.period ?? 1;
          if (evPeriod !== lastBuzzerPeriod || (cur.isFinished && !finishedBuzzerFired)) {
            if (evPeriod > lastBuzzerPeriod || cur.isFinished) {
              customArena.triggerBuzzerFlash();
            }
            lastBuzzerPeriod = evPeriod;
            if (cur.isFinished) finishedBuzzerFired = true;
          }
        }
        customArena.updateFrame(dt, camera, cur.cameraMode);
      }

      // Apply live PERF debug isolation switches (zero overhead when untouched)
      const pt = cur.perfToggles;
      if (realCrowd3D.group.visible !== pt.crowd) {
        realCrowd3D.group.visible = pt.crowd;
      }
      if (customArena) {
        if (customArena.root.visible !== pt.arena) customArena.root.visible = pt.arena;
      } else if (legacyVenueGroup.visible !== pt.arena) {
        legacyVenueGroup.visible = pt.arena;
      }
      if (pt.players !== lastAppliedPlayers) {
        lastAppliedPlayers = pt.players;
        for (const p of allPlayers) {
          p.root.visible = pt.players;
        }
      }
      if (pt.fx !== lastAppliedFx) {
        lastAppliedFx = pt.fx;
        ballTrailLine.visible = pt.fx;
        impactRing.visible = pt.fx;
        goalFlash.visible = pt.fx;
        if (ballContactShadow) ballContactShadow.visible = pt.fx;
        renderer.shadowMap.enabled = pt.fx && enableFloorShadows;
      }
      if (!pt.fx) {
        carrierRing.visible = false;
      }
      if (pt.lowDpr !== appliedLowDpr) {
        appliedLowDpr = pt.lowDpr;
        renderer.setPixelRatio(appliedLowDpr ? 0.85 : baseDpr);
        renderer.setSize(
          Math.max(240, container.clientWidth),
          Math.max(180, container.clientHeight)
        );
      }

      renderer.render(scene, camera);

      // Rolling 500ms FPS / GPU stats sampler & mobile low-FPS helper
      perfFrames += 1;
      const nowPerf = performance.now();
      const perfElapsed = nowPerf - perfSampleStart;
      if (perfElapsed >= 500) {
        const fps = Math.round((perfFrames * 1000) / perfElapsed);
        if (cur.perfDebugEnabled && perfReadoutRef.current) {
          const draws = renderer.info.render.calls;
          const trisK = (renderer.info.render.triangles / 1000).toFixed(1);
          const dprVal = renderer.getPixelRatio().toFixed(2);
          perfReadoutRef.current.textContent = `${fps} FPS · ${draws} DC · ${trisK}k Tri · ${dprVal}x`;
        }
        if (isMobileGpu && !lowFpsNotified && cur.isPlaying && !cur.isFinished) {
          if (fps < 20) {
            lowFpsConsecutiveSec += perfElapsed / 1000;
            if (lowFpsConsecutiveSec >= 5) {
              lowFpsNotified = true;
              telemetryService.logAutoFallbackTo2D('low_fps', sportId);
              cur.onLowFpsDetected?.();
            }
          } else {
            lowFpsConsecutiveSec = 0;
          }
        } else {
          lowFpsConsecutiveSec = 0;
        }
        perfFrames = 0;
        perfSampleStart = nowPerf;
      }
    };

    let lastBuzzerPeriod = stateRef.current.latestEvent?.period ?? 1;
    let finishedBuzzerFired = false;

    void compileSceneSafe(renderer, scene, camera);
    rafId = window.requestAnimationFrame(animate);

    // Interactive mouse-wheel & two-finger pinch zoom directly on the 3D pitch/court (0.55x wide -> 1.85x close)
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.08 : 0.08;
      const next = Math.max(0.55, Math.min(1.85, stateRef.current.gestureZoom + delta));
      stateRef.current.gestureZoom = next;
    };
    let lastPinchDist = 0;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        lastPinchDist = Math.hypot(dx, dy);
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && lastPinchDist > 10) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const ratio = dist / lastPinchDist;
        lastPinchDist = dist;
        const next = Math.max(0.55, Math.min(1.85, stateRef.current.gestureZoom * ratio));
        stateRef.current.gestureZoom = next;
      }
    };
    const onTouchEnd = () => {
      lastPinchDist = 0;
    };
    container.addEventListener('wheel', onWheel, { passive: false });
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      detachContextGuards();
      unsubCameraShake();
      window.cancelAnimationFrame(rafId);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      resizeObserver.disconnect();
      customArena?.dispose();
      customArena = null;
      waterPool?.dispose();
      ballTex.dispose();
      if (ballContactShadow) {
        (ballContactShadow.material as THREE.Material).dispose();
      }
      envRT.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      for (const p of allPlayers) {
        if (p.mixer) {
          p.mixer.stopAllAction();
          p.mixer.uncacheRoot(p.mixer.getRoot());
        }
      }
      carrierRing.geometry.dispose();
      (carrierRing.material as THREE.Material).dispose();
      impactRing.geometry.dispose();
      impactRingMat.dispose();
      realStands?.dispose();
      realCrowd3D.dispose();
      for (const fh of fixtureHandles) fh.dispose();
      for (const d of standDisposables) d.dispose();
      renderer.dispose();
    };
  }, [sportId, homeColor, homeSecondaryColor, awayColor, userIsHome, userFormation, theme, timeOfDay, tennisSurface, modelUrl]);

  const handlePickGlb = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void (async () => {
      const buffer = await file.arrayBuffer();
      await persistCustomGlb(buffer);
      const blobUrl = URL.createObjectURL(new Blob([buffer], { type: 'model/gltf-binary' }));
      cachedCustomBlobUrl = blobUrl;
      customGlbLookupPromise = Promise.resolve(blobUrl);
      setGlbStatus('checking');
      setModelUrl(blobUrl);
    })();
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#060C1A]">
      <div ref={containerRef} className="h-full w-full" />
      <div
        ref={wipeOverlayRef}
        style={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center bg-[#060C1A] transition-none"
      >
        <div className="h-1 w-40 rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-sky-400 opacity-85 shadow-[0_0_18px_rgba(56,189,248,0.65)]" />
      </div>
      {!suppressLoadingOverlay && (!arenaReady || glbStatus === 'checking') && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#060C1A]">
          <div className="flex items-center gap-2 rounded-lg border border-sky-400/35 bg-slate-950/95 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-200 shadow-lg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />
            <span>Loading 3D Match…</span>
          </div>
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        onChange={handlePickGlb}
        className="hidden"
      />
      {devMode && perfDebugEnabled && (
        <div className="absolute left-2 top-12 z-30 flex flex-wrap items-center gap-1 rounded-lg border border-emerald-400/40 bg-[#0a1222]/92 px-2 py-1 text-[9.5px] font-mono-num text-emerald-200 shadow-xl">
          <div ref={perfReadoutRef} className="mr-1 font-bold text-emerald-300">
            -- FPS · -- DC · -- Tri · --x
          </div>
          {([
            { key: 'crowd', label: 'Crowd' },
            { key: 'arena', label: 'Arena' },
            { key: 'players', label: 'Players' },
            { key: 'fx', label: 'FX' },
            { key: 'lowDpr', label: 'Low DPR' },
          ] as const).map((item) => {
            const isOn = perfToggles[item.key];
            const highlight = item.key === 'lowDpr' ? isOn : !isOn;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setPerfToggles((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                }
                className={`rounded px-1.5 py-0.5 font-sans text-[9px] font-extrabold uppercase tracking-wider transition ${
                  highlight
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {glbStatus === 'loaded' ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title={`3D Rigged GLB · ${totalClipCount} Clip${totalClipCount === 1 ? '' : 's'} (${loadedAnims.slice(0, 6).join(' · ') || 'Active'}) — Click to swap model`}
              className="rounded border border-emerald-400/45 bg-emerald-500/15 px-1.5 py-0.5 font-sans text-[9px] font-bold uppercase tracking-wider text-emerald-300 hover:text-white"
            >
              GLB Ready
            </button>
          ) : glbStatus === 'fallback' ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded bg-sky-400 px-1.5 py-0.5 font-sans text-[9px] font-extrabold text-slate-950 hover:bg-sky-300"
            >
              Load .glb
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
};
