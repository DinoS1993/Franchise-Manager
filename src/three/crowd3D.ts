import * as THREE from 'three';
import type { SportId } from '../types/game';
import { BAKED_SET_PATHS, loadCachedGLB } from './playerAssetManager';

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

  // Only inspect vertices inside the seating bowl band (above floor, below roof canopy)
  const seatMinY = heightY * 0.06;
  const seatMaxY = heightY * 0.68;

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

  // Keep valid stepped seating depth slices (skip very front glass barrier & back wall gap)
  const validSlices: { iz: number; lz: number; y: number }[] = [];
  for (let iz = 2; iz <= nz - 3; iz++) {
    const y = sliceMedianY[iz];
    if (y > seatMinY && y < seatMaxY * 0.94) {
      const lz = minZ + ((iz + 0.5) / nz) * depthZ;
      validSlices.push({ iz, lz, y });
    }
  }

  if (validSlices.length === 0) {
    // Clean geometric fallback inside exact bay bounds
    const fallback: BaySeatSlot[] = [];
    for (let r = 0; r < targetRows; r++) {
      const u = (r + 0.5) / Math.max(1, targetRows);
      const lz = depthZ * 0.34 - u * (depthZ * 0.66);
      const ly = heightY * (0.12 + u * 0.44);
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

  // Build dense seat slots inside valid (non-stairwell) columns of each chosen row
  const slots: BaySeatSlot[] = [];
  const seatCols: number[] = [];
  for (let ix = 1; ix < nx - 1; ix++) {
    if (isSeatCol[ix]) seatCols.push(ix);
  }
  const strideX = Math.max(1, Math.round(seatCols.length / 12));

  for (let r = 0; r < chosenSlices.length; r++) {
    const sl = chosenSlices[r];
    for (let ci = 0; ci < seatCols.length; ci += strideX) {
      const ix = seatCols[ci];
      const cellY = cellMaxY[sl.iz * nx + ix];
      const baseY = cellY > seatMinY && Math.abs(cellY - sl.y) < 0.7 ? cellY : sl.y;
      const lx = minX + ((ix + 0.5) / nx) * widthX;
      // Seat feet slightly below backrest top & slightly forward so full torso + head sit cleanly IN the seat
      const ly = Math.max(0.12, baseY - 0.16);
      slots.push({ lx, ly, lz: sl.lz + 0.14 });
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

/**
 * Extracts and merges ALL usable meshes from a decimated 3D fan `.glb`
 * (`public/models/baked/crowd-fan-1/2/3.glb`) and normalizes cleanly to `targetHeight`
 * using 2nd–98th percentile vertex height so stray/outlier vertices or multi-material
 * splits can NEVER shrink spectators down to tiny dots.
 */
function extractFirstMesh(
  root: THREE.Object3D,
  targetHeight: number
): { geometry: THREE.BufferGeometry; material: THREE.Material } | null {
  root.updateMatrixWorld(true);

  const collected: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry.getAttribute('position')) {
      collected.push(m);
    }
  });
  if (collected.length === 0) return null;

  let primaryMesh = collected[0];
  let primaryVerts = 0;
  let totalVerts = 0;
  let allHaveUv = true;

  const bakedGeos: THREE.BufferGeometry[] = [];
  for (const m of collected) {
    const baseGeo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    baseGeo.applyMatrix4(m.matrixWorld);
    if (!baseGeo.getAttribute('normal')) {
      baseGeo.computeVertexNormals();
    }
    const posAttr = baseGeo.getAttribute('position');
    const count = posAttr?.count ?? 0;
    if (count === 0) {
      baseGeo.dispose();
      continue;
    }
    if (!baseGeo.getAttribute('uv')) {
      allHaveUv = false;
    }
    if (count > primaryVerts) {
      primaryVerts = count;
      primaryMesh = m;
    }
    totalVerts += count;
    bakedGeos.push(baseGeo);
  }

  if (totalVerts === 0) return null;

  const mergedPos = new Float32Array(totalVerts * 3);
  const mergedNorm = new Float32Array(totalVerts * 3);
  const mergedUv = allHaveUv ? new Float32Array(totalVerts * 2) : null;

  let vOffset = 0;
  for (const g of bakedGeos) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const count = pos.count;
    for (let i = 0; i < count; i++) {
      const dst3 = (vOffset + i) * 3;
      mergedPos[dst3] = pos.getX(i);
      mergedPos[dst3 + 1] = pos.getY(i);
      mergedPos[dst3 + 2] = pos.getZ(i);
      if (norm) {
        mergedNorm[dst3] = norm.getX(i);
        mergedNorm[dst3 + 1] = norm.getY(i);
        mergedNorm[dst3 + 2] = norm.getZ(i);
      } else {
        mergedNorm[dst3 + 1] = 1;
      }
      if (mergedUv && uv) {
        const dst2 = (vOffset + i) * 2;
        mergedUv[dst2] = uv.getX(i);
        mergedUv[dst2 + 1] = uv.getY(i);
      }
    }
    vOffset += count;
    g.dispose();
  }

  // Compute robust percentile bounds (2nd–98th percentile Y, 10th–90th X/Z) so stray decimated
  // or armature-offset vertices NEVER inflate bounding height and shrink the human silhouette!
  const xs = new Float32Array(totalVerts);
  const ys = new Float32Array(totalVerts);
  const zs = new Float32Array(totalVerts);
  for (let i = 0; i < totalVerts; i++) {
    xs[i] = mergedPos[i * 3];
    ys[i] = mergedPos[i * 3 + 1];
    zs[i] = mergedPos[i * 3 + 2];
  }
  xs.sort();
  ys.sort();
  zs.sort();

  const p02Y = ys[Math.floor(totalVerts * 0.02)];
  const p98Y = ys[Math.min(totalVerts - 1, Math.floor(totalVerts * 0.98))];
  const bodyH = Math.max(0.05, p98Y - p02Y);
  const cx = (xs[Math.floor(totalVerts * 0.1)] + xs[Math.floor(totalVerts * 0.9)]) * 0.5;
  const cz = (zs[Math.floor(totalVerts * 0.1)] + zs[Math.floor(totalVerts * 0.9)]) * 0.5;

  const minClampY = p02Y - bodyH * 0.12;
  const maxClampY = p98Y + bodyH * 0.12;
  const sY = targetHeight / bodyH;
  // Subtle 1.14x horizontal fullness gives crisp athletic shoulder presence matching stadium seat width
  const sXZ = sY * 1.14;

  for (let i = 0; i < totalVerts; i++) {
    const i3 = i * 3;
    const clampedY = Math.max(minClampY, Math.min(maxClampY, mergedPos[i3 + 1]));
    mergedPos[i3] = (mergedPos[i3] - cx) * sXZ;
    mergedPos[i3 + 1] = (clampedY - p02Y) * sY;
    mergedPos[i3 + 2] = (mergedPos[i3 + 2] - cz) * sXZ;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  if (mergedUv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const rawMat = Array.isArray(primaryMesh.material) ? primaryMesh.material[0] : primaryMesh.material;
  const mat =
    rawMat instanceof THREE.MeshStandardMaterial
      ? rawMat.clone()
      : new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.72, metalness: 0.04 });
  if (mat instanceof THREE.MeshStandardMaterial) {
    mat.roughness = Math.max(0.62, mat.roughness);
    mat.metalness = Math.min(0.08, mat.metalness);
  }
  return { geometry: geo, material: mat };
}

/**
 * Seats dense 3D human spectator models (`crowd-fan-1/2/3.glb`) snapped 1:1 onto the
 * actual sampled seats of the stitched grandstands (`layoutPromise`), with automatic
 * stairwell avoidance, zero roof-gap floating, and configurable `fanHeight` (1.88m for
 * eye-level ceremonies, 2.38m for Live 3D Broadcast match visibility!).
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
    rows = 7,
    includeSides = true,
    includeSouth = false,
    standGap = 2.4,
    fanHeight = 1.9,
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
    mesh: THREE.InstancedMesh;
    spots: SeatSpot[];
  }
  const buckets: PoseBucket[] = [];
  const dummy = new THREE.Object3D();

  void (async () => {
    const [glbs, layout] = await Promise.all([
      Promise.all([
        loadCachedGLB(BAKED_SET_PATHS.crowdFan1),
        loadCachedGLB(BAKED_SET_PATHS.crowdFan2),
        loadCachedGLB(BAKED_SET_PATHS.crowdFan3),
      ]),
      layoutPromise ?? Promise.resolve(null),
    ]);
    if (disposed) return;

    const extracted = glbs
      .map((g) => (g ? extractFirstMesh(g.scene, fanHeight) : null))
      .filter((x): x is { geometry: THREE.BufferGeometry; material: THREE.Material } => x !== null);

    if (extracted.length === 0) return;
    extracted.forEach((e) => disposables.push(e.geometry, e.material));

    // Bright crisp jerseys so spectators POP cleanly against the darker club-colored stadium seats!
    const homeCol = new THREE.Color(homeColor).lerp(new THREE.Color('#FFFFFF'), 0.24);
    const awayCol = new THREE.Color(awayColor).lerp(new THREE.Color('#FFFFFF'), 0.24);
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
        scale: 0.94 + ((idx * 29) % 15) * 0.009,
        phase: idx * 0.57,
        speedMul: 0.84 + ((idx * 19) % 13) * 0.025,
        activeBias: ((idx * 11) % 10) / 10,
        color,
      });
      idx++;
    };

    if (layout && layout.bays.length > 0 && layout.seatSlots.length > 0) {
      // EXACT 1:1 SEAT SNAPPING — transform every geometry-sampled bay seat slot into world space!
      for (const bay of layout.bays) {
        const cosR = Math.cos(bay.rotY);
        const sinR = Math.sin(bay.rotY);
        for (let si = 0; si < layout.seatSlots.length; si++) {
          // Leave ~10% natural empty seats so it looks organic & authentic
          if (((idx + si * 7) % 11) === 0) {
            idx++;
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

    (Object.keys(sides) as (keyof typeof sides)[]).forEach((sideKey) => {
      extracted.forEach((asset, bi) => {
        const spots = perSidePose[sideKey][bi];
        if (spots.length === 0) return;
        const im = new THREE.InstancedMesh(asset.geometry, asset.material, spots.length);
        im.frustumCulled = false;
        for (let i = 0; i < spots.length; i++) {
          const sp = spots[i];
          dummy.position.set(sp.x, sp.y, sp.z);
          dummy.rotation.set(0, sp.yaw, 0);
          dummy.scale.setScalar(sp.scale);
          dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
          im.setColorAt(i, sp.color);
        }
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        sides[sideKey].add(im);
        buckets.push({ sideKey, mesh: im, spots });
      });
    });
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
        reaction = Math.max(0, reaction - safeDt * 0.42);
      }
      // Integrate phase incrementally so reaction decay NEVER causes sec * d(speed)/dt strobing!
      const bounceSpeed = 1.45 + reaction * 2.35; // 1.45 rad/s calm idle -> 3.80 rad/s lively cheer
      const swaySpeed = 0.85 + reaction * 0.65;
      const amp = 0.02 + reaction * 0.13;
      const swayAmp = 0.032 + reaction * 0.04;
      animPhase += safeDt * bounceSpeed;
      swayPhase += safeDt * swaySpeed;

      for (let b = 0; b < buckets.length; b++) {
        const bucket = buckets[b];
        if (!sides[bucket.sideKey].visible) continue;
        for (let i = 0; i < bucket.spots.length; i++) {
          const sp = bucket.spots[i];
          const wave = Math.sin(animPhase * sp.speedMul + sp.phase);
          const bounce = Math.max(0, wave) * amp * (0.55 + sp.activeBias * 0.45);
          dummy.position.set(sp.x, sp.y + bounce, sp.z);
          dummy.rotation.set(
            0,
            sp.yaw + Math.sin(swayPhase * sp.speedMul + sp.phase) * swayAmp,
            0
          );
          dummy.scale.setScalar(sp.scale);
          dummy.updateMatrix();
          bucket.mesh.setMatrixAt(i, dummy.matrix);
        }
        bucket.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };
}
