import * as THREE from 'three';
import type { SportId } from '../types/game';
import {
  BAKED_SET_PATHS,
  bindClipToSkeleton,
  findBestClip,
  instantiateNormalizedPlayer,
  loadCachedGLB,
  loadSharedAnimationClips,
} from './playerAssetManager';
import { markSharedAsset } from './renderCore';

export interface BaySeatSlot {
  /** Local coordinates inside a single bay template */
  lx: number;
  ly: number;
  lz: number;
}

export interface PlacedBayTransform {
  sideKey: 'north' | 'south' | 'west' | 'east';
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface GrandstandLayoutData {
  bays: PlacedBayTransform[];
  seatSlots: BaySeatSlot[];
  bayWidth: number;
  bayDepth: number;
}

export interface Crowd3DHandle {
  group: THREE.Group;
  sides: {
    north: THREE.Group;
    south: THREE.Group;
    west: THREE.Group;
    east: THREE.Group;
  };
  update: (sec: number, dt: number) => void;
  triggerReaction: (intensity?: number) => void;
  dispose: () => void;
}

export interface GrandstandMountResult {
  group: THREE.Group;
  sides: {
    north: THREE.Group;
    south: THREE.Group;
    west: THREE.Group;
    east: THREE.Group;
  };
  loaded: Promise<boolean>;
  /** Resolves with exact stitched bay transforms & geometry-sampled seat slots (or null if unavailable). */
  layout: Promise<GrandstandLayoutData | null>;
  dispose: () => void;
}

/**
 * Inspects a grandstand model's vertex distribution along its depth axis (Z) and returns
 * `true` if the front (lower-height seating rows) is facing -Z so we can rotate it 180°
 * to guarantee the seats ALWAYS face +Z (toward the pitch & broadcast camera!).
 */
function shouldFlipGrandstandToFacePlusZ(root: THREE.Object3D): boolean {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const midZ = (box.min.z + box.max.z) * 0.5;
  let posYSum = 0;
  let posCount = 0;
  let negYSum = 0;
  let negCount = 0;
  const v = new THREE.Vector3();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (v.z >= midZ) {
        posYSum += v.y;
        posCount++;
      } else {
        negYSum += v.y;
        negCount++;
      }
    }
  });

  if (posCount === 0 || negCount === 0) return false;
  return negYSum / negCount < posYSum / posCount;
}

/**
 * Samples the actual 3D vertices of ONE normalized grandstand bay (`wrapper`) to extract
 * exact seat-tier `(lx, ly, lz)` positions while automatically excluding:
 *  - The staircase aisle (lower vertex density / missing molded seat shells)
 *  - Roof pillars & front glass barriers
 *  - Empty back wall above the top seating row
 */
function sampleSeatSlotsFromBayGeometry(
  bayTemplate: THREE.Group,
  widthX: number,
  depthZ: number,
  heightY: number,
  targetRows: number
): BaySeatSlot[] {
  bayTemplate.updateMatrixWorld(true);

  const nx = 22;
  const nz = 18;
  const minX = -widthX * 0.5;
  const minZ = -depthZ * 0.5;
  const cellMaxY = new Float32Array(nx * nz).fill(-999);
  const colVertCount = new Int32Array(nx);
  const v = new THREE.Vector3();

  // Only inspect vertices inside the clear seating bowl (strictly below the roof canopy overhang!)
  const seatMinY = heightY * 0.06;
  const seatMaxY = heightY * 0.54;

  bayTemplate.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 12000));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (v.y < seatMinY || v.y > seatMaxY) continue;
      const ix = Math.floor(((v.x - minX) / widthX) * nx);
      const iz = Math.floor(((v.z - minZ) / depthZ) * nz);
      if (ix < 0 || ix >= nx || iz < 0 || iz >= nz) continue;
      const idx = iz * nx + ix;
      colVertCount[ix]++;
      if (v.y > cellMaxY[idx]) cellMaxY[idx] = v.y;
    }
  });

  // Detect staircase aisle columns: molded seat columns have dramatically higher vertex counts
  // than flat concrete stairwell steps!
  const sortedCols = Array.from(colVertCount).filter((c) => c > 0).sort((a, b) => a - b);
  const medianCol = sortedCols.length > 0 ? sortedCols[Math.floor(sortedCols.length * 0.55)] : 1;
  const isSeatCol = new Array<boolean>(nx).fill(false);
  for (let ix = 1; ix < nx - 1; ix++) {
    isSeatCol[ix] = colVertCount[ix] >= medianCol * 0.52;
  }

  // Compute median top-surface height per depth slice `iz` (iz=0 is back/-Z, iz=nz-1 is front/+Z)
  const sliceMedianY = new Float32Array(nz).fill(-999);
  for (let iz = 0; iz < nz; iz++) {
    const ys: number[] = [];
    for (let ix = 1; ix < nx - 1; ix++) {
      if (!isSeatCol[ix]) continue;
      const y = cellMaxY[iz * nx + ix];
      if (y > -100) ys.push(y);
    }
    if (ys.length >= 3) {
      ys.sort((a, b) => a - b);
      sliceMedianY[iz] = ys[Math.floor(ys.length * 0.5)];
    }
  }

  // Keep valid stepped seating depth slices (skip front glass barrier & back rows under roof canopy)
  const validSlices: { iz: number; lz: number; y: number }[] = [];
  for (let iz = 3; iz <= nz - 3; iz++) {
    const y = sliceMedianY[iz];
    if (y > seatMinY && y < seatMaxY * 0.92) {
      const lz = minZ + ((iz + 0.5) / nz) * depthZ;
      validSlices.push({ iz, lz, y });
    }
  }

  if (validSlices.length === 0) {
    // Clean geometric fallback inside exact bay bounds
    const fallback: BaySeatSlot[] = [];
    for (let r = 0; r < targetRows; r++) {
      const u = (r + 0.5) / Math.max(1, targetRows);
      const lz = depthZ * 0.34 - u * (depthZ * 0.58);
      const ly = heightY * (0.10 + u * 0.36);
      for (let c = 0; c < 8; c++) {
        const lx = -widthX * 0.42 + (c / 7) * (widthX * 0.72);
        fallback.push({ lx, ly, lz });
      }
    }
    return fallback;
  }

  // Pick up to `targetRows` evenly spaced seating tiers from front (+Z) to back (-Z)
  validSlices.sort((a, b) => b.lz - a.lz); // Front row first
  const chosenSlices: typeof validSlices = [];
  const desired = Math.min(targetRows, validSlices.length);
  for (let r = 0; r < desired; r++) {
    const pickIdx = Math.min(
      validSlices.length - 1,
      Math.round((r / Math.max(1, desired - 1)) * (validSlices.length - 1))
    );
    const sl = validSlices[pickIdx];
    if (!chosenSlices.some((c) => c.iz === sl.iz)) {
      chosenSlices.push(sl);
    }
  }

  // Build seat slots inside valid (non-stairwell) columns with natural shoulder breathing room
  const slots: BaySeatSlot[] = [];
  const seatCols: number[] = [];
  for (let ix = 1; ix < nx - 1; ix++) {
    if (isSeatCol[ix]) seatCols.push(ix);
  }
  const strideX = Math.max(1, Math.round(seatCols.length / 9));

  for (let r = 0; r < chosenSlices.length; r++) {
    const sl = chosenSlices[r];
    for (let ci = 0; ci < seatCols.length; ci += strideX) {
      const ix = seatCols[ci];
      const cellY = cellMaxY[sl.iz * nx + ix];
      const baseY = cellY > seatMinY && Math.abs(cellY - sl.y) < 0.7 ? cellY : sl.y;
      const lx = minX + ((ix + 0.5) / nx) * widthX;
      // Ground feet cleanly inside the seat step so fans never float or clip through the roof canopy
      const ly = Math.max(0.08, baseY - 0.34);
      slots.push({ lx, ly, lz: sl.lz + 0.16 });
    }
  }

  return slots;
}

/**
 * Prepares ONE modular grandstand bay scaled uniformly to true human-seat proportions
 * (`baySpanX` ~8.2–9.4m so each individual seat is ~0.72m wide, realistic next to 1.8m humans!)
 * and applies rich club-colored stadium seat tinting to the seating rows while keeping
 * concrete risers dark slate and roof beams architectural steel.
 */
function buildSingleHumanScaleBay(
  rawScene: THREE.Object3D,
  baySpanX: number,
  maxHeightY: number,
  clubPrimary: string,
  disposables: THREE.Material[]
): { template: THREE.Group; widthX: number; depthZ: number; heightY: number } {
  const wrapper = new THREE.Group();
  const inner = rawScene.clone(true);
  wrapper.add(inner);

  wrapper.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(inner);
  const size = new THREE.Vector3();
  box.getSize(size);

  // Align longest horizontal axis along X
  if (size.z > size.x * 1.15) {
    inner.rotation.y = Math.PI / 2;
    wrapper.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(inner);
    box.getSize(size);
  }

  // Auto-orient front seating rows toward +Z
  if (shouldFlipGrandstandToFacePlusZ(inner)) {
    inner.rotation.y += Math.PI;
    wrapper.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(inner);
    box.getSize(size);
  }

  const center = new THREE.Vector3();
  box.getCenter(center);
  inner.position.set(-center.x, -box.min.y, -center.z);

  const safeX = Math.max(0.1, size.x);
  const safeY = Math.max(0.1, size.y);
  // Strict uniform human-seat scaling so seats & stairs stay realistic 1:1 proportions!
  const uniformScale = Math.min(baySpanX / safeX, maxHeightY / safeY);
  wrapper.scale.setScalar(uniformScale);
  wrapper.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);

  // Deep club-colored stadium seat plastic (rich navy/club-tinted matte so bright jerseys pop!)
  const clubSeatColor = new THREE.Color(clubPrimary)
    .lerp(new THREE.Color('#0F172A'), 0.56);
  const darkSlateConcrete = new THREE.Color('#1E293B');

  const clonedMats = new Map<string, THREE.Material>();
  const meshBox = new THREE.Box3();
  const meshCenter = new THREE.Vector3();

  wrapper.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    m.frustumCulled = false;

    meshBox.setFromObject(m);
    meshBox.getCenter(meshCenter);
    const nameLower = `${m.name} ${m.parent?.name ?? ''}`.toLowerCase();
    const isRoofBand = meshBox.min.y > finalSize.y * 0.62 || /roof|truss|beam|canopy|pillar|column/.test(nameLower);
    const isSeatNamed = /seat|chair|bench|bleacher/.test(nameLower);
    const isInSeatingBand = !isRoofBand && meshCenter.y > finalSize.y * 0.08 && meshCenter.y < finalSize.y * 0.68;

    const origMats = Array.isArray(m.material) ? m.material : [m.material];
    const nextMats = origMats.map((mat) => {
      const matNameLower = (mat.name ?? '').toLowerCase();
      const isSeatMat = isSeatNamed || /seat|chair|plastic/.test(matNameLower);
      const roleKey = isRoofBand
        ? 'roof'
        : isSeatMat
          ? 'seat'
          : isInSeatingBand
            ? 'seating_band'
            : 'concrete';
      const cacheKey = `${mat.uuid}_${roleKey}`;
      const cached = clonedMats.get(cacheKey);
      if (cached) return cached;

      if (mat instanceof THREE.MeshStandardMaterial) {
        const toned = mat.clone();
        const lum = toned.color.r * 0.299 + toned.color.g * 0.587 + toned.color.b * 0.114;

        if (roleKey === 'roof') {
          // Architectural brushed steel roof canopy & rafters
          toned.color.multiplyScalar(lum > 0.5 ? 0.52 : 0.72);
          toned.roughness = 0.48;
          toned.metalness = 0.42;
        } else if (roleKey === 'seat' || (roleKey === 'seating_band' && lum > 0.54)) {
          // Rich club-colored molded stadium seats!
          toned.color.copy(clubSeatColor);
          toned.roughness = 0.64;
          toned.metalness = 0.08;
        } else {
          // Dark architectural concrete risers & stairs
          toned.color.lerp(darkSlateConcrete, 0.55);
          toned.color.multiplyScalar(0.72);
          toned.roughness = 0.88;
          toned.metalness = 0.06;
        }

        clonedMats.set(cacheKey, toned);
        disposables.push(toned);
        return toned;
      }
      return mat;
    });
    m.material = Array.isArray(m.material) ? nextMats : nextMats[0];
  });

  return {
    template: wrapper,
    widthX: Math.max(1, finalSize.x),
    depthZ: Math.max(1, finalSize.z),
    heightY: Math.max(1, finalSize.y),
  };
}

/**
 * Stitches human-scale grandstand bays cleanly edge-to-edge along a side and records
 * every bay's exact world transform so 3D spectators snap 1:1 onto the real seats!
 */
function stitchBayRow(
  bayTemplate: THREE.Group,
  bayWidth: number,
  totalSpan: number,
  sideKey: 'north' | 'south' | 'west' | 'east',
  rowOffsetX: number,
  rowOffsetZ: number,
  rotY: number,
  placedOut: PlacedBayTransform[]
): THREE.Group {
  const row = new THREE.Group();
  row.position.set(rowOffsetX, 0, rowOffsetZ);
  row.rotation.y = rotY;

  const count = Math.max(3, Math.ceil(totalSpan / Math.max(2, bayWidth)));
  const spacing = bayWidth * 0.992; // Tiny overlap eliminates hairline seams between bays
  const startX = -((count - 1) * spacing) * 0.5;
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);

  for (let i = 0; i < count; i++) {
    const localX = startX + i * spacing;
    const clone = bayTemplate.clone(true);
    clone.position.x = localX;
    row.add(clone);

    placedOut.push({
      sideKey,
      x: rowOffsetX + localX * cosR,
      y: 0,
      z: rowOffsetZ - localX * sinR,
      rotY,
    });
  }
  return row;
}

/**
 * Loads real artist-modeled 3D grandstands / venues and stitches multiple human-scale bays
 * seamlessly around ALL 4 SIDES (`north` -Z, `south` +Z, `west` -X, `east` +X).
 * Tints seating rows in rich club colors and exposes exact sampled seat coordinates via `layout`
 * so the 3D instanced crowd aligns 1:1 with the real seats and avoids stairwells & roof gaps!
 */
export function mountReal3DGrandstands(params: {
  sportId: SportId | 'pvp';
  halfL: number;
  halfW: number;
  clubPrimary: string;
  includeSides?: boolean;
  includeSouth?: boolean;
  standGap?: number;
  targetCrowdRows?: number;
}): GrandstandMountResult {
  const {
    sportId,
    halfL,
    halfW,
    clubPrimary,
    includeSides = true,
    includeSouth = false,
    standGap = 2.4,
    targetCrowdRows = 8,
  } = params;
  const group = new THREE.Group();
  const sides = {
    north: new THREE.Group(),
    south: new THREE.Group(),
    west: new THREE.Group(),
    east: new THREE.Group(),
  };
  group.add(sides.north, sides.south, sides.west, sides.east);

  const isIndoor =
    sportId === 'basketball' ||
    sportId === 'handball' ||
    sportId === 'volleyball' ||
    sportId === 'ice_hockey' ||
    sportId === 'water_polo';
  const isPool = sportId === 'water_polo';

  let disposed = false;
  const disposables: THREE.Material[] = [];

  const preparedPath = isPool
    ? BAKED_SET_PATHS.venueAquatic
    : isIndoor
      ? BAKED_SET_PATHS.venueIndoor
      : BAKED_SET_PATHS.venueOutdoor;

  const modularPath = isIndoor
    ? BAKED_SET_PATHS.indoorGrandstand
    : BAKED_SET_PATHS.stadiumGrandstand;

  let resolveLayout!: (data: GrandstandLayoutData | null) => void;
  const layout = new Promise<GrandstandLayoutData | null>((res) => {
    resolveLayout = res;
  });

  const loaded = (async () => {
    // Priority 1: Prepared full venue GLB from `scripts/blender/prepare_venue_glb.py`
    const prepared = await loadCachedGLB(preparedPath);
    if (disposed) {
      resolveLayout(null);
      return false;
    }
    if (prepared) {
      const shell = prepared.scene.clone(true);
      const refHalfL = isPool ? 15 : isIndoor ? 17 : 28;
      const refHalfW = isPool ? 10 : isIndoor ? 10 : 18;
      shell.scale.set(
        halfL / refHalfL,
        Math.min(1.15, Math.max(0.75, halfW / refHalfW)),
        halfW / refHalfW
      );
      sides.north.add(shell);
      resolveLayout(null);
      return true;
    }

    // Priority 2: Stitch multiple human-scale modular bays from `public/models/stadiums/`!
    const modular = await loadCachedGLB(modularPath);
    if (disposed || !modular) {
      resolveLayout(null);
      return false;
    }

    // True architectural human-scale bay proportions (10 rows + roof clearance for ~2.0–2.3m fans!)
    const baySpanX = isIndoor ? 10.6 : 11.8;
    const maxBayHeight = isIndoor ? 7.4 : 8.4;
    const bay = buildSingleHumanScaleBay(
      modular.scene,
      baySpanX,
      maxBayHeight,
      clubPrimary,
      disposables
    );

    const seatSlots = sampleSeatSlotsFromBayGeometry(
      bay.template,
      bay.widthX,
      bay.depthZ,
      bay.heightY,
      targetCrowdRows
    );

    const farSpan = halfL * 2 + 8;
    const sideSpan = halfW * 2 + 6;
    const offsetZ = halfW + bay.depthZ * 0.5 + standGap;
    const offsetX = halfL + bay.depthZ * 0.5 + standGap;
    const placedBays: PlacedBayTransform[] = [];

    // North (-Z, facing +Z)
    sides.north.add(
      stitchBayRow(bay.template, bay.widthX, farSpan, 'north', 0, -offsetZ, 0, placedBays)
    );

    // South (+Z, facing -Z — shown cleanly in Endzone camera, hidden in Broadcast camera!)
    if (includeSouth) {
      sides.south.add(
        stitchBayRow(bay.template, bay.widthX, farSpan, 'south', 0, offsetZ, Math.PI, placedBays)
      );
    }

    // West (-X, facing +X) & East (+X, facing -X)
    if (includeSides) {
      sides.west.add(
        stitchBayRow(bay.template, bay.widthX, sideSpan, 'west', -offsetX, 0, Math.PI / 2, placedBays)
      );
      sides.east.add(
        stitchBayRow(bay.template, bay.widthX, sideSpan, 'east', offsetX, 0, -Math.PI / 2, placedBays)
      );
    }

    resolveLayout({
      bays: placedBays,
      seatSlots,
      bayWidth: bay.widthX,
      bayDepth: bay.depthZ,
    });
    return true;
  })();

  return {
    group,
    sides,
    loaded,
    layout,
    dispose: () => {
      disposed = true;
      for (const m of disposables) m.dispose();
    },
  };
}

interface ExtractedFanPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  tintable: boolean;
}

/**
 * Builds a clean, anatomically proportioned 3D human spectator (head, hair, neck, tapered jersey torso,
 * posed cheering/clapping/watching arms, shorts & legs) used ONLY if a crowd-fan `.glb` is missing
 * or contains no valid human-proportioned mesh. Never spheres, never pills.
 */
function buildFallbackHumanFanParts(
  poseIdx: number,
  targetHeight: number
): ExtractedFanPart[] {
  const s = targetHeight / 1.82;
  const mergeStatic = (meshes: THREE.Mesh[]): THREE.BufferGeometry => {
    let total = 0;
    const geos: THREE.BufferGeometry[] = [];
    for (const m of meshes) {
      m.updateMatrixWorld(true);
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      total += g.getAttribute('position').count;
      geos.push(g);
    }
    const posArr = new Float32Array(total * 3);
    const normArr = new Float32Array(total * 3);
    let off = 0;
    for (const g of geos) {
      const p = g.getAttribute('position');
      const n = g.getAttribute('normal');
      for (let i = 0; i < p.count; i++) {
        const d = (off + i) * 3;
        posArr[d] = p.getX(i);
        posArr[d + 1] = p.getY(i);
        posArr[d + 2] = p.getZ(i);
        normArr[d] = n.getX(i);
        normArr[d + 1] = n.getY(i);
        normArr[d + 2] = n.getZ(i);
      }
      off += p.count;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
    out.scale(s, s, s);
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  };

  // Jersey upper body + sleeves (tinted per-instance to home/away/neutral club colors)
  const jerseyMeshes: THREE.Mesh[] = [];
  const dummyMat = new THREE.MeshBasicMaterial();
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.54, 10), dummyMat);
  torso.scale.set(1.12, 1, 0.68);
  torso.position.set(0, 1.16, 0);
  jerseyMeshes.push(torso);

  const shoulderBar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.44, 8), dummyMat);
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.position.set(0, 1.38, 0);
  jerseyMeshes.push(shoulderBar);

  // Dark shorts + trousers/legs
  const bottomMeshes: THREE.Mesh[] = [];
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.24, 10), dummyMat);
  pelvis.scale.set(1.08, 1, 0.72);
  pelvis.position.set(0, 0.80, 0);
  bottomMeshes.push(pelvis);

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.74, 8), dummyMat);
    leg.position.set(side * 0.105, 0.37, 0.04);
    bottomMeshes.push(leg);
  }

  // Skin head, neck, and posed arms (watching / clapping / cheering overhead)
  const skinMeshes: THREE.Mesh[] = [];
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.10, 8), dummyMat);
  neck.position.set(0, 1.48, 0);
  skinMeshes.push(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), dummyMat);
  head.scale.set(0.88, 1.08, 0.94);
  head.position.set(0, 1.66, 0.01);
  skinMeshes.push(head);

  for (const side of [-1, 1]) {
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.34, 8), dummyMat);
    const foreArm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.30, 8), dummyMat);
    if (poseIdx === 2) {
      // Cheering with both arms raised high!
      upperArm.position.set(side * 0.28, 1.54, 0.04);
      upperArm.rotation.set(-0.2, 0, -side * 0.32);
      foreArm.position.set(side * 0.34, 1.80, 0.08);
      foreArm.rotation.set(-0.15, 0, -side * 0.12);
    } else if (poseIdx === 1) {
      // Clapping hands in front of chest!
      upperArm.position.set(side * 0.24, 1.24, 0.10);
      upperArm.rotation.set(0.65, 0, side * 0.28);
      foreArm.position.set(side * 0.12, 1.26, 0.28);
      foreArm.rotation.set(1.15, 0, -side * 0.55);
    } else {
      // Relaxed watching match
      upperArm.position.set(side * 0.26, 1.20, 0.02);
      upperArm.rotation.set(0.15, 0, side * 0.14);
      foreArm.position.set(side * 0.28, 0.96, 0.10);
      foreArm.rotation.set(0.45, 0, side * 0.06);
    }
    skinMeshes.push(upperArm, foreArm);
  }

  // Dark hair cap
  const hairMeshes: THREE.Mesh[] = [];
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.142, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    dummyMat
  );
  hair.scale.set(0.90, 1.06, 0.96);
  hair.position.set(0, 1.68, 0.0);
  hairMeshes.push(hair);

  dummyMat.dispose();

  const skinPalette = ['#E8BA94', '#D69E72', '#C28558'][poseIdx % 3];
  const hairPalette = ['#1F1A17', '#3B281B', '#111827'][poseIdx % 3];

  return [
    {
      geometry: mergeStatic(jerseyMeshes),
      material: new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.68, metalness: 0.04 }),
      tintable: true,
    },
    {
      geometry: mergeStatic(bottomMeshes),
      material: new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.82, metalness: 0.04 }),
      tintable: false,
    },
    {
      geometry: mergeStatic(skinMeshes),
      material: new THREE.MeshStandardMaterial({ color: skinPalette, roughness: 0.62, metalness: 0.02 }),
      tintable: false,
    },
    {
      geometry: mergeStatic(hairMeshes),
      material: new THREE.MeshStandardMaterial({ color: hairPalette, roughness: 0.78, metalness: 0.02 }),
      tintable: false,
    },
  ];
}

/**
 * Extracts ONLY true human-proportioned meshes from a decimated 3D fan `.glb`
 * (`public/models/baked/crowd-fan-1/2/3.glb`), explicitly stripping out Blender's
 * glTF bone-shape `Icosphere` balloons! If a GLB contains only sphere/non-human meshes,
 * returns `null` so the caller uses `buildFallbackHumanFanParts` instead of balloons.
 */
function extractFanParts(
  root: THREE.Object3D,
  targetHeight: number
): ExtractedFanPart[] | null {
  root.updateMatrixWorld(true);

  interface CandidatePart {
    geo: THREE.BufferGeometry;
    mat: THREE.Material;
    hasMap: boolean;
    w: number;
    h: number;
    d: number;
    name: string;
  }

  const candidates: CandidatePart[] = [];
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.geometry || !m.geometry.getAttribute('position')) return;
    const nameLower = `${m.name} ${m.parent?.name ?? ''}`.toLowerCase();
    // Explicitly reject Blender glTF bone-display Icosphere / Sphere / widget meshes!
    if (/icosphere|sphere|widget|bone_?shape|armature_?shape|collider|proxy|ball/.test(nameLower)) {
      return;
    }

    const geo = m.geometry.clone();
    geo.applyMatrix4(m.matrixWorld);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    if (!bb || bb.isEmpty()) {
      geo.dispose();
      return;
    }

    const w = Math.max(0.001, bb.max.x - bb.min.x);
    const h = Math.max(0.001, bb.max.y - bb.min.y);
    const d = Math.max(0.001, bb.max.z - bb.min.z);

    const rawMat = Array.isArray(m.material) ? m.material[0] : m.material;
    const hasMap = Boolean(rawMat instanceof THREE.MeshStandardMaterial && rawMat.map);

    // Reject spherical / balloon-shaped meshes (a real standing human is NEVER as deep front-to-back as tall!)
    const isBalloonShape = h / d < 1.45 && h / w < 1.35;
    if (isBalloonShape) {
      geo.dispose();
      return;
    }

    const mat =
      rawMat instanceof THREE.MeshStandardMaterial
        ? rawMat.clone()
        : new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.72, metalness: 0.04 });
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.roughness = Math.max(0.62, mat.roughness);
      mat.metalness = Math.min(0.08, mat.metalness);
      attachCrowdWaveShader(mat);
    }
    candidates.push({ geo, mat, hasMap, w, h, d, name: nameLower });
  });

  if (candidates.length === 0) return null;

  // If both textured human meshes and untextured stray meshes exist, keep ONLY the textured human meshes!
  const textured = candidates.filter((c) => c.hasMap);
  const kept = textured.length > 0 ? textured : candidates;
  if (textured.length > 0) {
    for (const c of candidates) {
      if (!c.hasMap) {
        c.geo.dispose();
        c.mat.dispose();
      }
    }
  }

  const fullBox = new THREE.Box3();
  for (const p of kept) {
    if (p.geo.boundingBox) fullBox.union(p.geo.boundingBox);
  }
  const rawW = Math.max(0.05, fullBox.max.x - fullBox.min.x);
  const rawH = Math.max(0.05, fullBox.max.y - fullBox.min.y);
  const rawD = Math.max(0.05, fullBox.max.z - fullBox.min.z);

  // Final human-silhouette sanity check: must be clearly taller than wide & deep!
  if (rawH / rawD < 1.45 || rawH / rawW < 1.25) {
    for (const p of kept) {
      p.geo.dispose();
      p.mat.dispose();
    }
    return null;
  }

  const cx = (fullBox.min.x + fullBox.max.x) * 0.5;
  const cz = (fullBox.min.z + fullBox.max.z) * 0.5;
  const minY = fullBox.min.y;

  // Scale cleanly to targetHeight while preventing overlap across adjacent seats
  let s = targetHeight / rawH;
  const maxSeatWidth = 0.88;
  if (rawW * s > maxSeatWidth) {
    s = maxSeatWidth / rawW;
  }

  return kept.map(({ geo, mat }) => {
    geo.translate(-cx, -minY, -cz);
    geo.scale(s * 1.05, s, s * 1.05);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return { geometry: geo, material: mat, tintable: true };
  });
}

const CROWD_SHADER_UNIFORMS = {
  uCrowdTime: { value: 0 },
  uCrowdExcite: { value: 0 },
};

/**
 * Injects a lightweight GPU vertex-shader cheer/arm-waving animation onto instanced 3D human fans:
 * - Feet stay planted cleanly on the seats (`y < 0.45m` has zero displacement)
 * - Upper torso sways & leans naturally in rolling stadium waves
 * - Raised arms/hands visibly pump & wave out-of-phase per seat (`instanceMatrix[3]`) at zero CPU cost!
 */
function attachCrowdWaveShader(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCrowdTime = CROWD_SHADER_UNIFORMS.uCrowdTime;
    shader.uniforms.uCrowdExcite = CROWD_SHADER_UNIFORMS.uCrowdExcite;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uCrowdTime;
uniform float uCrowdExcite;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
float cfSeed = instanceMatrix[3].x * 0.67 + instanceMatrix[3].z * 0.53 + instanceMatrix[3].y * 0.91;
float cfPhase = uCrowdTime + cfSeed;
float cfUpper = smoothstep(0.45, 1.32, transformed.y);
float cfArm = smoothstep(0.14, 0.34, abs(transformed.x)) * smoothstep(0.88, 1.42, transformed.y);
float cfWave = sin(cfPhase * 1.45);
float cfSway = sin(cfPhase * 0.85);
transformed.y += cfArm * cfWave * (0.11 + uCrowdExcite * 0.13);
transformed.x += cfUpper * cfSway * (0.075 + uCrowdExcite * 0.065)
               + cfArm * cos(cfPhase * 1.45) * (0.07 + uCrowdExcite * 0.09) * sign(transformed.x);
transformed.z += cfUpper * sin(cfPhase * 1.15) * (0.055 + uCrowdExcite * 0.07);
#endif`
      );
  };
  mat.customProgramCacheKey = () => 'crowd_fan_wave_v1';
}

const bakedPlayerCrowdCache = new Map<string, Promise<ExtractedFanPart[][] | null>>();

/**
 * Directly reuses the user's real photorealistic `public/models/players/*.glb` athlete models
 * + `animations.glb` spectator clips (`cheering`, `clapping`, `waving`, `idle`), baking 4 diverse
 * posed static meshes (real faces, eyes, hair, beards, connected arms, skin-safe club jersey colors!)
 * for fast InstancedMesh rendering—zero disjointed procedural parts and zero Blender re-run needed!
 */
function bakeRealPlayerCrowdVariants(
  homeColor: string,
  awayColor: string,
  fanHeight: number
): Promise<ExtractedFanPart[][] | null> {
  const roundedH = Math.round(fanHeight * 100);
  const cacheKey = `${homeColor}_${awayColor}_${roundedH}`;
  const existing = bakedPlayerCrowdCache.get(cacheKey);
  if (existing) return existing;

  const promise = (async (): Promise<ExtractedFanPart[][] | null> => {
    try {
      const specs: {
        sportId: SportId;
        seed: string;
        nationality: string;
        primaryColor: string;
        secondaryColor: string;
        clipRole: 'cheering' | 'clapping' | 'waving' | 'victory';
        sampleSec: number;
      }[] = [
        {
          sportId: 'football',
          seed: 'crowd_home_m1',
          nationality: 'ES',
          primaryColor: homeColor,
          secondaryColor: '#0F172A',
          clipRole: 'cheering',
          sampleSec: 0.72,
        },
        {
          sportId: 'football',
          seed: 'crowd_home_m2',
          nationality: 'NG',
          primaryColor: homeColor,
          secondaryColor: '#0F172A',
          clipRole: 'clapping',
          sampleSec: 0.55,
        },
        {
          sportId: 'womens_football',
          seed: 'crowd_away_f1',
          nationality: 'FR',
          primaryColor: awayColor,
          secondaryColor: '#F8FAFC',
          clipRole: 'waving',
          sampleSec: 0.64,
        },
        {
          sportId: 'football',
          seed: 'crowd_neutral_m3',
          nationality: 'JP',
          primaryColor: '#E2E8F0',
          secondaryColor: '#1E293B',
          clipRole: 'victory',
          sampleSec: 0.48,
        },
      ];

      const [clips, rigs] = await Promise.all([
        loadSharedAnimationClips(),
        Promise.all(
          specs.map((sp) =>
            instantiateNormalizedPlayer({
              sportId: sp.sportId,
              seed: sp.seed,
              nationality: sp.nationality,
              primaryColor: sp.primaryColor,
              secondaryColor: sp.secondaryColor,
              targetHeight: fanHeight,
            }).catch(() => null)
          )
        ),
      ]);

      const results: ExtractedFanPart[][] = [];
      const tmpV = new THREE.Vector3();

      for (let idx = 0; idx < specs.length; idx++) {
        const rig = rigs[idx];
        if (!rig) continue;

        try {
          // Pose rig cleanly into cheering / clapping / waving / victory stance!
          // Note: Three.js AnimationAction initializes `_startTime` on the first `mixer.update(0)`,
          // so we MUST step twice (`update(0)` then `update(targetT)`) to leave frame-0 A-pose!
          const rawClip =
            findBestClip(clips, specs[idx].clipRole, 0) ??
            findBestClip(clips, 'cheering', 0) ??
            findBestClip(clips, 'clapping', 0) ??
            findBestClip(clips, 'idle', 0);
          if (rawClip) {
            const bound = bindClipToSkeleton(rawClip, rig.modelRoot, { stripAllPosition: true });
            const act = rig.mixer.clipAction(bound);
            act.reset().setEffectiveWeight(1).play();
            const dur = Math.max(0.25, bound.duration || 1.2);
            const targetT = Math.min(dur * 0.85, Math.max(0.18, specs[idx].sampleSec % dur));
            rig.mixer.update(0);
            rig.mixer.update(targetT);
          }

          rig.container.updateMatrixWorld(true);
          const parts: ExtractedFanPart[] = [];
          const fullBox = new THREE.Box3();

          rig.container.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh || !mesh.geometry) return;
            const nameLower = `${mesh.name} ${mesh.parent?.name ?? ''}`.toLowerCase();
            if (/icosphere|sphere|widget|bone_?shape|collider|proxy/.test(nameLower)) return;

            const skinned = obj as THREE.SkinnedMesh;
            const bakedGeo = mesh.geometry.clone();
            const posAttr = bakedGeo.getAttribute('position');
            if (!posAttr || posAttr.count === 0) {
              bakedGeo.dispose();
              return;
            }

            if (skinned.isSkinnedMesh && skinned.skeleton) {
              skinned.skeleton.update();
              for (let i = 0; i < posAttr.count; i++) {
                tmpV.fromBufferAttribute(posAttr, i);
                skinned.applyBoneTransform(i, tmpV);
                tmpV.applyMatrix4(skinned.matrixWorld);
                posAttr.setXYZ(i, tmpV.x, tmpV.y, tmpV.z);
              }
              bakedGeo.deleteAttribute('skinIndex');
              bakedGeo.deleteAttribute('skinWeight');
            } else {
              bakedGeo.applyMatrix4(mesh.matrixWorld);
            }

            posAttr.needsUpdate = true;
            bakedGeo.computeVertexNormals();
            bakedGeo.computeBoundingBox();
            if (bakedGeo.boundingBox) fullBox.union(bakedGeo.boundingBox);

            const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            const mat =
              rawMat instanceof THREE.MeshStandardMaterial
                ? rawMat.clone()
                : new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.65, metalness: 0.04 });
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.roughness = Math.max(0.56, mat.roughness);
              mat.metalness = Math.min(0.08, mat.metalness);
              attachCrowdWaveShader(mat);
              markSharedAsset(mat.map);
              markSharedAsset(mat.normalMap);
              markSharedAsset(mat.roughnessMap);
              markSharedAsset(mat.metalnessMap);
            }
            markSharedAsset(bakedGeo);
            markSharedAsset(mat);

            // Jersey color is already baked cleanly onto the kit texture (faces/hair untouched!),
            // so disable flat instance color multiplication that would tint faces blue/pink!
            parts.push({ geometry: bakedGeo, material: mat, tintable: false });
          });

          rig.mixer.stopAllAction();

          if (parts.length > 0 && !fullBox.isEmpty()) {
            const cx = (fullBox.min.x + fullBox.max.x) * 0.5;
            const cz = (fullBox.min.z + fullBox.max.z) * 0.5;
            const rawH = Math.max(0.1, fullBox.max.y - fullBox.min.y);
            const s = fanHeight / rawH;
            for (const p of parts) {
              p.geometry.translate(-cx, -fullBox.min.y, -cz);
              p.geometry.scale(s, s, s);
              p.geometry.computeBoundingBox();
              p.geometry.computeBoundingSphere();
            }
            results.push(parts);
          }
        } catch {
          // Skip a single malformed variant without failing the entire crowd
        }
      }

      if (results.length === 0) {
        bakedPlayerCrowdCache.delete(cacheKey);
        return null;
      }
      return results;
    } catch {
      bakedPlayerCrowdCache.delete(cacheKey);
      return null;
    }
  })();

  bakedPlayerCrowdCache.set(cacheKey, promise);
  return promise;
}

/**
 * Seats dense 3D human spectator models (`crowd-fan-1/2/3.glb` or runtime-baked real
 * `public/models/players/*.glb` fans!) snapped 1:1 onto the actual sampled seats of the
 * stitched grandstands (`layoutPromise`), with stairwell avoidance & zero roof clipping.
 */
export function createReal3DInstancedCrowd(params: {
  halfL: number;
  halfW: number;
  homeColor: string;
  awayColor: string;
  rows?: number;
  includeSides?: boolean;
  includeSouth?: boolean;
  standGap?: number;
  fanHeight?: number;
  layoutPromise?: Promise<GrandstandLayoutData | null>;
}): Crowd3DHandle {
  const {
    halfL,
    halfW,
    homeColor,
    awayColor,
    rows = 6,
    includeSides = true,
    includeSouth = false,
    standGap = 3.4,
    fanHeight = 1.72,
    layoutPromise,
  } = params;
  const group = new THREE.Group();
  const sides = {
    north: new THREE.Group(),
    south: new THREE.Group(),
    west: new THREE.Group(),
    east: new THREE.Group(),
  };
  group.add(sides.north, sides.south, sides.west, sides.east);

  const disposables: (THREE.Material | THREE.BufferGeometry)[] = [];
  let disposed = false;
  let reaction = 0;
  let animPhase = 0;
  let swayPhase = 0;

  interface SeatSpot {
    x: number;
    y: number;
    z: number;
    yaw: number;
    scale: number;
    phase: number;
    speedMul: number;
    activeBias: number;
    color: THREE.Color;
  }

  interface PoseBucket {
    sideKey: keyof typeof sides;
    meshes: THREE.InstancedMesh[];
    spots: SeatSpot[];
  }
  const buckets: PoseBucket[] = [];
  const dummy = new THREE.Object3D();

  void (async () => {
    try {
      const [glbs, layout] = await Promise.all([
        Promise.all([
          loadCachedGLB(BAKED_SET_PATHS.crowdFan1),
          loadCachedGLB(BAKED_SET_PATHS.crowdFan2),
          loadCachedGLB(BAKED_SET_PATHS.crowdFan3),
        ]),
        layoutPromise ?? Promise.resolve(null),
      ]);
      if (disposed) return;

      // Priority 1: Clean Blender-baked `crowd-fan-1/2/3.glb` (passes real-human silhouette check)
      const cleanBaked = glbs
        .map((g) => (g ? extractFanParts(g.scene, fanHeight) : null))
        .filter((x): x is ExtractedFanPart[] => x !== null && x.length > 0);

      let extracted: ExtractedFanPart[][];
      let ownsResources = true;
      let isHighPolyRuntime = false;

      if (cleanBaked.length > 0) {
        extracted = cleanBaked;
      } else {
        // Priority 2: Reuse the user's ACTUAL photorealistic `public/models/players/*.glb` models!
        const runtimePlayers = await bakeRealPlayerCrowdVariants(homeColor, awayColor, fanHeight);
        if (disposed) return;
        if (runtimePlayers && runtimePlayers.length > 0) {
          extracted = runtimePlayers;
          ownsResources = false; // Shared across matches/ceremonies in `bakedPlayerCrowdCache`
          const samplePos = runtimePlayers[0][0]?.geometry.getAttribute('position');
          isHighPolyRuntime = Boolean(samplePos && samplePos.count > 4500);
        } else {
          // Priority 3: Last-resort fallback only if zero player/crowd GLBs exist on disk
          extracted = [0, 1, 2].map((poseIdx) => buildFallbackHumanFanParts(poseIdx, fanHeight));
        }
      }

      if (ownsResources) {
        extracted.forEach((parts) => parts.forEach((p) => disposables.push(p.geometry, p.material)));
      }

      // Bright crisp jerseys so spectators POP cleanly against the darker club-colored stadium seats!
      const homeCol = new THREE.Color(homeColor || '#2563EB').lerp(new THREE.Color('#FFFFFF'), 0.24);
      const awayCol = new THREE.Color(awayColor || '#DC2626').lerp(new THREE.Color('#FFFFFF'), 0.24);
      const neutrals = [
        new THREE.Color('#E2E8F0'),
        new THREE.Color('#CBD5E1'),
        new THREE.Color('#94A3B8'),
        new THREE.Color('#FDE68A'),
      ];

      const perSidePose: Record<keyof typeof sides, SeatSpot[][]> = {
        north: extracted.map(() => []),
        south: extracted.map(() => []),
        west: extracted.map(() => []),
        east: extracted.map(() => []),
      };

      let idx = 0;
      const pushSeat = (
        sideKey: keyof typeof sides,
        x: number,
        y: number,
        z: number,
        yaw: number
      ) => {
        const rPick = ((idx * 37) % 100) / 100;
        const color =
          rPick < 0.62 ? homeCol : rPick < 0.78 ? awayCol : neutrals[idx % neutrals.length];
        perSidePose[sideKey][idx % extracted.length].push({
          x,
          y,
          z,
          yaw: yaw + (((idx * 13) % 9) - 4) * 0.055,
          scale: 0.94 + ((idx * 29) % 15) * 0.008,
          phase: idx * 0.57,
          speedMul: 0.84 + ((idx * 19) % 13) * 0.025,
          activeBias: ((idx * 11) % 10) / 10,
          color,
        });
        idx++;
      };

      if (layout && layout.bays.length > 0 && layout.seatSlots.length > 0) {
        // EXACT 1:1 SEAT SNAPPING — transform every geometry-sampled bay seat slot into world space!
        for (let bi = 0; bi < layout.bays.length; bi++) {
          const bay = layout.bays[bi];
          const cosR = Math.cos(bay.rotY);
          const sinR = Math.sin(bay.rotY);
          for (let si = 0; si < layout.seatSlots.length; si++) {
            // Scatter natural empty seats evenly inside EVERY bay (coprime hash so bays are NEVER skipped!)
            const seatHash = (bi * 37 + si * 19 + 11) % 100;
            const skipEmpty = isHighPolyRuntime ? seatHash < 20 : seatHash < 12;
            if (skipEmpty) {
              continue;
            }
            const slot = layout.seatSlots[si];
            const jitterX = (((idx * 17) % 7) - 3) * 0.025;
            const lx = slot.lx + jitterX;
            const lz = slot.lz;
            const wx = bay.x + lx * cosR + lz * sinR;
            const wz = bay.z - lx * sinR + lz * cosR;
            pushSeat(bay.sideKey, wx, bay.y + slot.ly, wz, bay.rotY);
          }
        }
      } else {
        // Fallback seating coordinates when using a prepared full-venue GLB or fallback concrete tiers
        const rowDy = 0.56;
        const rowDz = 0.76;
        const baseY = 0.72;
        const seatSpacing = 0.78;

        for (let r = 0; r < rows; r++) {
          const ry = baseY + r * rowDy;
          const rz = -(halfW + standGap + 0.85 + r * rowDz);
          for (let x = -halfL - 2; x <= halfL + 2; x += seatSpacing) {
            pushSeat('north', x, ry, rz, 0);
          }
        }
        if (includeSouth) {
          for (let r = 0; r < Math.min(5, rows); r++) {
            const ry = baseY + r * rowDy;
            const rz = halfW + standGap + 0.85 + r * rowDz;
            for (let x = -halfL - 2; x <= halfL + 2; x += seatSpacing * 1.15) {
              pushSeat('south', x, ry, rz, Math.PI);
            }
          }
        }
        if (includeSides) {
          for (let r = 0; r < Math.min(5, rows); r++) {
            const ry = baseY + r * rowDy;
            const rxOff = halfL + standGap + 0.85 + r * rowDz;
            for (let z = -halfW - 1; z <= halfW + 1; z += seatSpacing * 1.15) {
              pushSeat('west', -rxOff, ry, z, Math.PI / 2);
              pushSeat('east', rxOff, ry, z, -Math.PI / 2);
            }
          }
        }
      }

      if (disposed) return;

      (Object.keys(sides) as (keyof typeof sides)[]).forEach((sideKey) => {
        extracted.forEach((parts, bi) => {
          const spots = perSidePose[sideKey][bi];
          if (spots.length === 0) return;
          const poseMeshes: THREE.InstancedMesh[] = parts.map((part) => {
            const im = new THREE.InstancedMesh(part.geometry, part.material, spots.length);
            im.frustumCulled = false;
            for (let i = 0; i < spots.length; i++) {
              const sp = spots[i];
              dummy.position.set(sp.x, sp.y, sp.z);
              dummy.rotation.set(0, sp.yaw, 0);
              dummy.scale.setScalar(sp.scale);
              dummy.updateMatrix();
              im.setMatrixAt(i, dummy.matrix);
              if (part.tintable) {
                im.setColorAt(i, sp.color);
              }
            }
            im.instanceMatrix.needsUpdate = true;
            if (part.tintable && im.instanceColor) im.instanceColor.needsUpdate = true;
            sides[sideKey].add(im);
            return im;
          });
          buckets.push({ sideKey, meshes: poseMeshes, spots });
        });
      });
    } catch {
      // Never leave an unhandled promise rejection from async crowd hydration
    }
  })();

  return {
    group,
    sides,
    triggerReaction: (intensity = 1.0) => {
      reaction = Math.min(1.35, Math.max(reaction, intensity));
    },
    update: (_sec: number, dt: number) => {
      if (buckets.length === 0) return;
      const safeDt = Math.min(0.05, Math.max(0, dt));
      if (reaction > 0.001) {
        reaction = Math.max(0, reaction - safeDt * 0.36);
      }
      // Integrate phase incrementally so reaction decay NEVER causes sec * d(speed)/dt strobing!
      // Drives BOTH the GPU arm-waving vertex shader AND clearly visible jumping/cheering waves!
      const bounceSpeed = 2.25 + reaction * 2.1;
      const swaySpeed = 1.35 + reaction * 0.85;
      const amp = 0.14 + reaction * 0.28;
      const swayAmp = 0.16 + reaction * 0.16;
      const leanAmp = 0.08 + reaction * 0.10;
      animPhase += safeDt * bounceSpeed;
      swayPhase += safeDt * swaySpeed;
      CROWD_SHADER_UNIFORMS.uCrowdTime.value += safeDt * (2.4 + reaction * 1.6);
      CROWD_SHADER_UNIFORMS.uCrowdExcite.value = reaction;

      for (let b = 0; b < buckets.length; b++) {
        const bucket = buckets[b];
        if (!sides[bucket.sideKey].visible) continue;
        for (let i = 0; i < bucket.spots.length; i++) {
          const sp = bucket.spots[i];
          const waveArg = animPhase * sp.speedMul + sp.phase + sp.x * 0.16;
          const wave = Math.sin(waveArg);
          const bounce = Math.max(0, wave) * amp * (0.55 + sp.activeBias * 0.45);
          const sway = Math.sin(swayPhase * sp.speedMul + sp.phase) * swayAmp;
          const lean = Math.max(0, wave) * leanAmp * (0.6 + sp.activeBias * 0.4);
          dummy.position.set(sp.x, sp.y + bounce, sp.z);
          dummy.rotation.set(lean, sp.yaw + sway, 0);
          dummy.scale.setScalar(sp.scale);
          dummy.updateMatrix();
          for (let m = 0; m < bucket.meshes.length; m++) {
            bucket.meshes[m].setMatrixAt(i, dummy.matrix);
          }
        }
        for (let m = 0; m < bucket.meshes.length; m++) {
          bucket.meshes[m].instanceMatrix.needsUpdate = true;
        }
      }
    },
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };
}
