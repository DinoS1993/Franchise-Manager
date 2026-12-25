import * as THREE from 'three';
import type { SportId } from '../types/game';
import { BAKED_SET_PATHS, loadCachedGLB } from './playerAssetManager';

export interface Crowd3DHandle {
  group: THREE.Group;
  update: (sec: number, dt: number) => void;
  triggerReaction: (intensity?: number) => void;
  dispose: () => void;
}

export interface GrandstandMountResult {
  group: THREE.Group;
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
  // Front seating lip has a LOWER average height than the tall back wall/roof.
  // If -Z has lower average height than +Z, flip 180° so the low front faces +Z!
  return negYSum / negCount < posYSum / posCount;
}

/**
 * Normalizes a single modular grandstand GLB (e.g. `stadium-grandstand.glb` or `indoor-grandstand.glb`)
 * so its longest horizontal span runs along X, its low seating front faces +Z, its base sits at y = 0,
 * and its span/height match the target stadium dimensions cleanly without squashing.
 */
function normalizeModularGrandstand(
  rawScene: THREE.Object3D,
  targetSpanX: number,
  targetMaxHeight: number
): { node: THREE.Group; depthZ: number; heightY: number } {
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
  const scaleX = targetSpanX / safeX;
  // Keep vertical/depth scale natural so seats & stairs never look paper-thin or stretched
  const uniformScale = Math.min(scaleX, targetMaxHeight / safeY);
  const finalScaleY = Math.max(uniformScale * 0.85, Math.min(targetMaxHeight / safeY, scaleX * 0.95));
  const finalScaleZ = Math.min(scaleX * 0.9, finalScaleY * 1.15);

  wrapper.scale.set(scaleX, finalScaleY, finalScaleZ);
  wrapper.updateMatrixWorld(true);
  const finalBox = new THREE.Box3().setFromObject(wrapper);
  const finalSize = new THREE.Vector3();
  finalBox.getSize(finalSize);

  // Ensure crisp night-lit material response (prevent pure black or blinding white surfaces)
  wrapper.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    m.frustumCulled = false;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mat) => {
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.roughness = Math.max(0.45, Math.min(0.92, mat.roughness));
      }
    });
  });

  return { node: wrapper, depthZ: finalSize.z, heightY: finalSize.y };
}

/**
 * Loads real 3D artist-modeled stadium / grandstand `.glb` assets and rings them around the
 * Far (-Z), Left (-X), and Right (+X) touchlines while keeping the broadcast camera nearside (+Z)
 * 100% open and unobstructed.
 *
 * Priority:
 *  1. Prepared full venue GLB (`public/models/venues/venue-{outdoor|indoor|aquatic}.glb`)
 *  2. Existing modular grandstand GLB (`public/models/stadiums/stadium-grandstand.glb` or `indoor-grandstand.glb`)
 */
export function mountReal3DGrandstands(params: {
  sportId: SportId | 'pvp';
  halfL: number;
  halfW: number;
  clubPrimary: string;
  includeSides?: boolean;
}): GrandstandMountResult {
  const { sportId, halfL, halfW, includeSides = true } = params;
  const group = new THREE.Group();
  const isIndoor =
    sportId === 'basketball' ||
    sportId === 'handball' ||
    sportId === 'volleyball' ||
    sportId === 'ice_hockey' ||
    sportId === 'water_polo';
  const isPool = sportId === 'water_polo';

  let disposed = false;

  const preparedPath = isPool
    ? BAKED_SET_PATHS.venueAquatic
    : isIndoor
      ? BAKED_SET_PATHS.venueIndoor
      : BAKED_SET_PATHS.venueOutdoor;

  const modularPath = isIndoor
    ? BAKED_SET_PATHS.indoorGrandstand
    : BAKED_SET_PATHS.stadiumGrandstand;

  const loaded = (async () => {
    // Priority 1: Prepared normalized venue GLB from `scripts/blender/prepare_venue_glb.py`
    const prepared = await loadCachedGLB(preparedPath);
    if (disposed) return false;
    if (prepared) {
      const shell = prepared.scene.clone(true);
      const refHalfL = isPool ? 15 : isIndoor ? 17 : 28;
      const refHalfW = isPool ? 10 : isIndoor ? 10 : 18;
      shell.scale.set(halfL / refHalfL, Math.min(1.15, Math.max(0.75, halfW / refHalfW)), halfW / refHalfW);
      group.add(shell);
      return true;
    }

    // Priority 2: Direct modular 3D grandstands from `public/models/stadiums/`
    const modular = await loadCachedGLB(modularPath);
    if (disposed || !modular) return false;

    const targetHeight = isIndoor ? 9.8 : 12.2;
    const farSpan = halfL * 2 + 8;
    const farBuilt = normalizeModularGrandstand(modular.scene, farSpan, targetHeight);
    const farDist = halfW + farBuilt.depthZ * 0.5 + 2.2;
    farBuilt.node.position.set(0, 0, -farDist);
    group.add(farBuilt.node);

    if (includeSides) {
      const sideSpan = halfW * 2 + 6;
      for (const side of [-1, 1]) {
        const sideBuilt = normalizeModularGrandstand(modular.scene, sideSpan, targetHeight * 0.92);
        const sideDist = halfL + sideBuilt.depthZ * 0.5 + 2.2;
        sideBuilt.node.position.set(side * sideDist, 0, -0.5);
        sideBuilt.node.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        group.add(sideBuilt.node);
      }
    }
    return true;
  })();

  return {
    group,
    loaded,
    dispose: () => {
      disposed = true;
    },
  };
}

/**
 * Extracts the first usable BufferGeometry + Material from a decimated 3D fan `.glb`
 * (`public/models/baked/crowd-fan-1/2/3.glb`) for single-draw-call InstancedMesh rendering.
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

  // Normalize fan height to 1.75m grounded at y=0
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (bb) {
    const h = Math.max(0.05, bb.max.y - bb.min.y);
    const cx = (bb.min.x + bb.max.x) * 0.5;
    const cz = (bb.min.z + bb.max.z) * 0.5;
    geo.translate(-cx, -bb.min.y, -cz);
    const s = 1.75 / h;
    geo.scale(s, s, s);
  }

  const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const mat =
    rawMat instanceof THREE.MeshStandardMaterial
      ? rawMat.clone()
      : new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.78, metalness: 0.04 });
  if (mat instanceof THREE.MeshStandardMaterial) {
    mat.roughness = Math.max(0.68, mat.roughness);
    mat.metalness = Math.min(0.1, mat.metalness);
  }
  return { geometry: geo, material: mat };
}

/**
 * Seats real decimated 3D human spectator models (`crowd-fan-1/2/3.glb` generated from your own
 * `public/models/players/*.glb` characters!) along the 3D stadium tiers in ONLY 3 InstancedMesh
 * draw calls total (65% Home / 15% Away / 20% Neutral dark jackets), with smooth idle sway
 * and a `triggerReaction()` cheer bounce on goals, points, and player unveils!
 */
export function createReal3DInstancedCrowd(params: {
  halfL: number;
  halfW: number;
  homeColor: string;
  awayColor: string;
  rows?: number;
  includeSides?: boolean;
}): Crowd3DHandle {
  const { halfL, halfW, homeColor, awayColor, rows = 5, includeSides = true } = params;
  const group = new THREE.Group();
  const disposables: (THREE.Material | THREE.BufferGeometry)[] = [];

  let disposed = false;
  let reaction = 0;

  interface PoseBucket {
    mesh: THREE.InstancedMesh;
    spots: { x: number; y: number; z: number; yaw: number; scale: number; phase: number }[];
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

    const homeCol = new THREE.Color(homeColor).lerp(new THREE.Color('#FFFFFF'), 0.15);
    const awayCol = new THREE.Color(awayColor).lerp(new THREE.Color('#FFFFFF'), 0.15);
    const neutrals = [
      new THREE.Color('#475569'),
      new THREE.Color('#334155'),
      new THREE.Color('#64748B'),
    ];

    const perPose: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      scale: number;
      phase: number;
      color: THREE.Color;
    }[][] = extracted.map(() => []);

    const aisleSpacing = Math.max(9.5, (halfL * 2) / 4.2);
    let idx = 0;
    const pushSeat = (x: number, y: number, z: number, yaw: number) => {
      const rPick = ((idx * 37) % 100) / 100;
      const color =
        rPick < 0.65 ? homeCol : rPick < 0.8 ? awayCol : neutrals[idx % neutrals.length];
      perPose[idx % extracted.length].push({
        x,
        y,
        z,
        yaw: yaw + (((idx * 13) % 9) - 4) * 0.05,
        scale: 0.92 + ((idx * 29) % 17) * 0.01,
        phase: idx * 0.57,
        color,
      });
      idx++;
    };

    // Far touchline seating rows
    for (let r = 0; r < rows; r++) {
      const ry = 1.05 + r * 0.98;
      const rz = -(halfW + 3.1 + r * 1.18);
      for (let x = -halfL - 2; x <= halfL + 2; x += 1.05) {
        const aisleDist = Math.abs((((x + halfL) % aisleSpacing) + aisleSpacing) % aisleSpacing);
        if (aisleDist < 0.75 || aisleDist > aisleSpacing - 0.75) continue;
        pushSeat(x + (((idx * 17) % 9) - 4) * 0.05, ry, rz, 0);
      }
    }

    // Left & Right endzone seating rows
    if (includeSides) {
      for (let r = 0; r < Math.min(4, rows); r++) {
        const ry = 1.05 + r * 0.98;
        const rxOff = halfL + 3.1 + r * 1.18;
        for (let z = -halfW; z <= halfW; z += 1.3) {
          pushSeat(-rxOff, ry, z, Math.PI / 2);
          pushSeat(rxOff, ry, z, -Math.PI / 2);
        }
      }
    }

    extracted.forEach((asset, bi) => {
      const spots = perPose[bi];
      if (spots.length === 0) return;
      disposables.push(asset.geometry, asset.material);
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
      group.add(im);
      buckets.push({ mesh: im, spots });
    });
  })();

  return {
    group,
    triggerReaction: (intensity = 1.0) => {
      reaction = Math.min(1.5, Math.max(reaction, intensity));
    },
    update: (sec: number, dt: number) => {
      if (buckets.length === 0) return;
      if (reaction > 0.001) {
        reaction = Math.max(0, reaction - dt * 0.75);
      }
      const speed = 3.2 + reaction * 6.5;
      const amp = 0.045 + reaction * 0.28;
      for (let b = 0; b < buckets.length; b++) {
        const bucket = buckets[b];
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
