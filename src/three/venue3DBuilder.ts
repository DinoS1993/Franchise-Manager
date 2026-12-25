import * as THREE from 'three';
import type { ClubIdentity, SportId } from '../types/game';
import { BAKED_SET_PATHS, loadCachedGLB } from './playerAssetManager';

export interface Full3DVenueHandle {
  root: THREE.Group;
  update: (sec: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Generates crisp 1024x1024 procedural playing-surface CanvasTextures for every sport so
 * the 3D ground under Trophy Lift and Signing Act 3 blends seamlessly into the surrounding 3D stands.
 */
export function createSportSurfaceTexture(
  sportId: SportId | 'pvp',
  club: ClubIdentity
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  if (sportId === 'football' || sportId === 'womens_football') {
    // Alternating stadium-mowed grass bands + fine organic turf grain + center circle & halfway line
    const stripes = 14;
    const sw = canvas.width / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#166534' : '#15803D';
      ctx.fillRect(i * sw, 0, sw + 1, canvas.height);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = 0; i < 1800; i++) {
      ctx.fillRect((i * 197) % 1024, (i * 353) % 1024, 3, 2);
    }
    ctx.strokeStyle = 'rgba(248,250,252,0.86)';
    ctx.lineWidth = 7;
    ctx.strokeRect(42, 42, 940, 940);
    ctx.beginPath();
    ctx.moveTo(512, 42);
    ctx.lineTo(512, 982);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(512, 512, 138, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(248,250,252,0.92)';
    ctx.beginPath();
    ctx.arc(512, 512, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (sportId === 'basketball') {
    // Varnished maple hardwood planks + center club emblem + paint & 3-point lines
    const plankH = 22;
    for (let y = 0; y < 1024; y += plankH) {
      const shade = 152 + ((y * 17) % 28);
      ctx.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.64)}, ${Math.round(shade * 0.30)})`;
      ctx.fillRect(0, y, 1024, plankH);
      ctx.fillStyle = 'rgba(72,34,10,0.22)';
      ctx.fillRect(0, y + plankH - 1, 1024, 1);
    }
    ctx.fillStyle = `${club.primaryColor}CC`;
    ctx.fillRect(42, 310, 210, 404);
    ctx.fillRect(772, 310, 210, 404);
    ctx.beginPath();
    ctx.arc(512, 512, 118, 0, Math.PI * 2);
    ctx.fillStyle = `${club.primaryColor}DD`;
    ctx.fill();
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 8;
    ctx.strokeRect(42, 42, 940, 940);
    ctx.beginPath();
    ctx.moveTo(512, 42);
    ctx.lineTo(512, 982);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(512, 512, 118, 0, Math.PI * 2);
    ctx.stroke();
  } else if (sportId === 'ice_hockey') {
    // Scuffed glossy ice surface + red center line + blue zone lines + faceoff circles
    const grad = ctx.createRadialGradient(512, 512, 60, 512, 512, 680);
    grad.addColorStop(0, '#F1F5F9');
    grad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = 'rgba(148,163,184,0.25)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 420; i++) {
      const x = (i * 173) % 1024;
      const y = (i * 269) % 1024;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 28, y + ((i % 7) - 3) * 4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(220,38,38,0.82)';
    ctx.fillRect(504, 30, 16, 964);
    ctx.fillStyle = 'rgba(37,99,235,0.82)';
    ctx.fillRect(320, 30, 16, 964);
    ctx.fillRect(688, 30, 16, 964);
    ctx.strokeStyle = 'rgba(37,99,235,0.85)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(512, 512, 115, 0, Math.PI * 2);
    ctx.stroke();
  } else if (sportId === 'water_polo') {
    // Olympic turquoise water caustics + swimming lane lines + dark tile floor grid underneath
    const grad = ctx.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, '#0284C7');
    grad.addColorStop(0.5, '#0EA5E9');
    grad.addColorStop(1, '#0369A1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = 'rgba(186,230,253,0.16)';
    ctx.lineWidth = 2;
    for (let g = 0; g <= 1024; g += 48) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(1024, g);
      ctx.stroke();
    }
    // Floating lane lines + 2m/5m water polo markers
    for (let ly = 128; ly < 1024; ly += 128) {
      ctx.strokeStyle = ly === 512 ? '#F8FAFC' : '#38BDF8';
      ctx.lineWidth = 6;
      ctx.setLineDash([18, 10]);
      ctx.beginPath();
      ctx.moveTo(24, ly);
      ctx.lineTo(1000, ly);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(239,68,68,0.75)';
    ctx.fillRect(140, 20, 8, 984);
    ctx.fillRect(876, 20, 8, 984);
    ctx.fillStyle = 'rgba(250,204,21,0.75)';
    ctx.fillRect(245, 20, 8, 984);
    ctx.fillRect(771, 20, 8, 984);
  } else if (sportId === 'tennis') {
    // Grand Slam night blue hardcourt surrounded by deep emerald out-of-bounds apron
    ctx.fillStyle = '#0F4C5C';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(140, 210, 744, 604);
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 8;
    ctx.strokeRect(140, 210, 744, 604);
    ctx.strokeRect(140, 286, 744, 452);
    ctx.beginPath();
    ctx.moveTo(512, 210);
    ctx.lineTo(512, 814);
    ctx.moveTo(316, 286);
    ctx.lineTo(316, 738);
    ctx.moveTo(708, 286);
    ctx.lineTo(708, 738);
    ctx.moveTo(316, 512);
    ctx.lineTo(708, 512);
    ctx.stroke();
  } else if (sportId === 'handball' || sportId === 'volleyball') {
    // Modern European blue/teal Taraflex championship indoor court
    ctx.fillStyle = '#0E7490';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(92, 140, 840, 744);
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 8;
    ctx.strokeRect(92, 140, 840, 744);
    ctx.beginPath();
    ctx.moveTo(512, 140);
    ctx.lineTo(512, 884);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(92, 512, 185, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(932, 512, 185, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.stroke();
  } else {
    // Legends PvP obsidian marble floor with golden radial rings
    const grad = ctx.createRadialGradient(512, 512, 40, 512, 512, 620);
    grad.addColorStop(0, '#1E293B');
    grad.addColorStop(1, '#050914');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.strokeStyle = 'rgba(251,191,36,0.42)';
    ctx.lineWidth = 5;
    for (const r of [180, 320, 450]) {
      ctx.beginPath();
      ctx.arc(512, 512, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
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

/**
 * Builds a complete, unified Full-3D Sport Venue (textured playing surface + Cycles-baked
 * Blender stadium/arena/natatorium shell OR detailed multi-tier 3D fallback architecture +
 * glowing club LED perimeter boards + live animated 3D stadium crowd).
 * Zero 2D photo stickers, zero flat floor seams!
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

  // Slightly tighter ceremony scale pulls the 3D stands & crowd dramatically closer behind the podium/player
  const scaleFactor = compactForCeremony ? (isPool || isIndoor ? 0.88 : 0.72) : 1.0;
  const halfL = (isPool ? 15 : isIndoor ? 17 : 28) * scaleFactor;
  const halfW = (isPool ? 10 : isIndoor ? 10 : 18) * scaleFactor;

  const disposables: (THREE.Texture | THREE.Material | THREE.BufferGeometry)[] = [];

  // 1. High-resolution Sport Playing Surface Plane
  const surfaceTex = createSportSurfaceTexture(sportId, club);
  disposables.push(surfaceTex);
  const surfaceRoughness =
    sportId === 'ice_hockey'
      ? 0.14
      : sportId === 'basketball' || sportId === 'water_polo'
        ? 0.24
        : sportId === 'football' || sportId === 'womens_football'
          ? 0.82
          : 0.48;
  const surfaceGeo = new THREE.PlaneGeometry(halfL * 2 + 2.4, halfW * 2 + 2.4);
  const surfaceMat = new THREE.MeshStandardMaterial({
    map: surfaceTex,
    roughness: surfaceRoughness,
    metalness: sportId === 'ice_hockey' || sportId === 'water_polo' ? 0.22 : 0.08,
  });
  disposables.push(surfaceGeo, surfaceMat);
  const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
  surfaceMesh.rotation.x = -Math.PI / 2;
  surfaceMesh.position.y = isPool ? -0.14 : 0;
  root.add(surfaceMesh);

  // Outer stadium apron surround so there is never an empty void beyond the pitch
  const apronGeo = new THREE.PlaneGeometry(140, 140);
  const apronMat = new THREE.MeshStandardMaterial({
    color: isPool ? '#94A3B8' : isIndoor ? '#0B1222' : '#0B1D13',
    roughness: isPool ? 0.26 : 0.78,
    metalness: isPool ? 0.1 : 0.06,
  });
  disposables.push(apronGeo, apronMat);
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = isPool ? -0.18 : -0.025;
  root.add(apron);

  // 2. Dynamic Club LED Perimeter Boards Texture
  const ledTex = createPerimeterLedTexture(club, headline);
  disposables.push(ledTex);
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTex,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveMap: ledTex,
    emissiveIntensity: 1.05,
    roughness: 0.22,
  });
  disposables.push(ledMat);

  // 3. Detailed Full-3D Procedural Venue Shell (automatically swapped when Cycles-baked GLB is present!)
  const fallbackShell = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.82, metalness: 0.12 });
  const seatTierMat = new THREE.MeshStandardMaterial({ color: '#0F1B33', roughness: 0.72, metalness: 0.1 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.35, metalness: 0.72 });
  const suiteGlassMat = new THREE.MeshStandardMaterial({
    color: '#FDE68A',
    emissive: new THREE.Color('#F59E0B'),
    emissiveIntensity: 0.85,
    roughness: 0.18,
    metalness: 0.4,
  });
  const floodMat = new THREE.MeshStandardMaterial({
    color: '#FFFBEB',
    emissive: new THREE.Color('#FEF3C7'),
    emissiveIntensity: 3.2,
    roughness: 0.15,
  });
  disposables.push(concreteMat, seatTierMat, roofMat, suiteGlassMat, floodMat);

  // Perimeter glowing LED boards on Far (-Z) + Left (-X) + Right (+X)
  const farLed = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 2, 0.92, 0.18), ledMat);
  farLed.position.set(0, 0.46, -(halfW + 1.4));
  fallbackShell.add(farLed);
  for (const side of [-1, 1]) {
    const sideLed = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, halfW * 2 + 2), ledMat);
    sideLed.position.set(side * (halfL + 1.4), 0.46, 0);
    fallbackShell.add(sideLed);
  }

  // Lower Bowl (5 stepped 3D tiers) + VIP Executive Suite Glass Concourse + Upper Bowl (3 tiers)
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

  // Glowing VIP executive suite fascia ring
  const vipFar = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 14, 1.35, 0.9), suiteGlassMat);
  vipFar.position.set(0, 6.65, -(halfW + 9.8));
  fallbackShell.add(vipFar);
  for (const side of [-1, 1]) {
    const vipS = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.35, halfW * 2 + 12), suiteGlassMat);
    vipS.position.set(side * (halfL + 9.8), 6.65, -1.5);
    fallbackShell.add(vipS);
  }

  // Upper Bowl (3 steep tiers) + Dark Back Enclosure Wall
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

  // Roof Canopy + Linear Stadium Floodlight Banks
  const farRoof = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 22, 0.55, 12.5), roofMat);
  farRoof.position.set(0, 14.2, -(halfW + 9.8));
  farRoof.rotation.x = 0.12;
  fallbackShell.add(farRoof);

  const roofLightStrip = new THREE.Mesh(new THREE.BoxGeometry(halfL * 2 + 12, 0.35, 0.45), floodMat);
  roofLightStrip.position.set(0, 13.3, -(halfW + 4.4));
  fallbackShell.add(roofLightStrip);

  if (isIndoor) {
    // Center-hung 3D Jumbotron + ceiling steel beams
    const jumbo = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.2, 3.2), roofMat);
    jumbo.position.set(0, 10.8, 0);
    fallbackShell.add(jumbo);
    const jumboScreen = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.6), ledMat);
    jumboScreen.position.set(0, 10.8, 1.62);
    fallbackShell.add(jumboScreen);
  } else if (isPool) {
    // Pool wet deck coping & 6 starting blocks along far poolside
    const deckMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.25, metalness: 0.08 });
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
    // 4 Corner Stadium Floodlight Towers with glowing LED arrays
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

  // 4. Auto-load Cycles-Baked Blender 3D Venue GLB if present in `public/models/baked/`!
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
      if (m.name.toLowerCase().includes('arenaribbon')) {
        m.material = ledMat;
      }
    });
    fallbackShell.visible = false;
    root.add(shell);
    onBakedLoaded?.();
  });

  // 5. Live Animated 3D Stadium Crowd (Single-Draw-Call InstancedMesh seated in the 3D tiers!)
  const crowdGeo = new THREE.CapsuleGeometry(0.18, 0.34, 4, 8);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.06 });
  disposables.push(crowdGeo, crowdMat);

  const spots: { x: number; y: number; z: number; phase: number; colorIdx: number }[] = [];
  for (let tier = 0; tier < 5; tier++) {
    const y = 1.48 + tier * 1.15;
    const zFar = -(halfW + 2.5 + tier * 1.45);
    const stepX = 0.85;
    for (let x = -halfL - 2; x <= halfL + 2; x += stepX) {
      spots.push({
        x: x + ((spots.length % 5) - 2) * 0.06,
        y,
        z: zFar,
        phase: spots.length * 0.43,
        colorIdx: spots.length % 6,
      });
    }
  }
  for (let tier = 0; tier < 3; tier++) {
    const y = 9.05 + tier * 1.35;
    const zFar = -(halfW + 10.6 + tier * 1.45);
    for (let x = -halfL - 4; x <= halfL + 4; x += 1.05) {
      spots.push({
        x,
        y,
        z: zFar,
        phase: spots.length * 0.51,
        colorIdx: spots.length % 6,
      });
    }
  }

  const crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, Math.max(1, spots.length));
  const crowdPalette = [
    new THREE.Color(club.primaryColor),
    new THREE.Color('#1E293B'),
    new THREE.Color(club.secondaryColor),
    new THREE.Color('#334155'),
    new THREE.Color(club.primaryColor).lerp(new THREE.Color('#FFFFFF'), 0.25),
    new THREE.Color('#475569'),
  ];
  const dummy = new THREE.Object3D();
  spots.forEach((sp, i) => {
    crowdMesh.setColorAt(i, crowdPalette[sp.colorIdx]);
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);
  });
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  root.add(crowdMesh);

  return {
    root,
    update: (sec: number, dt: number) => {
      // Smooth scrolling LED perimeter ribbons
      ledTex.offset.x = (ledTex.offset.x + dt * 0.16) % 1;
      // Subtle celebratory stadium crowd bounce wave
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        const hop = Math.max(0, Math.sin(sec * 5.2 + sp.phase)) * 0.14;
        dummy.position.set(sp.x, sp.y + hop, sp.z);
        dummy.updateMatrix();
        crowdMesh.setMatrixAt(i, dummy.matrix);
      }
      crowdMesh.instanceMatrix.needsUpdate = true;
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
    color: '#111827',
    roughness: 0.28,
    metalness: 0.78,
  });
  const slateTop = new THREE.MeshStandardMaterial({
    color: '#0B1324',
    roughness: 0.34,
    metalness: 0.36,
  });
  const chrome = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    roughness: 0.2,
    metalness: 0.9,
  });
  const housing = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.35,
    metalness: 0.78,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: '#FFFBEB',
    emissive: new THREE.Color('#FDE68A'),
    emissiveIntensity: 3.2,
  });

  // Lower architectural stage deck + 16 radial brushed-chrome fins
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

  // Flanking 2-step side entrance staircases
  for (const side of [-1, 1]) {
    for (let s = 0; s < 2; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 1.35), darkMetal);
      step.position.set(side * (4.12 + s * 0.36), 0.075 + (1 - s) * 0.075, -0.15);
      group.add(step);
    }
  }

  // Glowing club rim ring
  const ringClub = new THREE.Mesh(
    new THREE.TorusGeometry(3.96, 0.038, 14, 72),
    new THREE.MeshStandardMaterial({
      color: club.primaryColor,
      emissive: new THREE.Color(club.primaryColor),
      emissiveIntensity: 1.85,
      roughness: 0.2,
    })
  );
  ringClub.name = 'RingClub';
  ringClub.rotation.x = Math.PI / 2;
  ringClub.position.y = 0.22;
  group.add(ringClub);

  // Upper winner's stage deck + golden trim torus
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.86, 0.18, 64), slateTop);
  upper.position.y = 0.31;
  group.add(upper);

  const ringGoldUpper = new THREE.Mesh(
    new THREE.TorusGeometry(2.76, 0.03, 12, 72),
    new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      emissive: new THREE.Color('#F59E0B'),
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.86,
    })
  );
  ringGoldUpper.name = 'RingGoldUpper';
  ringGoldUpper.rotation.x = Math.PI / 2;
  ringGoldUpper.position.y = 0.4;
  group.add(ringGoldUpper);

  // Front illuminated club LED fascia (`StageLED`)
  const stageLed = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.2),
    new THREE.MeshStandardMaterial({
      map: stageLedTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap: stageLedTex,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    })
  );
  stageLed.name = 'StageLED';
  stageLed.position.set(0, 0.12, 4.02);
  group.add(stageLed);

  // Sculpted Fluted Championship Trophy Plinth (top at y = 1.02m)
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
      emissiveIntensity: 1.8,
      roughness: 0.18,
      metalness: 0.9,
    })
  );
  ringGoldPedestal.name = 'RingGoldPedestal';
  ringGoldPedestal.rotation.x = Math.PI / 2;
  ringGoldPedestal.position.y = 1.02;
  group.add(ringGoldPedestal);

  // Soaring Curved Overhead Championship Truss Arch behind the squad (z = -2.45m)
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

  // 7 Stage Spotlight Cans mounted along the overhead truss arch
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
