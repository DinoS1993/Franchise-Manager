import * as THREE from 'three';
import type { ClubIdentity, SportId } from '../types/game';
import { getVenueStandsTexture } from '../utils/venueArt';
import {
  createReal3DInstancedCrowd,
  mountReal3DGrandstands,
  type GrandstandLayoutData,
} from './crowd3D';
import { loadCustomArena, type CustomArenaHandle } from './customArenaLoader';
import { createVolumetricLightCone, markSharedAsset, resolveAssetUrl } from './renderCore';
import { createWaterPoloPool3D, type WaterPool3DHandle } from './waterPool3D';

export interface Full3DVenueHandle {
  root: THREE.Group;
  ready: Promise<boolean>;
  update: (sec: number, dt: number) => void;
  triggerCrowdReaction: (intensity?: number) => void;
  dispose: () => void;
}

interface TiledSurfaceResult {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughness: number;
  metalness: number;
  bumpScale: number;
  animateDrift?: boolean;
}

const tiledSurfaceCache = new Map<string, TiledSurfaceResult>();
let cachedFlashBokehTex: THREE.CanvasTexture | null = null;
let cachedPoolDeckTex: THREE.CanvasTexture | null = null;

/**
 * Deterministic PRNG for consistent procedural grass blades, hardwood grain, and bokeh flashes.
 */
function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates high-frequency seamless tileable 512x512 Albedo + Bump maps repeated many times
 * across the floor so grass blades, varnished hardwood planks, ice scratches, Taraflex grain,
 * and rippling pool caustics stay razor-sharp even 1 meter from the player's shoes.
 * Cached per sport so repeated ceremony opens take 0ms instead of redrawing 6,500+ strokes.
 */
function createTiledSurfaceMaps(sportId: SportId | 'pvp'): TiledSurfaceResult {
  const cached = tiledSurfaceCache.get(sportId);
  if (cached) return cached;

  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const rand = seededRand(1337 + sportId.length * 97);
  let repeatX = 16;
  let repeatY = 10;
  let roughness = 0.65;
  let metalness = 0.06;
  let bumpScale = 0.03;
  let animateDrift = false;

  if (sportId === 'football' || sportId === 'womens_football') {
    ctx.fillStyle = '#185C32';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 6500; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 3 + rand() * 7;
      const ang = (rand() - 0.5) * 0.9;
      const shade = rand();
      ctx.strokeStyle =
        shade < 0.33 ? '#144D29' : shade < 0.72 ? '#1E703E' : '#268449';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len);
      ctx.stroke();

      const bv = Math.round(95 + shade * 85);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 4);
    }
    repeatX = 18;
    repeatY = 12;
    roughness = 0.86;
    metalness = 0.03;
    bumpScale = 0.045;
  } else if (sportId === 'basketball') {
    const rows = 12;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const planks = 3;
      const offset = (r % 2) * (size / 6) + rand() * 35;
      for (let p = -1; p <= planks; p++) {
        const px = p * (size / planks) + offset;
        const pw = size / planks;
        const lum = 152 + Math.floor((rand() - 0.5) * 34);
        ctx.fillStyle = `rgb(${lum}, ${Math.round(lum * 0.65)}, ${Math.round(lum * 0.31)})`;
        ctx.fillRect(px, y, pw, rowH);

        ctx.strokeStyle = 'rgba(72, 34, 8, 0.14)';
        ctx.lineWidth = 1;
        for (let g = 0; g < 6; g++) {
          const gy = y + 4 + (g / 6) * (rowH - 8);
          ctx.beginPath();
          ctx.moveTo(px, gy);
          ctx.lineTo(px + pw, gy + (rand() - 0.5) * 2.5);
          ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(42, 20, 6, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px, y, pw, rowH);
        bctx.strokeStyle = '#3A3A3A';
        bctx.lineWidth = 2;
        bctx.strokeRect(px, y, pw, rowH);
      }
    }
    repeatX = 10;
    repeatY = 7;
    roughness = 0.22;
    metalness = 0.1;
    bumpScale = 0.022;
  } else if (sportId === 'ice_hockey') {
    ctx.fillStyle = '#D5E1EE';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 10 + rand() * 32;
      const ang = rand() * Math.PI;
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
      bctx.strokeStyle = 'rgba(220,220,220,0.35)';
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      bctx.stroke();
    }
    repeatX = 12;
    repeatY = 8;
    roughness = 0.14;
    metalness = 0.22;
    bumpScale = 0.015;
  } else if (sportId === 'water_polo') {
    ctx.fillStyle = '#0369A1';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(12, 74, 110, 0.35)';
    ctx.lineWidth = 2;
    for (let t = 0; t <= size; t += 64) {
      ctx.beginPath();
      ctx.moveTo(t, 0);
      ctx.lineTo(t, size);
      ctx.moveTo(0, t);
      ctx.lineTo(size, t);
      ctx.stroke();
    }
    for (let i = 0; i < 160; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 12 + rand() * 34;
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.26)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.55, rand() * Math.PI, 0, Math.PI * 2);
      ctx.stroke();

      bctx.strokeStyle = 'rgba(215, 215, 215, 0.4)';
      bctx.lineWidth = 3;
      bctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.55, rand() * Math.PI, 0, Math.PI * 2);
      bctx.stroke();
    }
    repeatX = 8;
    repeatY = 6;
    roughness = 0.14;
    metalness = 0.28;
    bumpScale = 0.05;
    animateDrift = true;
  } else if (sportId === 'tennis') {
    ctx.fillStyle = '#1E40AF';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 4800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = rand();
      ctx.fillStyle = v > 0.5 ? 'rgba(96,165,250,0.14)' : 'rgba(15,23,42,0.16)';
      ctx.fillRect(x, y, 2, 2);
      const bv = Math.round(100 + v * 60);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 2);
    }
    repeatX = 16;
    repeatY = 11;
    roughness = 0.62;
    metalness = 0.06;
    bumpScale = 0.03;
  } else if (sportId === 'handball' || sportId === 'volleyball') {
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 4200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = rand();
      ctx.fillStyle = v > 0.5 ? 'rgba(147,197,253,0.11)' : 'rgba(15,23,42,0.14)';
      ctx.fillRect(x, y, 2, 2);
      const bv = Math.round(108 + v * 42);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 2);
    }
    repeatX = 14;
    repeatY = 10;
    roughness = 0.42;
    metalness = 0.1;
    bumpScale = 0.02;
  } else {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 45; i++) {
      ctx.strokeStyle = i % 5 === 0 ? 'rgba(251,191,36,0.14)' : 'rgba(148,163,184,0.09)';
      ctx.lineWidth = 1.5 + rand() * 2;
      ctx.beginPath();
      let vx = rand() * size;
      let vy = rand() * size;
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 6; s++) {
        vx += (rand() - 0.5) * 90;
        vy += (rand() - 0.5) * 90;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }
    repeatX = 8;
    repeatY = 6;
    roughness = 0.22;
    metalness = 0.35;
    bumpScale = 0.015;
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 8;
  markSharedAsset(map);

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.anisotropy = 4;
  markSharedAsset(bumpMap);

  const result: TiledSurfaceResult = { map, bumpMap, roughness, metalness, bumpScale, animateDrift };
  tiledSurfaceCache.set(sportId, result);
  return result;
}

/**
 * Builds mathematically razor-sharp 3D geometry court/pitch markings sitting cleanly
 * above the tiled PBR floor (zero blurry stretched pixel edges at any zoom!).
 */
function buildCrispSportMarkings(
  sportId: SportId | 'pvp',
  halfL: number,
  halfW: number,
  club: ClubIdentity,
  disposables: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[]
): THREE.Group {
  const g = new THREE.Group();
  const y = 0.008;

  const makeLineMat = (color: string, opacity = 0.9) => {
    const m = new THREE.MeshBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    disposables.push(m);
    return m;
  };

  const addBar = (w: number, d: number, x: number, z: number, mat: THREE.Material, yOff = y) => {
    const geo = new THREE.PlaneGeometry(w, d);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, yOff, z);
    g.add(mesh);
  };

  const addRing = (
    rIn: number,
    rOut: number,
    x: number,
    z: number,
    mat: THREE.Material,
    thetaStart = 0,
    thetaLen = Math.PI * 2
  ) => {
    const geo = new THREE.RingGeometry(rIn, rOut, 64, 1, thetaStart, thetaLen);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    g.add(mesh);
  };

  const white = makeLineMat('#F8FAFC', 0.92);

  if (sportId === 'football' || sportId === 'womens_football') {
    const darkStripe = makeLineMat('#0B351B', 0.24);
    const stripeCount = 12;
    const sw = (halfL * 2) / stripeCount;
    for (let i = 0; i < stripeCount; i += 2) {
      addBar(sw, halfW * 2, -halfL + (i + 0.5) * sw, 0, darkStripe, 0.003);
    }
    const lw = 0.14;
    const fl = halfL - 0.6;
    const fw = halfW - 0.6;
    addBar(fl * 2, lw, 0, -fw, white);
    addBar(fl * 2, lw, 0, fw, white);
    addBar(lw, fw * 2, -fl, 0, white);
    addBar(lw, fw * 2, fl, 0, white);
    addBar(lw, fw * 2, 0, 0, white);
    addRing(3.55, 3.7, 0, 0, white);
  } else if (sportId === 'basketball') {
    const lw = 0.1;
    const fl = halfL - 0.8;
    const fw = halfW - 0.8;
    const clubPaint = makeLineMat(club.primaryColor, 0.72);
    addBar(4.2, 4.4, -fl + 2.1, 0, clubPaint, 0.004);
    addBar(4.2, 4.4, fl - 2.1, 0, clubPaint, 0.004);
    const centerDisc = new THREE.CircleGeometry(2.1, 48);
    disposables.push(centerDisc);
    const cMesh = new THREE.Mesh(centerDisc, clubPaint);
    cMesh.rotation.x = -Math.PI / 2;
    cMesh.position.y = 0.004;
    g.add(cMesh);

    addBar(fl * 2, lw, 0, -fw, white);
    addBar(fl * 2, lw, 0, fw, white);
    addBar(lw, fw * 2, -fl, 0, white);
    addBar(lw, fw * 2, fl, 0, white);
    addBar(lw, fw * 2, 0, 0, white);
    addRing(2.05, 2.16, 0, 0, white);
    addRing(4.8, 4.91, -fl + 0.8, 0, white, -Math.PI * 0.44, Math.PI * 0.88);
    addRing(4.8, 4.91, fl - 0.8, 0, white, Math.PI * 0.56, Math.PI * 0.88);
  } else if (sportId === 'ice_hockey') {
    const red = makeLineMat('#DC2626', 0.86);
    const blue = makeLineMat('#2563EB', 0.86);
    addBar(0.24, halfW * 2 - 1.2, 0, 0, red);
    addBar(0.22, halfW * 2 - 1.2, -halfL * 0.34, 0, blue);
    addBar(0.22, halfW * 2 - 1.2, halfL * 0.34, 0, blue);
    addRing(2.45, 2.58, 0, 0, blue);

    // 3D Ice Hockey Dasher Boards + Red Top Rail + Translucent Plexiglass Shield
    const boardMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.4, metalness: 0.1 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.35 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.1,
    });
    disposables.push(boardMat, railMat, glassMat);

    const bGeo = new THREE.BoxGeometry(halfL * 2 + 1.6, 1.08, 0.18);
    const rGeo = new THREE.BoxGeometry(halfL * 2 + 1.6, 0.08, 0.22);
    const gGeo = new THREE.BoxGeometry(halfL * 2 + 1.6, 1.45, 0.06);
    disposables.push(bGeo, rGeo, gGeo);

    const farBoard = new THREE.Mesh(bGeo, boardMat);
    farBoard.position.set(0, 0.54, -(halfW + 0.6));
    const farRail = new THREE.Mesh(rGeo, railMat);
    farRail.position.set(0, 1.1, -(halfW + 0.6));
    const farGlass = new THREE.Mesh(gGeo, glassMat);
    farGlass.position.set(0, 1.85, -(halfW + 0.6));
    g.add(farBoard, farRail, farGlass);
  } else if (sportId === 'water_polo') {
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.35 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.35 });
    disposables.push(ropeMat, redMat);
    const ropeGeo = new THREE.CylinderGeometry(0.04, 0.04, halfL * 2, 8);
    disposables.push(ropeGeo);
    for (const lz of [-halfW * 0.62, -halfW * 0.24, halfW * 0.24, halfW * 0.62]) {
      const rope = new THREE.Mesh(ropeGeo, Math.abs(lz) > halfW * 0.5 ? redMat : ropeMat);
      rope.rotation.z = Math.PI / 2;
      rope.position.set(0, -0.1, lz);
      g.add(rope);
    }
  } else if (sportId === 'handball' || sportId === 'volleyball') {
    const outerApron = makeLineMat('#0F4C5C', 0.92);
    const fl = halfL - 1.4;
    const fw = halfW - 1.3;
    addBar(halfL * 2 + 2.4, 1.6, 0, -(fw + 0.8), outerApron, 0.004);
    addBar(halfL * 2 + 2.4, 1.6, 0, fw + 0.8, outerApron, 0.004);
    addBar(1.8, halfW * 2 + 2.4, -(fl + 0.9), 0, outerApron, 0.004);
    addBar(1.8, halfW * 2 + 2.4, fl + 0.9, 0, outerApron, 0.004);

    const lw = 0.1;
    addBar(fl * 2, lw, 0, -fw, white);
    addBar(fl * 2, lw, 0, fw, white);
    addBar(lw, fw * 2, -fl, 0, white);
    addBar(lw, fw * 2, fl, 0, white);
    addBar(lw, fw * 2, 0, 0, white);
    if (sportId === 'volleyball') {
      addBar(lw, fw * 2, -3.0, 0, white);
      addBar(lw, fw * 2, 3.0, 0, white);
    } else {
      addRing(3.6, 3.72, -fl, 0, white, -Math.PI / 2, Math.PI);
      addRing(3.6, 3.72, fl, 0, white, Math.PI / 2, Math.PI);
    }
  } else if (sportId === 'tennis') {
    const apron = makeLineMat('#0B4B3E', 0.94);
    const fl = halfL * 0.62;
    const fw = halfW * 0.56;
    addBar(halfL * 2 + 2.4, halfW - fw + 1.5, 0, -(fw + (halfW - fw + 1.5) / 2), apron, 0.004);
    addBar(halfL * 2 + 2.4, halfW - fw + 1.5, 0, fw + (halfW - fw + 1.5) / 2, apron, 0.004);
    addBar(halfL - fl + 1.5, halfW * 2 + 2.4, -(fl + (halfL - fl + 1.5) / 2), 0, apron, 0.004);
    addBar(halfL - fl + 1.5, halfW * 2 + 2.4, fl + (halfL - fl + 1.5) / 2, 0, apron, 0.004);

    const lw = 0.09;
    addBar(fl * 2, lw, 0, -fw, white);
    addBar(fl * 2, lw, 0, fw, white);
    addBar(fl * 2, lw, 0, -fw * 0.74, white);
    addBar(fl * 2, lw, 0, fw * 0.74, white);
    addBar(lw, fw * 2, -fl, 0, white);
    addBar(lw, fw * 2, fl, 0, white);
    addBar(lw, fw * 1.48, -fl * 0.45, 0, white);
    addBar(lw, fw * 1.48, fl * 0.45, 0, white);
    addBar(fl * 0.9, lw, 0, 0, white);
  } else {
    const gold = makeLineMat('#FBBF24', 0.52);
    addRing(4.8, 4.9, 0, 0, gold);
    addRing(7.6, 7.72, 0, 0, gold);
  }

  return g;
}

/**
 * Generates an illuminated scrolling club LED perimeter ad-board CanvasTexture.
 */
export function createPerimeterLedTexture(club: ClubIdentity, headline: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#070E1F');
  grad.addColorStop(0.25, club.primaryColor);
  grad.addColorStop(0.5, '#0B1324');
  grad.addColorStop(0.75, club.primaryColor);
  grad.addColorStop(1, '#070E1F');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${club.shortCode.toUpperCase()}  ★  ${club.name.toUpperCase()}  ★  ${headline.toUpperCase()}`,
    512,
    66
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createFlashBokehTexture(): THREE.CanvasTexture {
  if (cachedFlashBokehTex) return cachedFlashBokehTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(254,243,199,0.85)');
  g.addColorStop(0.6, 'rgba(186,230,253,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedAsset(tex);
  cachedFlashBokehTex = tex;
  return tex;
}

function getPoolCeremonyDeckTexture(): THREE.CanvasTexture {
  if (cachedPoolDeckTex) return cachedPoolDeckTex;
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = 512;
  tileCanvas.height = 512;
  const tctx = tileCanvas.getContext('2d')!;
  tctx.fillStyle = '#334155';
  tctx.fillRect(0, 0, 512, 512);
  const tileRand = seededRand(9021);
  const tGrid = 8;
  const tStep = 512 / tGrid;
  for (let gx = 0; gx < tGrid; gx++) {
    for (let gy = 0; gy < tGrid; gy++) {
      const lum = 68 + Math.floor((tileRand() - 0.5) * 16);
      tctx.fillStyle = `rgb(${lum}, ${lum + 12}, ${lum + 24})`;
      tctx.fillRect(gx * tStep + 2, gy * tStep + 2, tStep - 4, tStep - 4);
    }
  }
  for (let i = 0; i < 1600; i++) {
    const sx = tileRand() * 512;
    const sy = tileRand() * 512;
    tctx.fillStyle = tileRand() > 0.5 ? 'rgba(226,232,240,0.08)' : 'rgba(15,23,42,0.12)';
    tctx.fillRect(sx, sy, 2, 2);
  }
  tctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
  tctx.lineWidth = 3;
  for (let i = 0; i <= tGrid; i++) {
    const p = i * tStep;
    tctx.beginPath();
    tctx.moveTo(p, 0);
    tctx.lineTo(p, 512);
    tctx.moveTo(0, p);
    tctx.lineTo(512, p);
    tctx.stroke();
  }
  const deckTex = new THREE.CanvasTexture(tileCanvas);
  deckTex.colorSpace = THREE.SRGBColorSpace;
  deckTex.wrapS = THREE.RepeatWrapping;
  deckTex.wrapT = THREE.RepeatWrapping;
  deckTex.repeat.set(16, 7);
  deckTex.anisotropy = 8;
  markSharedAsset(deckTex);
  cachedPoolDeckTex = deckTex;
  return deckTex;
}

/**
 * Builds a complete, seamless Full-3D Sport Ceremony Environment:
 *  - Crisp high-frequency tiled PBR playing surface + mathematically sharp 3D vector markings
 *  - 3D scrolling club LED perimeter boards & sport fixtures (Hockey glass, Water Polo lane ropes & coping)
 *  - Flared curved 3D photorealistic stadium/arena seating bowl rising directly behind the 3D LED boards
 *    (strictly horizon-cropped `stands_<sport>.jpg` — ZERO cartoon blobs, ZERO capsule pills, ZERO floor seam!)
 *  - 150 twinkling camera-flash bokeh sparkles across the packed stands + `triggerCrowdReaction()` burst hook
 */
export function createFull3DVenueEnvironment(params: {
  sportId: SportId | 'pvp';
  club: ClubIdentity;
  headline: string;
  compactForCeremony?: boolean;
  renderer?: THREE.WebGLRenderer;
  onBakedLoaded?: () => void;
}): Full3DVenueHandle {
  const { sportId, club, headline, compactForCeremony = true, renderer, onBakedLoaded } = params;
  const root = new THREE.Group();
  const resolvedSport: SportId = sportId === 'pvp' ? 'football' : sportId;
  const isPool = sportId === 'water_polo';
  const isIndoor =
    sportId === 'basketball' ||
    sportId === 'handball' ||
    sportId === 'volleyball' ||
    sportId === 'ice_hockey';
  const isFootballCeremony = resolvedSport === 'football' || resolvedSport === 'womens_football';

  const scaleFactor = compactForCeremony ? (isPool || isIndoor ? 0.88 : 0.72) : 1.0;
  const halfL = (isPool ? 15 : isIndoor ? 17 : 28) * scaleFactor;
  const halfW = (isPool ? 10 : isIndoor ? 10 : 18) * scaleFactor;
  const bowlRadius = Math.max(halfW + 1.5, isPool ? 12.6 : 11.4);

  const disposables: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[] = [];
  let cancelled = false;
  let customArena: CustomArenaHandle | null = null;
  let waterPool: WaterPool3DHandle | null = null;
  let surf: ReturnType<typeof createTiledSurfaceMaps> | null = null;
  let legacyLedTex: THREE.CanvasTexture | null = null;
  let legacyGrandstands: ReturnType<typeof mountReal3DGrandstands> | null = null;
  let legacyBowlMesh: THREE.Mesh | null = null;
  let legacyStandsMat: THREE.MeshBasicMaterial | null = null;
  const baseStandsColor = new THREE.Color('#C8D2E0');

  /**
   * Mounts the solid dry Olympic poolside ceremony deck (`y = 0.0`, `z = -4.35..+14.35`)
   * so Water Polo heroes & trophy podium ALWAYS stand cleanly on dry tiles in front of the pool!
   */
  const mountDryWaterPoloCeremonyDeck = (includeRearAprons: boolean) => {
    const deckTex = getPoolCeremonyDeckTexture();
    const poolDeckMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.38,
      metalness: 0.1,
    });
    const copingMat = new THREE.MeshStandardMaterial({
      color: '#CBD5E1',
      roughness: 0.3,
      metalness: 0.12,
    });
    const grateMat = new THREE.MeshStandardMaterial({
      color: '#64748B',
      roughness: 0.24,
      metalness: 0.82,
    });
    const clubTrimMat = new THREE.MeshStandardMaterial({
      color: club.primaryColor,
      emissive: new THREE.Color(club.primaryColor),
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const deckW = includeRearAprons ? 44 : 30.8;
    const deckD = includeRearAprons ? 18.7 : 15.4;
    const deckCenterZ = includeRearAprons ? 5.0 : 3.5;
    const frontDeckGeo = new THREE.BoxGeometry(deckW, 0.8, deckD);
    const copingGeo = new THREE.BoxGeometry(deckW, 0.08, 0.42);
    const grateGeo = new THREE.BoxGeometry(deckW, 0.016, 0.18);
    const trimGeo = new THREE.BoxGeometry(deckW, 0.012, 0.07);
    disposables.push(
      poolDeckMat,
      copingMat,
      grateMat,
      clubTrimMat,
      frontDeckGeo,
      copingGeo,
      grateGeo,
      trimGeo
    );

    const frontDeck = new THREE.Mesh(frontDeckGeo, poolDeckMat);
    frontDeck.position.set(0, -0.4, deckCenterZ);
    frontDeck.receiveShadow = true;
    root.add(frontDeck);

    const frontCoping = new THREE.Mesh(copingGeo, copingMat);
    frontCoping.position.set(0, -0.025, -4.56);
    frontCoping.receiveShadow = true;
    const frontGrate = new THREE.Mesh(grateGeo, grateMat);
    frontGrate.position.set(0, 0.004, -4.24);
    const frontTrim = new THREE.Mesh(trimGeo, clubTrimMat);
    frontTrim.position.set(0, 0.004, -4.11);
    root.add(frontCoping, frontGrate, frontTrim);

    if (includeRearAprons) {
      const rearDeckGeo = new THREE.BoxGeometry(44, 0.8, 6.2);
      const sideDeckGeo = new THREE.BoxGeometry(10, 0.8, 6.6);
      disposables.push(rearDeckGeo, sideDeckGeo);
      const poolLength = Math.max(halfL * 2, 26.4);
      const poolWidth = 6.6;
      const poolCenterZ = -8.07;
      waterPool = createWaterPoloPool3D({
        length: poolLength,
        width: poolWidth,
        depth: 1.55,
        deckBorder: 0,
        showZones: true,
      });
      waterPool.group.position.set(0, -0.14, poolCenterZ);
      root.add(waterPool.group);

      const rearCoping = new THREE.Mesh(copingGeo, copingMat);
      rearCoping.position.set(0, -0.025, -11.58);
      const rearDeck = new THREE.Mesh(rearDeckGeo, poolDeckMat);
      rearDeck.position.set(0, -0.4, -14.89);
      const leftDeck = new THREE.Mesh(sideDeckGeo, poolDeckMat);
      leftDeck.position.set(-(poolLength * 0.5 + 5), -0.4, poolCenterZ);
      const rightDeck = new THREE.Mesh(sideDeckGeo, poolDeckMat);
      rightDeck.position.set(poolLength * 0.5 + 5, -0.4, poolCenterZ);
      root.add(rearCoping, rearDeck, leftDeck, rightDeck);
    }
  };

  /**
   * Lazy legacy ceremony fallback — ONLY constructed if the sport's custom arena GLB is missing!
   */
  const mountLegacyCeremonyVenue = (): Promise<GrandstandLayoutData | null> => {
    if (isPool) {
      mountDryWaterPoloCeremonyDeck(true);
    } else {
      surf = createTiledSurfaceMaps(sportId);
      const surfaceGeo = new THREE.PlaneGeometry(halfL * 2 + 2.4, halfW * 2 + 2.4);
      const surfaceMat = new THREE.MeshStandardMaterial({
        map: surf.map,
        bumpMap: surf.bumpMap,
        bumpScale: surf.bumpScale,
        roughness: surf.roughness,
        metalness: surf.metalness,
      });
      disposables.push(surfaceGeo, surfaceMat);
      const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
      surfaceMesh.rotation.x = -Math.PI / 2;
      surfaceMesh.position.y = 0;
      root.add(surfaceMesh);

      const markingsGroup = buildCrispSportMarkings(sportId, halfL, halfW, club, disposables);
      root.add(markingsGroup);
    }

    const apronGeo = new THREE.PlaneGeometry(140, 140);
    const apronMat = new THREE.MeshStandardMaterial({
      color: isPool ? '#1E293B' : isIndoor ? '#070C17' : '#08180E',
      roughness: isPool ? 0.34 : 0.84,
      metalness: isPool ? 0.12 : 0.05,
    });
    disposables.push(apronGeo, apronMat);
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = isPool ? -1.78 : -0.025;
    root.add(apron);

    legacyLedTex = createPerimeterLedTexture(club, headline);
    legacyLedTex.repeat.set(-3, 1);
    legacyLedTex.offset.x = 1;
    disposables.push(legacyLedTex);

    const bowlHeight = 13.6;
    const rAvg = bowlRadius + 3.2;
    const arcLen = bowlHeight * 2.5;
    const thetaLength = Math.min(Math.PI * 1.18, arcLen / rAvg);
    const thetaStart = Math.PI - thetaLength / 2;

    const curvedLedGeo = new THREE.CylinderGeometry(
      bowlRadius - 0.18,
      bowlRadius - 0.18,
      0.96,
      64,
      1,
      true,
      thetaStart - 0.12,
      thetaLength + 0.24
    );
    const curvedLedMat = new THREE.MeshStandardMaterial({
      map: legacyLedTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap: legacyLedTex,
      emissiveIntensity: 0.78,
      roughness: 0.26,
      side: THREE.BackSide,
    });
    disposables.push(curvedLedGeo, curvedLedMat);
    const curvedLedMesh = new THREE.Mesh(curvedLedGeo, curvedLedMat);
    curvedLedMesh.position.y = 0.48;
    root.add(curvedLedMesh);

    const railGeo = new THREE.TorusGeometry(bowlRadius - 0.22, 0.035, 8, 64, thetaLength + 0.2);
    const railMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.3, metalness: 0.85 });
    disposables.push(railGeo, railMat);
    const frontRail = new THREE.Mesh(railGeo, railMat);
    frontRail.rotation.x = Math.PI / 2;
    frontRail.rotation.z = -(Math.PI / 2 + thetaLength / 2 + 0.1);
    frontRail.position.y = 1.02;
    root.add(frontRail);

    const ceremonyCrowdRows = isFootballCeremony ? 9 : 7;
    const ceremonyStandHalfW = Math.max(halfW, bowlRadius - 1.2);
    legacyGrandstands = mountReal3DGrandstands({
      sportId,
      halfL: Math.max(halfL, 22),
      halfW: ceremonyStandHalfW,
      clubPrimary: club.primaryColor,
      includeSides: true,
      includeSouth: false,
      standGap: 4.0,
      targetCrowdRows: ceremonyCrowdRows,
      targetSeatsPerRow: isFootballCeremony ? 12 : undefined,
    });
    root.add(legacyGrandstands.group);

    const bowlGeo = new THREE.CylinderGeometry(
      bowlRadius + 6.4,
      bowlRadius,
      bowlHeight,
      64,
      1,
      true,
      thetaStart,
      thetaLength
    );
    legacyStandsMat = new THREE.MeshBasicMaterial({
      color: baseStandsColor.clone(),
      side: THREE.BackSide,
      toneMapped: false,
      fog: false,
    });
    disposables.push(bowlGeo, legacyStandsMat);
    legacyBowlMesh = new THREE.Mesh(bowlGeo, legacyStandsMat);
    legacyBowlMesh.position.y = 0.88 + bowlHeight / 2;
    root.add(legacyBowlMesh);

    void legacyGrandstands.loaded.then((hasReal3DStands) => {
      if (cancelled) return;
      if (hasReal3DStands) {
        if (legacyBowlMesh) legacyBowlMesh.visible = false;
        onBakedLoaded?.();
      } else {
        const loader = new THREE.TextureLoader();
        loader.load(resolveAssetUrl(getVenueStandsTexture(sportId)), (tex) => {
          if (cancelled || !legacyStandsMat) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.repeat.x = -1;
          tex.offset.x = 1;
          tex.anisotropy = 4;
          disposables.push(tex);
          legacyStandsMat.map = tex;
          legacyStandsMat.needsUpdate = true;
        });
      }
    });

    return legacyGrandstands.layout;
  };

  // Priority 1: Load the sport's dedicated custom 3D arena GLB immediately (ZERO old-stadium flash!)
  let resolveReady!: (ok: boolean) => void;
  const ready = new Promise<boolean>((res) => {
    resolveReady = res;
  });

  const crowdLayoutPromise: Promise<GrandstandLayoutData | null> = loadCustomArena({
    sportId: resolvedSport,
    primaryColor: club.primaryColor,
    secondaryColor: club.secondaryColor,
    homeTeamName: club.name,
    ceremonyMode: true,
    ceremonyHeadline: headline,
    timeOfDay: 'night',
    enableFloorShadows: true,
    isDisposed: () => cancelled,
  }).then((loaded) => {
    if (cancelled) {
      loaded?.dispose();
      resolveReady(false);
      return null;
    }
    if (loaded) {
      customArena = loaded;
      root.add(loaded.root);
      if (isPool) {
        // Dry Olympic poolside tile deck directly under (0,0,0) while the new waterpolo_arena.glb pool & stands frame behind!
        mountDryWaterPoloCeremonyDeck(false);
      }
      onBakedLoaded?.();
      resolveReady(true);
      return loaded.seatLayout ?? null;
    }
    const fallbackLayout = mountLegacyCeremonyVenue();
    resolveReady(true);
    return fallbackLayout;
  });

  // Real 3D Human Home Crowd snapped 1:1 onto the new custom arena's sampled M_Seats_Lower / M_Seats_Upper tiers!
  const ceremonyCrowdRows = isFootballCeremony ? 9 : 7;
  const ceremonyStandHalfW = Math.max(halfW, bowlRadius - 1.2);
  const crowd3D = createReal3DInstancedCrowd({
    halfL: Math.max(halfL, 22),
    halfW: ceremonyStandHalfW,
    homeColor: club.primaryColor,
    awayColor: club.secondaryColor,
    rows: ceremonyCrowdRows,
    includeSides: true,
    includeSouth: false,
    standGap: 4.0,
    fanHeight: 1.48,
    isHomeCeremony: true,
    layoutPromise: crowdLayoutPromise,
    renderer,
  });
  root.add(crowd3D.group);

  // Sparkling Stadium Camera-Flash Bokeh Points scattered across the stands
  const flashCount = 150;
  const flashPositions = new Float32Array(flashCount * 3);
  const flashMeta: { baseY: number; freq: number; phase: number }[] = [];
  const fRand = seededRand(4099);
  const flashRadiusBase = isFootballCeremony ? 25 : isIndoor ? 13.5 : 15;
  const thetaLength = Math.PI * 1.1;
  const thetaStart = Math.PI - thetaLength / 2;
  for (let i = 0; i < flashCount; i++) {
    const hFrac = 0.08 + fRand() * 0.65;
    const ang = thetaStart + 0.08 + fRand() * (thetaLength - 0.16);
    const r = flashRadiusBase + hFrac * 9.5;
    const fx = Math.sin(ang) * r;
    const fz = Math.cos(ang) * r;
    const fy = 1.6 + hFrac * 12.5;
    flashPositions[i * 3] = fx;
    flashPositions[i * 3 + 1] = fy;
    flashPositions[i * 3 + 2] = fz;
    flashMeta.push({
      baseY: fy,
      freq: 2.2 + fRand() * 5.0,
      phase: fRand() * Math.PI * 2,
    });
  }
  const flashGeo = new THREE.BufferGeometry();
  flashGeo.setAttribute('position', new THREE.BufferAttribute(flashPositions, 3));
  const flashTex = createFlashBokehTexture();
  const flashMat = new THREE.PointsMaterial({
    map: flashTex,
    size: 0.78,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(flashGeo, flashMat);
  const flashPoints = new THREE.Points(flashGeo, flashMat);
  root.add(flashPoints);

  let reactionBoost = 0;

  return {
    root,
    ready,
    triggerCrowdReaction: (intensity = 1.0) => {
      reactionBoost = Math.min(1.5, Math.max(reactionBoost, intensity));
      crowd3D.triggerReaction(intensity);
    },
    update: (sec: number, dt: number) => {
      if (customArena) {
        customArena.updateFrame(dt);
        customArena.updateWaterRipples(sec, dt);
      }
      if (legacyLedTex) {
        legacyLedTex.offset.x = (legacyLedTex.offset.x - dt * (0.14 + reactionBoost * 0.12) + 1) % 1;
      }
      if (surf?.animateDrift) {
        surf.map.offset.x = (surf.map.offset.x + dt * 0.04) % 1;
        surf.map.offset.y = (surf.map.offset.y + dt * 0.025) % 1;
        surf.bumpMap.offset.copy(surf.map.offset);
      }
      waterPool?.update(sec, dt);

      crowd3D.update(sec, dt);

      if (reactionBoost > 0.001) {
        reactionBoost = Math.max(0, reactionBoost - dt * 0.65);
      }

      const threshold = 0.78 - reactionBoost * 0.24;
      const posAttr = flashGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < flashCount; i++) {
        const fm = flashMeta[i];
        const pulse = Math.sin(sec * fm.freq + fm.phase) * Math.sin(sec * (fm.freq * 1.73) + fm.phase);
        posAttr.setY(i, pulse > threshold ? fm.baseY : -50);
      }
      posAttr.needsUpdate = true;

      if (legacyBowlMesh?.visible && legacyStandsMat) {
        const glowMult = 1 + reactionBoost * 0.12;
        legacyStandsMat.color.setRGB(
          Math.min(1, baseStandsColor.r * glowMult),
          Math.min(1, baseStandsColor.g * glowMult),
          Math.min(1, baseStandsColor.b * glowMult)
        );
      }
    },
    dispose: () => {
      cancelled = true;
      customArena?.dispose();
      customArena = null;
      waterPool?.dispose();
      legacyGrandstands?.dispose();
      crowd3D.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds the Sculpted Architectural Championship Stage fallback matching `trophy-podium-baked.glb` 1:1:
 *  - Lower glossy dark slate floor roughness (0.28) so gold rings & players reflect softly
 *  - 16 radial brushed-chrome ribs, flanking 2-step staircases, fluted titanium trophy plinth
 *  - Scrolling `StageLED` front banner + soaring curved overhead championship truss arch
 *  - 7 spotlight cans with soft low-opacity descending GLSL volumetric spotlight cones
 */
export function buildArchitecturalTrophyStage(
  club: ClubIdentity,
  stageLedTex: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.3,
    metalness: 0.78,
  });
  const slateTop = new THREE.MeshStandardMaterial({
    color: '#0A101D',
    roughness: 0.28,
    metalness: 0.36,
  });
  const chrome = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    roughness: 0.2,
    metalness: 0.9,
  });
  const housing = new THREE.MeshStandardMaterial({
    color: '#0B1120',
    roughness: 0.38,
    metalness: 0.78,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: '#FFFBEB',
    emissive: new THREE.Color('#FDE68A'),
    emissiveIntensity: 2.2,
  });

  const lower = new THREE.Mesh(new THREE.CylinderGeometry(3.95, 4.1, 0.22, 64), darkMetal);
  lower.position.y = 0.11;
  group.add(lower);

  for (let i = 0; i < 16; i++) {
    const ang = (i * Math.PI * 2) / 16;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.08), chrome);
    rib.position.set(Math.cos(ang) * 3.96, 0.11, Math.sin(ang) * 3.96);
    rib.rotation.y = -ang;
    group.add(rib);
  }

  for (const side of [-1, 1]) {
    for (let s = 0; s < 2; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 1.35), darkMetal);
      step.position.set(side * (4.12 + s * 0.36), 0.075 + (1 - s) * 0.075, -0.15);
      group.add(step);
    }
  }

  const ringClub = new THREE.Mesh(
    new THREE.TorusGeometry(3.96, 0.038, 14, 72),
    new THREE.MeshStandardMaterial({
      color: club.primaryColor,
      emissive: new THREE.Color(club.primaryColor),
      emissiveIntensity: 1.45,
      roughness: 0.22,
    })
  );
  ringClub.name = 'RingClub';
  ringClub.rotation.x = Math.PI / 2;
  ringClub.position.y = 0.22;
  group.add(ringClub);

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.86, 0.18, 64), slateTop);
  upper.position.y = 0.31;
  group.add(upper);

  const ringGoldUpper = new THREE.Mesh(
    new THREE.TorusGeometry(2.76, 0.03, 12, 72),
    new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      emissive: new THREE.Color('#F59E0B'),
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.86,
    })
  );
  ringGoldUpper.name = 'RingGoldUpper';
  ringGoldUpper.rotation.x = Math.PI / 2;
  ringGoldUpper.position.y = 0.4;
  group.add(ringGoldUpper);

  const stageLed = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.2),
    new THREE.MeshStandardMaterial({
      map: stageLedTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap: stageLedTex,
      emissiveIntensity: 0.9,
      roughness: 0.24,
    })
  );
  stageLed.name = 'StageLED';
  stageLed.position.set(0, 0.12, 4.02);
  group.add(stageLed);

  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.1, 40), slateTop);
  pedBase.position.y = 0.45;
  group.add(pedBase);

  const pedCore = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.48, 40), darkMetal);
  pedCore.position.y = 0.74;
  group.add(pedCore);

  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI * 2) / 8;
    const flute = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 0.055), chrome);
    flute.position.set(Math.cos(ang) * 0.45, 0.74, Math.sin(ang) * 0.45);
    flute.rotation.y = -ang;
    group.add(flute);
  }

  const pedCap = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.045, 40), chrome);
  pedCap.position.y = 0.998;
  group.add(pedCap);

  const ringGoldPedestal = new THREE.Mesh(
    new THREE.TorusGeometry(0.505, 0.022, 12, 48),
    new THREE.MeshStandardMaterial({
      color: '#FDE68A',
      emissive: new THREE.Color('#FBBF24'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.9,
    })
  );
  ringGoldPedestal.name = 'RingGoldPedestal';
  ringGoldPedestal.rotation.x = Math.PI / 2;
  ringGoldPedestal.position.y = 1.02;
  group.add(ringGoldPedestal);

  const archZ = -2.45;
  const outerArch = new THREE.Mesh(
    new THREE.TorusGeometry(4.32, 0.06, 10, 40, Math.PI * 0.92),
    chrome
  );
  outerArch.position.set(0, 0.22, archZ);
  outerArch.rotation.z = Math.PI * 0.04;
  group.add(outerArch);

  const innerArch = new THREE.Mesh(
    new THREE.TorusGeometry(3.92, 0.045, 10, 40, Math.PI * 0.92),
    darkMetal
  );
  innerArch.position.set(0, 0.22, archZ);
  innerArch.rotation.z = Math.PI * 0.04;
  group.add(innerArch);

  for (let i = 0; i < 7; i++) {
    const ang = Math.PI * 0.16 + (i / 6) * (Math.PI * 0.68);
    const sx = Math.cos(ang) * 4.0;
    const sy = 0.22 + Math.sin(ang) * 3.92;
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.24, 14), housing);
    can.position.set(sx, sy - 0.1, archZ + 0.22);
    can.rotation.x = 0.52;
    group.add(can);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), lensMat);
    lens.position.set(sx, sy - 0.19, archZ + 0.31);
    lens.rotation.x = 0.52;
    group.add(lens);
  }

  return group;
}

/**
 * Adds 5 soft, low-opacity descending GLSL volumetric spotlight cones aimed from the
 * overhead championship truss arch lamps down onto the trophy pedestal & celebrating squad.
 * Works identically on BOTH the Blender-baked `trophy-podium-baked.glb` and procedural stage!
 */
export function buildArchSpotlightCones(clubPrimary: string): THREE.Group {
  const cones = new THREE.Group();
  const archZ = -2.25;
  const target = new THREE.Vector3(0, 0.95, 0);
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 1; i <= 5; i++) {
    const ang = Math.PI * 0.16 + (i / 6) * (Math.PI * 0.68);
    const origin = new THREE.Vector3(Math.cos(ang) * 3.95, 0.22 + Math.sin(ang) * 3.82, archZ);
    const dist = origin.distanceTo(target);
    const cone = createVolumetricLightCone({
      color: i === 3 ? '#FDE68A' : i % 2 === 0 ? clubPrimary : '#FEF3C7',
      height: dist,
      topRadius: 0.12,
      bottomRadius: 1.25,
      opacity: i === 3 ? 0.14 : 0.09,
    });
    const mid = origin.clone().add(target).multiplyScalar(0.5);
    cone.position.copy(mid);
    const dir = origin.clone().sub(target).normalize();
    cone.quaternion.setFromUnitVectors(up, dir);
    cones.add(cone);
  }
  return cones;
}
