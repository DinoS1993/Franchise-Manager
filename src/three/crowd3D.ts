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
import { markSharedAsset, yieldToMainFrame } from './renderCore';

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

export interface WorldSeatSlot {
  sideKey: 'north' | 'south' | 'west' | 'east';
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface GrandstandLayoutData {
  bays: PlacedBayTransform[];
  seatSlots: BaySeatSlot[];
  bayWidth: number;
  bayDepth: number;
  /** Optional pre-sampled world-space seats from a full custom arena GLB */
  worldSeats?: WorldSeatSlot[];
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

const grandstandFlipCache = new Map<string, boolean>();
const grandstandSeatSlotsCache = new Map<string, BaySeatSlot[]>();

/**
 * Inspects a grandstand model's vertex distribution along its depth axis (Z) and returns
 * `true` if the front (lower-height seating rows) is facing -Z so we can rotate it 180°
 * to guarantee the seats ALWAYS face +Z (toward the pitch & broadcast camera!).
 */
function shouldFlipGrandstandToFacePlusZ(root: THREE.Object3D, cacheKey?: string): boolean {
  if (cacheKey && grandstandFlipCache.has(cacheKey)) {
    return grandstandFlipCache.get(cacheKey)!;
  }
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

  const flip = posCount > 0 && negCount > 0 && negYSum / negCount < posYSum / posCount;
  if (cacheKey) grandstandFlipCache.set(cacheKey, flip);
  return flip;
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
  targetRows: number,
  isIndoor = false,
  targetSeatsPerRow?: number
): BaySeatSlot[] {
  bayTemplate.updateMatrixWorld(true);

  const nx = 22;
  const nz = 20;
  const minX = -widthX * 0.5;
  const minZ = -depthZ * 0.5;
  const cellMaxY = new Float32Array(nx * nz).fill(-999);
  const colVertCount = new Int32Array(nx);
  const v = new THREE.Vector3();

  // Outdoor stadiums have an upper roof canopy occupying the top ~40% of `heightY`;
  // Indoor arena bleachers (`indoor-grandstand.glb`) have NO roof canopy — seats rise all the way to the top!
  const seatMinY = heightY * 0.05;
  const seatMaxY = heightY * (isIndoor ? 0.96 : 0.58);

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

  // Keep valid stepped seating depth slices:
  // - Outdoor: skip front glass barrier & back rows under roof canopy (`iz = 3..nz-3`)
  // - Indoor: fill all the way to the top upper-tier rows (`iz = 1..nz-2`)!
  const minIz = isIndoor ? 1 : 3;
  const maxIz = isIndoor ? nz - 2 : nz - 3;
  const maxValidY = isIndoor ? seatMaxY * 0.99 : seatMaxY * 0.92;
  const validSlices: { iz: number; lz: number; y: number }[] = [];
  for (let iz = minIz; iz <= maxIz; iz++) {
    const y = sliceMedianY[iz];
    if (y > seatMinY && y < maxValidY) {
      const lz = minZ + ((iz + 0.5) / nz) * depthZ;
      validSlices.push({ iz, lz, y });
    }
  }

  const effectiveTargetRows = isIndoor ? Math.max(targetRows, 10) : targetRows;

  if (validSlices.length === 0) {
    // Clean geometric fallback inside exact bay bounds
    const fallback: BaySeatSlot[] = [];
    const fallbackCols = Math.max(8, targetSeatsPerRow ?? 8);
    for (let r = 0; r < effectiveTargetRows; r++) {
      const u = (r + 0.5) / Math.max(1, effectiveTargetRows);
      const lz = depthZ * 0.36 - u * (depthZ * (isIndoor ? 0.74 : 0.58));
      const ly = heightY * (0.08 + u * (isIndoor ? 0.72 : 0.36));
      for (let c = 0; c < fallbackCols; c++) {
        const lx = -widthX * 0.42 + (c / Math.max(1, fallbackCols - 1)) * (widthX * 0.72);
        fallback.push({ lx, ly, lz });
      }
    }
    return fallback;
  }

  // Pick up to `effectiveTargetRows` evenly spaced seating tiers from front (+Z) to back (-Z)
  validSlices.sort((a, b) => b.lz - a.lz); // Front row first
  const chosenSlices: typeof validSlices = [];
  const desired = Math.min(effectiveTargetRows, validSlices.length);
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
  const chosenCols: number[] = [];
  if (targetSeatsPerRow !== undefined && seatCols.length > 0) {
    const desiredCols = Math.min(seatCols.length, Math.max(1, targetSeatsPerRow));
    for (let k = 0; k < desiredCols; k++) {
      const pickIdx = Math.min(
        seatCols.length - 1,
        Math.round((k / Math.max(1, desiredCols - 1)) * (seatCols.length - 1))
      );
      const ix = seatCols[pickIdx];
      if (!chosenCols.includes(ix)) {
        chosenCols.push(ix);
      }
    }
  } else {
    const strideX = Math.max(1, Math.round(seatCols.length / 11));
    for (let ci = 0; ci < seatCols.length; ci += strideX) {
      chosenCols.push(seatCols[ci]);
    }
  }

  for (let r = 0; r < chosenSlices.length; r++) {
    const sl = chosenSlices[r];
    for (let ci = 0; ci < chosenCols.length; ci++) {
      const ix = chosenCols[ci];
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
  disposables: THREE.Material[],
  isIndoor = false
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
  if (shouldFlipGrandstandToFacePlusZ(inner, rawScene.uuid)) {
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
    const isRoofBand =
      (!isIndoor && meshBox.min.y > finalSize.y * 0.62) ||
      /roof|truss|beam|canopy|pillar|column/.test(nameLower);
    const isSeatNamed = /seat|chair|bench|bleacher/.test(nameLower);
    const isInSeatingBand =
      !isRoofBand &&
      meshCenter.y > finalSize.y * 0.08 &&
      meshCenter.y < finalSize.y * (isIndoor ? 0.96 : 0.68);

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
  targetSeatsPerRow?: number;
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
    targetSeatsPerRow,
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
    // Load prepared full-venue GLB and modular bay GLB in parallel so missing venue-*.glb
    // never adds a 404 waterfall round-trip before starting modular grandstand loading.
    const [prepared, modular] = await Promise.all([
      loadCachedGLB(preparedPath),
      loadCachedGLB(modularPath),
    ]);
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
    if (!modular) {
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
      disposables,
      isIndoor
    );

    const slotCacheKey = `${modularPath}_${isIndoor ? 1 : 0}_${targetCrowdRows}_${targetSeatsPerRow ?? 'auto'}`;
    let seatSlots = grandstandSeatSlotsCache.get(slotCacheKey);
    if (!seatSlots) {
      seatSlots = sampleSeatSlotsFromBayGeometry(
        bay.template,
        bay.widthX,
        bay.depthZ,
        bay.heightY,
        targetCrowdRows,
        isIndoor,
        targetSeatsPerRow
      );
      grandstandSeatSlotsCache.set(slotCacheKey, seatSlots);
    }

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
    // Guard against quantized Int16/Uint16 GLB attributes collapsing when applyMatrix4 writes floats back
    const posAttr = geo.getAttribute('position');
    if (posAttr && !(posAttr.array instanceof Float32Array)) {
      const f32 = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) {
        f32[i * 3] = posAttr.getX(i);
        f32[i * 3 + 1] = posAttr.getY(i);
        f32[i * 3 + 2] = posAttr.getZ(i);
      }
      geo.setAttribute('position', new THREE.BufferAttribute(f32, 3));
    }
    const normAttr = geo.getAttribute('normal');
    if (normAttr && !(normAttr.array instanceof Float32Array)) {
      const nf32 = new Float32Array(normAttr.count * 3);
      for (let i = 0; i < normAttr.count; i++) {
        nf32[i * 3] = normAttr.getX(i);
        nf32[i * 3 + 1] = normAttr.getY(i);
        nf32[i * 3 + 2] = normAttr.getZ(i);
      }
      geo.setAttribute('normal', new THREE.BufferAttribute(nf32, 3));
    }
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
    const vCount = geo.getAttribute('position').count;
    geo.setAttribute('aClothMask', new THREE.BufferAttribute(new Float32Array(vCount), 1));
    geo.setAttribute('aClothColor', new THREE.BufferAttribute(new Float32Array(vCount * 3), 3));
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
 * Injects a lightweight GPU vertex+fragment shader onto instanced 3D human fans:
 * - Vertex: Feet stay planted (`y < 0.45m`), upper torso sways in rolling waves, raised arms wave out-of-phase!
 * - Fragment: Cleanly tailors lower-body vertices (`aClothMask`) into real-world jeans/trousers/chinos & sneakers
 *   while leaving faces, hair, arms, and club jersey / casual tops 100% photorealistic!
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
uniform float uCrowdExcite;
attribute float aClothMask;
attribute vec3 aClothColor;
varying float vClothMask;
varying vec3 vClothColor;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vClothMask = aClothMask;
vClothColor = aClothColor;
#ifdef USE_INSTANCING
float cfSeed = instanceMatrix[3].x * 0.67 + instanceMatrix[3].z * 0.53 + instanceMatrix[3].y * 0.91;
float cfPhase = uCrowdTime + cfSeed;
float cfUpper = smoothstep(0.42, 1.45, transformed.y);
// Wide, gentle forearm wave mask so shoulders & elbows stay 100% anatomically connected
float cfArm = smoothstep(0.19, 0.46, abs(transformed.x)) * smoothstep(0.95, 1.48, transformed.y);
float cfWave = sin(cfPhase * 1.55);
float cfSway = sin(cfPhase * 0.92);
transformed.y += cfArm * cfWave * (0.042 + uCrowdExcite * 0.044);
transformed.x += cfUpper * cfSway * (0.045 + uCrowdExcite * 0.035)
               + cfArm * cos(cfPhase * 1.55) * (0.032 + uCrowdExcite * 0.038) * sign(transformed.x);
transformed.z += cfUpper * sin(cfPhase * 1.2) * (0.035 + uCrowdExcite * 0.04);
#endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vClothMask;
varying vec3 vClothColor;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
if (vClothMask > 0.01) {
  float cfLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 cfShaded = vClothColor * (0.58 + 0.58 * cfLuma);
  diffuseColor.rgb = mix(diffuseColor.rgb, cfShaded, vClothMask);
}`
      );
  };
  mat.customProgramCacheKey = () => 'crowd_fan_wave_cloth_v3';
}

type CrowdFanRole = 'home' | 'away' | 'casual';

interface CrowdFanVariant {
  role: CrowdFanRole;
  parts: ExtractedFanPart[];
}

const extractedFanPartsCache = new Map<string, ExtractedFanPart[] | null>();

function getCachedExtractedFanParts(
  cacheKey: string,
  root: THREE.Object3D,
  targetHeight: number
): ExtractedFanPart[] | null {
  if (extractedFanPartsCache.has(cacheKey)) {
    return extractedFanPartsCache.get(cacheKey) ?? null;
  }
  const parts = extractFanParts(root, targetHeight);
  if (parts) {
    for (const p of parts) {
      markSharedAsset(p.geometry);
      markSharedAsset(p.material);
      if (p.material instanceof THREE.MeshStandardMaterial) {
        markSharedAsset(p.material.map);
        markSharedAsset(p.material.normalMap);
        markSharedAsset(p.material.roughnessMap);
        markSharedAsset(p.material.metalnessMap);
      }
    }
  }
  extractedFanPartsCache.set(cacheKey, parts);
  return parts;
}

const bakedPlayerCrowdCache = new Map<string, Promise<CrowdFanVariant[] | null>>();

/**
 * Tailors a normalized static fan geometry (`0..fanHeight`) so lower legs/shorts/calves/socks
 * become real-world full-length jeans/trousers/chinos + casual sneakers, while keeping the
 * upper torso (club jersey top or casual shirt/jacket), arms, hands, face, and hair untouched!
 */
function applyRealWorldPantsAndSneakers(
  geo: THREE.BufferGeometry,
  fanHeight: number,
  waistY: number,
  pantsHex: string,
  shoeHex: string
): void {
  const pos = geo.getAttribute('position');
  if (!pos) return;
  const count = pos.count;
  const maskArr = new Float32Array(count);
  const colorArr = new Float32Array(count * 3);

  const pantsCol = new THREE.Color(pantsHex);
  const shoeCol = new THREE.Color(shoeHex);
  const scaleRef = fanHeight / 1.72;
  const legMaxAbsX = 0.24 * scaleRef;
  const shoeTopY = Math.max(0.06 * scaleRef, waistY * 0.13);
  const waistTopY = Math.min(fanHeight * 0.56, Math.max(fanHeight * 0.40, waistY * 1.07));
  const beltFade = 0.045 * scaleRef;
  const calfLowY = shoeTopY + 0.02 * scaleRef;
  const calfHighY = waistY * 0.72;

  for (let i = 0; i < count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const absX = Math.abs(x);

    if (absX < legMaxAbsX && y <= waistTopY) {
      if (y < shoeTopY) {
        // Casual sneakers instead of bright matching football cleats
        maskArr[i] = 0.96;
        colorArr[i * 3] = shoeCol.r;
        colorArr[i * 3 + 1] = shoeCol.g;
        colorArr[i * 3 + 2] = shoeCol.b;
      } else {
        // Smooth waistband feathering where club jersey / casual top meets jeans/trousers
        const tBelt = Math.max(0, Math.min(1, (waistTopY - y) / Math.max(0.01, beltFade)));
        maskArr[i] = tBelt * 0.98;

        // Subtle denim/fabric weave variation per vertex so pants look natural, never flat plastic
        const weave = 0.94 + (((i * 29) % 13) / 13) * 0.12;
        colorArr[i * 3] = Math.min(1, pantsCol.r * weave);
        colorArr[i * 3 + 1] = Math.min(1, pantsCol.g * weave);
        colorArr[i * 3 + 2] = Math.min(1, pantsCol.b * weave);

        // Smooth bell-curve taper on lower legs so full-length jeans have zero steps at knees/ankles
        if (y > calfLowY && y < calfHighY && absX > 0.015 * scaleRef) {
          const u = (y - calfLowY) / Math.max(0.01, calfHighY - calfLowY);
          const taper = Math.sin(u * Math.PI);
          const legCenter = Math.sign(x) * 0.095 * scaleRef;
          x = legCenter + (x - legCenter) * (1 + taper * 0.09);
          z *= 1 + taper * 0.08;
          pos.setXYZ(i, x, y, z);
        }
      }
    }
  }

  pos.needsUpdate = true;
  geo.setAttribute('aClothMask', new THREE.BufferAttribute(maskArr, 1));
  geo.setAttribute('aClothColor', new THREE.BufferAttribute(colorArr, 3));
}

/**
 * Directly reuses the user's real photorealistic `public/models/players/*.glb` athlete models
 * + `animations.glb` spectator clips (`cheering`, `clapping`, `waving`, `victory`), dressing them
 * like real-world stadium fans:
 * - Supporter variants wear ONLY the club jersey TOP + denim jeans / dark trousers + sneakers
 * - Casual civilian variants wear normal street tops (hoodies, jackets, sweaters) + jeans/chinos
 * - Preserves real faces, hair, beards, and connected cheering arms!
 */
function bakeRealPlayerCrowdVariants(
  homeColor: string,
  awayColor: string,
  fanHeight: number,
  isHomeCeremony: boolean
): Promise<CrowdFanVariant[] | null> {
  const roundedH = Math.round(fanHeight * 100);
  const modeKey = isHomeCeremony ? 'ceremony' : 'match';
  const cacheKey = `${modeKey}_${homeColor}_${awayColor}_${roundedH}`;
  const existing = bakedPlayerCrowdCache.get(cacheKey);
  if (existing) return existing;

  const promise = (async (): Promise<CrowdFanVariant[] | null> => {
    try {
      interface CrowdSpec {
        role: CrowdFanRole;
        sportId: SportId;
        seed: string;
        nationality: string;
        topColor: string;
        pantsColor: string;
        shoeColor: string;
        clipRole: 'cheering' | 'clapping' | 'waving' | 'victory';
        sampleSec: number;
      }

      const specs: CrowdSpec[] = isHomeCeremony
        ? [
            // Home club jersey TOP ONLY + real-world jeans / charcoal trousers
            {
              role: 'home',
              sportId: 'football',
              seed: 'crowd_home_m1',
              nationality: 'ES',
              topColor: homeColor,
              pantsColor: '#263957',
              shoeColor: '#1E242E',
              clipRole: 'cheering',
              sampleSec: 0.72,
            },
            {
              role: 'home',
              sportId: 'womens_football',
              seed: 'crowd_home_f1',
              nationality: 'FR',
              topColor: homeColor,
              pantsColor: '#222731',
              shoeColor: '#DCE2EA',
              clipRole: 'waving',
              sampleSec: 0.64,
            },
            // Normal street clothes spectators (hoodies, jackets, sweaters + jeans/chinos)
            {
              role: 'casual',
              sportId: 'football',
              seed: 'crowd_cas_m1',
              nationality: 'NG',
              topColor: '#334155', // Charcoal hoodie
              pantsColor: '#6E604B', // Khaki chinos
              shoeColor: '#E2E8F0',
              clipRole: 'clapping',
              sampleSec: 0.55,
            },
            {
              role: 'casual',
              sportId: 'football',
              seed: 'crowd_cas_m2',
              nationality: 'JP',
              topColor: '#DDD9D0', // Cream casual sweater
              pantsColor: '#2D4B78', // Classic blue denim jeans
              shoeColor: '#1F242D',
              clipRole: 'victory',
              sampleSec: 0.48,
            },
            {
              role: 'casual',
              sportId: 'football',
              seed: 'crowd_cas_m3',
              nationality: 'EG',
              topColor: '#1E3454', // Deep navy jacket
              pantsColor: '#272D38', // Dark slate trousers
              shoeColor: '#CBD5E1',
              clipRole: 'cheering',
              sampleSec: 0.62,
            },
            {
              role: 'casual',
              sportId: 'womens_football',
              seed: 'crowd_cas_f2',
              nationality: 'NG',
              topColor: '#4E5B47', // Olive casual top
              pantsColor: '#1F232C', // Black jeans
              shoeColor: '#E2E8F0',
              clipRole: 'waving',
              sampleSec: 0.52,
            },
          ]
        : [
            // Home supporters (grouped in Home stands): Home jersey TOP ONLY + jeans/trousers
            {
              role: 'home',
              sportId: 'football',
              seed: 'crowd_home_m1',
              nationality: 'ES',
              topColor: homeColor,
              pantsColor: '#263957',
              shoeColor: '#1E242E',
              clipRole: 'cheering',
              sampleSec: 0.72,
            },
            {
              role: 'home',
              sportId: 'womens_football',
              seed: 'crowd_home_f1',
              nationality: 'FR',
              topColor: homeColor,
              pantsColor: '#222731',
              shoeColor: '#DCE2EA',
              clipRole: 'waving',
              sampleSec: 0.64,
            },
            // Away supporters (grouped together in Away end): Away jersey TOP ONLY + jeans/trousers
            {
              role: 'away',
              sportId: 'football',
              seed: 'crowd_away_m1',
              nationality: 'NG',
              topColor: awayColor,
              pantsColor: '#2B3A4E',
              shoeColor: '#1E242E',
              clipRole: 'cheering',
              sampleSec: 0.68,
            },
            {
              role: 'away',
              sportId: 'womens_football',
              seed: 'crowd_away_f1',
              nationality: 'NG',
              topColor: awayColor,
              pantsColor: '#1E222B',
              shoeColor: '#DCE2EA',
              clipRole: 'victory',
              sampleSec: 0.54,
            },
            // Normal street clothes spectators (mixed organically across every stand!)
            {
              role: 'casual',
              sportId: 'football',
              seed: 'crowd_cas_m1',
              nationality: 'JP',
              topColor: '#334155', // Charcoal hoodie
              pantsColor: '#6E604B', // Khaki chinos
              shoeColor: '#E2E8F0',
              clipRole: 'clapping',
              sampleSec: 0.55,
            },
            {
              role: 'casual',
              sportId: 'football',
              seed: 'crowd_cas_m2',
              nationality: 'EG',
              topColor: '#DDD9D0', // Cream casual sweater
              pantsColor: '#2D4B78', // Classic blue denim jeans
              shoeColor: '#1F242D',
              clipRole: 'waving',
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
              primaryColor: sp.topColor,
              secondaryColor: sp.pantsColor,
              targetHeight: fanHeight,
            }).catch(() => null)
          )
        ),
      ]);

      const results: CrowdFanVariant[] = [];
      const tmpV = new THREE.Vector3();

      for (let idx = 0; idx < specs.length; idx++) {
        if (idx > 0) {
          await yieldToMainFrame();
        }
        const rig = rigs[idx];
        if (!rig) continue;

        try {
          // Pose rig cleanly into cheering / clapping / waving / victory stance!
          // Step twice (`update(0)` then `update(targetT)`) so Three.js AnimationAction leaves frame-0 A-pose!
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

          // Measure exact posed Hips & Head bone heights so cheering raised arms never distort waist or stature!
          let hipsWorldY: number | null = null;
          let headWorldY: number | null = null;
          rig.container.traverse((obj) => {
            if (!(obj as THREE.Bone).isBone) return;
            if (/(^|[:_])hips$/i.test(obj.name)) {
              obj.getWorldPosition(tmpV);
              hipsWorldY = tmpV.y;
            } else if (/(^|[:_])head$/i.test(obj.name)) {
              obj.getWorldPosition(tmpV);
              headWorldY = tmpV.y;
            }
          });

          const parts: ExtractedFanPart[] = [];
          const fullBox = new THREE.Box3();

          rig.container.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh || !mesh.geometry) return;
            const nameLower = `${mesh.name} ${mesh.parent?.name ?? ''}`.toLowerCase();
            if (/icosphere|sphere|widget|bone_?shape|collider|proxy/.test(nameLower)) return;

            const skinned = obj as THREE.SkinnedMesh;
            const bakedGeo = mesh.geometry.clone();
            let posAttr = bakedGeo.getAttribute('position');
            if (!posAttr || posAttr.count === 0) {
              bakedGeo.dispose();
              return;
            }
            if (!(posAttr.array instanceof Float32Array)) {
              const f32 = new Float32Array(posAttr.count * 3);
              for (let i = 0; i < posAttr.count; i++) {
                f32[i * 3] = posAttr.getX(i);
                f32[i * 3 + 1] = posAttr.getY(i);
                f32[i * 3 + 2] = posAttr.getZ(i);
              }
              posAttr = new THREE.BufferAttribute(f32, 3);
              bakedGeo.setAttribute('position', posAttr);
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

            parts.push({ geometry: bakedGeo, material: mat, tintable: false });
          });

          rig.mixer.stopAllAction();

          if (parts.length > 0 && !fullBox.isEmpty()) {
            const cx = (fullBox.min.x + fullBox.max.x) * 0.5;
            const cz = (fullBox.min.z + fullBox.max.z) * 0.5;
            const rawH = Math.max(0.1, fullBox.max.y - fullBox.min.y);
            // Prefer head-based stature when available so cheering fans with raised arms keep true human scale
            const headSpan =
              headWorldY !== null ? (headWorldY - fullBox.min.y) * 1.12 : rawH;
            const statureH =
              headSpan > rawH * 0.55 && headSpan <= rawH * 1.15 ? headSpan : rawH;
            const s = fanHeight / Math.max(0.1, statureH);
            const waistY =
              hipsWorldY !== null
                ? (hipsWorldY - fullBox.min.y) * s
                : fanHeight * 0.49;

            for (const p of parts) {
              p.geometry.translate(-cx, -fullBox.min.y, -cz);
              p.geometry.scale(s, s, s);
              applyRealWorldPantsAndSneakers(
                p.geometry,
                fanHeight,
                waistY,
                specs[idx].pantsColor,
                specs[idx].shoeColor
              );
              p.geometry.computeVertexNormals();
              p.geometry.computeBoundingBox();
              p.geometry.computeBoundingSphere();
            }
            results.push({ role: specs[idx].role, parts });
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
 * stitched grandstands (`layoutPromise`), with real-world Home/Away fan section segregation,
 * casual street-clothes spectators, jeans/trousers tailoring, and GPU arm-waving waves!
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
  isHomeCeremony?: boolean;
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
    isHomeCeremony = false,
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
  let cpuMatrixAccum = 0.04;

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

      // Priority 1: Clean Blender-baked `crowd-fan-1/2/3.glb` (passes real-human silhouette check, cached per session!)
      const fanPaths = [
        BAKED_SET_PATHS.crowdFan1,
        BAKED_SET_PATHS.crowdFan2,
        BAKED_SET_PATHS.crowdFan3,
      ];
      const heightKey = Math.round(fanHeight * 100);
      const cleanBaked = glbs
        .map((g, gi) =>
          g ? getCachedExtractedFanParts(`${fanPaths[gi]}_${heightKey}`, g.scene, fanHeight) : null
        )
        .filter((x): x is ExtractedFanPart[] => x !== null && x.length > 0);

      let variants: CrowdFanVariant[];
      let ownsResources = true;
      let isHighPolyRuntime = false;

      if (cleanBaked.length > 0) {
        variants = cleanBaked.map((parts) => ({ role: 'casual' as CrowdFanRole, parts }));
        ownsResources = false; // Shared across matches/ceremonies in `extractedFanPartsCache`
      } else {
        // Priority 2: Reuse the user's ACTUAL photorealistic `public/models/players/*.glb` models
        // dressed in real-world jeans/chinos/sneakers + club top jerseys OR normal street clothes!
        const runtimePlayers = await bakeRealPlayerCrowdVariants(
          homeColor,
          awayColor,
          fanHeight,
          isHomeCeremony
        );
        if (disposed) return;
        if (runtimePlayers && runtimePlayers.length > 0) {
          variants = runtimePlayers;
          ownsResources = false; // Shared across matches/ceremonies in `bakedPlayerCrowdCache`
          const samplePos = runtimePlayers[0].parts[0]?.geometry.getAttribute('position');
          isHighPolyRuntime = Boolean(samplePos && samplePos.count > 4500);
        } else {
          // Priority 3: Last-resort fallback only if zero player/crowd GLBs exist on disk
          variants = [0, 1, 2].map((poseIdx) => ({
            role: 'casual' as CrowdFanRole,
            parts: buildFallbackHumanFanParts(poseIdx, fanHeight),
          }));
        }
      }

      if (ownsResources) {
        variants.forEach((v) => v.parts.forEach((p) => disposables.push(p.geometry, p.material)));
      }

      // Build role-indexed lookup so Home fans & Away fans sit grouped in their own sections
      // while normal street-clothes spectators mix naturally across every stand!
      const homeIndices: number[] = [];
      const awayIndices: number[] = [];
      const casualIndices: number[] = [];
      variants.forEach((v, i) => {
        if (v.role === 'home') homeIndices.push(i);
        else if (v.role === 'away') awayIndices.push(i);
        else casualIndices.push(i);
      });
      const allIndices = variants.map((_, i) => i);

      // Crisp jersey / casual top colors (used if Priority 1/3 tintable meshes are active)
      const homeCol = new THREE.Color(homeColor || '#2563EB').lerp(new THREE.Color('#FFFFFF'), 0.2);
      const awayCol = new THREE.Color(awayColor || '#DC2626').lerp(new THREE.Color('#FFFFFF'), 0.2);
      const casualCols = [
        new THREE.Color('#334155'),
        new THREE.Color('#1E3454'),
        new THREE.Color('#DDD9D0'),
        new THREE.Color('#4E5B47'),
        new THREE.Color('#64748B'),
      ];

      const perSidePose: Record<keyof typeof sides, SeatSpot[][]> = {
        north: variants.map(() => []),
        south: variants.map(() => []),
        west: variants.map(() => []),
        east: variants.map(() => []),
      };

      let idx = 0;
      const pushSeat = (
        sideKey: keyof typeof sides,
        x: number,
        y: number,
        z: number,
        yaw: number
      ) => {
        // Real-world fan segregation:
        // - Ceremonies (Arena Debut / Trophy Lift): Home jerseys + normal streetwear only!
        // - Live 3D Match: Away fans grouped strictly in the Away End (`east` + right/away wing of `north`/`south`),
        //   Home fans grouped in Home stands (`west` + Home two-thirds of `north`/`south`),
        //   while normal casual spectators mix organically everywhere!
        const isAwayZone =
          !isHomeCeremony &&
          (sideKey === 'east' || ((sideKey === 'north' || sideKey === 'south') && x >= halfL * 0.34));

        const roll = ((idx * 43 + 17) % 100) / 100;
        let chosenRole: CrowdFanRole;
        if (isHomeCeremony) {
          chosenRole = roll < 0.52 ? 'home' : 'casual';
        } else if (isAwayZone) {
          chosenRole = roll < 0.66 ? 'away' : 'casual';
        } else {
          chosenRole = roll < 0.64 ? 'home' : 'casual';
        }

        const rolePool =
          chosenRole === 'home' && homeIndices.length > 0
            ? homeIndices
            : chosenRole === 'away' && awayIndices.length > 0
              ? awayIndices
              : casualIndices.length > 0
                ? casualIndices
                : allIndices;
        const variantIdx = rolePool[idx % rolePool.length];
        const color =
          chosenRole === 'home'
            ? homeCol
            : chosenRole === 'away'
              ? awayCol
              : casualCols[idx % casualCols.length];

        perSidePose[sideKey][variantIdx].push({
          x,
          y,
          z,
          yaw: yaw + (((idx * 13) % 9) - 4) * 0.055,
          scale: 0.94 + ((idx * 29) % 15) * 0.008,
          phase: idx * 0.57,
          speedMul: 0.86 + ((idx * 19) % 13) * 0.025,
          activeBias: ((idx * 11) % 10) / 10,
          color,
        });
        idx++;
      };

      if (layout?.worldSeats && layout.worldSeats.length > 0) {
        // EXACT 1:1 SEAT SNAPPING onto custom full-arena GLB seat tiers (`M_Seats_Lower` / `M_Seats_Upper`)!
        for (let si = 0; si < layout.worldSeats.length; si++) {
          const seatHash = (si * 23 + 7) % 100;
          if (seatHash < 2) continue;
          const ws = layout.worldSeats[si];
          pushSeat(ws.sideKey, ws.x, ws.y, ws.z, ws.yaw);
        }
      } else if (layout && layout.bays.length > 0 && layout.seatSlots.length > 0) {
        // EXACT 1:1 SEAT SNAPPING — transform every geometry-sampled bay seat slot into world space!
        for (let bi = 0; bi < layout.bays.length; bi++) {
          const bay = layout.bays[bi];
          const cosR = Math.cos(bay.rotY);
          const sinR = Math.sin(bay.rotY);
          for (let si = 0; si < layout.seatSlots.length; si++) {
            // Scatter natural empty seats evenly inside EVERY bay (~96% sold-out on ceremonies, ~90–92% in matches)
            const seatHash = (bi * 37 + si * 19 + 11) % 100;
            const skipEmpty = isHomeCeremony
              ? seatHash < 4
              : isHighPolyRuntime
                ? seatHash < 10
                : seatHash < 8;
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

      const sideOrder: (keyof typeof sides)[] = ['north', 'west', 'east', 'south'];
      for (let si = 0; si < sideOrder.length; si++) {
        const sideKey = sideOrder[si];
        const hasAny = perSidePose[sideKey].some((s) => s.length > 0);
        if (!hasAny) continue;
        await yieldToMainFrame();
        if (disposed) return;

        variants.forEach((variant, bi) => {
          const spots = perSidePose[sideKey][bi];
          if (spots.length === 0) return;
          const poseMeshes: THREE.InstancedMesh[] = variant.parts.map((part) => {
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
      }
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
      // Energetic stadium rhythm (~45% livelier than before) driving GPU arm-waving + rolling wave jumps!
      const bounceSpeed = 3.25 + reaction * 2.4;
      const swaySpeed = 1.95 + reaction * 1.05;
      const amp = 0.14 + reaction * 0.28;
      const swayAmp = 0.16 + reaction * 0.16;
      const leanAmp = 0.08 + reaction * 0.10;
      animPhase += safeDt * bounceSpeed;
      swayPhase += safeDt * swaySpeed;
      CROWD_SHADER_UNIFORMS.uCrowdTime.value += safeDt * (3.55 + reaction * 2.15);
      CROWD_SHADER_UNIFORMS.uCrowdExcite.value = reaction;

      // GPU vertex shader (uCrowdTime / uCrowdExcite) already animates every fan at 60 FPS with 0 CPU cost!
      // Skip per-frame CPU instanceMatrix buffer re-uploads on mobile so Adreno/Mali GPUs stay locked at 60 FPS.
      const isMobileTouch =
        typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches ||
          Math.min(window.innerWidth, window.innerHeight) <= 560);
      if (isMobileTouch) return;

      cpuMatrixAccum += safeDt;
      if (cpuMatrixAccum < 0.066) return;
      cpuMatrixAccum = 0;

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
