import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getFormationPreset } from '../../engine/tactics';
import {
  bindClipToSkeleton,
  findBestClip,
  instantiateNormalizedPlayer,
  loadSharedAnimationClips,
  pickSquadModelEntries,
} from '../../three/playerAssetManager';
import { getGraphicsQuality, makeContactShadow, resolveAssetUrl } from '../../three/renderCore';
import type { MatchEvent, SportId, StadiumThemeId, TacticStyle } from '../../types/game';
import { getVenueStandsTexture } from '../../utils/venueArt';

export type CameraMode = 'broadcast' | 'tactical' | 'endzone';

// Session-wide parsed GLTF cache so /models/*.glb files load ONCE and clone instantaneously every match
const sharedGltfLoader = new GLTFLoader();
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
  awayColor: string;
  userIsHome: boolean;
  userTactic: TacticStyle;
  userFormation?: string;
  cameraMode: CameraMode;
  theme: StadiumThemeId;
  latestEvent: MatchEvent | null;
  isPlaying: boolean;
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
  switch (sportId) {
    case 'basketball':
      return { length: 30, width: 17, playersPerSide: 5, ballRadius: 0.33, ballColor: 0xea580c, hasNetCenter: false, hasHoops: true, hasGoals: false, isPool: false, isIce: false, isIndoor: true };
    case 'volleyball':
      return { length: 24, width: 14, playersPerSide: 6, ballRadius: 0.31, ballColor: 0xfef08a, hasNetCenter: true, hasHoops: false, hasGoals: false, isPool: false, isIce: false, isIndoor: true };
    case 'handball':
      return { length: 34, width: 18, playersPerSide: 7, ballRadius: 0.27, ballColor: 0xf59e0b, hasNetCenter: false, hasHoops: false, hasGoals: true, isPool: false, isIce: false, isIndoor: true };
    case 'water_polo':
      return { length: 32, width: 18, playersPerSide: 7, ballRadius: 0.28, ballColor: 0xfacc15, hasNetCenter: false, hasHoops: false, hasGoals: true, isPool: true, isIce: false, isIndoor: true };
    case 'tennis':
      return { length: 26, width: 13, playersPerSide: 2, ballRadius: 0.22, ballColor: 0xbef264, hasNetCenter: true, hasHoops: false, hasGoals: false, isPool: false, isIce: false, isIndoor: false };
    case 'ice_hockey':
      return { length: 38, width: 19, playersPerSide: 6, ballRadius: 0.24, ballColor: 0x0f172a, hasNetCenter: false, hasHoops: false, hasGoals: true, isPool: false, isIce: true, isIndoor: true };
    default:
      return { length: 48, width: 30, playersPerSide: 11, ballRadius: 0.28, ballColor: 0xffffff, hasNetCenter: false, hasHoops: false, hasGoals: true, isPool: false, isIce: false, isIndoor: false };
  }
}

/**
 * High-resolution 2048x1024 procedural PBR playing-surface texture with realistic turf grain,
 * varnished hardwood boards, aquatic caustics, clay grit, or brushed ice.
 */
function createHighResSurfaceTexture(sportId: SportId, homeColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  if (sportId === 'basketball') {
    // Varnished maple hardwood planks
    ctx.fillStyle = '#C8894B';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 18) {
      ctx.fillStyle = y % 36 === 0 ? 'rgba(120, 62, 18, 0.14)' : 'rgba(255, 224, 180, 0.08)';
      ctx.fillRect(0, y, w, 16);
      for (let x = (y * 13) % 160; x < w; x += 220) {
        ctx.fillStyle = 'rgba(92, 46, 12, 0.16)';
        ctx.fillRect(x, y, 2, 18);
      }
    }
    // Painted keys in club color
    ctx.fillStyle = homeColor;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(54, h * 0.31, 310, h * 0.38);
    ctx.fillRect(w - 364, h * 0.31, 310, h * 0.38);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.strokeRect(54, 48, w - 108, h - 96);
    ctx.beginPath();
    ctx.moveTo(w / 2, 48);
    ctx.lineTo(w / 2, h - 48);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 118, 0, Math.PI * 2);
    ctx.stroke();
    // 3PT arcs & free throw circles
    ctx.beginPath();
    ctx.arc(135, h / 2, 345, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 135, h / 2, 345, Math.PI * 0.58, Math.PI * 1.42);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(364, h / 2, 95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 364, h / 2, 95, 0, Math.PI * 2);
    ctx.stroke();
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
    ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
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
  tex.anisotropy = 8;
  return tex;
}

function createLedBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#070E1C';
  ctx.fillRect(0, 0, 1024, 96);

  const banners = [
    { bg: '#0EA5E9', fg: '#041224', text: 'FRANCHISE MANAGER PRO' },
    { bg: '#F59E0B', fg: '#0B101B', text: 'EUROAIRWAYS • OFFICIAL' },
    { bg: '#10B981', fg: '#031E14', text: 'HELIOS FINTECH ARENA' },
    { bg: '#F8FAFC', fg: '#0F172A', text: 'METROSPORT ATHLETICS' },
  ];
  const segW = 1024 / banners.length;
  banners.forEach((b, i) => {
    ctx.fillStyle = b.bg;
    ctx.fillRect(i * segW + 5, 10, segW - 10, 76);
    ctx.fillStyle = b.fg;
    ctx.font = '900 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, i * segW + segW / 2, 48);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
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
  isGk: boolean;
  playerIdx: number;
  baseX: number;
  baseZ: number;
  isHome: boolean;
  phase: number;
  prevX: number;
  prevZ: number;
}

const SKIN_TONES = [0xf2c9a0, 0xe0ac7e, 0xc68652, 0x8d5524, 0xf7d8ba];
const HAIR_TONES = [0x1e1b18, 0x4a3525, 0x7c532d, 0xd4a96a, 0x111827];

/**
 * Smooth sculpted anatomical silhouette (CapsuleGeometry limbs & tapered athletic torso)
 * with broadcast base halo. Automatically swapped for rigged GLB humans when /models/athlete.glb is present.
 */
function buildArticulatedAthlete(
  kitHex: string,
  shortHex: string,
  idx: number,
  isPool: boolean
): Omit<
  ArticulatedPlayer,
  'baseX' | 'baseZ' | 'isHome' | 'phase' | 'prevX' | 'prevZ' | 'isGk' | 'playerIdx'
> {
  const root = new THREE.Group();
  const fallbackGroup = new THREE.Group();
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

  // Ground shadow + broadcast club ring (stays visible for both GLB and sculpted rigs!)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.54, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  const kitRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.56, 28),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(kitHex),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    })
  );
  kitRing.rotation.x = -Math.PI / 2;
  kitRing.position.y = 0.04;
  root.add(kitRing);

  // Smooth tapered athletic torso & shoulders
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 8, 16), jerseyMat);
  torso.scale.set(1.18, 1, 0.78);
  torso.position.y = isPool ? 0.24 : 1.18;
  torso.castShadow = true;
  fallbackGroup.add(torso);

  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.36, 6, 12), jerseyMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.y = isPool ? 0.44 : 1.41;
  shoulders.castShadow = true;
  fallbackGroup.add(shoulders);

  // Pelvis / Shorts
  const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.32, 16), shortMat);
  shorts.scale.set(1.08, 1, 0.8);
  shorts.position.y = isPool ? -0.14 : 0.78;
  shorts.castShadow = true;
  fallbackGroup.add(shorts);

  // Neck + Smooth Sculpted Head + Hair/Cap
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 12), skinMat);
  neck.position.y = isPool ? 0.56 : 1.54;
  fallbackGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 16), skinMat);
  head.scale.set(0.92, 1.06, 0.96);
  head.position.y = isPool ? 0.74 : 1.74;
  head.castShadow = true;
  fallbackGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    isPool ? jerseyMat : hairMat
  );
  hair.scale.set(0.94, 1.04, 0.98);
  hair.position.y = isPool ? 0.76 : 1.77;
  fallbackGroup.add(hair);

  // Smooth Capsule Legs + Boots
  const legGeo = new THREE.CapsuleGeometry(0.088, 0.46, 6, 12);
  const leftLeg = new THREE.Mesh(legGeo, isPool ? skinMat : bootMat);
  leftLeg.position.set(-0.13, isPool ? -0.34 : 0.34, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, isPool ? skinMat : bootMat);
  rightLeg.position.set(0.13, isPool ? -0.34 : 0.34, 0);
  rightLeg.castShadow = true;
  fallbackGroup.add(leftLeg, rightLeg);

  // Smooth Capsule Arms
  const armGeo = new THREE.CapsuleGeometry(0.068, 0.42, 6, 10);
  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-0.34, isPool ? 0.32 : 1.15, 0);
  const rightArm = new THREE.Mesh(armGeo, skinMat);
  rightArm.position.set(0.34, isPool ? 0.32 : 1.15, 0);
  fallbackGroup.add(leftArm, rightArm);

  return {
    root,
    fallbackGroup,
    modelRoot: null,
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
  };
}

export const Match3DScene: React.FC<Match3DSceneProps> = ({
  sportId,
  homeColor,
  awayColor,
  userIsHome,
  userTactic,
  userFormation,
  cameraMode,
  theme,
  latestEvent,
  isPlaying,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [modelUrl, setModelUrl] = useState<string>('/models/athlete.glb');
  const [glbStatus, setGlbStatus] = useState<'checking' | 'loaded' | 'fallback'>('checking');
  const [loadedAnims, setLoadedAnims] = useState<string[]>([]);
  const [totalClipCount, setTotalClipCount] = useState<number>(0);
  const stateRef = useRef({
    userTactic,
    cameraMode,
    latestEvent,
    isPlaying,
    eventPulseAt: 0,
    lastEventId: '',
  });

  stateRef.current.userTactic = userTactic;
  stateRef.current.cameraMode = cameraMode;
  stateRef.current.isPlaying = isPlaying;
  if (latestEvent && latestEvent.id !== stateRef.current.lastEventId) {
    stateRef.current.lastEventId = latestEvent.id;
    stateRef.current.latestEvent = latestEvent;
    stateRef.current.eventPulseAt = performance.now();
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    const dims = getVenueDimensions(sportId);
    const halfLen = dims.length / 2;
    const halfWid = dims.width / 2;

    const scene = new THREE.Scene();
    const bgHex =
      theme === 'champions_gold' ? 0x111224 : theme === 'cyber_arena' ? 0x05131f : 0x080f1d;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.0052);

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 280);
    camera.position.set(0, dims.length * 0.64, dims.width * 1.24);

    const isHighQuality = getGraphicsQuality() === 'high';
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = isHighQuality;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Subtle HDR Studio / Stadium Reflections (kept low so night turf stays rich deep emerald!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.25;
    pmrem.dispose();

    // Rich Night Stadium Lighting
    const hemi = new THREE.HemisphereLight(
      theme === 'champions_gold' ? 0xfef3c7 : theme === 'cyber_arena' ? 0xbae6fd : 0xcbd5e1,
      0x020617,
      0.42
    );
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(
      theme === 'champions_gold' ? 0xfde68a : theme === 'cyber_arena' ? 0x7dd3fc : 0xffffff,
      1.05
    );
    sunLight.position.set(18, 42, 24);
    sunLight.castShadow = isHighQuality;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.left = -halfLen - 8;
    sunLight.shadow.camera.right = halfLen + 8;
    sunLight.shadow.camera.top = halfWid + 8;
    sunLight.shadow.camera.bottom = -halfWid - 8;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.28);
    fillLight.position.set(-24, 22, -20);
    scene.add(fillLight);

    // Stadium Concrete Surround & Playing Surface
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(dims.length + 22, 0.8, dims.width + 20),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 })
    );
    apron.position.y = -0.42;
    apron.receiveShadow = isHighQuality;
    scene.add(apron);

    const courtTex = createHighResSurfaceTexture(sportId, homeColor);
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(dims.length, dims.width),
      new THREE.MeshStandardMaterial({
        map: courtTex,
        roughness: dims.isIce || dims.isPool ? 0.18 : dims.isIndoor ? 0.38 : 0.84,
        metalness: dims.isPool ? 0.2 : 0.04,
      })
    );
    surface.rotation.x = -Math.PI / 2;
    surface.receiveShadow = isHighQuality;
    scene.add(surface);

    // Unobstructed Angled 3D Photorealistic Stadium Grandstands (ZERO blocking ceiling beams, ZERO capsule pills!)
    const standDisposables: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[] = [];
    const standsGroup = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.08 });
    const stairMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });
    const vomitoryMat = new THREE.MeshStandardMaterial({ color: 0x050914, roughness: 0.95 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.28, metalness: 0.85 });
    const midRibbonMat = new THREE.MeshStandardMaterial({
      color: homeColor,
      emissive: new THREE.Color(homeColor),
      emissiveIntensity: 1.05,
      roughness: 0.24,
    });
    const baseStandsColor = new THREE.Color('#CFD8E6');
    const standsPhotoMat = new THREE.MeshStandardMaterial({
      color: baseStandsColor.clone(),
      roughness: 0.85,
      metalness: 0.04,
      side: THREE.FrontSide,
    });
    standDisposables.push(concreteMat, stairMat, vomitoryMat, railMat, midRibbonMat, standsPhotoMat);

    // Load sport-specific horizon-cropped photorealistic packed stands texture (lower/mid crowd rows v=0..0.72)
    const standsLoader = new THREE.TextureLoader();
    standsLoader.load(resolveAssetUrl(getVenueStandsTexture(sportId)), (tex) => {
      if (disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(1.6, 0.72);
      tex.anisotropy = 4;
      standDisposables.push(tex);
      standsPhotoMat.map = tex;
      standsPhotoMat.needsUpdate = true;
    });

    // Sloped 3D Grandstand Ramps (Far touchline + Left & Right ends — 100% open on camera nearside!)
    const standSlopeH = 11.5;
    const standTilt = 0.54; // ~31° classic stadium rake angled cleanly toward broadcast camera
    const farStandGeo = new THREE.PlaneGeometry(dims.length + 14, standSlopeH);
    const sideStandGeo = new THREE.PlaneGeometry(dims.width + 10, standSlopeH);
    standDisposables.push(farStandGeo, sideStandGeo);

    const farStand = new THREE.Mesh(farStandGeo, standsPhotoMat);
    farStand.position.set(0, 0.9 + (standSlopeH * Math.cos(standTilt)) / 2, -(halfWid + 2.7 + (standSlopeH * Math.sin(standTilt)) / 2));
    farStand.rotation.x = -standTilt;
    standsGroup.add(farStand);

    for (const side of [-1, 1]) {
      const sideStand = new THREE.Mesh(sideStandGeo, standsPhotoMat);
      sideStand.position.set(
        side * (halfLen + 2.7 + (standSlopeH * Math.sin(standTilt)) / 2),
        0.9 + (standSlopeH * Math.cos(standTilt)) / 2,
        -1.0
      );
      sideStand.rotation.order = 'YXZ';
      sideStand.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      sideStand.rotation.x = -standTilt;
      standsGroup.add(sideStand);
    }

    // Architectural Breakup: Vertical Concrete Stair Aisles (every ~11m), Recessed Vomitories, Front Railings & Mid-Tier LED Ribbon
    const aisleSpacing = Math.max(9.5, dims.length / 4.2);
    const aisleGeo = new THREE.BoxGeometry(0.95, standSlopeH * 0.96, 0.14);
    const vomGeo = new THREE.BoxGeometry(2.3, 1.85, 0.45);
    standDisposables.push(aisleGeo, vomGeo);

    for (let ax = -halfLen; ax <= halfLen + 0.1; ax += aisleSpacing) {
      const aisle = new THREE.Mesh(aisleGeo, stairMat);
      aisle.position.set(ax, 0.92 + (standSlopeH * Math.cos(standTilt)) / 2, -(halfWid + 2.62 + (standSlopeH * Math.sin(standTilt)) / 2));
      aisle.rotation.x = -standTilt;
      standsGroup.add(aisle);

      if (Math.abs(ax) < halfLen - 2) {
        const vom = new THREE.Mesh(vomGeo, vomitoryMat);
        vom.position.set(ax, 4.4, -(halfWid + 4.9));
        standsGroup.add(vom);
      }
    }

    // Thin front-edge tier railing + glowing mid-tier club LED fascia ribbon
    const frontRailGeo = new THREE.BoxGeometry(dims.length + 12, 0.08, 0.08);
    const midRibbonGeo = new THREE.BoxGeometry(dims.length + 14, 0.42, 0.14);
    standDisposables.push(frontRailGeo, midRibbonGeo);

    const frontRail = new THREE.Mesh(frontRailGeo, railMat);
    frontRail.position.set(0, 1.15, -(halfWid + 2.65));
    standsGroup.add(frontRail);

    const midRibbon = new THREE.Mesh(midRibbonGeo, midRibbonMat);
    midRibbon.position.set(0, 5.85, -(halfWid + 5.7));
    standsGroup.add(midRibbon);

    // Dark rear concourse wall capping the top of the far stand cleanly (no sky leak)
    const rearWallGeo = new THREE.BoxGeometry(dims.length + 22, 12.0, 0.6);
    standDisposables.push(rearWallGeo);
    const rearWall = new THREE.Mesh(rearWallGeo, concreteMat);
    rearWall.position.set(0, 6.0, -(halfWid + 9.2));
    standsGroup.add(rearWall);

    scene.add(standsGroup);

    // Optional 1-Draw-Call Vertex-Shader InstancedMesh Front-Row Crowd (auto-loads if `crowd_atlas.png` is rendered via Blender)
    const crowdUniforms = {
      uTime: { value: 0 },
      uReaction: { value: 0 },
    };
    let crowdReactionLevel = 0;
    const triggerCrowdReaction = (intensity = 1.0) => {
      crowdReactionLevel = Math.min(1.5, Math.max(crowdReactionLevel, intensity));
    };

    standsLoader.load(
      resolveAssetUrl('assets/venues/crowd_atlas.png'),
      (atlasTex) => {
        if (disposed) {
          atlasTex.dispose();
          return;
        }
        atlasTex.colorSpace = THREE.SRGBColorSpace;
        standDisposables.push(atlasTex);

        const rowSpecs: { x: number; y: number; z: number; rotY: number; scale: number; phase: number; tile: number; color: THREE.Color }[] = [];
        const homeCol = new THREE.Color(homeColor);
        const awayCol = new THREE.Color(awayColor);
        const neutralCols = [new THREE.Color('#334155'), new THREE.Color('#475569'), new THREE.Color('#1E293B')];

        let idx = 0;
        for (let row = 0; row < 3; row++) {
          const ry = 1.45 + row * 1.18;
          const rz = -(halfWid + 3.05 + row * 0.72);
          for (let x = -halfLen - 2; x <= halfLen + 2; x += 0.92) {
            // Leave gaps cleanly over vertical concrete stair aisles
            const aisleDist = Math.abs((((x + halfLen) % aisleSpacing) + aisleSpacing) % aisleSpacing);
            if (aisleDist < 0.7 || aisleDist > aisleSpacing - 0.7) continue;
            const rPick = ((idx * 37) % 100) / 100;
            const tint =
              rPick < 0.65
                ? homeCol
                : rPick < 0.8
                  ? awayCol
                  : neutralCols[idx % neutralCols.length];
            rowSpecs.push({
              x: x + (((idx * 19) % 11) - 5) * 0.04,
              y: ry,
              z: rz + (((idx * 23) % 7) - 3) * 0.03,
              rotY: (((idx * 13) % 9) - 4) * 0.04,
              scale: 0.92 + ((idx * 29) % 17) * 0.01,
              phase: idx * 0.63,
              tile: idx % 8,
              color: tint,
            });
            idx++;
          }
        }

        if (rowSpecs.length === 0) return;
        const quadGeo = new THREE.PlaneGeometry(0.85, 1.35);
        const tileOffsets = new Float32Array(rowSpecs.length * 2);
        const phases = new Float32Array(rowSpecs.length);
        for (let i = 0; i < rowSpecs.length; i++) {
          const t = rowSpecs[i].tile;
          tileOffsets[i * 2] = (t % 4) * 0.25;
          tileOffsets[i * 2 + 1] = Math.floor(t / 4) * 0.5;
          phases[i] = rowSpecs[i].phase;
        }
        quadGeo.setAttribute('aTileOffset', new THREE.InstancedBufferAttribute(tileOffsets, 2));
        quadGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

        const atlasMat = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: atlasTex },
            uTime: crowdUniforms.uTime,
            uReaction: crowdUniforms.uReaction,
          },
          vertexShader: `
            attribute vec2 aTileOffset;
            attribute float aPhase;
            uniform float uTime;
            uniform float uReaction;
            varying vec2 vUv;
            varying vec3 vColor;
            void main() {
              vUv = vec2(uv.x * 0.25 + aTileOffset.x, uv.y * 0.5 + aTileOffset.y);
              vColor = instanceColor;
              vec3 pos = position;
              float swaySpeed = 2.6 + uReaction * 6.5;
              float swayAmp = 0.035 + uReaction * 0.24;
              float wave = sin(uTime * swaySpeed + aPhase);
              pos.y += max(0.0, wave) * swayAmp * uv.y;
              pos.x += cos(uTime * 1.9 + aPhase) * 0.025 * uv.y;
              vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(pos, 1.0);
              gl_Position = projectionMatrix * mvPosition;
            }
          `,
          fragmentShader: `
            uniform sampler2D uMap;
            varying vec2 vUv;
            varying vec3 vColor;
            void main() {
              vec4 tex = texture2D(uMap, vUv);
              if (tex.a < 0.35) discard;
              vec3 tinted = tex.rgb * mix(vec3(0.85), vColor * 1.15, 0.55);
              gl_FragColor = vec4(tinted * 0.86, tex.a);
            }
          `,
          transparent: true,
          side: THREE.DoubleSide,
        });
        standDisposables.push(quadGeo, atlasMat);

        const crowdQuadMesh = new THREE.InstancedMesh(quadGeo, atlasMat, rowSpecs.length);
        const cDummy = new THREE.Object3D();
        for (let i = 0; i < rowSpecs.length; i++) {
          const sp = rowSpecs[i];
          cDummy.position.set(sp.x, sp.y, sp.z);
          cDummy.rotation.set(0, sp.rotY, 0);
          cDummy.scale.setScalar(sp.scale);
          cDummy.updateMatrix();
          crowdQuadMesh.setMatrixAt(i, cDummy.matrix);
          crowdQuadMesh.setColorAt(i, sp.color);
        }
        crowdQuadMesh.instanceMatrix.needsUpdate = true;
        if (crowdQuadMesh.instanceColor) crowdQuadMesh.instanceColor.needsUpdate = true;
        scene.add(crowdQuadMesh);
      },
      undefined,
      () => {
        // Optional crowd_atlas.png not generated yet — photorealistic stands render cleanly on their own
      }
    );

    // Team Dugouts / Technical Benches on Far Touchline
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 });
    for (const side of [-1, 1]) {
      const dugout = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.5, 1.3), glassMat);
      dugout.position.set(side * 6.5, 0.75, -(halfWid + 2.3));
      scene.add(dugout);
    }

    // Floodlight Towers + Volumetric Glow Cones
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 });
    const lampHex =
      theme === 'champions_gold' ? 0xfef08a : theme === 'cyber_arena' ? 0x38bdf8 : 0xffffff;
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
      scene.add(pole);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.8), lampMat);
      bank.position.set(cx, 15.1, cz);
      bank.lookAt(0, 0, 0);
      scene.add(bank);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(5.5, 16, 12, 1, true), coneMat);
      cone.position.set(cx * 0.72, 8.2, cz * 0.72);
      cone.lookAt(0, -4, 0);
      scene.add(cone);
    }

    // Hanging Center-Court Jumbotron for Indoor Arenas
    if (dims.isIndoor) {
      const jumbo = new THREE.Mesh(
        new THREE.BoxGeometry(5.4, 2.2, 5.4),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.25 })
      );
      jumbo.position.set(0, 12.5, 0);
      scene.add(jumbo);
    }

    // Perimeter LED Sponsor Boards
    const ledTex = createLedBoardTexture();
    const ledBoard = new THREE.Mesh(
      new THREE.BoxGeometry(dims.length + 2, 1.15, 0.28),
      new THREE.MeshBasicMaterial({ map: ledTex })
    );
    ledBoard.position.set(0, 0.58, -(halfWid + 1.35));
    scene.add(ledBoard);

    // Sport-Specific 3D Goals, Hoops, or Nets
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    const netMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.38, wireframe: true });

    if (dims.hasGoals) {
      const goalW = sportId === 'football' || sportId === 'womens_football' ? 5.6 : 3.2;
      const goalH = sportId === 'football' || sportId === 'womens_football' ? 2.5 : 1.9;
      for (const side of [-1, 1]) {
        const frame = new THREE.Group();
        const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, goalH, 10), whiteMat);
        postL.position.set(0, goalH / 2, -goalW / 2);
        const postR = postL.clone();
        postR.position.z = goalW / 2;
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, goalW, 10), whiteMat);
        bar.rotation.x = Math.PI / 2;
        bar.position.set(0, goalH, 0);
        const net = new THREE.Mesh(new THREE.BoxGeometry(1.6, goalH, goalW), netMat);
        net.position.set(side * 0.8, goalH / 2, 0);
        frame.add(postL, postR, bar, net);
        frame.position.x = side * (halfLen - 0.12);
        scene.add(frame);
      }
    }

    if (dims.hasHoops) {
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.5 });
      const glassBoard = new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.55 });
      for (const side of [-1, 1]) {
        const gx = side * (halfLen - 1.2);
        const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 3.9, 10), pylonMat);
        stanchion.position.set(gx + side * 0.85, 1.95, 0);
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 2.4), glassBoard);
        board.position.set(gx, 3.6, 0);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 10, 24), rimMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(gx - side * 0.55, 3.15, 0);
        const netCone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.65, 10, 2, true), netMat);
        netCone.position.set(gx - side * 0.55, 2.82, 0);
        scene.add(stanchion, board, rim, netCone);
      }
    }

    if (dims.hasNetCenter) {
      const netH = sportId === 'volleyball' ? 2.7 : 1.25;
      const centerNet = new THREE.Mesh(
        new THREE.PlaneGeometry(dims.width + 0.8, netH, 18, 5),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc, wireframe: true, transparent: true, opacity: 0.68 })
      );
      centerNet.rotation.y = Math.PI / 2;
      centerNet.position.set(0, netH / 2 + (sportId === 'volleyball' ? 0.65 : 0), 0);
      scene.add(centerNet);
    }

    // Build Articulated 3D Athletes positioned from real Sport Formation Preset!
    const preset = getFormationPreset(sportId, userFormation);
    const homePlayers: ArticulatedPlayer[] = [];
    const awayPlayers: ArticulatedPlayer[] = [];

    const spawnFromPreset = (isHome: boolean) => {
      const kit = isHome ? homeColor : awayColor;
      const shorts = isHome ? '#0F172A' : '#F8FAFC';
      const hasGk = !dims.hasHoops && !dims.hasNetCenter;
      for (let i = 0; i < dims.playersPerSide; i++) {
        const isGk = hasGk && i === 0;
        const playerKit = isGk ? (isHome ? '#84CC16' : '#F59E0B') : kit;
        const slot = preset.slots[i % preset.slots.length];
        const normX = (slot.x / 100) * 0.85;
        const bx = isHome ? -halfLen + normX * dims.length : halfLen - normX * dims.length;
        const bz = ((slot.y - 50) / 50) * (halfWid * 0.86);
        const rig = buildArticulatedAthlete(playerKit, shorts, i + (isHome ? 0 : 12), dims.isPool);
        rig.root.position.set(bx, 0, bz);
        scene.add(rig.root);
        const entry: ArticulatedPlayer = {
          ...rig,
          isGk,
          playerIdx: i + (isHome ? 0 : 12),
          baseX: bx,
          baseZ: bz,
          isHome,
          phase: i * 1.13 + (isHome ? 0 : 3.1),
          prevX: bx,
          prevZ: bz,
        };
        if (isHome) homePlayers.push(entry);
        else awayPlayers.push(entry);
      }
    };
    spawnFromPreset(true);
    spawnFromPreset(false);
    const allPlayers = [...homePlayers, ...awayPlayers];

    const switchPlayerAnim = (
      p: ArticulatedPlayer,
      desired: AnimState,
      timeScale = 1
    ) => {
      // Strictly restricted to clean Running + Tackle only (eliminates weird crouching/jumping clips)
      const resolvedState: AnimState =
        desired === 'tackle' && p.actionPools.tackle && p.actionPools.tackle.length > 0
          ? 'tackle'
          : 'run';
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
        prevAction.crossFadeTo(targetAction, 0.22, false);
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
        if (dims.isPool) cloned.position.y = -0.82;

        const kitHex = p.isGk
          ? p.isHome
            ? '#84CC16'
            : '#F59E0B'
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

    void (async () => {
      // Auto-load chain:
      // 1. User-selected custom GLB override (session or IndexedDB)
      // 2. Diverse 24-model sport pool in `public/models/players/` + `animations.glb`
      // 3. Legacy `/models/athlete.glb` / `/models/athlete_women.glb` fallback
      const persistedCustom = await getPersistedCustomGlbUrl();
      if (disposed) return;

      const hasExplicitCustom = modelUrl !== '/models/athlete.glb' || Boolean(persistedCustom);

      if (!hasExplicitCustom) {
        const [sharedClips] = await Promise.all([loadSharedAnimationClips()]);
        if (disposed) return;
        const squadEntries = pickSquadModelEntries(sportId, allPlayers.length, `${sportId}_match`);
        const rigs = await Promise.all(
          allPlayers.map((p, idx) => {
            const kitHex = p.isGk
              ? p.isHome
                ? '#84CC16'
                : '#F59E0B'
              : p.isHome
                ? homeColor
                : awayColor;
            const secHex = p.isHome ? '#0F172A' : '#F8FAFC';
            return instantiateNormalizedPlayer({
              sportId,
              seed: `${squadEntries[idx]?.key ?? 'p'}_${p.isHome ? 'H' : 'A'}_${p.playerIdx}`,
              primaryColor: kitHex,
              secondaryColor: secHex,
              heightVariance: 0.94 + ((p.playerIdx * 17) % 13) * 0.01,
              targetHeight: isFemaleSport ? 1.78 : 1.88,
            });
          })
        );

        if (disposed) return;
        const loadedAny = rigs.some(Boolean);
        if (loadedAny) {
          const locoRole = dims.isPool ? 'swimming' : 'run';
          const runRaw =
            findBestClip(sharedClips, locoRole, 0) ??
            findBestClip(sharedClips, 'jog', 0) ??
            findBestClip(sharedClips, 'walk', 0) ??
            sharedClips[0] ??
            null;
          const kickRaw = findBestClip(sharedClips, 'kick', 0);

          allPlayers.forEach((p, idx) => {
            const rig = rigs[idx];
            if (!rig) return;
            if (dims.isPool) rig.container.position.y = -0.82;

            // Lightweight radial contact shadow under each athlete (zero shadow-map GPU overhead)
            if (!dims.isPool) {
              const footShadow = makeContactShadow(0.58, 0.62);
              p.root.add(footShadow);
            }

            p.fallbackGroup.visible = false;
            p.modelRoot = rig.container;
            p.root.add(rig.container);
            p.mixer = rig.mixer;

            if (runRaw) {
              const boundRun = bindClipToSkeleton(runRaw, rig.modelRoot, { stripAllPosition: true });
              const runAct = rig.mixer.clipAction(boundRun);
              runAct.setLoop(THREE.LoopRepeat, Infinity);
              p.actionPools.run = [runAct];
              switchPlayerAnim(p, 'run', 1);
              rig.mixer.update(0.016);
            }
            if (kickRaw) {
              const boundKick = bindClipToSkeleton(kickRaw, rig.modelRoot, { stripAllPosition: true });
              const kickAct = rig.mixer.clipAction(boundKick);
              kickAct.setLoop(THREE.LoopOnce, 1);
              kickAct.clampWhenFinished = false;
              p.actionPools.tackle = [kickAct];
            }
          });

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
      if (!disposed) setGlbStatus('fallback');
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

    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(dims.ballRadius, 24, 24),
      new THREE.MeshStandardMaterial({
        map: ballTex,
        roughness: 0.3,
        metalness: 0.08,
      })
    );
    ball.castShadow = true;
    ball.position.set(0, dims.ballRadius, 0);
    scene.add(ball);

    const carrierRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.9, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
    );
    carrierRing.rotation.x = -Math.PI / 2;
    carrierRing.position.y = 0.06;
    scene.add(carrierRing);

    // Expanding 3D Impact Shockwave Ring (Gold on Goal/Bucket, Cyan on Save/Tackle!)
    const impactRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const impactRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.15, 32), impactRingMat);
    impactRing.rotation.x = -Math.PI / 2;
    impactRing.position.y = 0.09;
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
    });
    const ballTrailLine = new THREE.Line(trailGeo, trailMat);
    ballTrailLine.frustumCulled = false;
    scene.add(ballTrailLine);

    const goalFlash = new THREE.PointLight(0x38bdf8, 0, 75);
    goalFlash.position.set(0, 12, 0);
    scene.add(goalFlash);

    const camTarget = new THREE.Vector3();
    const lookTarget = new THREE.Vector3(0, 0.8, 0);
    const desiredLook = new THREE.Vector3();

    const easeOutCubic = (u: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3);
    const easeInOut = (u: number) => {
      const c = Math.max(0, Math.min(1, u));
      return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
    };
    const lerpAngle = (current: number, target: number, alpha: number) => {
      let diff = target - current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return current + diff * alpha;
    };

    interface ActivePlay3D {
      id: string;
      kind: 'score' | 'defense';
      attackHome: boolean;
      startSimMs: number;
      passer: SimPlayer;
      shooter: SimPlayer;
      defender: SimPlayer;
      shotX: number;
      shotZ: number;
      goalX: number;
      goalZ: number;
      clearX: number;
      clearZ: number;
      passStartX: number;
      passStartZ: number;
    }

    const homeOutfield = homePlayers.filter((p) => !p.isGk);
    const awayOutfield = awayPlayers.filter((p) => !p.isGk);
    const homeGk = homePlayers.find((p) => p.isGk) ?? homePlayers[0];
    const awayGk = awayPlayers.find((p) => p.isGk) ?? awayPlayers[0];

    let activePlay: ActivePlay3D | null = null;
    let attackingHome = true;
    let carrier: SimPlayer = homeOutfield[0] ?? allPlayers[0];
    let buildFromX = 0;
    let buildFromZ = 0;
    let buildPassStartMs = 0;
    let buildPassDurMs = 700;
    let nextBuildPassMs = 1100;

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
      const isDefense = ev.type === 'defense';
      const isScore = ev.type === 'score';
      const attHome =
        ev.team === 'neutral'
          ? attackingHome
          : isDefense
            ? ev.team === 'away'
            : ev.team === 'home';
      attackingHome = attHome;

      const attPool = attHome ? (homeOutfield.length ? homeOutfield : homePlayers) : (awayOutfield.length ? awayOutfield : awayPlayers);
      const defPool = attHome ? (awayOutfield.length ? awayOutfield : awayPlayers) : (homeOutfield.length ? homeOutfield : homePlayers);
      const sortedAtt = [...attPool].sort((a, b) =>
        attHome ? b.baseX - a.baseX : a.baseX - b.baseX
      );
      const shooter = sortedAtt[0] ?? attPool[0];
      const passer = sortedAtt[Math.min(2, sortedAtt.length - 1)] ?? attPool[0];
      const defender = !dims.hasHoops && !dims.hasNetCenter ? (attHome ? awayGk : homeGk) : defPool[0];

      const dir = attHome ? 1 : -1;
      const laneSeed = (ev.id.charCodeAt(ev.id.length - 1) % 3) - 1; // -1, 0, 1
      const goalX = dir * (halfLen - 0.85);
      const goalZ = laneSeed * Math.min(2.2, halfWid * 0.24);
      const shotX = dims.hasNetCenter
        ? dir * -Math.min(4.2, halfLen * 0.28)
        : dir * (halfLen * 0.62);
      const shotZ = laneSeed * (halfWid * 0.36);
      const clearX = dir * (halfLen * 0.22);
      const clearZ = -laneSeed * (halfWid * 0.42);

      if (isScore || isDefense) {
        activePlay = {
          id: ev.id,
          kind: isScore ? 'score' : 'defense',
          attackHome: attHome,
          startSimMs: simTimeMs,
          passer,
          shooter,
          defender,
          shotX,
          shotZ,
          goalX,
          goalZ,
          clearX,
          clearZ,
          passStartX: ball.position.x,
          passStartZ: ball.position.z,
        };
        carrier = passer;
        resetTrailAt(ball.position.x, ball.position.y, ball.position.z);
      } else {
        activePlay = null;
        // Start clean same-team passing sequence
        const nextRec = attPool[Math.floor((simTimeMs * 0.013) % Math.max(1, attPool.length))];
        if (nextRec) {
          buildFromX = ball.position.x;
          buildFromZ = ball.position.z;
          buildPassStartMs = simTimeMs;
          buildPassDurMs = 680;
          carrier = nextRec;
          nextBuildPassMs = simTimeMs + 1450;
        }
      }
    };

    const animate = (timeMs: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (timeMs - prevFrameMs) / 1000));
      prevFrameMs = timeMs;
      const cur = stateRef.current;

      if (cur.latestEvent && cur.latestEvent.id !== lastEventIdSeen) {
        lastEventIdSeen = cur.latestEvent.id;
        startPlayForEvent(cur.latestEvent);
      }

      const play = activePlay;
      const elapsedSec = play ? (simTimeMs - play.startSimMs) / 1000 : 0;
      const isScorePulse = Boolean(cur.isPlaying && play?.kind === 'score' && elapsedSec >= 2.25 && elapsedSec < 4.0);

      // Strictly freeze ALL animations, player movement, ball physics, LED boards & crowd when paused
      if (cur.isPlaying) {
        simTimeMs += dt * 1000;
        const t = simTimeMs * 0.001;
        const el = play ? (simTimeMs - play.startSimMs) / 1000 : 0;

        ledTex.offset.x = (t * 0.035) % 1;

        const moveAlpha = 1 - Math.exp(-3.6 * dt);
        const sprintAlpha = 1 - Math.exp(-5.8 * dt);
        const rotAlpha = 1 - Math.exp(-9.5 * dt);

        const tacticShift =
          cur.userTactic === 'attacking'
            ? halfLen * 0.16
            : cur.userTactic === 'defensive'
              ? -halfLen * 0.13
              : 0;

        // 1. Move players smoothly with dt-independent damping & role choreography
        for (const p of allPlayers) {
          const isUserPlayer = p.isHome === userIsHome;
          const dir = p.isHome ? 1 : -1;
          const shift = isUserPlayer ? tacticShift * dir : 0;
          const attPush = p.isHome === attackingHome ? halfLen * 0.14 * dir : -halfLen * 0.08 * dir;
          const pull = p.isGk ? 0.06 : dims.hasNetCenter ? 0.1 : 0.28;

          let tx =
            p.baseX +
            shift * (p.isGk ? 0.15 : 1) +
            (p.isGk ? 0 : attPush) +
            (ball.position.x - p.baseX) * pull +
            Math.sin(t * 1.15 + p.phase) * (p.isGk ? 0.25 : 0.9);
          let tz =
            p.baseZ +
            (ball.position.z - p.baseZ) * (p.isGk ? 0.22 : 0.26) +
            Math.cos(t * 1.05 + p.phase) * (p.isGk ? 0.35 : 0.8);

          let useSprint = false;
          if (play) {
            if (p === play.shooter) {
              useSprint = true;
              if (el < 1.65) {
                tx = play.shotX;
                tz = play.shotZ;
              } else if (play.kind === 'score' && el > 2.4) {
                // Scorer wheels away to celebrate
                tx = play.shotX + (play.attackHome ? 2.4 : -2.4);
                tz = play.shotZ + (play.shotZ >= 0 ? 2.6 : -2.6);
              } else {
                tx = play.shotX + (play.attackHome ? 1.1 : -1.1);
                tz = play.shotZ;
              }
            } else if (p === play.defender) {
              useSprint = true;
              if (p.isGk) {
                tx = play.attackHome ? halfLen - 1.6 : -(halfLen - 1.6);
                tz = el >= 1.55 ? play.goalZ : play.shotZ * 0.45;
              } else {
                tx = play.shotX + (play.attackHome ? 1.6 : -1.6);
                tz = play.shotZ;
              }
            } else if (p === play.passer && el < 1.0) {
              tx = (p.baseX + play.shotX) * 0.55;
              tz = (p.baseZ + play.shotZ) * 0.55;
            }
          }

          if (dims.hasNetCenter) {
            tx = p.isHome ? Math.min(-1.5, Math.max(-halfLen + 1.4, tx)) : Math.max(1.5, Math.min(halfLen - 1.4, tx));
          } else {
            tx = Math.max(-halfLen + 1.4, Math.min(halfLen - 1.4, tx));
          }
          tz = Math.max(-halfWid + 1.2, Math.min(halfWid - 1.2, tz));

          const k = useSprint ? sprintAlpha : moveAlpha;
          const nx = p.root.position.x + (tx - p.root.position.x) * k;
          const nz = p.root.position.z + (tz - p.root.position.z) * k;
          const vx = nx - p.prevX;
          const vz = nz - p.prevZ;
          const speedPerSec = Math.hypot(vx, vz) / dt;

          p.root.position.x = nx;
          p.root.position.z = nz;
          p.root.position.y = 0; // Strictly grounded on turf!
          p.prevX = nx;
          p.prevZ = nz;

          // Smooth shortest-angle facing (zero 180-degree snap jerks!)
          const faceX = speedPerSec > 0.7 ? vx : ball.position.x - nx;
          const faceZ = speedPerSec > 0.7 ? vz : ball.position.z - nz;
          const desiredYaw = Math.atan2(faceX, faceZ);
          p.root.rotation.y = lerpAngle(p.root.rotation.y, desiredYaw, rotAlpha);

          // Trigger clean Tackle animation during defense plays or close challenges
          if (
            play?.kind === 'defense' &&
            el >= 1.65 &&
            el <= 2.35 &&
            p === play.defender &&
            !p.isGk &&
            p.actionLockUntilMs < simTimeMs - 1200
          ) {
            p.lockedState = 'tackle';
            p.actionLockUntilMs = simTimeMs + 680;
          }
          const isTackling = p.actionLockUntilMs > simTimeMs && p.lockedState === 'tackle';

          // Clean Running + Tackle Only State Machine
          if (p.mixer) {
            if (isTackling && p.actionPools.tackle && p.actionPools.tackle.length > 0) {
              switchPlayerAnim(p, 'tackle', 1.05);
            } else {
              const runTempo =
                speedPerSec < 0.65
                  ? 0.14
                  : Math.max(0.55, Math.min(1.55, speedPerSec * 0.24));
              switchPlayerAnim(p, 'run', runTempo);
            }
            p.mixer.update(dt);
          } else {
            const strideAmp = isTackling ? 0.85 : Math.min(0.75, speedPerSec * 0.12 + 0.08);
            const swing = Math.sin(t * 9.5 + p.phase) * strideAmp;
            p.leftLeg.rotation.x = swing;
            p.rightLeg.rotation.x = -swing;
            p.leftArm.rotation.x = -swing * 0.85;
            p.rightArm.rotation.x = swing * 0.85;
          }
        }

        // 2. Choreograph 3D Ball Flight (Pass -> Drive -> Parabolic Shot -> Goal / Save!)
        let bx = ball.position.x;
        let by = ball.position.y;
        let bz = ball.position.z;

        if (play) {
          if (el < 0.95) {
            // Phase 1: Crisp lofted through-pass from passer to striker
            const u = easeInOut(el / 0.95);
            const sx = play.passer.root.position.x;
            const sz = play.passer.root.position.z;
            const tx = play.shooter.root.position.x;
            const tz = play.shooter.root.position.z;
            bx = sx + (tx - sx) * u;
            bz = sz + (tz - sz) * u;
            by = dims.ballRadius + Math.sin(u * Math.PI) * (dims.hasNetCenter ? 3.2 : dims.hasHoops ? 1.8 : 1.1);
            carrier = u > 0.7 ? play.shooter : play.passer;
            trailMat.color.setHex(0x38bdf8);
            goalFlash.intensity *= Math.exp(-4 * dt);
            impactRingMat.opacity = 0;
          } else if (el < 1.62) {
            // Phase 2: Striker dribbles cleanly into shooting window
            const dir = play.attackHome ? 1 : -1;
            const tx = play.shooter.root.position.x + dir * 0.95;
            const tz = play.shooter.root.position.z;
            const bAlpha = 1 - Math.exp(-12 * dt);
            bx += (tx - bx) * bAlpha;
            bz += (tz - bz) * bAlpha;
            by = dims.hasHoops ? dims.ballRadius + Math.abs(Math.sin(t * 8)) * 1.15 : dims.ballRadius;
            carrier = play.shooter;
            trailMat.color.setHex(play.kind === 'score' ? 0xfacc15 : 0x38bdf8);
            impactRingMat.opacity = 0;
          } else if (el < 2.38) {
            // Phase 3: THE SHOT! Smooth, high-arc golden/cyan shot toward goal/hoop!
            const u = easeOutCubic((el - 1.62) / 0.76);
            const stopX =
              play.kind === 'defense'
                ? play.attackHome
                  ? halfLen - 2.3
                  : -(halfLen - 2.3)
                : play.goalX;
            bx = play.shotX + (stopX - play.shotX) * u;
            bz = play.shotZ + (play.goalZ - play.shotZ) * u;
            const peak = dims.hasHoops ? 4.4 : dims.hasNetCenter ? 4.2 : 2.35;
            const endY = dims.hasHoops ? 3.1 : dims.isIce ? dims.ballRadius : 1.25;
            by = dims.ballRadius + (endY - dims.ballRadius) * u + Math.sin(u * Math.PI) * peak;
            trailMat.color.setHex(play.kind === 'score' ? 0xfacc15 : 0x38bdf8);
            impactRingMat.opacity = 0;
          } else if (play.kind === 'score') {
            // Goal impact + settle in net!
            const settle = 1 - Math.exp(-6 * dt);
            bx += (play.goalX - bx) * settle;
            bz += (play.goalZ - bz) * settle;
            by += (dims.ballRadius - by) * settle;
            const age = el - 2.38;
            goalFlash.intensity = Math.max(0, (1.8 - age) * 4.2);
            goalFlash.color.set(play.attackHome ? homeColor : awayColor);
            impactRing.position.set(play.goalX, 0.09, play.goalZ);
            impactRingMat.color.setHex(0xfacc15);
            const s = 1 + age * 4.5;
            impactRing.scale.set(s, s, 1);
            impactRingMat.opacity = Math.max(0, 0.9 - age * 0.65);
          } else {
            // Defense Save / Clearance rebound away from goal!
            const age = el - 2.38;
            const u = easeOutCubic(Math.min(1, age / 0.95));
            const startX = play.attackHome ? halfLen - 2.3 : -(halfLen - 2.3);
            bx = startX + (play.clearX - startX) * u;
            bz = play.goalZ + (play.clearZ - play.goalZ) * u;
            by = dims.ballRadius + Math.sin(u * Math.PI) * 2.1;
            carrier = play.defender;
            impactRing.position.set(startX, 0.09, play.goalZ);
            impactRingMat.color.setHex(0x38bdf8);
            const s = 1 + age * 3.8;
            impactRing.scale.set(s, s, 1);
            impactRingMat.opacity = Math.max(0, 0.85 - age * 0.7);
            goalFlash.intensity *= Math.exp(-4 * dt);
          }
        } else {
          // Clean same-team passing buildup (never teleports across opposing teams!)
          goalFlash.intensity *= Math.exp(-4 * dt);
          impactRingMat.opacity = 0;
          trailMat.color.setHex(0x38bdf8);

          if (simTimeMs >= nextBuildPassMs) {
            const teamPool = attackingHome
              ? (homeOutfield.length ? homeOutfield : homePlayers)
              : (awayOutfield.length ? awayOutfield : awayPlayers);
            const others = teamPool.filter((p) => p !== carrier);
            const chosen =
              others[Math.floor(Math.abs(Math.sin(t * 4.7) * 991)) % Math.max(1, others.length)] ??
              teamPool[0];
            if (chosen) {
              buildFromX = bx;
              buildFromZ = bz;
              buildPassStartMs = simTimeMs;
              buildPassDurMs = 680;
              carrier = chosen;
              nextBuildPassMs = simTimeMs + 1450;
            }
          }

          const u = Math.min(1, (simTimeMs - buildPassStartMs) / buildPassDurMs);
          if (u < 1) {
            const e = easeInOut(u);
            bx = buildFromX + (carrier.root.position.x - buildFromX) * e;
            bz = buildFromZ + (carrier.root.position.z - buildFromZ) * e;
            by =
              dims.ballRadius +
              (dims.isIce ? 0 : Math.sin(u * Math.PI) * (dims.hasNetCenter ? 3.2 : dims.hasHoops ? 1.7 : 0.75));
          } else {
            const follow = 1 - Math.exp(-10 * dt);
            const dir = carrier.isHome ? 1 : -1;
            bx += (carrier.root.position.x + dir * 0.85 - bx) * follow;
            bz += (carrier.root.position.z - bz) * follow;
            by += ((dims.hasHoops ? dims.ballRadius + Math.abs(Math.sin(t * 7)) * 0.95 : dims.ballRadius) - by) * follow;
          }
        }

        const ballDx = bx - ball.position.x;
        const ballDz = bz - ball.position.z;
        ball.position.set(bx, by, bz);
        ball.rotation.x += ballDz * 1.4;
        ball.rotation.z -= ballDx * 1.4;
        pushTrailPoint(bx, by, bz);

        carrierRing.position.x = carrier.root.position.x;
        carrierRing.position.z = carrier.root.position.z;

        if (isScorePulse) {
          triggerCrowdReaction(1.25);
        }
        crowdReactionLevel = Math.max(0, crowdReactionLevel - dt * 0.85);
        crowdUniforms.uTime.value = t;
        crowdUniforms.uReaction.value = crowdReactionLevel;
        const glow = 1 + crowdReactionLevel * 0.16;
        standsPhotoMat.color.setRGB(
          Math.min(1, baseStandsColor.r * glow),
          Math.min(1, baseStandsColor.g * glow),
          Math.min(1, baseStandsColor.b * glow)
        );
      }

      // Smooth dt-independent camera tracking (works cleanly even while paused if switching camera mode)
      const camAlpha = 1 - Math.exp(-3.4 * dt);
      const lookAlpha = 1 - Math.exp(-4.6 * dt);
      if (cur.cameraMode === 'tactical') {
        camTarget.set(ball.position.x * 0.16, dims.length * 1.05, dims.width * 0.66);
      } else if (cur.cameraMode === 'endzone') {
        camTarget.set(-(halfLen + 17), dims.length * 0.44, ball.position.z * 0.3);
      } else {
        const zoom = isScorePulse ? 0.86 : 1.0;
        camTarget.set(ball.position.x * 0.36, dims.length * 0.6 * zoom, dims.width * 1.22 * zoom);
      }
      camera.position.lerp(camTarget, camAlpha);
      desiredLook.set(ball.position.x * 0.38, 0.9, ball.position.z * 0.22);
      lookTarget.lerp(desiredLook, lookAlpha);
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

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
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      courtTex.dispose();
      ledTex.dispose();
      ballTex.dispose();
      envTex.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      impactRingMat.dispose();
      for (const d of standDisposables) d.dispose();
      renderer.dispose();
    };
  }, [sportId, homeColor, awayColor, userIsHome, userFormation, theme, modelUrl]);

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
    <div className="relative h-full w-full overflow-hidden rounded-lg">
      <div ref={containerRef} className="h-full w-full" />
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        onChange={handlePickGlb}
        className="hidden"
      />
      {glbStatus === 'fallback' ? (
        <div className="absolute bottom-2 left-2 z-10 flex items-center gap-2 rounded-lg border border-sky-400/40 bg-[#070d1b]/92 px-2.5 py-1 text-[10px] font-semibold text-slate-200">
          <span>PBR 3D Engine</span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded bg-sky-400 px-2 py-0.5 font-extrabold text-slate-950 hover:bg-sky-300"
          >
            Load .glb
          </button>
        </div>
      ) : glbStatus === 'loaded' ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title={`3D Rigged GLB · ${totalClipCount} Clip${totalClipCount === 1 ? '' : 's'} (${loadedAnims.slice(0, 6).join(' · ') || 'Active'}) — Click to swap model`}
          className="absolute right-2 top-2 z-10 rounded-md border border-emerald-400/40 bg-[#070d1b]/88 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300 hover:border-sky-400 hover:text-white"
        >
          3D GLB Ready
        </button>
      ) : null}
    </div>
  );
};
