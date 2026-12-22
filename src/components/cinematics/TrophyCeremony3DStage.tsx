import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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

interface TrophyCeremony3DStageProps {
  payload: TrophyCeremonyPayload;
  club: ClubIdentity;
  elapsedMs: number;
  paused: boolean;
  runKey: number;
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

export const TrophyCeremony3DStage: React.FC<TrophyCeremony3DStageProps> = ({
  payload,
  club,
  elapsedMs,
  paused,
  runKey,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const clockRef = useRef({ elapsedMs, paused });
  clockRef.current.elapsedMs = elapsedMs;
  clockRef.current.paused = paused;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const { kit, sponsorText } = resolveHomeKit(club);
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050915');
    scene.fog = new THREE.FogExp2('#050915', 0.024);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 160);
    camera.position.set(0, 3.1, 10.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.65;
    pmrem.dispose();

    // Stadium night lighting + championship golden rim lights
    const hemi = new THREE.HemisphereLight('#FEF3C7', '#091124', 0.55);
    scene.add(hemi);

    const keySpot = new THREE.SpotLight('#FFF7ED', 52, 42, Math.PI / 4, 0.45, 1.1);
    keySpot.position.set(4.5, 11.5, 8.5);
    keySpot.castShadow = true;
    keySpot.shadow.mapSize.set(1024, 1024);
    scene.add(keySpot);

    const goldRim = new THREE.SpotLight('#FBBF24', 44, 38, Math.PI / 3.5, 0.5, 1.1);
    goldRim.position.set(-5.5, 9.5, -5.5);
    scene.add(goldRim);

    const clubRim = new THREE.PointLight(kit.primary || '#38BDF8', 22, 22);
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

    const stageMat = new THREE.MeshStandardMaterial({
      color: '#0F172A',
      metalness: 0.45,
      roughness: 0.3,
    });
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

    // Center elevated Captain riser
    const centerRiser = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.26, 2.2), stageMat);
    centerRiser.position.set(0, 0.61, 0.1);
    centerRiser.receiveShadow = true;
    podiumGroup.add(centerRiser);

    const riserTrim = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.06, 2.28), clubGlowMat);
    riserTrim.position.set(0, 0.74, 0.1);
    podiumGroup.add(riserTrim);

    // Trophy plinth at the front of the captain riser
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

    // Arched Champions Backdrop Wall behind the podium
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

    // Glowing overhead Champions arch frame
    const trussMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.75, roughness: 0.3 });
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.4, 0.28), trussMat);
      pillar.position.set(side * 4.25, 2.65, -1.55);
      podiumGroup.add(pillar);
    }
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.34, 0.4), goldTrimMat);
    headerBar.position.set(0, 4.78, -1.55);
    podiumGroup.add(headerBar);

    // Distant curved stadium stands + cheering fan dots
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

    // 7 Articulated 3D Champions wearing the club's Home Kit!
    const squadRigs: ArticulatedAthleteRig[] = [];
    const captainSurname = (payload.captainName || 'CAPTAIN').split(' ').pop() || 'CAPTAIN';
    const captainAppearance = pickAthleteAppearance(captainSurname + club.name);

    const captain = createArticulatedAthlete({
      kit,
      clubShortCode: club.shortCode,
      sponsorText,
      surname: captainSurname,
      jerseyNumber: 10,
      skinColor: captainAppearance.skin,
      hairColor: captainAppearance.hair,
      isCaptain: true,
      scale: 1.04,
    });
    captain.root.position.set(0, 0.74, -0.05);
    scene.add(captain.root);
    squadRigs.push(captain);

    const teammateSlots: { x: number; y: number; z: number; yaw: number; num: number; seed: string }[] = [
      { x: -1.65, y: 0.48, z: -0.25, yaw: 0.22, num: 9, seed: 'tm_left_1' },
      { x: 1.65, y: 0.48, z: -0.25, yaw: -0.22, num: 7, seed: 'tm_right_1' },
      { x: -2.65, y: 0.48, z: 0.15, yaw: 0.34, num: 4, seed: 'tm_left_2' },
      { x: 2.65, y: 0.48, z: 0.15, yaw: -0.34, num: 8, seed: 'tm_right_2' },
      { x: -3.55, y: 0.48, z: 0.45, yaw: 0.46, num: 11, seed: 'tm_left_3' },
      { x: 3.55, y: 0.48, z: 0.45, yaw: -0.46, num: 19, seed: 'tm_right_3' },
    ];

    const teammates: { rig: ArticulatedAthleteRig; baseY: number; phase: number; baseYaw: number }[] = [];
    for (let i = 0; i < teammateSlots.length; i++) {
      const slot = teammateSlots[i];
      const look = pickAthleteAppearance(slot.seed + club.name);
      const rig = createArticulatedAthlete({
        kit,
        clubShortCode: club.shortCode,
        sponsorText,
        surname: club.shortCode || 'CHAMP',
        jerseyNumber: slot.num,
        skinColor: look.skin,
        hairColor: look.hair,
        scale: 0.96 + (i % 3) * 0.03,
      });
      rig.root.position.set(slot.x, slot.y, slot.z);
      rig.root.rotation.y = slot.yaw;
      scene.add(rig.root);
      squadRigs.push(rig);
      teammates.push({ rig, baseY: slot.y, phase: i * 0.95, baseYaw: slot.yaw });
    }

    // 3D Sculpted Golden Trophy
    const trophy = create3DTrophyMesh(payload.category);
    const trophyRestPos = new THREE.Vector3(0, 0.74 + 0.82, 0.72);
    trophy.position.copy(trophyRestPos);
    scene.add(trophy);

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
    const pyroData = Array.from({ length: pyroCount }, (_, i) => {
      const originX = pyroOrigins[i % pyroOrigins.length];
      return {
        originX,
        x: originX,
        y: -20,
        z: -1.35,
        vx: (Math.random() - 0.5) * 1.1,
        vy: 3.4 + Math.random() * 4.2,
        vz: (Math.random() - 0.5) * 0.9,
        life: Math.random(),
      };
    });
    scene.add(pyroMesh);

    // Resize observer
    const onResize = () => {
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastNow = performance.now();
    let confettiLaunched = false;

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const tSec = clockRef.current.elapsedMs / 1000;
      const isPaused = clockRef.current.paused;

      // Sweeping floodlight beams
      for (let i = 0; i < beams.length; i++) {
        beams[i].rotation.z = Math.sin(tSec * 1.2 + i * 1.4) * 0.36;
        beams[i].rotation.x = 0.28 + Math.cos(tSec * 0.8 + i) * 0.12;
      }

      // === CAPTAIN TROPHY LIFT CHOREOGRAPHY ===
      // 0.0–1.5s: Captain approaches & reaches out toward trophy
      // 1.5–2.5s: Captain leans slightly forward & grips both trophy handles firmly
      // 2.5–3.35s: EXPLOSIVE HOIST OVERHEAD!
      // 3.35–9.0s: Holding trophy high, pumping triumphantly to the roaring crowd!
      const reachT = easeInOutQuad((tSec - 0.5) / 1.15);
      const crouchT = tSec >= 2.1 && tSec < 2.65 ? Math.sin(((tSec - 2.1) / 0.55) * Math.PI) : 0;
      const liftT = easeOutCubic((tSec - 2.45) / 0.9);
      const celebrateT = clamp01((tSec - 3.25) / 0.5);

      const pumpWave = celebrateT * Math.sin(tSec * 6.2) * 0.12;
      const captainJump = celebrateT * Math.max(0, Math.sin(tSec * 5.2)) * 0.14;

      captain.root.position.y = 0.74 + captainJump;
      captain.hips.position.y = 0.94 - crouchT * 0.14;
      captain.torso.rotation.x = reachT * 0.24 * (1 - liftT) - liftT * 0.08;
      captain.headPivot.rotation.x = -liftT * 0.26 + Math.sin(tSec * 4) * 0.05 * celebrateT;

      // Knees bend on crouch
      captain.leftHip.rotation.x = -crouchT * 0.42;
      captain.rightHip.rotation.x = -crouchT * 0.42;
      captain.leftKnee.rotation.x = crouchT * 0.72;
      captain.rightKnee.rotation.x = crouchT * 0.72;

      // Arms reach forward to grip handles, then hoist straight skyward!
      const armPitch = -reachT * 1.05 * (1 - liftT) + liftT * (-2.88 + pumpWave * 1.4);
      const armSpread = 0.18 + liftT * 0.14;
      captain.leftShoulder.rotation.set(armPitch, 0, armSpread);
      captain.rightShoulder.rotation.set(armPitch, 0, -armSpread);
      captain.leftElbow.rotation.x = -0.45 * (1 - liftT) - 0.18 * liftT;
      captain.rightElbow.rotation.x = -0.45 * (1 - liftT) - 0.18 * liftT;

      // Trophy physically tracks from plinth into the captain's raised hands!
      const liftTargetY = 0.74 + captainJump + 2.15 + pumpWave;
      const liftTargetZ = 0.06;
      if (tSec < 2.45) {
        trophy.position.copy(trophyRestPos);
        trophy.rotation.set(0, tSec * 0.45, 0);
      } else {
        trophy.position.set(
          0,
          THREE.MathUtils.lerp(trophyRestPos.y, liftTargetY, liftT),
          THREE.MathUtils.lerp(trophyRestPos.z, liftTargetZ, liftT)
        );
        trophy.rotation.set(
          Math.sin(tSec * 6.2) * 0.07 * celebrateT,
          Math.sin(tSec * 1.8) * 0.35 * celebrateT,
          Math.cos(tSec * 5.0) * 0.06 * celebrateT
        );
      }

      // === TEAMMATES CELEBRATING IN STAGGERED WAVES ===
      for (const tm of teammates) {
        if (tSec < 2.85) {
          // Anticipation clapping & bobbing toward captain
          const clap = Math.sin(tSec * 9 + tm.phase);
          tm.rig.root.position.y = tm.baseY;
          tm.rig.leftShoulder.rotation.set(-0.75, 0.25 + clap * 0.12, -0.15);
          tm.rig.rightShoulder.rotation.set(-0.75, -0.25 - clap * 0.12, 0.15);
          tm.rig.leftElbow.rotation.x = -0.85;
          tm.rig.rightElbow.rotation.x = -0.85;
          tm.rig.headPivot.rotation.y = -Math.sign(tm.rig.root.position.x) * 0.35;
        } else {
          // Wild championship jumping + arms thrown to the sky!
          const jumpPhase = tSec * 5.8 + tm.phase;
          const hop = Math.max(0, Math.sin(jumpPhase)) * 0.38;
          tm.rig.root.position.y = tm.baseY + hop;
          tm.rig.root.rotation.y = tm.baseYaw + Math.sin(tSec * 2.4 + tm.phase) * 0.22;
          const fistPump = Math.sin(tSec * 9.5 + tm.phase) * 0.25;
          tm.rig.leftShoulder.rotation.set(-2.75 + fistPump, 0, 0.38);
          tm.rig.rightShoulder.rotation.set(-2.75 - fistPump, 0, -0.38);
          tm.rig.leftElbow.rotation.x = -0.25;
          tm.rig.rightElbow.rotation.x = -0.25;
          tm.rig.leftHip.rotation.x = -hop * 0.8;
          tm.rig.rightHip.rotation.x = -hop * 0.8;
          tm.rig.leftKnee.rotation.x = hop * 1.4;
          tm.rig.rightKnee.rotation.x = hop * 1.4;
          tm.rig.headPivot.rotation.y = 0;
          tm.rig.headPivot.rotation.x = -0.2;
        }
      }

      // === PYROTECHNIC SPARK FOUNTAINS & 3D CONFETTI CANNONS ===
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

      const pyroActive = tSec >= 2.85 && tSec <= 7.8;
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
      if (tSec < 2.5) {
        // Act 1: Smooth low-angle push-in toward the Captain & golden trophy
        const p = easeInOutQuad(tSec / 2.5);
        camera.position.set(
          THREE.MathUtils.lerp(-1.4, 0.25, p),
          THREE.MathUtils.lerp(3.0, 2.25, p),
          THREE.MathUtils.lerp(9.8, 5.8, p)
        );
        camera.lookAt(0, 1.95, 0.2);
      } else if (tSec < 5.0) {
        // Act 2: Dramatic hero lift rise & zoom on the hoisted trophy!
        const p = easeOutCubic((tSec - 2.5) / 2.5);
        camera.position.set(
          THREE.MathUtils.lerp(0.25, -1.7, p),
          THREE.MathUtils.lerp(2.25, 2.65, p),
          THREE.MathUtils.lerp(5.8, 5.25, p)
        );
        camera.lookAt(0, THREE.MathUtils.lerp(2.0, 2.55, p), 0);
      } else {
        // Act 3: Sweeping 75-degree stadium crane orbit showcasing the whole celebrating squad
        const p = clamp01((tSec - 5.0) / 4.0);
        const angle = THREE.MathUtils.lerp(-0.32, 0.72, easeInOutQuad(p));
        const radius = THREE.MathUtils.lerp(5.5, 7.6, p);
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
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      for (const rig of squadRigs) rig.dispose();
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
  }, [club, payload.category, payload.captainName, payload.title, runKey]);

  return <div ref={containerRef} className="absolute inset-0 h-full w-full" />;
};
