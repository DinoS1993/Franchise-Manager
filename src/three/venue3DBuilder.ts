import * as THREE from 'three';
import type { ClubIdentity, SportId } from '../types/game';
import { BAKED_SET_PATHS, loadCachedGLB } from './playerAssetManager';

export interface Full3DVenueHandle {
  root: THREE.Group;
  update: (sec: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Deterministic PRNG for consistent procedural grass blades, hardwood grain, and crowd silhouettes.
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
 */
function createTiledSurfaceMaps(sportId: SportId | 'pvp'): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  repeatX: number;
  repeatY: number;
  roughness: number;
  metalness: number;
  bumpScale: number;
  animateDrift?: boolean;
} {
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
    // Rich stadium turf with fine multi-tone grass blades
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
    // Varnished maple hardwood planks with staggered joints and wood-grain fibers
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

        // Subtle fine wood grain lines
        ctx.strokeStyle = 'rgba(72, 34, 8, 0.14)';
        ctx.lineWidth = 1;
        for (let g = 0; g < 6; g++) {
          const gy = y + 4 + (g / 6) * (rowH - 8);
          ctx.beginPath();
          ctx.moveTo(px, gy);
          ctx.lineTo(px + pw, gy + (rand() - 0.5) * 2.5);
          ctx.stroke();
        }

        // Plank seams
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
    // Cool scuffed rink ice with skate blade marks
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
    // Shimmering Olympic turquoise pool water with caustic light rings
    ctx.fillStyle = '#0369A1';
    ctx.fillRect(0, 0, size, size);
    // Subtle underwater ceramic pool tile grid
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
    // Bright caustic ripples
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
      bctx.ellipse(x, y, r, r * 0.55, rand() * Math.PI, 0, Math.PI * 2);
      bctx.stroke();
    }
    repeatX = 8;
    repeatY = 6;
    roughness = 0.14;
    metalness = 0.28;
    bumpScale = 0.05;
    animateDrift = true;
  } else if (sportId === 'tennis') {
    // Grand Slam textured midnight-blue acrylic hardcourt micro-grit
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
    // European championship Taraflex synthetic blue court with fine matte grain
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
    // Legends PvP veined dark obsidian marble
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

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.anisotropy = 4;

  return { map, bumpMap, repeatX, repeatY, roughness, metalness, bumpScale, animateDrift };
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

  const addRing = (rIn: number, rOut: number, x: number, z: number, mat: THREE.Material, thetaStart = 0, thetaLen = Math.PI * 2) => {
    const geo = new THREE.RingGeometry(rIn, rOut, 64, 1, thetaStart, thetaLen);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    g.add(mesh);
  };

  const white = makeLineMat('#F8FAFC', 0.92);

  if (sportId === 'football' || sportId === 'womens_football') {
    // Crisp mowed grass contrast stripes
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

    // 3D Ice Hockey Dasher Boards + Red Top Rail + Translucent Plexiglass Shield along far & side walls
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
    // 3D Floating Olympic Lane Lines across the shimmering pool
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
    // Contrasting teal outer surround strips around the blue court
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
 * Generates an alpha-cutout painted crowd-row strip texture depicting 44 dense overlapping
 * night-lit stadium spectators (varied heights, heads, shoulders, cheering raised arms,
 * darkened club jerseys/scarves, and cool stadium floodlight rim highlights — ZERO pill capsules!).
 */
function createCrowdStripTexture(club: ClubIdentity): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const rand = seededRand(8821);
  const clubColor = new THREE.Color(club.primaryColor);
  const secColor = new THREE.Color(club.secondaryColor);

  const darkHex = (c: THREE.Color, mult: number) => {
    const r = Math.round(Math.min(255, c.r * 255 * mult));
    const g = Math.round(Math.min(255, c.g * 255 * mult));
    const b = Math.round(Math.min(255, c.b * 255 * mult));
    return `rgb(${r},${g},${b})`;
  };

  const jerseyPalette = [
    darkHex(clubColor, 0.48),
    darkHex(clubColor, 0.34),
    darkHex(secColor, 0.4),
    '#141C2B',
    '#1E293B',
    '#111827',
    '#283548',
    '#0F172A',
  ];

  // Draw two slightly staggered dense sub-rows for natural stadium crowd depth
  for (let pass = 0; pass < 2; pass++) {
    const count = 42;
    const yBase = pass === 0 ? 228 : 254;
    const scaleMult = pass === 0 ? 0.88 : 1.0;

    for (let i = 0; i < count; i++) {
      const cx = (i / count) * w + (pass === 1 ? 11 : 0) + (rand() - 0.5) * 9;
      const heightVar = (0.86 + rand() * 0.28) * scaleMult;
      const shoulderW = (17 + rand() * 5) * scaleMult;
      const torsoH = 96 * heightVar;
      const headR = (10.5 + rand() * 2.2) * scaleMult;
      const headY = yBase - torsoH - headR * 0.9;
      const outfit = jerseyPalette[Math.floor(rand() * jerseyPalette.length)];
      const cheering = rand() < 0.34;

      // Cheering raised arms behind head
      if (cheering) {
        ctx.strokeStyle = outfit;
        ctx.lineWidth = 6.5 * scaleMult;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - shoulderW * 0.7, yBase - torsoH * 0.72);
        ctx.lineTo(cx - shoulderW * (0.95 + rand() * 0.35), headY - (18 + rand() * 20));
        ctx.moveTo(cx + shoulderW * 0.7, yBase - torsoH * 0.72);
        ctx.lineTo(cx + shoulderW * (0.95 + rand() * 0.35), headY - (18 + rand() * 20));
        ctx.stroke();

        // Occasional scarf held overhead in darkened club accent
        if (rand() < 0.28) {
          ctx.strokeStyle = darkHex(clubColor, 0.65);
          ctx.lineWidth = 5 * scaleMult;
          ctx.beginPath();
          ctx.moveTo(cx - shoulderW * 1.05, headY - 24);
          ctx.quadraticCurveTo(cx, headY - 14, cx + shoulderW * 1.05, headY - 24);
          ctx.stroke();
        }
      }

      // Rounded human torso + shoulders
      ctx.fillStyle = outfit;
      ctx.beginPath();
      ctx.moveTo(cx - shoulderW * 1.05, yBase);
      ctx.lineTo(cx - shoulderW, yBase - torsoH * 0.78);
      ctx.quadraticCurveTo(cx - shoulderW, yBase - torsoH, cx, yBase - torsoH);
      ctx.quadraticCurveTo(cx + shoulderW, yBase - torsoH, cx + shoulderW, yBase - torsoH * 0.78);
      ctx.lineTo(cx + shoulderW * 1.05, yBase);
      ctx.closePath();
      ctx.fill();

      // Subtle stadium floodlight rim along shoulder top
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, yBase - torsoH + shoulderW * 0.4, shoulderW * 0.9, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Head silhouette with subtle top rim highlight
      const skinDark = rand() > 0.5 ? '#3E2F28' : '#584439';
      ctx.fillStyle = skinDark;
      ctx.beginPath();
      ctx.ellipse(cx, headY, headR * 0.88, headR * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hair crown + soft floodlight backlight halo
      ctx.fillStyle = '#0F1522';
      ctx.beginPath();
      ctx.arc(cx, headY - headR * 0.22, headR * 0.9, Math.PI, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, headY - headR * 0.15, headR * 0.92, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  }

  // Darken bottom 20% softly so crowd rows seat naturally into the dark concrete risers
  const fade = ctx.createLinearGradient(0, h * 0.65, 0, h);
  fade.addColorStop(0, 'rgba(6, 10, 20, 0)');
  fade.addColorStop(1, 'rgba(6, 10, 20, 0.78)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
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
  return tex;
}

/**
 * Builds a complete, moody Champions League / NBA Finals Night Full-3D Sport Venue:
 *  - High-frequency tiled PBR surface (grass blades, hardwood planks, ice, shimmering pool)
 *  - Mathematically razor-sharp 3D vector pitch/court markings (+ Hockey plexiglass / Pool lane ropes)
 *  - Cycles-baked Blender venue shell (with auto-dimming guard for legacy bright bakes!) OR dark 3D fallback
 *  - Dense alpha-cutout multi-row silhouetted stadium crowd strips + sparkling camera-flash bokeh
 */
export function createFull3DVenueEnvironment(params: {
  sportId: SportId | 'pvp';
  club: ClubIdentity;
  headline: string;
  compactForCeremony?: boolean;
  onBakedLoaded?: () => void;
}): Full3DVenueHandle {
  const { sportId, club, headline, compactForCeremony = true, onBakedLoaded } = params;
  const root = new THREE.Group();
  const isPool = sportId === 'water_polo';
  const isIndoor =
    sportId === 'basketball' ||
    sportId === 'handball' ||
    sportId === 'volleyball' ||
    sportId === 'ice_hockey';

  const scaleFactor = compactForCeremony ? (isPool || isIndoor ? 0.88 : 0.72) : 1.0;
  const halfL = (isPool ? 15 : isIndoor ? 17 : 28) * scaleFactor;
  const halfW = (isPool ? 10 : isIndoor ? 10 : 18) * scaleFactor;

  const disposables: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[] = [];

  // 1. High-Frequency Tiled PBR Playing Surface + Razor-Sharp 3D Vector Markings
  const surf = createTiledSurfaceMaps(sportId);
  disposables.push(surf.map, surf.bumpMap);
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
  surfaceMesh.position.y = isPool ? -0.14 : 0;
  root.add(surfaceMesh);

  const markingsGroup = buildCrispSportMarkings(sportId, halfL, halfW, club, disposables);
  root.add(markingsGroup);

  // Dark stadium apron surround so there is never an empty void beyond the court/pitch
  const apronGeo = new THREE.PlaneGeometry(140, 140);
  const apronMat = new THREE.MeshStandardMaterial({
    color: isPool ? '#334155' : isIndoor ? '#070C17' : '#08180E',
    roughness: isPool ? 0.28 : 0.84,
    metalness: isPool ? 0.12 : 0.05,
  });
  disposables.push(apronGeo, apronMat);
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = isPool ? -0.18 : -0.025;
  root.add(apron);

  // 2. Dynamic Club LED Perimeter Boards Texture (calibrated emissive so Bloom never blows out)
  const ledTex = createPerimeterLedTexture(club, headline);
  disposables.push(ledTex);
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveMap: ledTex,
    emissiveIntensity: 0.78,
    roughness: 0.28,
  });
  disposables.push(ledMat);

  // 3. Dark Night-Lit Multi-Tier 3D Venue Shell Fallback
  const fallbackShell = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.88, metalness: 0.08 });
  const seatTierMat = new THREE.MeshStandardMaterial({ color: '#091122', roughness: 0.82, metalness: 0.06 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.42, metalness: 0.68 });
  const suiteGlassMat = new THREE.MeshStandardMaterial({
    color: '#FDE68A',
    emissive: new THREE.Color('#D97706'),
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.35,
  });
  const floodMat = new THREE.MeshStandardMaterial({
    color: '#FFFBEB',
    emissive: new THREE.Color('#FEF3C7'),
    emissiveIntensity: 2.2,
    roughness: 0.18,
  });
  disposables.push(concreteMat, seatTierMat, roofMat, suiteGlassMat, floodMat);

  const farLed = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 2, 0.92, 0.18), ledMat);
  farLed.position.set(0, 0.46, -(halfW + 1.4));
  fallbackShell.add(farLed);
  for (const side of [-1, 1]) {
    const sideLed = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, halfW * 2 + 2), ledMat);
    sideLed.position.set(side * (halfL + 1.4), 0.46, 0);
    fallbackShell.add(sideLed);
  }

  for (let tier = 0; tier < 5; tier++) {
    const y = 0.65 + tier * 1.15;
    const zFar = -(halfW + 2.5 + tier * 1.45);
    const mat = tier % 2 === 0 ? concreteMat : seatTierMat;
    const farStep = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 12, 1.12, 1.5), mat);
    farStep.position.set(0, y, zFar);
    fallbackShell.add(farStep);

    const xSide = halfL + 2.5 + tier * 1.45;
    for (const side of [-1, 1]) {
      const sideStep = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.12, halfW * 2 + 10), mat);
      sideStep.position.set(side * xSide, y, -1.5);
      fallbackShell.add(sideStep);
    }
  }

  const vipFar = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 14, 1.35, 0.9), suiteGlassMat);
  vipFar.position.set(0, 6.65, -(halfW + 9.8));
  fallbackShell.add(vipFar);
  for (const side of [-1, 1]) {
    const vipS = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.35, halfW * 2 + 12), suiteGlassMat);
    vipS.position.set(side * (halfL + 9.8), 6.65, -1.5);
    fallbackShell.add(vipS);
  }

  for (let tier = 0; tier < 3; tier++) {
    const y = 8.15 + tier * 1.35;
    const zFar = -(halfW + 10.6 + tier * 1.45);
    const farUpper = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 18, 1.3, 1.5), seatTierMat);
    farUpper.position.set(0, y, zFar);
    fallbackShell.add(farUpper);

    const xSide = halfL + 10.6 + tier * 1.45;
    for (const side of [-1, 1]) {
      const sideUpper = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, halfW * 2 + 14), seatTierMat);
      sideUpper.position.set(side * xSide, y, -1.5);
      fallbackShell.add(sideUpper);
    }
  }

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 30, 14.5, 0.8), seatTierMat);
  backWall.position.set(0, 7.2, -(halfW + 15.2));
  fallbackShell.add(backWall);

  const farRoof = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 22, 0.55, 12.5), roofMat);
  farRoof.position.set(0, 14.2, -(halfW + 9.8));
  farRoof.rotation.x = 0.12;
  fallbackShell.add(farRoof);

  const roofLightStrip = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 12, 0.32, 0.42), floodMat);
  roofLightStrip.position.set(0, 13.3, -(halfW + 4.4));
  fallbackShell.add(roofLightStrip);

  if (isIndoor) {
    const jumbo = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.2, 3.2), roofMat);
    jumbo.position.set(0, 10.8, 0);
    fallbackShell.add(jumbo);
    const jumboScreen = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.6), ledMat);
    jumboScreen.position.set(0, 10.8, 1.62);
    fallbackShell.add(jumboScreen);
  } else if (isPool) {
    const deckMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.28, metalness: 0.1 });
    disposables.push(deckMat);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 3, 0.22, 2.6), deckMat);
    coping.position.set(0, -0.02, -(halfW + 1.2));
    fallbackShell.add(coping);
    for (let i = 0; i < 6; i++) {
      const bx = -halfL * 0.72 + (i / 5) * halfL * 1.44;
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.65), roofMat);
      blk.position.set(bx, 0.32, -(halfW + 0.65));
      fallbackShell.add(blk);
    }
  } else {
    for (const sx of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 22, 12), roofMat);
      pylon.position.set(sx * (halfL + 11.5), 11, -(halfW + 10.5));
      fallbackShell.add(pylon);
      const lightBank = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.0, 0.8), floodMat);
      lightBank.position.set(sx * (halfL + 10.6), 21.2, -(halfW + 9.6));
      lightBank.rotation.y = -sx * 0.55;
      lightBank.rotation.x = 0.35;
      fallbackShell.add(lightBank);
    }
  }

  root.add(fallbackShell);

  // 4. Auto-load Cycles-Baked Blender 3D Venue GLB (with auto night-grade guard for pre-fix overexposed bakes!)
  let cancelled = false;
  const bakedPath = isPool
    ? BAKED_SET_PATHS.matchAquatic
    : isIndoor
      ? BAKED_SET_PATHS.matchIndoor
      : BAKED_SET_PATHS.matchOutdoor;

  void loadCachedGLB(bakedPath).then((bakedVenue) => {
    if (cancelled || !bakedVenue) return;
    const shell = bakedVenue.scene.clone(true);
    shell.scale.setScalar(scaleFactor);
    shell.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const nameLower = m.name.toLowerCase();
      if (nameLower.includes('arenaribbon')) {
        m.material = ledMat;
      } else if (!nameLower.includes('_night')) {
        // Legacy bright-baked GLB guard: dim overexposed white walls immediately into rich night-bowl lighting
        const srcMat = Array.isArray(m.material) ? m.material[0] : m.material;
        if (srcMat instanceof THREE.MeshStandardMaterial) {
          const dimmed = srcMat.clone();
          dimmed.color.set('#2A364B');
          dimmed.roughness = 0.88;
          dimmed.metalness = 0.08;
          m.material = dimmed;
          disposables.push(dimmed);
        }
      }
    });
    fallbackShell.visible = false;
    root.add(shell);
    onBakedLoaded?.();
  });

  // 5. Dense Alpha-Cutout Night-Lit Multi-Row Stadium Crowd Strips (replaces capsule pills!)
  const crowdTex = createCrowdStripTexture(club);
  disposables.push(crowdTex);

  const crowdStrips: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  const addCrowdStrip = (
    width: number,
    height: number,
    x: number,
    y: number,
    z: number,
    rotY: number,
    rowIdx: number
  ) => {
    const rowTex = crowdTex.clone();
    rowTex.needsUpdate = true;
    rowTex.repeat.set(Math.max(2, Math.round(width / 11)), 1);
    rowTex.offset.x = (rowIdx * 0.37) % 1;
    const mat = new THREE.MeshStandardMaterial({
      map: rowTex,
      transparent: true,
      alphaTest: 0.32,
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const geo = new THREE.PlaneGeometry(width, height);
    disposables.push(rowTex, mat, geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    root.add(mesh);
    crowdStrips.push({ mesh, baseY: y, phase: rowIdx * 1.15 });
  };

  // Lower Bowl dense crowd strips (5 staggered rows on Far + Left + Right)
  for (let tier = 0; tier < 5; tier++) {
    const y = 1.62 + tier * 1.15;
    const zFar = -(halfW + 2.05 + tier * 1.45);
    addCrowdStrip(halfL * 2 + 10, 1.38, 0, y, zFar, 0, tier);

    const xSide = halfL + 2.05 + tier * 1.45;
    addCrowdStrip(halfW * 2 + 8, 1.38, -xSide, y, -1.2, Math.PI / 2, tier + 5);
    addCrowdStrip(halfW * 2 + 8, 1.38, xSide, y, -1.2, -Math.PI / 2, tier + 10);
  }
  // Upper Bowl crowd strips (3 rows on Far stand)
  for (let tier = 0; tier < 3; tier++) {
    const y = 9.25 + tier * 1.35;
    const zFar = -(halfW + 10.1 + tier * 1.45);
    addCrowdStrip(halfL * 2 + 16, 1.55, 0, y, zFar, 0, tier + 15);
  }

  // 6. Sparkling Stadium Camera-Flash Bokeh Points scattered across the dark tiers
  const flashCount = 150;
  const flashPositions = new Float32Array(flashCount * 3);
  const flashMeta: { baseX: number; baseY: number; baseZ: number; freq: number; phase: number }[] = [];
  const fRand = seededRand(4099);
  for (let i = 0; i < flashCount; i++) {
    const upper = i > 105;
    const tier = upper ? Math.floor(fRand() * 3) : Math.floor(fRand() * 5);
    const fx = (fRand() - 0.5) * (halfL * 2 + 10);
    const fy = upper ? 8.9 + tier * 1.35 + fRand() * 0.9 : 1.4 + tier * 1.15 + fRand() * 0.8;
    const fz = upper
      ? -(halfW + 9.9 + tier * 1.45)
      : -(halfW + 1.85 + tier * 1.45);
    flashPositions[i * 3] = fx;
    flashPositions[i * 3 + 1] = fy;
    flashPositions[i * 3 + 2] = fz;
    flashMeta.push({
      baseX: fx,
      baseY: fy,
      baseZ: fz,
      freq: 2.2 + fRand() * 5.0,
      phase: fRand() * Math.PI * 2,
    });
  }
  const flashGeo = new THREE.BufferGeometry();
  flashGeo.setAttribute('position', new THREE.BufferAttribute(flashPositions, 3));
  const flashTex = createFlashBokehTexture();
  const flashMat = new THREE.PointsMaterial({
    map: flashTex,
    size: 0.72,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(flashGeo, flashTex, flashMat);
  const flashPoints = new THREE.Points(flashGeo, flashMat);
  root.add(flashPoints);

  return {
    root,
    update: (sec: number, dt: number) => {
      ledTex.offset.x = (ledTex.offset.x + dt * 0.14) % 1;
      if (surf.animateDrift) {
        surf.map.offset.x = (surf.map.offset.x + dt * 0.04) % 1;
        surf.map.offset.y = (surf.map.offset.y + dt * 0.025) % 1;
        surf.bumpMap.offset.copy(surf.map.offset);
      }
      // Subtle celebratory stadium crowd wave across rows
      for (let i = 0; i < crowdStrips.length; i++) {
        const cs = crowdStrips[i];
        cs.mesh.position.y = cs.baseY + Math.max(0, Math.sin(sec * 4.5 + cs.phase)) * 0.07;
      }
      // Twinkling stadium camera flashes (hide inactive points below floor cheaply)
      const posAttr = flashGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < flashCount; i++) {
        const fm = flashMeta[i];
        const pulse = Math.sin(sec * fm.freq + fm.phase) * Math.sin(sec * (fm.freq * 1.73) + fm.phase);
        posAttr.setY(i, pulse > 0.78 ? fm.baseY : -50);
      }
      posAttr.needsUpdate = true;
    },
    dispose: () => {
      cancelled = true;
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds the Sculpted Architectural Championship Stage fallback matching our upgraded
 * `trophy-podium-baked.glb` 1:1 (flanking staircases, radial brushed-chrome ribs,
 * fluted trophy plinth, glowing `StageLED` front banner, and soaring overhead curved
 * championship truss arch with 7 spotlight cans).
 */
export function buildArchitecturalTrophyStage(
  club: ClubIdentity,
  stageLedTex: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.34,
    metalness: 0.76,
  });
  const slateTop = new THREE.MeshStandardMaterial({
    color: '#0A101D',
    roughness: 0.42,
    metalness: 0.32,
  });
  const chrome = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    roughness: 0.22,
    metalness: 0.88,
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
