import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ClubIdentity } from '../../types/game';
import type { TrophyCeremonyPayload } from './cinematicTypes';
import {
  create3DTrophyMesh,
  createArticulatedAthlete,
  createSponsorWallTexture,
  createStadiumTurfTexture,
  pickAthleteAppearance,
  resolveHomeKit,
  type ArticulatedAthleteRig,
} from './cinematic3DUtils';
import {
  extractSkeletonMeta,
  instantiateRealisticAthlete,
  loadCinematicAnimationBuckets,
  loadPreferredAthleteGLB,
  loadRealisticTrophyGLB,
} from './cinematicAssetLoader';

interface TrophyCeremony3DStageProps {
  payload: TrophyCeremonyPayload;
  club: ClubIdentity;
  elapsedMs: number;
  paused: boolean;
  runKey: number;
  onAssetStatus?: (label: string) => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

function easeInOutQuad(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

interface RealSquadMember {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  rightHandBone: THREE.Object3D | null;
  leftHandBone: THREE.Object3D | null;
  headBone: THREE.Object3D | null;
  baseY: number;
  baseYaw: number;
  phase: number;
  isCaptain: boolean;
  cheerAction: THREE.AnimationAction | null;
  kneeAction: THREE.AnimationAction | null;
  activeMode: 'ready' | 'celebrate';
}

export const TrophyCeremony3DStage: React.FC<TrophyCeremony3DStageProps> = ({
  payload,
  club,
  elapsedMs,
  paused,
  runKey,
  onAssetStatus,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const clockRef = useRef({ elapsedMs, paused });
  clockRef.current.elapsedMs = elapsedMs;
  clockRef.current.paused = paused;
  const onAssetStatusRef = useRef(onAssetStatus);
  onAssetStatusRef.current = onAssetStatus;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    const { kit, sponsorText } = resolveHomeKit(club);
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(220, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050915');
    scene.fog = new THREE.FogExp2('#050915', 0.022);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 160);
    camera.position.set(0, 3.1, 10.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.7;
    pmrem.dispose();

    // Stadium night lighting + golden championship key & rim spotlights
    const hemi = new THREE.HemisphereLight('#FEF3C7', '#091124', 0.62);
    scene.add(hemi);

    const keySpot = new THREE.SpotLight('#FFF7ED', 58, 42, Math.PI / 4, 0.45, 1.05);
    keySpot.position.set(4.5, 11.5, 8.5);
    keySpot.castShadow = true;
    keySpot.shadow.mapSize.set(1024, 1024);
    scene.add(keySpot);

    const goldRim = new THREE.SpotLight('#FBBF24', 48, 38, Math.PI / 3.5, 0.5, 1.05);
    goldRim.position.set(-5.5, 9.5, -5.5);
    scene.add(goldRim);

    const clubRim = new THREE.PointLight(kit.primary || '#38BDF8', 24, 24);
    clubRim.position.set(5.2, 4.2, -3.0);
    scene.add(clubRim);

    // Striped night stadium turf
    const turfTex = createStadiumTurfTexture();
    const turf = new THREE.Mesh(
      new THREE.PlaneGeometry(56, 56),
      new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.88 })
    );
    turf.rotation.x = -Math.PI / 2;
    turf.receiveShadow = true;
    scene.add(turf);

    // Red ceremonial carpet leading to podium
    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.03, 9.0),
      new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.78 })
    );
    carpet.position.set(0, 0.015, 4.6);
    carpet.receiveShadow = true;
    scene.add(carpet);

    // 2-Tier Championship Ceremony Podium
    const podiumGroup = new THREE.Group();
    scene.add(podiumGroup);

    const stageMat = new THREE.MeshStandardMaterial({ color: '#0F172A', metalness: 0.45, roughness: 0.3 });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      emissive: '#D97706',
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.2,
    });
    const clubGlowMat = new THREE.MeshStandardMaterial({
      color: kit.primary || '#0EA5E9',
      emissive: kit.primary || '#0EA5E9',
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });

    const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.48, 3.8), stageMat);
    baseDeck.position.y = 0.24;
    baseDeck.receiveShadow = true;
    baseDeck.castShadow = true;
    podiumGroup.add(baseDeck);

    const baseRim = new THREE.Mesh(new THREE.BoxGeometry(8.68, 0.08, 3.88), goldTrimMat);
    baseRim.position.y = 0.48;
    podiumGroup.add(baseRim);

    const centerRiser = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.26, 2.2), stageMat);
    centerRiser.position.set(0, 0.61, 0.1);
    centerRiser.receiveShadow = true;
    podiumGroup.add(centerRiser);

    const riserTrim = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.06, 2.28), clubGlowMat);
    riserTrim.position.set(0, 0.74, 0.1);
    podiumGroup.add(riserTrim);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, 0.82, 24),
      new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.5, roughness: 0.25 })
    );
    plinth.position.set(0, 0.74 + 0.41, 0.72);
    plinth.castShadow = true;
    podiumGroup.add(plinth);

    const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 10, 28), goldTrimMat);
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.set(0, 0.74 + 0.82, 0.72);
    podiumGroup.add(plinthRing);

    const wallTex = createSponsorWallTexture(
      club.name,
      club.shortCode,
      kit.primary,
      kit.secondary,
      payload.title
    );
    const backdropWall = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 3.1, 0.22),
      new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.45 })
    );
    backdropWall.position.set(0, 2.02, -1.78);
    podiumGroup.add(backdropWall);

    const trussMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.75, roughness: 0.3 });
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.4, 0.28), trussMat);
      pillar.position.set(side * 4.25, 2.65, -1.55);
      podiumGroup.add(pillar);
    }
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.34, 0.4), goldTrimMat);
    headerBar.position.set(0, 4.78, -1.55);
    podiumGroup.add(headerBar);

    // Distant curved stadium stands + cheering crowd dots
    const standMat = new THREE.MeshStandardMaterial({ color: '#0B1324', roughness: 0.92 });
    for (let tier = 0; tier < 3; tier++) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(36, 1.8, 2.4), standMat);
      stand.position.set(0, 1.2 + tier * 2.1, -13 - tier * 2.5);
      scene.add(stand);
    }
    const fanGeo = new THREE.SphereGeometry(0.16, 6, 6);
    const fanMat = new THREE.MeshBasicMaterial({ color: '#475569' });
    const fanCount = 240;
    const fans = new THREE.InstancedMesh(fanGeo, fanMat, fanCount);
    const dummy = new THREE.Object3D();
    const fanColors = [
      new THREE.Color(kit.primary || '#0EA5E9'),
      new THREE.Color('#FBBF24'),
      new THREE.Color('#CBD5E1'),
      new THREE.Color('#334155'),
    ];
    for (let i = 0; i < fanCount; i++) {
      const tier = i % 3;
      const x = ((i / fanCount) - 0.5) * 32 + Math.sin(i * 1.9) * 0.6;
      const y = 2.3 + tier * 2.1;
      const z = -12.6 - tier * 2.5;
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      fans.setMatrixAt(i, dummy.matrix);
      fans.setColorAt(i, fanColors[i % fanColors.length]);
    }
    fans.instanceMatrix.needsUpdate = true;
    if (fans.instanceColor) fans.instanceColor.needsUpdate = true;
    scene.add(fans);

    // Volumetric sweeping floodlight cones
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#FEF08A',
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beams: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 15, 16, 1, true), beamMat);
      beam.position.set(-7.5 + i * 5.0, 6.2, -5.5);
      scene.add(beam);
      beams.push(beam);
    }

    // Slot definitions for Captain + 6 Teammates
    const squadSlots = [
      { x: 0, y: 0.74, z: -0.05, yaw: 0, num: 10, isCaptain: true, seed: 'cap' },
      { x: -1.65, y: 0.48, z: -0.25, yaw: 0.22, num: 9, isCaptain: false, seed: 'tm_l1' },
      { x: 1.65, y: 0.48, z: -0.25, yaw: -0.22, num: 7, isCaptain: false, seed: 'tm_r1' },
      { x: -2.65, y: 0.48, z: 0.15, yaw: 0.34, num: 4, isCaptain: false, seed: 'tm_l2' },
      { x: 2.65, y: 0.48, z: 0.15, yaw: -0.34, num: 8, isCaptain: false, seed: 'tm_r2' },
      { x: -3.55, y: 0.48, z: 0.45, yaw: 0.46, num: 11, isCaptain: false, seed: 'tm_l3' },
      { x: 3.55, y: 0.48, z: 0.45, yaw: -0.46, num: 19, isCaptain: false, seed: 'tm_r3' },
    ];

    // Fallback procedural squad (automatically hidden the instant real GLB humans load!)
    const fallbackGroup = new THREE.Group();
    scene.add(fallbackGroup);
    const fallbackRigs: ArticulatedAthleteRig[] = [];
    const captainSurname = (payload.captainName || 'CAPTAIN').split(' ').pop() || 'CAPTAIN';

    for (let i = 0; i < squadSlots.length; i++) {
      const slot = squadSlots[i];
      const look = pickAthleteAppearance(slot.seed + club.name);
      const rig = createArticulatedAthlete({
        kit,
        clubShortCode: club.shortCode,
        sponsorText,
        surname: slot.isCaptain ? captainSurname : club.shortCode || 'CHAMP',
        jerseyNumber: slot.num,
        skinColor: look.skin,
        hairColor: look.hair,
        isCaptain: slot.isCaptain,
        scale: slot.isCaptain ? 1.04 : 0.96 + (i % 3) * 0.03,
      });
      rig.root.position.set(slot.x, slot.y, slot.z);
      rig.root.rotation.y = slot.yaw;
      fallbackGroup.add(rig.root);
      fallbackRigs.push(rig);
    }

    // Trophy holder group (starts with procedural trophy, swapped for real /models/cinematics/trophy.glb if present!)
    const trophyRestPos = new THREE.Vector3(0, 0.74 + 0.82, 0.72);
    const trophyHolder = new THREE.Group();
    trophyHolder.position.copy(trophyRestPos);
    const fallbackTrophy = create3DTrophyMesh(payload.category);
    trophyHolder.add(fallbackTrophy);
    scene.add(trophyHolder);

    // Real GLB squad state
    const realSquad: RealSquadMember[] = [];
    let realCaptain: RealSquadMember | null = null;
    let usingRealGLB = false;
    let usingRealTrophy = false;

    // Async Option-3 GLB hydration: Load real athlete.glb / athlete_women.glb + trophy.glb + cheering-signing-kicking-kneeing-animations.glb!
    const gltfLoader = new GLTFLoader();
    void (async () => {
      const [athleteGltf, realTrophy] = await Promise.all([
        loadPreferredAthleteGLB(gltfLoader, payload.sportId),
        loadRealisticTrophyGLB(gltfLoader, 0.82),
      ]);

      if (disposed) return;

      if (realTrophy) {
        fallbackTrophy.visible = false;
        trophyHolder.add(realTrophy);
        usingRealTrophy = true;
      }

      if (athleteGltf) {
        const { boneNames, prefix } = extractSkeletonMeta(athleteGltf.scene);
        const { buckets, totalLoaded } = await loadCinematicAnimationBuckets(
          gltfLoader,
          boneNames,
          prefix
        );
        if (disposed) return;

        const targetHeight = athleteGltf.isFemale ? 1.82 : 1.94;
        const cheerClips = buckets.cheer?.length ? buckets.cheer : athleteGltf.animations.slice(0, 1);
        const kneeClips = buckets.knee?.length ? buckets.knee : cheerClips;

        for (let i = 0; i < squadSlots.length; i++) {
          const slot = squadSlots[i];
          const holder = new THREE.Group();
          holder.position.set(slot.x, slot.y, slot.z);
          holder.rotation.y = slot.yaw;

          const inst = instantiateRealisticAthlete({
            sourceScene: athleteGltf.scene,
            targetHeight: slot.isCaptain ? targetHeight * 1.03 : targetHeight,
            jerseyHex: kit.primary || '#0EA5E9',
            shortHex: kit.secondary || '#0F172A',
            variantIdx: i,
          });
          holder.add(inst.model);
          scene.add(holder);

          const cheerClip = cheerClips[i % cheerClips.length] || null;
          const kneeClip = kneeClips[i % kneeClips.length] || cheerClip;
          const cheerAction = cheerClip ? inst.mixer.clipAction(cheerClip) : null;
          const kneeAction = kneeClip ? inst.mixer.clipAction(kneeClip) : null;

          if (cheerAction) {
            cheerAction.setLoop(THREE.LoopRepeat, Infinity);
            cheerAction.time = (i * 0.37) % Math.max(0.2, cheerClip!.duration || 1);
            cheerAction.timeScale = 0.55; // Calm proud swaying before lift
            cheerAction.play();
            inst.mixer.update(0.016);
          }

          const member: RealSquadMember = {
            root: holder,
            mixer: inst.mixer,
            rightHandBone: inst.rightHandBone,
            leftHandBone: inst.leftHandBone,
            headBone: inst.headBone,
            baseY: slot.y,
            baseYaw: slot.yaw,
            phase: i * 0.85,
            isCaptain: slot.isCaptain,
            cheerAction,
            kneeAction,
            activeMode: 'ready',
          };
          realSquad.push(member);
          if (slot.isCaptain) realCaptain = member;
        }

        fallbackGroup.visible = false;
        usingRealGLB = true;

        const parts = ['Real GLB 3D'];
        if (usingRealTrophy) parts.push('trophy.glb');
        if (totalLoaded > 0) parts.push(`${totalLoaded} mocap clips`);
        onAssetStatusRef.current?.(parts.join(' · '));
      } else if (usingRealTrophy) {
        onAssetStatusRef.current?.('3D Ceremony · trophy.glb');
      }
    })();

    // 3D Metallic Confetti InstancedMesh (220 spinning fluttering strips)
    const confettiCount = 220;
    const confettiGeo = new THREE.PlaneGeometry(0.14, 0.07);
    const confettiMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      metalness: 0.75,
      roughness: 0.25,
      side: THREE.DoubleSide,
    });
    const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, confettiCount);
    const confettiPalette = [
      new THREE.Color('#FBBF24'),
      new THREE.Color('#FDE68A'),
      new THREE.Color('#FFFFFF'),
      new THREE.Color(kit.primary || '#38BDF8'),
      new THREE.Color(kit.secondary || '#F59E0B'),
    ];
    const confettiData = Array.from({ length: confettiCount }, (_, i) => ({
      x: (i % 2 === 0 ? -3.6 : 3.6) + (Math.random() - 0.5) * 1.4,
      y: 0.6 + Math.random() * 0.8,
      z: -0.8 + (Math.random() - 0.5) * 1.8,
      vx: (i % 2 === 0 ? 1 : -1) * (1.2 + Math.random() * 2.8) + (Math.random() - 0.5) * 2.2,
      vy: 4.5 + Math.random() * 5.2,
      vz: (Math.random() - 0.5) * 3.0,
      rx: Math.random() * Math.PI,
      ry: Math.random() * Math.PI,
      vrx: (Math.random() - 0.5) * 8,
      vry: (Math.random() - 0.5) * 8,
      active: false,
    }));
    for (let i = 0; i < confettiCount; i++) {
      confettiMesh.setColorAt(i, confettiPalette[i % confettiPalette.length]);
      dummy.position.set(0, -20, 0);
      dummy.updateMatrix();
      confettiMesh.setMatrixAt(i, dummy.matrix);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;
    if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
    scene.add(confettiMesh);

    // 4 Pyrotechnic Golden Spark Fountains behind the podium
    const pyroCount = 140;
    const pyroGeo = new THREE.SphereGeometry(0.055, 6, 6);
    const pyroMat = new THREE.MeshBasicMaterial({ color: '#FEF08A' });
    const pyroMesh = new THREE.InstancedMesh(pyroGeo, pyroMat, pyroCount);
    const pyroOrigins = [-3.4, -1.6, 1.6, 3.4];
    const pyroData = Array.from({ length: pyroCount }, (_, i) => ({
      originX: pyroOrigins[i % pyroOrigins.length],
      x: pyroOrigins[i % pyroOrigins.length],
      y: -20,
      z: -1.35,
      vx: (Math.random() - 0.5) * 1.1,
      vy: 3.4 + Math.random() * 4.2,
      vz: (Math.random() - 0.5) * 0.9,
      life: Math.random(),
    }));
    scene.add(pyroMesh);

    const onResize = () => {
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(220, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const tmpRight = new THREE.Vector3();
    const tmpLeft = new THREE.Vector3();
    const tmpHead = new THREE.Vector3();

    let rafId = 0;
    let lastNow = performance.now();
    let confettiLaunched = false;

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const tSec = clockRef.current.elapsedMs / 1000;
      const isPaused = clockRef.current.paused;

      for (let i = 0; i < beams.length; i++) {
        beams[i].rotation.z = Math.sin(tSec * 1.2 + i * 1.4) * 0.36;
        beams[i].rotation.x = 0.28 + Math.cos(tSec * 0.8 + i) * 0.12;
      }

      const liftT = easeOutCubic((tSec - 2.45) / 0.9);
      const celebrateT = clamp01((tSec - 3.25) / 0.5);
      const pumpWave = celebrateT * Math.sin(tSec * 6.0) * 0.12;

      if (usingRealGLB && realCaptain) {
        // === REALISTIC MIXAMO GLB SQUAD & REAL TROPHY.GLB HAND TRACKING ===
        for (let i = 0; i < realSquad.length; i++) {
          const m = realSquad[i];
          if (!isPaused) {
            m.mixer.update(dt);
          }

          if (tSec >= 2.45 && m.activeMode !== 'celebrate') {
            m.activeMode = 'celebrate';
            // Outer wing teammates perform dramatic knee celebration if available, inner squad & captain cheer!
            const useKnee = !m.isCaptain && (i === 5 || i === 6) && m.kneeAction && m.kneeAction !== m.cheerAction;
            if (useKnee && m.kneeAction) {
              m.cheerAction?.fadeOut(0.25);
              m.kneeAction.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.25).play();
              m.kneeAction.timeScale = 1.0;
            } else if (m.cheerAction) {
              m.cheerAction.timeScale = 1.15;
            }
          } else if (tSec < 2.2 && m.activeMode !== 'ready') {
            m.activeMode = 'ready';
            m.kneeAction?.fadeOut(0.2);
            if (m.cheerAction) {
              m.cheerAction.reset().setLoop(THREE.LoopRepeat, Infinity).play();
              m.cheerAction.timeScale = 0.45;
            }
          }

          // Subtle energetic podium bounce on trophy hoist
          const hop =
            tSec >= 2.85
              ? Math.max(0, Math.sin(tSec * 5.2 + m.phase)) * (m.isCaptain ? 0.08 : 0.16)
              : 0;
          m.root.position.y = m.baseY + hop;
        }

        // Attach real trophy.glb smoothly from plinth -> overhead above Captain's Mixamo hand/head bones!
        if (tSec < 2.45) {
          trophyHolder.position.copy(trophyRestPos);
          trophyHolder.rotation.set(0, tSec * 0.5, 0);
        } else {
          realCaptain.root.updateMatrixWorld(true);
          let targetX = 0;
          let targetY = realCaptain.baseY + 2.15 + pumpWave;
          let targetZ = 0.2;

          if (realCaptain.rightHandBone && realCaptain.leftHandBone) {
            realCaptain.rightHandBone.getWorldPosition(tmpRight);
            realCaptain.leftHandBone.getWorldPosition(tmpLeft);
            targetX = (tmpRight.x + tmpLeft.x) * 0.5;
            const handY = Math.max(tmpRight.y, tmpLeft.y);
            const headY = realCaptain.headBone
              ? realCaptain.headBone.getWorldPosition(tmpHead).y
              : realCaptain.baseY + 1.85;
            // Ensure trophy always hoists proudly above shoulders/head even if a cheering clip swings arms mid-chest
            targetY = Math.max(handY, headY + 0.12) + pumpWave;
            targetZ = (tmpRight.z + tmpLeft.z) * 0.5 + 0.08;
          }

          trophyHolder.position.set(
            THREE.MathUtils.lerp(trophyRestPos.x, targetX, liftT),
            THREE.MathUtils.lerp(trophyRestPos.y, targetY, liftT),
            THREE.MathUtils.lerp(trophyRestPos.z, targetZ, liftT)
          );
          trophyHolder.rotation.set(
            Math.sin(tSec * 5.8) * 0.07 * celebrateT,
            Math.sin(tSec * 1.6) * 0.32 * celebrateT,
            Math.cos(tSec * 4.8) * 0.06 * celebrateT
          );
        }
      } else {
        // Fallback articulated animation when local GLBs are not present
        const captain = fallbackRigs[0];
        const reachT = easeInOutQuad((tSec - 0.5) / 1.15);
        const captainJump = celebrateT * Math.max(0, Math.sin(tSec * 5.2)) * 0.14;
        captain.root.position.y = 0.74 + captainJump;
        captain.torso.rotation.x = reachT * 0.24 * (1 - liftT) - liftT * 0.08;
        const armPitch = -reachT * 1.05 * (1 - liftT) + liftT * (-2.88 + pumpWave * 1.4);
        captain.leftShoulder.rotation.set(armPitch, 0, 0.24);
        captain.rightShoulder.rotation.set(armPitch, 0, -0.24);

        if (tSec < 2.45) {
          trophyHolder.position.copy(trophyRestPos);
          trophyHolder.rotation.set(0, tSec * 0.45, 0);
        } else {
          trophyHolder.position.set(
            0,
            THREE.MathUtils.lerp(trophyRestPos.y, 0.74 + captainJump + 2.15 + pumpWave, liftT),
            THREE.MathUtils.lerp(trophyRestPos.z, 0.06, liftT)
          );
          trophyHolder.rotation.set(0, Math.sin(tSec * 1.8) * 0.35 * celebrateT, 0);
        }

        for (let i = 1; i < fallbackRigs.length; i++) {
          const rig = fallbackRigs[i];
          const phase = i * 0.9;
          const hop = tSec >= 2.85 ? Math.max(0, Math.sin(tSec * 5.8 + phase)) * 0.35 : 0;
          rig.root.position.y = 0.48 + hop;
          rig.leftShoulder.rotation.set(tSec >= 2.85 ? -2.75 : -0.75, 0, 0.35);
          rig.rightShoulder.rotation.set(tSec >= 2.85 ? -2.75 : -0.75, 0, -0.35);
        }
      }

      // === PYROTECHNIC FOUNTAINS & 3D CONFETTI CANNONS ===
      if (tSec >= 2.85 && !confettiLaunched) {
        confettiLaunched = true;
        for (const c of confettiData) c.active = true;
      }
      if (tSec < 0.2 && confettiLaunched) {
        confettiLaunched = false;
        for (let i = 0; i < confettiCount; i++) {
          const c = confettiData[i];
          c.active = false;
          c.x = (i % 2 === 0 ? -3.6 : 3.6) + (Math.random() - 0.5) * 1.4;
          c.y = 0.6 + Math.random() * 0.8;
          c.z = -0.8 + (Math.random() - 0.5) * 1.8;
          c.vy = 4.5 + Math.random() * 5.2;
        }
      }

      for (let i = 0; i < confettiCount; i++) {
        const c = confettiData[i];
        if (!c.active) {
          dummy.position.set(0, -20, 0);
          dummy.updateMatrix();
          confettiMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        if (!isPaused) {
          c.x += c.vx * dt + Math.sin(tSec * 3.5 + i) * 0.45 * dt;
          c.y += c.vy * dt;
          c.z += c.vz * dt;
          c.vy = Math.max(-1.45, c.vy - 4.8 * dt);
          c.vx *= 0.985;
          c.rx += c.vrx * dt;
          c.ry += c.vry * dt;
          if (c.y < 0.1) {
            c.y = 5.6 + Math.random() * 2.5;
            c.x = (Math.random() - 0.5) * 9.5;
            c.z = (Math.random() - 0.5) * 5.0;
            c.vy = -0.6 - Math.random() * 0.8;
          }
        }
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(c.rx, c.ry, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        confettiMesh.setMatrixAt(i, dummy.matrix);
      }
      confettiMesh.instanceMatrix.needsUpdate = true;

      const pyroActive = tSec >= 2.85 && tSec <= 8.2;
      for (let i = 0; i < pyroCount; i++) {
        const p = pyroData[i];
        if (!pyroActive) {
          dummy.position.set(0, -20, 0);
          dummy.updateMatrix();
          pyroMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        if (!isPaused) {
          p.life += dt * 1.35;
          if (p.life >= 1) {
            p.life = 0;
            p.x = p.originX;
            p.y = 0.6;
            p.z = -1.35;
            p.vx = (Math.random() - 0.5) * 1.25;
            p.vy = 3.8 + Math.random() * 3.8;
            p.vz = (Math.random() - 0.5) * 0.9;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.vy -= 5.4 * dt;
        }
        const scale = Math.max(0.01, (1 - p.life) * 1.3);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        pyroMesh.setMatrixAt(i, dummy.matrix);
      }
      pyroMesh.instanceMatrix.needsUpdate = true;

      // === CINEMATIC BROADCAST CAMERA CHOREOGRAPHY ===
      const portraitBoost = camera.aspect < 0.85 ? 2.6 : 0;
      if (tSec < 2.5) {
        const p = easeInOutQuad(tSec / 2.5);
        camera.position.set(
          THREE.MathUtils.lerp(-1.4, 0.25, p),
          THREE.MathUtils.lerp(3.0, 2.25, p),
          THREE.MathUtils.lerp(9.8, 5.8, p) + portraitBoost
        );
        camera.lookAt(0, 1.95, 0.2);
      } else if (tSec < 5.0) {
        const p = easeOutCubic((tSec - 2.5) / 2.5);
        camera.position.set(
          THREE.MathUtils.lerp(0.25, -1.7, p),
          THREE.MathUtils.lerp(2.25, 2.65, p),
          THREE.MathUtils.lerp(5.8, 5.3, p) + portraitBoost
        );
        camera.lookAt(0, THREE.MathUtils.lerp(2.0, 2.55, p), 0);
      } else {
        const p = clamp01((tSec - 5.0) / 4.0);
        const angle = THREE.MathUtils.lerp(-0.32, 0.72, easeInOutQuad(p));
        const radius = THREE.MathUtils.lerp(5.6, 7.8, p) + portraitBoost;
        camera.position.set(
          Math.sin(angle) * radius,
          THREE.MathUtils.lerp(2.65, 3.25, p),
          Math.cos(angle) * radius
        );
        camera.lookAt(0, 2.15, 0);
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      for (const rig of fallbackRigs) rig.dispose();
      turfTex.dispose();
      wallTex.dispose();
      envTex.dispose();
      confettiGeo.dispose();
      confettiMat.dispose();
      pyroGeo.dispose();
      pyroMat.dispose();
      fanGeo.dispose();
      fanMat.dispose();
      renderer.dispose();
    };
  }, [club, payload.category, payload.captainName, payload.sportId, payload.title, runKey]);

  return <div ref={containerRef} className="absolute inset-0 h-full w-full" />;
};
