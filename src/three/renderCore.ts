import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { telemetryService } from '../services/telemetryService';

export type GraphicsQuality = 'performance' | 'high';

/**
 * Returns a GLTFLoader pre-configured with Three.js's built-in MeshoptDecoder
 * so both raw `.glb` files and Meshopt-compressed `.glb` assets from
 * `scripts/optimize-glbs.mjs` load seamlessly with zero extra runtime dependencies.
 */
export function createConfiguredGltfLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

const QUALITY_STORAGE_KEY = 'fm_graphics_quality_v1';
const QUALITY_CHANGE_EVENT = 'fm-graphics-quality-change';
const PERF_DEBUG_STORAGE_KEY = 'fm_perf_debug_v1';
const PERF_DEBUG_CHANGE_EVENT = 'fm-perf-debug-change';
const DEV_MODE_STORAGE_KEY = 'fm_dev_mode_v1';
const DEV_MODE_CHANGE_EVENT = 'fm-dev-mode-change';

/**
 * Resolves a public asset path using Vite's BASE_URL so paths work identically in
 * local dev, GitHub Pages / subpath hosting, and Capacitor Android WebView.
 */
export function resolveAssetUrl(relativePath: string): string {
  const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/+$/, '');
  const clean = relativePath.replace(/^\/+/, '');
  return `${base}/${clean}`;
}

export function isLikelyMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touch = (navigator.maxTouchPoints ?? 0) > 0;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|wv/i.test(navigator.userAgent ?? '');
  const shortEdge = Math.min(window.innerWidth, window.innerHeight) <= 560;
  return coarse || uaMobile || shortEdge || (touch && window.innerWidth <= 1180);
}

/**
 * Returns persisted Graphics Quality. Defaults to `'performance'` (Bloom OFF, shadow maps OFF,
 * mobile DPR 1.0) on mobile/Android WebView devices when no saved user preference exists,
 * and `'high'` on desktop browsers.
 */
export function getGraphicsQuality(): GraphicsQuality {
  try {
    const stored = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (stored === 'high' || stored === 'performance') return stored;
  } catch {
    // ignore storage errors
  }
  return isLikelyMobileDevice() ? 'performance' : 'high';
}

export function setGraphicsQuality(quality: GraphicsQuality): void {
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, quality);
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<GraphicsQuality>(QUALITY_CHANGE_EVENT, { detail: quality }));
  }
}

export function subscribeGraphicsQuality(cb: (quality: GraphicsQuality) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<GraphicsQuality>).detail;
    if (detail === 'high' || detail === 'performance') cb(detail);
  };
  window.addEventListener(QUALITY_CHANGE_EVENT, handler);
  return () => window.removeEventListener(QUALITY_CHANGE_EVENT, handler);
}

/**
 * Persisted hidden Developer Mode toggle (unlocked by tapping the Settings version label 5x).
 * Defaults strictly to OFF (`false`) in production builds so player-facing HUDs stay clean.
 */
export function getDeveloperModeEnabled(): boolean {
  try {
    return window.localStorage.getItem(DEV_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDeveloperModeEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(DEV_MODE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<boolean>(DEV_MODE_CHANGE_EVENT, { detail: enabled }));
  }
}

export function subscribeDeveloperMode(cb: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    cb(Boolean((e as CustomEvent<boolean>).detail));
  };
  window.addEventListener(DEV_MODE_CHANGE_EVENT, handler);
  return () => window.removeEventListener(DEV_MODE_CHANGE_EVENT, handler);
}

/**
 * Persisted toggle for the live 3D Match PERF debug strip (FPS, Draw Calls,
 * Triangles, DPR, and 5 instant GPU isolation switches). Defaults to OFF.
 */
export function getPerfDebugEnabled(): boolean {
  try {
    return window.localStorage.getItem(PERF_DEBUG_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setPerfDebugEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(PERF_DEBUG_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<boolean>(PERF_DEBUG_CHANGE_EVENT, { detail: enabled }));
  }
}

export function subscribePerfDebug(cb: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    cb(Boolean((e as CustomEvent<boolean>).detail));
  };
  window.addEventListener(PERF_DEBUG_CHANGE_EVENT, handler);
  return () => window.removeEventListener(PERF_DEBUG_CHANGE_EVENT, handler);
}

/**
 * Shared mobile-optimized WebGLRenderer factory:
 * - Caps pixelRatio at 1.5
 * - Uses ACESFilmicToneMapping (exposure 1.05)
 * - Disables expensive real-time shadow maps by default (relies on baked lightmaps + contact shadows)
 */
export function createMobileRenderer(
  container: HTMLElement,
  opts?: { exposure?: number; alpha?: boolean; antialias?: boolean; enableShadows?: boolean }
): THREE.WebGLRenderer {
  const width = Math.max(300, container.clientWidth);
  const height = Math.max(200, container.clientHeight);
  const renderer = new THREE.WebGLRenderer({
    antialias: opts?.antialias ?? true,
    alpha: opts?.alpha ?? false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts?.exposure ?? 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = Boolean(opts?.enableShadows);
  if (opts?.enableShadows) {
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  container.innerHTML = '';
  container.appendChild(renderer.domElement);
  return renderer;
}

/**
 * Generates a bright PMREM RoomEnvironment so metallic trophies, glass, hardwood,
 * and chrome podium trims always reflect crisp highlights instead of rendering black.
 */
export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  intensity = 0.85
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = intensity;
  roomEnv.dispose();
  pmrem.dispose();
  return envRT;
}

/**
 * Attempts to load an equirectangular 360° stadium panorama for both sky backdrop
 * and PMREM metallic reflections, falling back cleanly to a procedural night-stadium dome.
 */
export function loadOptionalPanoramaEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  candidatePaths: string[],
  intensity = 1.25,
  onLoaded?: () => void
): {
  dispose: () => void;
} {
  let disposed = false;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let loadedTex: THREE.Texture | null = null;
  const loader = new THREE.TextureLoader();

  const tryNext = (index: number) => {
    if (disposed || index >= candidatePaths.length) return;
    const url = resolveAssetUrl(candidatePaths[index]);
    loader.load(
      url,
      (tex) => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const rt = pmrem.fromEquirectangular(tex);
        pmrem.dispose();
        if (envRT) envRT.dispose();
        if (loadedTex) loadedTex.dispose();
        envRT = rt;
        loadedTex = tex;
        scene.environment = rt.texture;
        scene.environmentIntensity = intensity;
        scene.background = tex;
        onLoaded?.();
      },
      undefined,
      () => {
        tryNext(index + 1);
      }
    );
  };

  tryNext(0);

  return {
    dispose: () => {
      disposed = true;
      if (envRT) envRT.dispose();
      if (loadedTex) loadedTex.dispose();
    },
  };
}

export interface PostProcessingHandle {
  composer: EffectComposer | null;
  bloomPass: UnrealBloomPass | null;
  render: () => void;
  resize: (width: number, height: number) => void;
  setQuality: (quality: GraphicsQuality) => void;
  dispose: () => void;
}

/**
 * Half-resolution UnrealBloomPass pipeline with instant High / Performance switching.
 * In `'performance'` mode, renders directly to the framebuffer with zero post-processing cost.
 */
export function createPostProcessingPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
  initialQuality: GraphicsQuality = getGraphicsQuality()
): PostProcessingHandle {
  let quality: GraphicsQuality = initialQuality;
  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;

  const ensureComposer = (w: number, h: number) => {
    if (composer) return;
    composer = new EffectComposer(renderer);
    composer.setSize(w, h);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(64, Math.floor(w / 2)), Math.max(64, Math.floor(h / 2))),
      0.34,
      0.55,
      0.86
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  };

  if (quality === 'high') {
    ensureComposer(width, height);
  }

  return {
    get composer() {
      return composer;
    },
    get bloomPass() {
      return bloomPass;
    },
    render() {
      if (quality === 'high' && composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    },
    resize(w: number, h: number) {
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.setSize(Math.max(64, Math.floor(w / 2)), Math.max(64, Math.floor(h / 2)));
      }
    },
    setQuality(nextQuality: GraphicsQuality) {
      quality = nextQuality;
      if (quality === 'high') {
        const size = renderer.getSize(new THREE.Vector2());
        ensureComposer(size.x, size.y);
      }
    },
    dispose() {
      if (bloomPass) {
        bloomPass.dispose();
        bloomPass = null;
      }
      if (composer) {
        composer.dispose();
        composer = null;
      }
    },
  };
}

/**
 * Custom GLSL Volumetric Fresnel Light Cone shader:
 * Softly fades alpha to 0 along grazing cylinder edges AND top/bottom ends (no harsh geometry seams).
 */
export function createVolumetricLightCone(opts: {
  color: string | number;
  height?: number;
  topRadius?: number;
  bottomRadius?: number;
  opacity?: number;
}): THREE.Mesh {
  const height = opts.height ?? 11;
  const topRadius = opts.topRadius ?? 0.35;
  const bottomRadius = opts.bottomRadius ?? 2.9;
  const opacity = opts.opacity ?? 0.24;

  const geo = new THREE.CylinderGeometry(topRadius, bottomRadius, height, 28, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(opts.color) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float facing = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float edgeFade = pow(facing, 1.85);
        float bottomFade = smoothstep(0.0, 0.22, vUv.y);
        float topFade = smoothstep(1.0, 0.72, vUv.y);
        float verticalGradient = mix(0.35, 1.0, vUv.y);
        float alpha = edgeFade * bottomFade * topFade * verticalGradient * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 4;
  return mesh;
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedContactShadowTex = tex;
  return tex;
}

let cachedContactShadowGeo: THREE.CircleGeometry | null = null;

/**
 * Lightweight circular radial-gradient contact shadow replacing expensive mobile shadow maps.
 */
export function makeContactShadow(radius = 0.65, opacity = 0.72): THREE.Mesh {
  if (!cachedContactShadowGeo) {
    cachedContactShadowGeo = new THREE.CircleGeometry(1, 20);
    markSharedAsset(cachedContactShadowGeo);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(cachedContactShadowGeo, mat);
  mesh.scale.set(radius, radius, 1);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.015;
  return mesh;
}

/**
 * Yields control back to the browser between chunks of heavy 3D CPU work (e.g. skeleton cloning,
 * PBR texture generation, crowd geometry extraction) so WebGL rAF frames never hitch on open.
 * Uses a short macrotask timeout race so backgrounded tabs never stall waiting for rAF.
 */
export function yieldToMainFrame(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const timer = window.setTimeout(finish, 32);
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        window.clearTimeout(timer);
        finish();
      });
    }
  });
}

/**
 * Triggers non-blocking parallel WebGL shader compilation (`compileAsync` via KHR_parallel_shader_compile)
 * when supported by Three.js/browser so newly mounted GLB meshes or hidden cinematic acts do not
 * cause a synchronous GPU shader-compile stutter on their first visible frame.
 */
export async function compileSceneSafe(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Object3D,
  camera: THREE.Camera
): Promise<void> {
  try {
    const ext = renderer as THREE.WebGLRenderer & {
      compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<THREE.Object3D>;
    };
    if (typeof ext.compileAsync === 'function') {
      await ext.compileAsync(scene, camera);
    }
  } catch (err) {
    telemetryService.logShaderError('compileSceneSafe', err);
  }
}

export interface WebGLContextGuardOptions {
  surface: string;
  sportId?: string;
  restoreTimeoutMs?: number;
  onContextLost?: () => void;
  onContextRestored?: () => void;
  onFallback?: () => void;
}

/**
 * Attaches `webglcontextlost` and `webglcontextrestored` listeners to any Three.js canvas:
 * - Calls `event.preventDefault()` on loss so the browser can attempt recovery.
 * - Notifies caller to pause simulation cleanly and logs telemetry.
 * - If restoration fails to fire within `restoreTimeoutMs`, invokes `onFallback` so a live
 *   match can seamlessly drop to 2D TV Broadcast instead of freezing on a black screen.
 */
export function attachWebGLContextGuards(
  renderer: THREE.WebGLRenderer,
  opts: WebGLContextGuardOptions
): () => void {
  const canvas = renderer.domElement;
  let restoreTimer: number | null = null;
  let fallbackTriggered = false;

  const clearTimer = () => {
    if (restoreTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(restoreTimer);
      restoreTimer = null;
    }
  };

  const handleLost = (event: Event) => {
    event.preventDefault();
    telemetryService.logWebGLContextLost(opts.surface, opts.sportId);
    opts.onContextLost?.();
    clearTimer();
    const timeoutMs = opts.restoreTimeoutMs ?? 2600;
    if (typeof window !== 'undefined' && opts.onFallback && !fallbackTriggered) {
      restoreTimer = window.setTimeout(() => {
        restoreTimer = null;
        if (!fallbackTriggered) {
          fallbackTriggered = true;
          telemetryService.logAutoFallbackTo2D('context_lost', opts.sportId);
          opts.onFallback?.();
        }
      }, timeoutMs);
    }
  };

  const handleRestored = () => {
    clearTimer();
    telemetryService.logWebGLContextRestored(opts.surface, opts.sportId);
    opts.onContextRestored?.();
  };

  canvas.addEventListener('webglcontextlost', handleLost, false);
  canvas.addEventListener('webglcontextrestored', handleRestored, false);

  return () => {
    clearTimer();
    canvas.removeEventListener('webglcontextlost', handleLost, false);
    canvas.removeEventListener('webglcontextrestored', handleRestored, false);
  };
}

const SHARED_ASSETS = new WeakSet<object>();

/**
 * Marks a shared cached BufferGeometry, Material, or Texture so `disposeSceneResources`
 * never destroys GPU buffers still referenced by module-level caches (`gltfCache`,
 * `tintedTextureCache`, `bakedPlayerCrowdCache`) across React StrictMode mounts or replays.
 */
export function markSharedAsset<
  T extends THREE.BufferGeometry | THREE.Material | THREE.Texture,
>(asset: T | null | undefined): T | null | undefined {
  if (asset) {
    SHARED_ASSETS.add(asset);
  }
  return asset;
}

function isSharedAsset(asset: object | null | undefined): boolean {
  return Boolean(asset && SHARED_ASSETS.has(asset));
}

/**
 * Strict WebGL resource disposal to prevent Android WebView memory leaks when switching scenes,
 * while strictly preserving shared module-cached assets (`userData.sharedAsset === true`).
 */
export function disposeSceneResources(params: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  post?: PostProcessingHandle | null;
  envRT?: THREE.WebGLRenderTarget | null;
  mixers?: THREE.AnimationMixer[];
  rafId?: number;
}): void {
  if (params.rafId) {
    window.cancelAnimationFrame(params.rafId);
  }
  if (params.mixers) {
    for (const mixer of params.mixers) {
      mixer.stopAllAction();
    }
  }
  if (params.post) {
    params.post.dispose();
  }
  if (params.envRT) {
    params.envRT.dispose();
  }

  params.scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !isSharedAsset(mesh.geometry)) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (isSharedAsset(m)) continue;
        const std = m as THREE.MeshStandardMaterial;
        if (std.map && std.map !== cachedContactShadowTex && !isSharedAsset(std.map)) std.map.dispose();
        if (std.normalMap && !isSharedAsset(std.normalMap)) std.normalMap.dispose();
        if (std.roughnessMap && !isSharedAsset(std.roughnessMap)) std.roughnessMap.dispose();
        if (std.metalnessMap && !isSharedAsset(std.metalnessMap)) std.metalnessMap.dispose();
        if (std.emissiveMap && !isSharedAsset(std.emissiveMap)) std.emissiveMap.dispose();
        if (std.aoMap && !isSharedAsset(std.aoMap)) std.aoMap.dispose();
        m.dispose();
      }
    }
  });

  params.renderer.dispose();
  if (params.renderer.domElement.parentNode) {
    params.renderer.domElement.parentNode.removeChild(params.renderer.domElement);
  }
}

/**
 * Ensures a flat vertical screen/banner mesh (e.g. Press Studio `SponsorWall`/`HeaderLED`,
 * Trophy Ceremony `StageLED`, or Arena `M_Scoreboard_Screen`) has valid planar UVs even if
 * a GLB optimizer (`gltf-transform prune()`) stripped `TEXCOORD_0` from a solid placeholder
 * material. Clones shared geometry before mutating so cached GLB assets remain untouched.
 */
export function ensurePlanarScreenUVs(mesh: THREE.Mesh, gltfTopLeftV = true): boolean {
  const geo = mesh.geometry;
  const posAttr = geo?.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return false;

  const existingUv = geo.getAttribute('uv');
  if (existingUv && existingUv.count === posAttr.count) {
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < existingUv.count; i++) {
      const u = existingUv.getX(i);
      const v = existingUv.getY(i);
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    if (maxU - minU > 0.01 && maxV - minV > 0.01) {
      return false;
    }
  }

  mesh.updateWorldMatrix(true, false);
  const vTmp = new THREE.Vector3();
  const worldPositions = new Float32Array(posAttr.count * 3);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < posAttr.count; i++) {
    vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
    worldPositions[i * 3] = vTmp.x;
    worldPositions[i * 3 + 1] = vTmp.y;
    worldPositions[i * 3 + 2] = vTmp.z;
    if (vTmp.x < minX) minX = vTmp.x;
    if (vTmp.x > maxX) maxX = vTmp.x;
    if (vTmp.y < minY) minY = vTmp.y;
    if (vTmp.y > maxY) maxY = vTmp.y;
    if (vTmp.z < minZ) minZ = vTmp.z;
    if (vTmp.z > maxZ) maxZ = vTmp.z;
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const spanZ = maxZ - minZ;
  const useX = spanX >= spanZ;
  const minH = useX ? minX : minZ;
  const spanH = Math.max(1e-4, useX ? spanX : spanZ);
  const safeSpanY = Math.max(1e-4, spanY);

  const uvArray = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const h = useX ? worldPositions[i * 3] : worldPositions[i * 3 + 2];
    const y = worldPositions[i * 3 + 1];
    const u = (h - minH) / spanH;
    const ny = (y - minY) / safeSpanY;
    const v = gltfTopLeftV ? 1 - ny : ny;
    uvArray[i * 2] = u;
    uvArray[i * 2 + 1] = v;
  }

  const clonedGeo = geo.clone();
  clonedGeo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));
  mesh.geometry = clonedGeo;
  return true;
}

