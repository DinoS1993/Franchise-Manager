import * as THREE from 'three';
import { markSharedAsset } from './renderCore';

export interface WaterRippleSource {
  x: number;
  z: number;
  /** 0..1+ splash/wake intensity (e.g. swimmer speed or ball impact) */
  intensity: number;
  /** Ripple footprint radius in meters (default ~1.35m for swimmers, ~0.85m for ball) */
  radius?: number;
}

export interface WaterPool3DHandle {
  group: THREE.Group;
  update: (timeSec: number, dt: number, ripples?: WaterRippleSource[]) => void;
  dispose: () => void;
}

const MAX_RIPPLES = 16;

let cachedPoolFloorTex: THREE.CanvasTexture | null = null;
const cachedPoolWallCanvas = new Map<boolean, HTMLCanvasElement>();
const cachedPoolWallTex = new Map<string, THREE.CanvasTexture>();

function getPoolTileCanvas(isWall: boolean): HTMLCanvasElement {
  const existing = cachedPoolWallCanvas.get(isWall);
  if (existing) return existing;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isWall ? '#0B5E86' : '#0E7CA8';
  ctx.fillRect(0, 0, size, size);

  const tiles = isWall ? 8 : 12;
  const step = size / tiles;
  for (let gx = 0; gx < tiles; gx++) {
    for (let gy = 0; gy < tiles; gy++) {
      const shade = ((gx * 17 + gy * 31) % 7) - 3;
      const r = Math.max(8, (isWall ? 12 : 16) + shade * 2);
      const g = Math.max(80, (isWall ? 105 : 138) + shade * 4);
      const b = Math.max(120, (isWall ? 148 : 184) + shade * 4);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(gx * step + 1.5, gy * step + 1.5, step - 3, step - 3);
    }
  }

  // Subtle tile grout lines
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= tiles; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  if (isWall) {
    // Classic Olympic ceramic waterline border band near top of wall
    ctx.fillStyle = '#073B5C';
    ctx.fillRect(0, 0, size, size * 0.16);
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(0, size * 0.16, size, 6);
  }

  cachedPoolWallCanvas.set(isWall, canvas);
  return canvas;
}

function createPoolTileTexture(isWall: boolean, repeatX = 1): THREE.CanvasTexture {
  const key = `${isWall ? 1 : 0}_${repeatX}`;
  const cached = cachedPoolWallTex.get(key);
  if (cached) return cached;

  const tex = new THREE.CanvasTexture(getPoolTileCanvas(isWall));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, 1);
  tex.anisotropy = 4;
  markSharedAsset(tex);
  cachedPoolWallTex.set(key, tex);
  return tex;
}

function createPoolBottomFloorTexture(): THREE.CanvasTexture {
  if (cachedPoolFloorTex) return cachedPoolFloorTex;
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.58);
  grad.addColorStop(0, '#0C87B8');
  grad.addColorStop(0.7, '#086C96');
  grad.addColorStop(1, '#064E72');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Crisp mosaic grid tiles
  const step = 32;
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Olympic dark-navy bottom swimming lane T-lines (visible cleanly through translucent water!)
  ctx.fillStyle = '#082F49';
  const laneCount = 5;
  for (let i = 1; i <= laneCount; i++) {
    const ly = (h / (laneCount + 1)) * i;
    ctx.fillRect(72, ly - 5, w - 144, 10);
    ctx.fillRect(66, ly - 24, 10, 48);
    ctx.fillRect(w - 76, ly - 24, 10, 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  markSharedAsset(tex);
  cachedPoolFloorTex = tex;
  return tex;
}

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uHalfSize;
  varying vec3 vWorldPos;
  varying vec2 vLocalXZ;
  varying vec2 vUv;
  varying float vWaveH;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vLocalXZ = pos.xz;
    vec4 wp = modelMatrix * vec4(pos, 1.0);

    // Multi-directional gentle Olympic pool surface undulations
    float w1 = sin(wp.x * 0.72 + uTime * 2.15) * cos(wp.z * 0.65 - uTime * 1.55);
    float w2 = sin((wp.x * 0.48 - wp.z * 0.88) * 1.15 - uTime * 2.65);
    float w3 = cos((wp.x * 1.25 + wp.z * 0.92) + uTime * 3.1);
    float waveH = (w1 * 0.022 + w2 * 0.015 + w3 * 0.009);

    // Dampen vertical displacement smoothly at the local pool wall edges
    float edgeX = smoothstep(0.0, 0.9, uHalfSize.x - abs(pos.x));
    float edgeZ = smoothstep(0.0, 0.9, uHalfSize.y - abs(pos.z));
    waveH *= edgeX * edgeZ;

    wp.y += waveH;
    vWorldPos = wp.xyz;
    vWaveH = waveH;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uHalfSize;
  uniform vec4 uRipples[${MAX_RIPPLES}];
  uniform int uRippleCount;

  varying vec3 vWorldPos;
  varying vec2 vLocalXZ;
  varying vec2 vUv;
  varying float vWaveH;

  // Fast 2D hash & smooth value noise for organic non-repeating water patterns
  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // Organic cellular Voronoi ridge caustics (zero repeating grid lines!)
  float voronoiRidge(vec2 p, float t) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float f1 = 8.0;
    float f2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = hash22(n + g);
        o = 0.5 + 0.42 * sin(t * 1.35 + 6.2831 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
    // Crisp bright cell-boundary ridge where refracted light converges
    float edge = sqrt(f2) - sqrt(f1);
    return 1.0 - smoothstep(0.0, 0.24, edge);
  }

  // Non-orthogonal multi-directional wave height for organic specular sparkle
  float waveField(vec2 p, float t) {
    float w = 0.0;
    w += sin(dot(p, vec2(0.92, 0.39)) * 1.45 + t * 1.85) * 0.28;
    w += sin(dot(p, vec2(-0.54, 0.84)) * 1.95 - t * 2.15) * 0.24;
    w += cos(dot(p, vec2(0.31, -0.95)) * 2.65 + t * 2.65) * 0.18;
    w += sin(dot(p, vec2(-0.88, -0.47)) * 3.45 - t * 3.10) * 0.12;
    w += (valueNoise(p * 1.35 + vec2(t * 0.42, -t * 0.31)) - 0.5) * 0.36;
    return w;
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float eps = 0.09;
    float h0 = waveField(p, uTime);
    float hx = waveField(p + vec2(eps, 0.0), uTime);
    float hz = waveField(p + vec2(0.0, eps), uTime);

    // Organic domain-warped dual-layer Voronoi caustics (rotated at irrational angles)
    vec2 warp = vec2(
      valueNoise(p * 0.36 + vec2(uTime * 0.22, -uTime * 0.16)),
      valueNoise(p * 0.36 + vec2(-uTime * 0.19, uTime * 0.25) + 17.3)
    ) * 0.85;
    mat2 rot1 = mat2(0.945, -0.326, 0.326, 0.945);
    mat2 rot2 = mat2(0.682, 0.731, -0.731, 0.682);
    float c1 = voronoiRidge(rot1 * (p * 0.40 + warp) + vec2(uTime * 0.15, uTime * 0.09), uTime);
    float c2 = voronoiRidge(rot2 * (p * 0.62 - warp * 0.65) + vec2(-uTime * 0.12, uTime * 0.17), uTime * 1.18 + 3.1);
    float caustic = clamp(c1 * 0.65 + c2 * 0.52, 0.0, 1.0);
    caustic = pow(caustic, 1.35) * 0.46;

    // Turbulent bubbly swimmer wakes & ball splash animation
    float foam = 0.0;
    vec2 splashNormalKick = vec2(0.0);
    float nFast = valueNoise(p * 3.6 + vec2(uTime * 1.6, -uTime * 1.3));
    float nMicro = valueNoise(p * 7.8 - vec2(uTime * 2.4, uTime * 1.9));
    float chopNoise = nFast * 0.62 + nMicro * 0.38;

    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      if (i >= uRippleCount) break;
      vec4 rp = uRipples[i];
      if (rp.z <= 0.01) continue;
      vec2 delta = p - rp.xy;
      float dist = length(delta);
      float rad = max(0.45, rp.w);
      if (dist < rad * 2.35) {
        float normD = dist / rad;
        float ang = atan(delta.y, delta.x);
        float angWarp = sin(ang * 5.0 + uTime * 4.2 + float(i) * 1.7) * 0.14
                      + cos(ang * 9.0 - uTime * 5.8 + float(i) * 2.3) * 0.08;
        float warpedD = max(0.0, normD + angWarp);

        // Animated outward-expanding broken splash ripples
        float wavePhase = warpedD * 11.5 - uTime * 8.4 + float(i) * 1.3;
        float ringCrest = smoothstep(0.32, 0.96, sin(wavePhase) * 0.5 + 0.5);
        float ringEnv = (1.0 - smoothstep(0.35, 2.25, warpedD)) * smoothstep(0.18, 0.58, warpedD);
        float brokenRings = ringCrest * ringEnv * smoothstep(0.24, 0.78, chopNoise);

        // Bubbly turbulent white froth core around swimmer strokes / ball impact
        float coreMask = 1.0 - smoothstep(0.12, 0.95, warpedD);
        float frothyCore = coreMask * smoothstep(0.22, 0.72, chopNoise + coreMask * 0.38);

        // Outer spray droplets breaking off the wake
        float spray = (1.0 - smoothstep(0.45, 1.45, warpedD)) * smoothstep(0.68, 0.88, nMicro) * 0.55;

        float localSplash = (brokenRings * 0.68 + frothyCore * 0.82 + spray) * rp.z;
        foam += localSplash;

        // Perturb surface normal along radial splash rings so floodlights sparkle on splashes
        vec2 dir2 = delta / max(0.001, dist);
        splashNormalKick += dir2 * cos(wavePhase) * ringEnv * rp.z * 0.42;
      }
    }

    vec3 N = normalize(vec3((h0 - hx) * 1.45 + splashNormalKick.x, 1.0, (h0 - hz) * 1.45 + splashNormalKick.y));
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Fresnel term: clearer turquoise looking down into basin, brighter reflection at grazing angles
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.5);

    // Crisp overhead arena floodlight specular sparkle
    vec3 L1 = normalize(vec3(0.38, 0.86, 0.34));
    vec3 L2 = normalize(vec3(-0.42, 0.82, -0.38));
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 84.0) * 1.3;
    float spec2 = pow(max(dot(N, H2), 0.0), 58.0) * 0.7;

    // Rich Olympic turquoise -> deep sapphire water palette
    vec3 deepAqua = vec3(0.02, 0.39, 0.63);
    vec3 brightCyan = vec3(0.07, 0.67, 0.86);
    vec3 skyReflect = vec3(0.76, 0.93, 1.0);
    vec3 waterCol = mix(deepAqua, brightCyan, clamp(0.42 + vWaveH * 6.5 + caustic * 0.55, 0.0, 1.0));
    waterCol += vec3(0.56, 0.93, 1.0) * caustic;
    waterCol = mix(waterCol, skyReflect, fresnel * 0.48);

    // Subtle organic meniscus foam along all 4 inner pool walls (local pool space!)
    float edgeDist = min(uHalfSize.x - abs(vLocalXZ.x), uHalfSize.y - abs(vLocalXZ.y));
    float wallFoam = (1.0 - smoothstep(0.0, 0.38, edgeDist)) * (0.22 + 0.24 * nFast);
    foam = clamp(foam + wallFoam, 0.0, 0.95);

    vec3 finalCol = mix(waterCol, vec3(0.94, 0.99, 1.0), foam * 0.86);
    finalCol += vec3(1.0, 0.99, 0.95) * (spec1 + spec2);

    // Semi-transparent center so submerged mosaic tiles & lower bodies tint underwater naturally!
    float alpha = clamp(0.48 + fresnel * 0.30 + foam * 0.40 + (spec1 + spec2) * 0.24, 0.46, 0.94);
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

/**
 * Builds a complete, mobile-friendly 3D Olympic Water Polo Pool:
 * - Recessed mosaic-tiled pool basin (`-depth` to `+0.26m`) with dark swimming lane lines
 * - 4 tiled inner walls + anti-slip poolside coping rim
 * - Physical floating FINA 2m (red), 5m (yellow), and half-pool (white) lane markers & ropes
 * - Animated custom GLSL translucent water plane at `y = 0` with Fresnel sheen, caustics,
 *   floodlight specular sparkles, and live swimmer/ball wake foam ripples!
 */
export function createWaterPoloPool3D(params: {
  length: number;
  width: number;
  depth?: number;
  deckBorder?: number;
  showZones?: boolean;
}): WaterPool3DHandle {
  const { length, width, depth = 1.65, deckBorder = 2.1, showZones = true } = params;
  const halfL = length * 0.5;
  const halfW = width * 0.5;
  const wallTopY = 0.26;
  const wallH = depth + wallTopY;

  const group = new THREE.Group();
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  // 1. Submerged Mosaic Pool Floor at `y = -depth`
  const floorTex = createPoolBottomFloorTexture();
  const floorGeo = new THREE.PlaneGeometry(length, width);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.42,
    metalness: 0.05,
  });
  disposables.push(floorGeo, floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -depth;
  group.add(floorMesh);

  // 2. Four Recessed Tiled Inner Pool Walls
  const wallTexLong = createPoolTileTexture(true, Math.max(4, Math.round(length / 2.2)));
  const wallTexShort = createPoolTileTexture(true, Math.max(3, Math.round(width / 2.2)));
  const wallMatLong = new THREE.MeshStandardMaterial({ map: wallTexLong, roughness: 0.34, metalness: 0.06 });
  const wallMatShort = new THREE.MeshStandardMaterial({ map: wallTexShort, roughness: 0.34, metalness: 0.06 });
  const wallGeoLong = new THREE.PlaneGeometry(length, wallH);
  const wallGeoShort = new THREE.PlaneGeometry(width, wallH);
  disposables.push(wallMatLong, wallMatShort, wallGeoLong, wallGeoShort);

  const wallCenterY = -depth + wallH * 0.5;
  const northWall = new THREE.Mesh(wallGeoLong, wallMatLong);
  northWall.position.set(0, wallCenterY, -halfW);
  const southWall = new THREE.Mesh(wallGeoLong, wallMatLong);
  southWall.rotation.y = Math.PI;
  southWall.position.set(0, wallCenterY, halfW);
  const westWall = new THREE.Mesh(wallGeoShort, wallMatShort);
  westWall.rotation.y = Math.PI / 2;
  westWall.position.set(-halfL, wallCenterY, 0);
  const eastWall = new THREE.Mesh(wallGeoShort, wallMatShort);
  eastWall.rotation.y = -Math.PI / 2;
  eastWall.position.set(halfL, wallCenterY, 0);
  group.add(northWall, southWall, westWall, eastWall);

  // 3. Raised Poolside Coping Rim & Anti-Slip Deck Surrounding the Basin
  if (deckBorder > 0.1) {
    const copingMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.34, metalness: 0.08 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.1 });
    disposables.push(copingMat, deckMat);

    const copingW = 0.52;
    const copingH = 0.12;
    const deckY = wallTopY - copingH * 0.5;

    const addRimBar = (w: number, d: number, x: number, z: number, mat: THREE.Material, y = deckY, h = copingH) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      disposables.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      group.add(mesh);
    };

    // White ceramic coping edge directly lining the pool lip
    addRimBar(length + copingW * 2, copingW, 0, -(halfW + copingW * 0.5), copingMat);
    addRimBar(length + copingW * 2, copingW, 0, halfW + copingW * 0.5, copingMat);
    addRimBar(copingW, width, -(halfL + copingW * 0.5), 0, copingMat);
    addRimBar(copingW, width, halfL + copingW * 0.5, 0, copingMat);

    // Outer wet poolside deck apron framing all 4 sides cleanly up to the stands/LED boards
    const outerW = deckBorder;
    const outerH = 0.24;
    const outerY = wallTopY - outerH * 0.5 - 0.02;
    addRimBar(length + (copingW + outerW) * 2, outerW, 0, -(halfW + copingW + outerW * 0.5), deckMat, outerY, outerH);
    addRimBar(length + (copingW + outerW) * 2, outerW, 0, halfW + copingW + outerW * 0.5, deckMat, outerY, outerH);
    addRimBar(outerW, width + copingW * 2, -(halfL + copingW + outerW * 0.5), 0, deckMat, outerY, outerH);
    addRimBar(outerW, width + copingW * 2, halfL + copingW + outerW * 0.5, 0, deckMat, outerY, outerH);
  }

  // 4. Physical 3D Floating FINA Water Polo Zone Markers & Lane Lines (`y = 0.015`)
  if (showZones) {
    const redMat = new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.32 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.32 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.32 });
    disposables.push(redMat, yellowMat, whiteMat);

    // Sideline floating marker ropes (Red 2m, Yellow 5m, White mid-pool)
    const addSideSeg = (xStart: number, xEnd: number, z: number, mat: THREE.Material) => {
      const segLen = Math.abs(xEnd - xStart);
      if (segLen < 0.05) return;
      const geo = new THREE.CylinderGeometry(0.055, 0.055, segLen, 8);
      disposables.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.set((xStart + xEnd) * 0.5, 0.02, z);
      group.add(mesh);
    };

    const z2m = Math.min(2.2, halfL * 0.14);
    const z5m = Math.min(5.2, halfL * 0.32);
    for (const sz of [-(halfW - 0.24), halfW - 0.24]) {
      addSideSeg(-halfL + 0.15, -halfL + z2m, sz, redMat);
      addSideSeg(-halfL + z2m, -halfL + z5m, sz, yellowMat);
      addSideSeg(-halfL + z5m, halfL - z5m, sz, whiteMat);
      addSideSeg(halfL - z5m, halfL - z2m, sz, yellowMat);
      addSideSeg(halfL - z2m, halfL - 0.15, sz, redMat);
    }

    // Subtle thin cross-pool floating zone marker cables (2m red, 5m yellow, center white)
    const crossGeo = new THREE.CylinderGeometry(0.024, 0.024, width - 0.4, 6);
    disposables.push(crossGeo);
    const addCross = (x: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(crossGeo, mat);
      m.rotation.x = Math.PI / 2;
      m.position.set(x, 0.014, 0);
      group.add(m);
    };
    addCross(0, whiteMat);
    addCross(-halfL + z5m, yellowMat);
    addCross(halfL - z5m, yellowMat);
    addCross(-halfL + z2m, redMat);
    addCross(halfL - z2m, redMat);

    // Floating side lane buoys near ends
    const buoyGeo = new THREE.SphereGeometry(0.09, 10, 8);
    disposables.push(buoyGeo);
    for (const bx of [-halfL + z2m, -halfL + z5m, 0, halfL - z5m, halfL - z2m]) {
      const mat = Math.abs(bx) < 0.1 ? whiteMat : Math.abs(bx) > halfL - z2m - 0.5 ? redMat : yellowMat;
      for (const bz of [-(halfW - 0.24), halfW - 0.24]) {
        const b = new THREE.Mesh(buoyGeo, mat);
        b.position.set(bx, 0.04, bz);
        group.add(b);
      }
    }
  }

  // 5. Custom Animated Translucent GLSL Water Surface at `y = 0.0` (1 draw call!)
  const rippleUniforms: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    rippleUniforms.push(new THREE.Vector4(0, 0, 0, 1.2));
  }

  const waterGeo = new THREE.PlaneGeometry(length, width, 64, 40);
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uHalfSize: { value: new THREE.Vector2(halfL, halfW) },
      uRipples: { value: rippleUniforms },
      uRippleCount: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
  });
  disposables.push(waterGeo, waterMat);

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0;
  waterMesh.renderOrder = 2;
  group.add(waterMesh);

  let simTime = 0;

  return {
    group,
    update: (timeSec: number, dt: number, ripples?: WaterRippleSource[]) => {
      simTime = Number.isFinite(timeSec) ? timeSec : simTime + Math.min(0.05, dt);
      waterMat.uniforms.uTime.value = simTime;

      if (ripples && ripples.length > 0) {
        const count = Math.min(MAX_RIPPLES, ripples.length);
        waterMat.uniforms.uRippleCount.value = count;
        for (let i = 0; i < count; i++) {
          const r = ripples[i];
          rippleUniforms[i].set(r.x, r.z, r.intensity, r.radius ?? 1.35);
        }
      } else {
        waterMat.uniforms.uRippleCount.value = 0;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
