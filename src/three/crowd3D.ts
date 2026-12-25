import * as THREE from 'three';
import type { SportId } from '../types/game';
import { BAKED_SET_PATHS, loadCachedGLB } from './playerAssetManager';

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
 * Prepares ONE modular grandstand bay scaled uniformly to true human-seat proportions
 * (`baySpanX` ~12-14m so individual seats are ~0.65m wide instead of giant 3.5m sofas!)
 * and tones down overly bright white plastic materials for realistic night-stadium contrast.
 */
function buildSingleHumanScaleBay(
  rawScene: THREE.Object3D,
  baySpanX: number,
  maxHeightY: number,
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
  // Strict uniform human-seat scaling so seats & stairs stay realistic proportions!
  const uniformScale = Math.min(baySpanX / safeX, maxHeightY / safeY);
  wrapper.scale.setScalar(uniformScale);
  wrapper.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);

  // Tone down overly bright white grandstand plastic into realistic night-lit stadium slate/concrete
  const clonedMats = new Map<THREE.Material, THREE.Material>();
  wrapper.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    m.frustumCulled = false;
    const origMats = Array.isArray(m.material) ? m.material : [m.material];
    const nextMats = origMats.map((mat) => {
      const cached = clonedMats.get(mat);
      if (cached) return cached;
      if (mat instanceof THREE.MeshStandardMaterial) {
        const toned = mat.clone();
        const lum = toned.color.r * 0.299 + toned.color.g * 0.587 + toned.color.b * 0.114;
        if (lum > 0.52) {
          toned.color.multiplyScalar(0.56);
        } else {
          toned.color.multiplyScalar(0.8);
        }
        toned.roughness = Math.max(0.62, Math.min(0.92, toned.roughness));
        toned.metalness = Math.min(0.25, toned.metalness);
        clonedMats.set(mat, toned);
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
 * Stitches `bayCount` human-scale grandstand bays cleanly edge-to-edge to span `totalSpan`.
 */
function stitchBayRow(
  bayTemplate: THREE.Group,
  bayWidth: number,
  totalSpan: number
): THREE.Group {
  const row = new THREE.Group();
  const count = Math.max(2, Math.ceil(totalSpan / Math.max(2, bayWidth)));
  const spacing = bayWidth * 0.992; // Tiny overlap eliminates hairline seams between bays
  const startX = -((count - 1) * spacing) * 0.5;
  for (let i = 0; i < count; i++) {
    const clone = bayTemplate.clone(true);
    clone.position.x = startX + i * spacing;
    row.add(clone);
  }
  return row;
}

/**
 * Loads real artist-modeled 3D grandstands / venues and stitches multiple human-scale bays
 * seamlessly around ALL 4 SIDES (`north` -Z, `south` +Z, `west` -X, `east` +X).
 * Callers can dynamically toggle any single side (`sides.south.visible = false` in Broadcast,
 * `sides.west.visible = false` in Endzone) so the camera ALWAYS sees stands on Left, Far & Right
 * and NEVER clips through a stand behind the camera!
 */
export function mountReal3DGrandstands(params: {
  sportId: SportId | 'pvp';
  halfL: number;
  halfW: number;
  clubPrimary: string;
  includeSides?: boolean;
  includeSouth?: boolean;
  standGap?: number;
}): GrandstandMountResult {
  const {
    sportId,
    halfL,
    halfW,
    includeSides = true,
    includeSouth = false,
    standGap = 2.6,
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

  const loaded = (async () => {
    // Priority 1: Prepared full venue GLB from `scripts/blender/prepare_venue_glb.py`
    const prepared = await loadCachedGLB(preparedPath);
    if (disposed) return false;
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
      return true;
    }

    // Priority 2: Stitch multiple human-scale modular bays from `public/models/stadiums/`!
    const modular = await loadCachedGLB(modularPath);
    if (disposed || !modular) return false;

    const baySpanX = isIndoor ? 12.5 : 14.5;
    const maxBayHeight = isIndoor ? 7.6 : 8.8;
    const bay = buildSingleHumanScaleBay(modular.scene, baySpanX, maxBayHeight, disposables);
    const farSpan = halfL * 2 + 8;
    const sideSpan = halfW * 2 + 6;
    const offsetZ = halfW + bay.depthZ * 0.5 + standGap;
    const offsetX = halfL + bay.depthZ * 0.5 + standGap;

    // North (-Z, facing +Z)
    const northRow = stitchBayRow(bay.template, bay.widthX, farSpan);
    northRow.position.set(0, 0, -offsetZ);
    sides.north.add(northRow);

    // South (+Z, facing -Z — shown cleanly in Endzone camera, hidden in Broadcast camera!)
    if (includeSouth) {
      const southRow = stitchBayRow(bay.template, bay.widthX, farSpan);
      southRow.position.set(0, 0, offsetZ);
      southRow.rotation.y = Math.PI;
      sides.south.add(southRow);
    }

    // West (-X, facing +X) & East (+X, facing -X)
    if (includeSides) {
      const westRow = stitchBayRow(bay.template, bay.widthX, sideSpan);
      westRow.position.set(-offsetX, 0, 0);
      westRow.rotation.y = Math.PI / 2;
      sides.west.add(westRow);

      const eastRow = stitchBayRow(bay.template, bay.widthX, sideSpan);
      eastRow.position.set(offsetX, 0, 0);
      eastRow.rotation.y = -Math.PI / 2;
      sides.east.add(eastRow);
    }

    return true;
  })();

  return {
    group,
    sides,
    loaded,
    dispose: () => {
      disposed = true;
      for (const m of disposables) m.dispose();
    },
  };
}

/**
 * Extracts the first usable BufferGeometry + Material from a decimated 3D fan `.glb`
 * (`public/models/baked/crowd-fan-1/2/3.glb`) normalized cleanly to `1.82m` human height.
 */
function extractFirstMesh(
  root: THREE.Object3D
): { geometry: THREE.BufferGeometry; material: THREE.Material } | null {
  let found: THREE.Mesh | null = null;
  root.traverse((obj) => {
    if (found) return;
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry) found = m;
  });
  if (!found) return null;
  const mesh = found as THREE.Mesh;
  const geo = mesh.geometry.clone();
  mesh.updateMatrixWorld(true);
  geo.applyMatrix4(mesh.matrixWorld);

  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (bb) {
    const h = Math.max(0.05, bb.max.y - bb.min.y);
    const cx = (bb.min.x + bb.max.x) * 0.5;
    const cz = (bb.min.z + bb.max.z) * 0.5;
    geo.translate(-cx, -bb.min.y, -cz);
    const s = 1.82 / h;
    geo.scale(s, s, s);
  }

  const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const mat =
    rawMat instanceof THREE.MeshStandardMaterial
      ? rawMat.clone()
      : new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.78, metalness: 0.04 });
  if (mat instanceof THREE.MeshStandardMaterial) {
    mat.roughness = Math.max(0.66, mat.roughness);
    mat.metalness = Math.min(0.1, mat.metalness);
  }
  return { geometry: geo, material: mat };
}

/**
 * Seats dense, human-scale decimated 3D human spectator models (`crowd-fan-1/2/3.glb`)
 * across all 4 stadium sides (`north`, `south`, `west`, `east`) matched to our stitched
 * human-scale grandstand rows (65% Home / 15% Away / 20% Neutral dark jackets), with
 * smooth idle cheering sway and `triggerReaction()` bounce spikes!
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
}): Crowd3DHandle {
  const {
    halfL,
    halfW,
    homeColor,
    awayColor,
    rows = 7,
    includeSides = true,
    includeSouth = false,
    standGap = 2.6,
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

  interface SeatSpot {
    x: number;
    y: number;
    z: number;
    yaw: number;
    scale: number;
    phase: number;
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
    const glbs = await Promise.all([
      loadCachedGLB(BAKED_SET_PATHS.crowdFan1),
      loadCachedGLB(BAKED_SET_PATHS.crowdFan2),
      loadCachedGLB(BAKED_SET_PATHS.crowdFan3),
    ]);
    if (disposed) return;

    const extracted = glbs
      .map((g) => (g ? extractFirstMesh(g.scene) : null))
      .filter((x): x is { geometry: THREE.BufferGeometry; material: THREE.Material } => x !== null);

    if (extracted.length === 0) return;
    extracted.forEach((e) => disposables.push(e.geometry, e.material));

    const homeCol = new THREE.Color(homeColor).lerp(new THREE.Color('#FFFFFF'), 0.14);
    const awayCol = new THREE.Color(awayColor).lerp(new THREE.Color('#FFFFFF'), 0.14);
    const neutrals = [
      new THREE.Color('#475569'),
      new THREE.Color('#334155'),
      new THREE.Color('#64748B'),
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
        rPick < 0.65 ? homeCol : rPick < 0.8 ? awayCol : neutrals[idx % neutrals.length];
      perSidePose[sideKey][idx % extracted.length].push({
        x,
        y,
        z,
        yaw: yaw + (((idx * 13) % 9) - 4) * 0.06,
        scale: 0.96 + ((idx * 29) % 15) * 0.01,
        phase: idx * 0.57,
        color,
      });
      idx++;
    };

    // Match dense 7-row seating rake to human-scale stitched grandstand bays (~0.68m seat pitch)
    const rowDy = 0.64;
    const rowDz = 0.84;
    const baseY = 0.88;
    const seatSpacing = 0.72;
    const bayWidthApprox = 14.0;

    // North (-Z)
    for (let r = 0; r < rows; r++) {
      const ry = baseY + r * rowDy;
      const rz = -(halfW + standGap + 0.95 + r * rowDz);
      for (let x = -halfL - 3; x <= halfL + 3; x += seatSpacing) {
        // Small gap at bay center stairwell
        const modBay = Math.abs((((x % bayWidthApprox) + bayWidthApprox) % bayWidthApprox) - bayWidthApprox * 0.5);
        if (modBay < 0.85) continue;
        pushSeat('north', x + (((idx * 17) % 7) - 3) * 0.03, ry, rz, 0);
      }
    }

    // South (+Z, facing -Z)
    if (includeSouth) {
      for (let r = 0; r < Math.min(5, rows); r++) {
        const ry = baseY + r * rowDy;
        const rz = halfW + standGap + 0.95 + r * rowDz;
        for (let x = -halfL - 2; x <= halfL + 2; x += seatSpacing * 1.15) {
          pushSeat('south', x, ry, rz, Math.PI);
        }
      }
    }

    // West (-X) & East (+X)
    if (includeSides) {
      for (let r = 0; r < Math.min(5, rows); r++) {
        const ry = baseY + r * rowDy;
        const rxOff = halfL + standGap + 0.95 + r * rowDz;
        for (let z = -halfW - 1; z <= halfW + 1; z += seatSpacing * 1.15) {
          pushSeat('west', -rxOff, ry, z, Math.PI / 2);
          pushSeat('east', rxOff, ry, z, -Math.PI / 2);
        }
      }
    }

    (Object.keys(sides) as (keyof typeof sides)[]).forEach((sideKey) => {
      extracted.forEach((asset, bi) => {
        const spots = perSidePose[sideKey][bi];
        if (spots.length === 0) return;
        const im = new THREE.InstancedMesh(asset.geometry, asset.material, spots.length);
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
      reaction = Math.min(1.5, Math.max(reaction, intensity));
    },
    update: (sec: number, dt: number) => {
      if (buckets.length === 0) return;
      if (reaction > 0.001) {
        reaction = Math.max(0, reaction - dt * 0.75);
      }
      const speed = 3.2 + reaction * 6.5;
      const amp = 0.05 + reaction * 0.3;
      for (let b = 0; b < buckets.length; b++) {
        const bucket = buckets[b];
        if (!sides[bucket.sideKey].visible) continue;
        for (let i = 0; i < bucket.spots.length; i++) {
          const sp = bucket.spots[i];
          const bounce = Math.max(0, Math.sin(sec * speed + sp.phase)) * amp;
          dummy.position.set(sp.x, sp.y + bounce, sp.z);
          dummy.rotation.set(0, sp.yaw + Math.sin(sec * 1.4 + sp.phase) * 0.04, 0);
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
