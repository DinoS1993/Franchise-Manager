import * as THREE from 'three';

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

function createPoolTileTexture(isWall: boolean): THREE.CanvasTexture {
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createPoolBottomFloorTexture(): THREE.CanvasTexture {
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
  return tex;
}

const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec2 uHalfSize;
  varying vec3 vWorldPos;
  varying vec2 vUv;
  varying float vWaveH;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec4 wp = modelMatrix * vec4(pos, 1.0);

    // Multi-directional gentle Olympic pool surface undulations
    float w1 = sin(wp.x * 0.72 + uTime * 2.15) * cos(wp.z * 0.65 - uTime * 1.55);
    float w2 = sin((wp.x * 0.48 - wp.z * 0.88) * 1.15 - uTime * 2.65);
    float w3 = cos((wp.x * 1.25 + wp.z * 0.92) + uTime * 3.1);
    float waveH = (w1 * 0.022 + w2 * 0.015 + w3 * 0.009);

    // Dampen vertical displacement smoothly at the pool wall edges
    float edgeX = smoothstep(0.0, 0.9, uHalfSize.x - abs(wp.x));
    float edgeZ = smoothstep(0.0, 0.9, uHalfSize.y - abs(wp.z));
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
  varying vec2 vUv;
  varying float vWaveH;

  // Lightweight procedural caustic shimmer + animated wave normals (zero texture lookups!)
  float waveField(vec2 p, float t) {
    float a = sin(p.x * 1.15 + t * 1.9 + sin(p.y * 0.9 - t * 1.1) * 0.8);
    float b = cos(p.y * 1.35 - t * 1.65 + cos(p.x * 0.85 + t * 1.3) * 0.7);
    float c = sin((p.x + p.y) * 1.65 - t * 2.4);
    float d = cos((p.x - p.y * 1.2) * 2.2 + t * 2.8);
    return (a + b) * 0.32 + c * 0.22 + d * 0.14;
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float eps = 0.09;
    float h0 = waveField(p, uTime);
    float hx = waveField(p + vec2(eps, 0.0), uTime);
    float hz = waveField(p + vec2(0.0, eps), uTime);

    vec3 N = normalize(vec3((h0 - hx) * 1.45, 1.0, (h0 - hz) * 1.45));
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Fresnel term: clearer turquoise looking down into basin, brighter reflection at grazing angles
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.6);

    // Crisp overhead arena floodlight specular sparkle
    vec3 L1 = normalize(vec3(0.38, 0.86, 0.34));
    vec3 L2 = normalize(vec3(-0.42, 0.82, -0.38));
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 88.0) * 1.25;
    float spec2 = pow(max(dot(N, H2), 0.0), 64.0) * 0.65;

    // Shimmering aqua caustic web across surface
    float c1 = abs(sin(p.x * 1.7 + uTime * 1.5 + sin(p.y * 1.4 - uTime * 1.1)));
    float c2 = abs(cos(p.y * 1.9 - uTime * 1.3 + cos(p.x * 1.3 + uTime * 1.2)));
    float caustic = pow(1.0 - min(c1, c2), 4.0) * 0.38;

    // Rich Olympic turquoise -> deep sapphire water palette
    vec3 deepAqua = vec3(0.02, 0.38, 0.62);
    vec3 brightCyan = vec3(0.08, 0.68, 0.88);
    vec3 skyReflect = vec3(0.76, 0.93, 1.0);
    vec3 waterCol = mix(deepAqua, brightCyan, 0.45 + vWaveH * 7.0 + caustic * 0.5);
    waterCol += vec3(0.55, 0.92, 1.0) * caustic;
    waterCol = mix(waterCol, skyReflect, fresnel * 0.52);

    // Dynamic swimmer wakes & ball splash foam rings
    float foam = 0.0;
    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      if (i >= uRippleCount) break;
      vec4 rp = uRipples[i];
      if (rp.z <= 0.01) continue;
      float dist = length(p - rp.xy);
      float rad = max(0.45, rp.w);
      if (dist < rad * 1.9) {
        float normD = dist / rad;
        // Expanding concentric wake rings + bubbly core foam around swimmer shoulders/arms
        float rings = sin(normD * 10.5 - uTime * 7.2) * 0.5 + 0.5;
        float ringMask = smoothstep(1.85, 0.35, normD) * smoothstep(0.15, 0.55, normD);
        float coreSplash = smoothstep(0.72, 0.08, normD) * 0.52;
        foam += (pow(rings, 2.4) * ringMask * 0.65 + coreSplash) * rp.z;
      }
    }

    // Subtle white meniscus shimmer along all 4 inner pool walls
    float edgeDist = min(uHalfSize.x - abs(p.x), uHalfSize.y - abs(p.y));
    float wallFoam = smoothstep(0.42, 0.0, edgeDist) * (0.28 + 0.14 * sin(uTime * 3.0 + (p.x + p.y) * 2.5));
    foam = clamp(foam + wallFoam, 0.0, 0.92);

    vec3 finalCol = mix(waterCol, vec3(0.92, 0.98, 1.0), foam * 0.82);
    finalCol += vec3(1.0, 0.99, 0.95) * (spec1 + spec2);

    // Semi-transparent center so submerged mosaic tiles & lower bodies tint underwater naturally!
    float alpha = clamp(0.50 + fresnel * 0.32 + foam * 0.36 + (spec1 + spec2) * 0.25, 0.48, 0.92);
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
  disposables.push(floorTex, floorGeo, floorMat);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -depth;
  group.add(floorMesh);

  // 2. Four Recessed Tiled Inner Pool Walls
  const wallTexLong = createPoolTileTexture(true);
  wallTexLong.repeat.set(Math.max(4, Math.round(length / 2.2)), 1);
  const wallTexShort = createPoolTileTexture(true);
  wallTexShort.repeat.set(Math.max(3, Math.round(width / 2.2)), 1);
  const wallMatLong = new THREE.MeshStandardMaterial({ map: wallTexLong, roughness: 0.34, metalness: 0.06 });
  const wallMatShort = new THREE.MeshStandardMaterial({ map: wallTexShort, roughness: 0.34, metalness: 0.06 });
  const wallGeoLong = new THREE.PlaneGeometry(length, wallH);
  const wallGeoShort = new THREE.PlaneGeometry(width, wallH);
  disposables.push(wallTexLong, wallTexShort, wallMatLong, wallMatShort, wallGeoLong, wallGeoShort);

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
