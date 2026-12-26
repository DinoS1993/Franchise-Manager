import * as THREE from 'three';
import { loadCachedGLB } from './playerAssetManager';
import { markSharedAsset } from './renderCore';

export interface StadiumFixtureHandle {
  group: THREE.Group;
  dispose: () => void;
}

const STADIUM_FIXTURE_PATHS = {
  soccerGoal: '/models/stadiums/soccer-goal.glb',
  basketballHoop: '/models/stadiums/basketball-hoop-stanchion.glb',
  waterpoloGoal: '/models/stadiums/waterpolo-goal.glb',
  jumbotron: '/models/stadiums/jumbotron.glb',
} as const;

const squareNetTexCache = new Map<string, THREE.CanvasTexture>();
let cachedHandballPostTex: THREE.CanvasTexture | null = null;
let cachedBackboardTex: THREE.CanvasTexture | null = null;

interface GoalOrientationMeta {
  mouthIsX: boolean;
  widthSpan: number;
  heightSpan: number;
  backSign: 1 | -1;
}
const goalOrientationCache = new Map<string, GoalOrientationMeta>();

interface HoopOrientationMeta {
  dx: number;
  dz: number;
  rawH: number;
}
const hoopOrientationCache = new Map<string, HoopOrientationMeta>();

/**
 * Crisp white square-mesh netting texture (ZERO ugly diagonal wireframe triangles!).
 */
function createSquareNetTexture(cols = 24, rows = 14): THREE.CanvasTexture {
  const key = `${cols}_${rows}`;
  const cached = squareNetTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
  ctx.lineWidth = 2.4;
  for (let c = 0; c <= cols; c++) {
    const x = (c / cols) * 256;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const y = (r / rows) * 128;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  markSharedAsset(tex);
  squareNetTexCache.set(key, tex);
  return tex;
}

/**
 * Authentic IHF/EHF alternating red-and-white striped Handball goalpost texture.
 */
function createHandballPostTexture(): THREE.CanvasTexture {
  if (cachedHandballPostTex) return cachedHandballPostTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const stripes = 10;
  const step = 512 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#DC2626' : '#F8FAFC';
    ctx.fillRect(0, i * step, 64, step + 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  markSharedAsset(tex);
  cachedHandballPostTex = tex;
  return tex;
}

/**
 * Tempered-glass NBA/EuroLeague basketball backboard texture with crisp white border & shooter's box.
 */
function createBackboardTexture(): THREE.CanvasTexture {
  if (cachedBackboardTex) return cachedBackboardTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(224, 242, 254, 0.24)';
  ctx.fillRect(0, 0, 512, 320);

  // Outer white official border
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 18;
  ctx.strokeRect(12, 12, 488, 296);

  // Inner shooter's target square above rim
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 12;
  ctx.strokeRect(184, 152, 144, 108);

  // Thin red LED buzzer-beater perimeter frame
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 312);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedAsset(tex);
  cachedBackboardTex = tex;
  return tex;
}

/**
 * Detects goal orientation ONCE per raw GLB scene (mouth axis, width/height spans, and rear net side)
 * and caches the result so subsequent goals & matches skip the 40-ray bidirectional raycast grid completely.
 */
function detectGoalOrientationMeta(rawScene: THREE.Object3D): GoalOrientationMeta {
  const cached = goalOrientationCache.get(rawScene.uuid);
  if (cached) return cached;

  rawScene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(rawScene);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawCenter = rawBox.getCenter(new THREE.Vector3());

  // Determine which horizontal axis is the wide goal mouth vs shallower net depth
  const mouthIsX = rawSize.x >= rawSize.z;
  const widthSpan = Math.max(0.1, mouthIsX ? rawSize.x : rawSize.z);
  const depthSpan = Math.max(0.1, mouthIsX ? rawSize.z : rawSize.x);
  const heightSpan = Math.max(0.1, rawSize.y);
  const centerMouth = mouthIsX ? rawCenter.x : rawCenter.z;
  const centerDepth = mouthIsX ? rawCenter.z : rawCenter.x;

  // Primary detector: 5×4 bidirectional raycast grid through the OPEN central mouth window.
  // The front mouth is open air, so EVERY intersection lands strictly on the REAR NET WALL!
  const raycaster = new THREE.Raycaster();
  const rayOrigin = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  const uFracs = [-0.28, -0.14, 0, 0.14, 0.28];
  const yFracs = [0.28, 0.44, 0.60, 0.74];
  let rayDepthSum = 0;
  let rayHitCount = 0;

  for (const uf of uFracs) {
    const mCoord = centerMouth + uf * widthSpan;
    for (const yf of yFracs) {
      const yCoord = rawBox.min.y + yf * heightSpan;
      for (const dirSign of [-1, 1] as const) {
        const startD = centerDepth - dirSign * depthSpan * 2.0;
        if (mouthIsX) {
          rayOrigin.set(mCoord, yCoord, startD);
          rayDir.set(0, 0, dirSign);
        } else {
          rayOrigin.set(startD, yCoord, mCoord);
          rayDir.set(dirSign, 0, 0);
        }
        raycaster.set(rayOrigin, rayDir);
        const hits = raycaster.intersectObject(rawScene, true);
        for (const hit of hits) {
          rayDepthSum += mouthIsX ? hit.point.z : hit.point.x;
          rayHitCount++;
        }
      }
    }
  }

  let detectedBackDepth: number | null = null;
  if (rayHitCount > 0) {
    const avgRayDepth = rayDepthSum / rayHitCount;
    if (Math.abs(avgRayDepth - centerDepth) > depthSpan * 0.03) {
      detectedBackDepth = avgRayDepth;
    }
  }

  // Secondary detector (if net is sparse tubular geometry): area-weighted triangles overlapping the central mouth window
  if (detectedBackDepth === null) {
    const winMinM = centerMouth - 0.28 * widthSpan;
    const winMaxM = centerMouth + 0.28 * widthSpan;
    const winMinY = rawBox.min.y + 0.25 * heightSpan;
    const winMaxY = rawBox.min.y + 0.75 * heightSpan;
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const vc = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const cross = new THREE.Vector3();
    let areaDepthSum = 0;
    let totalArea = 0;

    rawScene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const pos = mesh.geometry.getAttribute('position');
      if (!pos) return;
      const idx = mesh.geometry.getIndex();
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      const triStride = Math.max(1, Math.floor(triCount / 600));

      for (let t = 0; t < triCount; t += triStride) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        va.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
        vb.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
        vc.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);

        const ma = mouthIsX ? va.x : va.z;
        const mb = mouthIsX ? vb.x : vb.z;
        const mc = mouthIsX ? vc.x : vc.z;
        const minM = Math.min(ma, mb, mc);
        const maxM = Math.max(ma, mb, mc);
        const minY = Math.min(va.y, vb.y, vc.y);
        const maxY = Math.max(va.y, vb.y, vc.y);

        if (maxM >= winMinM && minM <= winMaxM && maxY >= winMinY && minY <= winMaxY) {
          e1.subVectors(vb, va);
          e2.subVectors(vc, va);
          const area = cross.crossVectors(e1, e2).length() * 0.5;
          if (area > 1e-6) {
            const cD = mouthIsX ? (va.z + vb.z + vc.z) / 3 : (va.x + vb.x + vc.x) / 3;
            areaDepthSum += cD * area;
            totalArea += area;
          }
        }
      }
    });

    if (totalArea > 0) {
      detectedBackDepth = areaDepthSum / totalArea;
    }
  }

  // Last-resort fallback: vertex centroid along depth axis
  if (detectedBackDepth === null) {
    let depthSum = 0;
    let depthCount = 0;
    const v = new THREE.Vector3();
    rawScene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const pos = mesh.geometry.getAttribute('position');
      if (!pos) return;
      const stride = Math.max(1, Math.floor(pos.count / 180));
      for (let i = 0; i < pos.count; i += stride) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        depthSum += mouthIsX ? v.z : v.x;
        depthCount++;
      }
    });
    detectedBackDepth = depthCount > 0 ? depthSum / depthCount : centerDepth;
  }

  const backSign: 1 | -1 = detectedBackDepth >= centerDepth ? 1 : -1;
  const meta: GoalOrientationMeta = { mouthIsX, widthSpan, heightSpan, backSign };
  goalOrientationCache.set(rawScene.uuid, meta);
  return meta;
}

/**
 * Automatically detects goal width axis, depth axis, and net-back direction via a cached bidirectional
 * raycast grid through the open central goal mouth (immune to high-poly front posts/crossbars
 * skewing naive vertex centroids!), rotates the GLB cleanly so its open mouth faces center
 * pitch/pool (`-side * +X`), normalizes width, grounds `min.y` to `groundY`, and seats the
 * front posts squarely on `goalLineX`.
 */
function normalizeAndOrientGoalGLB(
  rawScene: THREE.Object3D,
  opts: {
    side: -1 | 1;
    targetWidth: number;
    targetHeightMax: number;
    groundY: number;
    goalLineX: number;
  }
): THREE.Group {
  const { mouthIsX, widthSpan, heightSpan, backSign } = detectGoalOrientationMeta(rawScene);
  const wrapper = new THREE.Group();
  const pivot = new THREE.Group();
  const clone = rawScene.clone(true);
  pivot.add(clone);

  // Compute Y rotation so the back of the net points OUTWARD (`opts.side * +X`) and mouth opens INWARD (`-opts.side * +X`)
  let rotY = 0;
  if (mouthIsX) {
    // Back of net is along (0, 0, backSign).
    // Rotating by +PI/2 sends +Z -> +X; rotating by -PI/2 sends +Z -> -X.
    rotY = opts.side * backSign > 0 ? Math.PI / 2 : -Math.PI / 2;
  } else {
    // Back of net is along (backSign, 0, 0).
    rotY = opts.side * backSign > 0 ? 0 : Math.PI;
  }

  let scale = opts.targetWidth / widthSpan;
  if (heightSpan * scale > opts.targetHeightMax) {
    scale = opts.targetHeightMax / heightSpan;
  }

  pivot.scale.setScalar(scale);
  pivot.rotation.y = rotY;
  pivot.updateMatrixWorld(true);

  const orientedBox = new THREE.Box3().setFromObject(pivot);
  const orientedCenter = orientedBox.getCenter(new THREE.Vector3());

  // Seat bottom flush on groundY, center Z on 0, and align front goal posts squarely on goalLineX!
  const frontEdgeX = opts.side > 0 ? orientedBox.min.x : orientedBox.max.x;
  pivot.position.x += opts.goalLineX - frontEdgeX;
  pivot.position.y += opts.groundY - orientedBox.min.y;
  pivot.position.z -= orientedCenter.z;

  wrapper.add(pivot);
  return wrapper;
}

function detectHoopOrientationMeta(rawScene: THREE.Object3D): HoopOrientationMeta {
  const cached = hoopOrientationCache.get(rawScene.uuid);
  if (cached) return cached;

  rawScene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(rawScene);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawH = Math.max(0.1, rawSize.y);

  // Split vertices into low mobile base (y < 36% H) vs high backboard/rim overhang (y > 65% H)
  let lowX = 0;
  let lowZ = 0;
  let lowN = 0;
  let highX = 0;
  let highZ = 0;
  let highN = 0;
  const v = new THREE.Vector3();
  const lowThresh = rawBox.min.y + rawH * 0.36;
  const highThresh = rawBox.min.y + rawH * 0.65;

  rawScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    const stride = Math.max(1, Math.floor(pos.count / 220));
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (v.y <= lowThresh) {
        lowX += v.x;
        lowZ += v.z;
        lowN++;
      } else if (v.y >= highThresh) {
        highX += v.x;
        highZ += v.z;
        highN++;
      }
    }
  });

  const dx = lowN > 0 && highN > 0 ? highX / highN - lowX / lowN : 0;
  const dz = lowN > 0 && highN > 0 ? highZ / highN - lowZ / lowN : 1;
  const meta: HoopOrientationMeta = { dx, dz, rawH };
  hoopOrientationCache.set(rawScene.uuid, meta);
  return meta;
}

/**
 * Automatically detects the overhanging rim/backboard direction relative to the weighted stanchion base,
 * rotates `basketball-hoop-stanchion.glb` so the hoop faces strictly inward toward center court (-side * +X),
 * scales cleanly to pro height (~4.05m), grounds min.y = 0, and aligns the front rim edge at rimX!
 */
function normalizeAndOrientHoopGLB(
  rawScene: THREE.Object3D,
  opts: {
    side: -1 | 1;
    targetHeight: number;
    rimCenterX: number;
  }
): THREE.Group {
  const { dx, dz, rawH } = detectHoopOrientationMeta(rawScene);
  const wrapper = new THREE.Group();
  const clone = rawScene.clone(true);

  // Desired overhang vector in world space points INWARD toward center court: (-opts.side, 0)
  let rotY = 0;
  if (Math.abs(dx) >= Math.abs(dz)) {
    const overhangSignX = dx >= 0 ? 1 : -1;
    rotY = overhangSignX === -opts.side ? 0 : Math.PI;
  } else {
    const overhangSignZ = dz >= 0 ? 1 : -1;
    // Rotating +Z by +PI/2 -> +X; by -PI/2 -> -X
    rotY = overhangSignZ * -opts.side > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  const scale = opts.targetHeight / rawH;
  clone.scale.setScalar(scale);
  clone.rotation.y = rotY;
  clone.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clone);
  const center = box.getCenter(new THREE.Vector3());

  // Front-most tip of the rim sits ~0.42m in front of the rim center
  const courtTipX = opts.side > 0 ? box.min.x : box.max.x;
  const desiredTipX = opts.rimCenterX - opts.side * 0.42;
  clone.position.x += desiredTipX - courtTipX;
  clone.position.y -= box.min.y;
  clone.position.z -= center.z;

  wrapper.add(clone);
  return wrapper;
}

/**
 * Builds crisp square-mesh procedural Football / Handball / Water Polo goal frames (ZERO diagonal wireframes!)
 * and automatically swaps in real artist-modeled `.glb` goals from `/models/stadiums/` when present.
 */
export function mountSportGoals3D(opts: {
  sportId: 'football' | 'womens_football' | 'handball' | 'water_polo';
  halfLen: number;
  isDisposed: () => boolean;
}): StadiumFixtureHandle {
  const { sportId, halfLen, isDisposed } = opts;
  const group = new THREE.Group();
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  const isFootball = sportId === 'football' || sportId === 'womens_football';
  const isHandball = sportId === 'handball';
  const isWaterPolo = sportId === 'water_polo';

  const goalW = isFootball ? 5.6 : isHandball ? 3.15 : 3.0;
  const goalH = isFootball ? 2.48 : isHandball ? 2.05 : 1.28;
  const goalD = isFootball ? 1.75 : isHandball ? 1.15 : 1.05;
  const goalLineXAbs = halfLen - (isWaterPolo ? 1.0 : 0.12);

  const netTex = createSquareNetTexture(isFootball ? 28 : 20, isFootball ? 14 : 10);
  const netMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
    alphaTest: 0.08,
  });
  const whitePostMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.32,
  });
  const strutMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.72,
  });
  const redAccentMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.32,
  });
  disposables.push(netMat, whitePostMat, strutMat, redAccentMat);

  let postMat: THREE.Material = whitePostMat;
  if (isHandball) {
    const stripeTex = createHandballPostTexture();
    const stripeMat = new THREE.MeshStandardMaterial({
      map: stripeTex,
      roughness: 0.32,
      metalness: 0.18,
    });
    disposables.push(stripeMat);
    postMat = stripeMat;
  }

  const fallbackHolder = new THREE.Group();
  group.add(fallbackHolder);

  for (const side of [-1, 1] as const) {
    const frame = new THREE.Group();
    const postR = isFootball ? 0.08 : 0.065;
    const postGeo = isHandball
      ? new THREE.BoxGeometry(0.1, goalH, 0.1)
      : new THREE.CylinderGeometry(postR, postR, goalH, 12);
    const barGeo = isHandball
      ? new THREE.BoxGeometry(0.1, goalW + 0.1, 0.1)
      : new THREE.CylinderGeometry(postR, postR, goalW + postR * 2, 12);
    disposables.push(postGeo, barGeo);

    const postL = new THREE.Mesh(postGeo, postMat);
    postL.position.set(0, goalH / 2, -goalW / 2);
    const postRMesh = new THREE.Mesh(postGeo, postMat);
    postRMesh.position.set(0, goalH / 2, goalW / 2);
    const bar = new THREE.Mesh(barGeo, postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0, goalH, 0);
    frame.add(postL, postRMesh, bar);

    // Rear angled support stanchions & grounded back frame
    const backBarGeo = new THREE.CylinderGeometry(0.042, 0.042, goalW, 8);
    const depthStrutGeo = new THREE.CylinderGeometry(0.036, 0.036, goalD, 8);
    const diagLen = Math.hypot(goalD * 0.92, goalH * 0.92);
    const diagGeo = new THREE.CylinderGeometry(0.032, 0.032, diagLen, 8);
    disposables.push(backBarGeo, depthStrutGeo, diagGeo);

    const backGroundBar = new THREE.Mesh(backBarGeo, isWaterPolo ? whitePostMat : strutMat);
    backGroundBar.rotation.x = Math.PI / 2;
    backGroundBar.position.set(side * goalD, 0.045, 0);
    const backTopBar = new THREE.Mesh(backBarGeo, isWaterPolo ? whitePostMat : strutMat);
    backTopBar.rotation.x = Math.PI / 2;
    backTopBar.position.set(side * goalD * 0.84, goalH - 0.04, 0);
    frame.add(backGroundBar, backTopBar);

    for (const zSign of [-1, 1]) {
      const zPos = zSign * (goalW * 0.5);
      const topStrut = new THREE.Mesh(depthStrutGeo, isWaterPolo ? whitePostMat : strutMat);
      topStrut.rotation.z = Math.PI / 2;
      topStrut.position.set(side * goalD * 0.44, goalH - 0.04, zPos);
      const lowStrut = new THREE.Mesh(depthStrutGeo, isWaterPolo ? whitePostMat : strutMat);
      lowStrut.rotation.z = Math.PI / 2;
      lowStrut.position.set(side * goalD * 0.5, 0.045, zPos);
      const diag = new THREE.Mesh(diagGeo, isWaterPolo ? whitePostMat : strutMat);
      diag.position.set(side * goalD * 0.9, goalH * 0.5, zPos);
      diag.rotation.z = side * 0.14;
      frame.add(topStrut, lowStrut, diag);
    }

    // Crisp square-mesh white netting (back, top, left, right — ZERO diagonal wireframe!)
    const backNetGeo = new THREE.PlaneGeometry(goalW * 0.98, goalH * 0.96);
    const topNetGeo = new THREE.PlaneGeometry(goalD * 0.88, goalW * 0.98);
    const sideNetGeo = new THREE.PlaneGeometry(goalD * 0.94, goalH * 0.96);
    disposables.push(backNetGeo, topNetGeo, sideNetGeo);

    const backPanel = new THREE.Mesh(backNetGeo, netMat);
    backPanel.rotation.y = Math.PI / 2;
    backPanel.position.set(side * goalD * 0.92, goalH * 0.5, 0);
    const topPanel = new THREE.Mesh(topNetGeo, netMat);
    topPanel.rotation.x = -Math.PI / 2;
    topPanel.position.set(side * goalD * 0.44, goalH - 0.02, 0);
    const sideNetL = new THREE.Mesh(sideNetGeo, netMat);
    sideNetL.position.set(side * goalD * 0.48, goalH * 0.5, -goalW * 0.49);
    const sideNetR = sideNetL.clone();
    sideNetR.position.z = goalW * 0.49;
    frame.add(backPanel, topPanel, sideNetL, sideNetR);

    if (isWaterPolo) {
      // Sleek FINA floating buoyancy pontoons with red end-caps right on the waterline!
      const pontoonGeo = new THREE.BoxGeometry(goalD + 0.35, 0.14, 0.22);
      const backFloatGeo = new THREE.BoxGeometry(0.18, 0.14, goalW + 0.24);
      const tipGeo = new THREE.BoxGeometry(0.24, 0.15, 0.24);
      disposables.push(pontoonGeo, backFloatGeo, tipGeo);
      for (const zSign of [-1, 1]) {
        const zPos = zSign * (goalW * 0.5);
        const pontoon = new THREE.Mesh(pontoonGeo, whitePostMat);
        pontoon.position.set(side * (goalD * 0.5), 0.03, zPos);
        const tip = new THREE.Mesh(tipGeo, redAccentMat);
        tip.position.set(side * (goalD + 0.14), 0.03, zPos);
        frame.add(pontoon, tip);
      }
      const backFloat = new THREE.Mesh(backFloatGeo, whitePostMat);
      backFloat.position.set(side * (goalD + 0.1), 0.03, 0);
      frame.add(backFloat);
    }

    frame.position.x = side * goalLineXAbs;
    fallbackHolder.add(frame);
  }

  // Auto-upgrade to user's real artist-modeled GLB when present on disk (`soccer-goal.glb` / `waterpolo-goal.glb`)
  const glbUrl = isFootball
    ? STADIUM_FIXTURE_PATHS.soccerGoal
    : isWaterPolo
      ? STADIUM_FIXTURE_PATHS.waterpoloGoal
      : null;

  if (glbUrl) {
    void loadCachedGLB(glbUrl).then((gltf) => {
      if (isDisposed() || !gltf) return;
      fallbackHolder.visible = false;
      for (const side of [-1, 1] as const) {
        const realGoal = normalizeAndOrientGoalGLB(gltf.scene, {
          side,
          targetWidth: goalW,
          targetHeightMax: goalH * 1.15,
          groundY: isWaterPolo ? -0.04 : 0,
          goalLineX: side * goalLineXAbs,
        });
        group.add(realGoal);
      }
    });
  }

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Builds pro NBA/EuroLeague hydraulic mobile Basketball Hoop Stanchions (with club-colored padded base,
 * angled boom arm, tempered-glass shooter's backboard, square-mesh net & 24s shot clock),
 * automatically upgrading to `/models/stadiums/basketball-hoop-stanchion.glb` when present!
 */
export function mountBasketballHoops3D(opts: {
  halfLen: number;
  homeColor: string;
  isDisposed: () => boolean;
}): StadiumFixtureHandle {
  const { halfLen, homeColor, isDisposed } = opts;
  const group = new THREE.Group();
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  const fallbackHolder = new THREE.Group();
  group.add(fallbackHolder);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.34, metalness: 0.72 });
  const padMat = new THREE.MeshStandardMaterial({ color: homeColor, roughness: 0.48, metalness: 0.08 });
  const darkPadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.56, metalness: 0.12 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.25, metalness: 0.65 });
  const clockBoxMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.4, metalness: 0.6 });
  const clockGlowMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const boardTex = createBackboardTexture();
  const boardMat = new THREE.MeshStandardMaterial({
    map: boardTex,
    transparent: true,
    opacity: 0.88,
    roughness: 0.12,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const netTex = createSquareNetTexture(14, 8);
  const hoopNetMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    alphaTest: 0.08,
  });
  disposables.push(
    steelMat,
    padMat,
    darkPadMat,
    rimMat,
    clockBoxMat,
    clockGlowMat,
    boardMat,
    hoopNetMat
  );

  // Shared geometries across both hoops
  const baseGeo = new THREE.BoxGeometry(1.75, 0.96, 1.15);
  const frontPadGeo = new THREE.BoxGeometry(0.18, 1.38, 1.12);
  const mastGeo = new THREE.BoxGeometry(0.28, 2.35, 0.28);
  const boomGeo = new THREE.BoxGeometry(2.15, 0.24, 0.24);
  const braceGeo = new THREE.BoxGeometry(1.75, 0.1, 0.1);
  const boardGeo = new THREE.BoxGeometry(0.08, 1.38, 2.25);
  const boardBotPadGeo = new THREE.BoxGeometry(0.14, 0.1, 2.28);
  const rimGeo = new THREE.TorusGeometry(0.42, 0.042, 12, 28);
  const flangeGeo = new THREE.BoxGeometry(0.16, 0.14, 0.22);
  const netConeGeo = new THREE.CylinderGeometry(0.4, 0.22, 0.62, 16, 1, true);
  const clockGeo = new THREE.BoxGeometry(0.32, 0.48, 0.62);
  const clockFaceGeo = new THREE.PlaneGeometry(0.5, 0.34);
  disposables.push(
    baseGeo,
    frontPadGeo,
    mastGeo,
    boomGeo,
    braceGeo,
    boardGeo,
    boardBotPadGeo,
    rimGeo,
    flangeGeo,
    netConeGeo,
    clockGeo,
    clockFaceGeo
  );

  for (const side of [-1, 1] as const) {
    const hoop = new THREE.Group();
    const boardX = side * (halfLen - 1.2);
    const rimX = side * (halfLen - 1.75);
    const baseX = side * (halfLen + 0.62);

    // Heavy padded hydraulic mobile base sitting behind the baseline
    const base = new THREE.Mesh(baseGeo, padMat);
    base.position.set(baseX, 0.48, 0);
    const frontPad = new THREE.Mesh(frontPadGeo, darkPadMat);
    frontPad.position.set(baseX - side * 0.88, 0.72, 0);

    // Angled hydraulic mast + cantilevered overhead boom arm + support strut
    const mast = new THREE.Mesh(mastGeo, steelMat);
    mast.position.set(baseX - side * 0.25, 1.98, 0);
    mast.rotation.z = side * 0.22;

    const boom = new THREE.Mesh(boomGeo, steelMat);
    boom.position.set((baseX + boardX) * 0.5 + side * 0.15, 3.22, 0);
    boom.rotation.z = side * 0.18;

    const brace = new THREE.Mesh(braceGeo, darkPadMat);
    brace.position.set((baseX + boardX) * 0.5 + side * 0.1, 2.72, 0);
    brace.rotation.z = -side * 0.32;

    // Tempered-glass backboard + protective bottom safety padding
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(boardX, 3.62, 0);
    const boardBotPad = new THREE.Mesh(boardBotPadGeo, darkPadMat);
    boardBotPad.position.set(boardX, 2.93, 0);

    // Breakaway orange steel rim + flange + crisp square-mesh white net
    const flange = new THREE.Mesh(flangeGeo, rimMat);
    flange.position.set(boardX - side * 0.1, 3.15, 0);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(rimX, 3.15, 0);
    const netCone = new THREE.Mesh(netConeGeo, hoopNetMat);
    netCone.position.set(rimX, 2.83, 0);

    // 24-second shot clock mounted above the backboard
    const clock = new THREE.Mesh(clockGeo, clockBoxMat);
    clock.position.set(boardX + side * 0.18, 4.62, 0);
    const clockFace = new THREE.Mesh(clockFaceGeo, clockGlowMat);
    clockFace.position.set(boardX + side * 0.01, 4.62, 0);
    clockFace.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;

    hoop.add(base, frontPad, mast, boom, brace, board, boardBotPad, flange, rim, netCone, clock, clockFace);
    fallbackHolder.add(hoop);
  }

  // Auto-upgrade to user's real artist-modeled `basketball-hoop-stanchion.glb` when present!
  void loadCachedGLB(STADIUM_FIXTURE_PATHS.basketballHoop).then((gltf) => {
    if (isDisposed() || !gltf) return;
    fallbackHolder.visible = false;
    for (const side of [-1, 1] as const) {
      const realHoop = normalizeAndOrientHoopGLB(gltf.scene, {
        side,
        targetHeight: 4.15,
        rimCenterX: side * (halfLen - 1.75),
      });
      group.add(realHoop);
    }
  });

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Mounts the real artist-modeled `/models/stadiums/jumbotron.glb` high above center court
 * (caller toggles `.visible = isEndzoneCam` so it NEVER obstructs Broadcast or Tactical views!).
 */
export function mountArenaJumbotron3D(opts: {
  isDisposed: () => boolean;
}): StadiumFixtureHandle {
  const { isDisposed } = opts;
  const group = new THREE.Group();
  group.position.set(0, 14.2, 0);
  // Start hidden until Endzone camera activates so it never blocks Broadcast/Tactical sightlines
  group.visible = false;

  void loadCachedGLB(STADIUM_FIXTURE_PATHS.jumbotron).then((gltf) => {
    if (isDisposed() || !gltf) return;
    const clone = gltf.scene.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = box.getSize(new THREE.Vector3());
    const maxHoriz = Math.max(0.1, size.x, size.z);
    const scale = 4.6 / maxHoriz;
    clone.scale.setScalar(scale);
    clone.updateMatrixWorld(true);
    const nBox = new THREE.Box3().setFromObject(clone);
    const nCenter = nBox.getCenter(new THREE.Vector3());
    clone.position.sub(nCenter);
    group.add(clone);
  });

  return {
    group,
    dispose: () => {
      // Cached GLB meshes are shared via loadCachedGLB — never destroy shared buffers here
    },
  };
}
