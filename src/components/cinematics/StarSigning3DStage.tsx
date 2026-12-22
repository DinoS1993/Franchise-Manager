import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ClubIdentity } from '../../types/game';
import type { StarSigningPayload } from './cinematicTypes';
import {
  create3DSportBall,
  createArticulatedAthlete,
  createDisplayJerseyMesh,
  createSponsorWallTexture,
  createStadiumTurfTexture,
  pickAthleteAppearance,
  resolveHomeKit,
} from './cinematic3DUtils';
import {
  CINEMATIC_MODEL_PATHS,
  extractSkeletonMeta,
  instantiateRealisticAthlete,
  loadCinematicAnimationBuckets,
  loadGLBOptional,
  loadPreferredAthleteGLB,
  type CinematicClipBucket,
} from './cinematicAssetLoader';

interface StarSigning3DStageProps {
  payload: StarSigningPayload;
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

interface RealActor {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<CinematicClipBucket, THREE.AnimationAction>>;
  activeBucket: CinematicClipBucket | null;
}

export const StarSigning3DStage: React.FC<StarSigning3DStageProps> = ({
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
    const { athlete } = payload;
    const { kit, sponsorText } = resolveHomeKit(club);
    const surname = athlete.name.split(' ').pop() || athlete.name;
    const jerseyNum = athlete.jerseyNumber ?? 10;
    const appearance = pickAthleteAppearance(athlete.id + athlete.name, athlete.region);
    const managerAppearance = pickAthleteAppearance('manager_' + club.name);

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(220, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050914');
    scene.fog = new THREE.FogExp2('#050914', 0.024);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.15, 140);
    camera.position.set(0.3, 1.85, 4.4);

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
    scene.environmentIntensity = 0.68;
    pmrem.dispose();

    // Lighting
    const hemi = new THREE.HemisphereLight('#F8FAFC', '#091020', 0.68);
    scene.add(hemi);

    const keyLight = new THREE.SpotLight('#FFFFFF', 50, 36, Math.PI / 4, 0.45, 1.05);
    keyLight.position.set(3.2, 8.2, 6.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const clubBacklight = new THREE.SpotLight(kit.primary || '#38BDF8', 40, 30, Math.PI / 3, 0.5, 1.0);
    clubBacklight.position.set(-4.0, 5.5, -3.5);
    scene.add(clubBacklight);

    const flashLight = new THREE.PointLight('#FFFFFF', 0, 18);
    flashLight.position.set(0, 2.2, 4.0);
    scene.add(flashLight);

    // ================================================================
    // STAGE A: PRESS CONFERENCE & JERSEY REVEAL STUDIO (Act 1 & Act 2)
    // ================================================================
    const studioGroup = new THREE.Group();
    scene.add(studioGroup);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: '#0B1222', roughness: 0.35, metalness: 0.3 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    studioGroup.add(floor);

    const sponsorTex = createSponsorWallTexture(
      club.name,
      club.shortCode,
      kit.primary,
      kit.secondary,
      'OFFICIAL SIGNING'
    );
    const sponsorWall = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 4.2, 0.2),
      new THREE.MeshStandardMaterial({ map: sponsorTex, roughness: 0.42 })
    );
    sponsorWall.position.set(0, 2.1, -1.55);
    sponsorWall.receiveShadow = true;
    studioGroup.add(sponsorWall);

    // Press Conference Desk Group (visible in Act 1 only)
    const deskGroup = new THREE.Group();
    studioGroup.add(deskGroup);

    const deskTop = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.1, 1.05),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.22, metalness: 0.5 })
    );
    deskTop.position.set(0, 0.96, 0.42);
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    const deskFront = new THREE.Mesh(
      new THREE.BoxGeometry(3.3, 0.92, 0.08),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4 })
    );
    deskFront.position.set(0, 0.46, 0.9);
    deskGroup.add(deskFront);

    const deskAccentStrip = new THREE.Mesh(
      new THREE.BoxGeometry(3.34, 0.09, 0.1),
      new THREE.MeshStandardMaterial({
        color: kit.primary || '#0EA5E9',
        emissive: kit.primary || '#0EA5E9',
        emissiveIntensity: 0.55,
      })
    );
    deskAccentStrip.position.set(0, 0.82, 0.9);
    deskGroup.add(deskAccentStrip);

    // Dual Press Microphones on Desk
    const micStandMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8, roughness: 0.25 });
    const micFoamMat = new THREE.MeshStandardMaterial({ color: kit.primary || '#0EA5E9', roughness: 0.85 });
    for (const mx of [-0.62, 0.58]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.02, 12), micStandMat);
      base.position.set(mx, 1.02, 0.64);
      deskGroup.add(base);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), micStandMat);
      stem.position.set(mx, 1.13, 0.62);
      stem.rotation.x = -0.35;
      deskGroup.add(stem);
      const foam = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), micFoamMat);
      foam.scale.set(1, 1.35, 1);
      foam.position.set(mx, 1.24, 0.56);
      deskGroup.add(foam);
    }

    // Official Contract Folder + Animated Ink Signature Canvas on Desk
    const contractCanvas = document.createElement('canvas');
    contractCanvas.width = 256;
    contractCanvas.height = 320;
    const cCtx = contractCanvas.getContext('2d')!;
    const drawContract = (signProgress: number) => {
      cCtx.fillStyle = '#F8FAFC';
      cCtx.fillRect(0, 0, 256, 320);
      cCtx.fillStyle = kit.primary || '#0EA5E9';
      cCtx.fillRect(0, 0, 256, 36);
      cCtx.fillStyle = '#FFFFFF';
      cCtx.font = 'bold 14px system-ui, sans-serif';
      cCtx.textAlign = 'center';
      cCtx.fillText('OFFICIAL PLAYER CONTRACT', 128, 23);
      cCtx.fillStyle = '#94A3B8';
      for (let line = 0; line < 7; line++) {
        cCtx.fillRect(24, 62 + line * 22, line === 6 ? 130 : 208, 6);
      }
      cCtx.strokeStyle = '#334155';
      cCtx.lineWidth = 2;
      cCtx.beginPath();
      cCtx.moveTo(32, 266);
      cCtx.lineTo(224, 266);
      cCtx.stroke();
      if (signProgress > 0.02) {
        cCtx.strokeStyle = '#1D4ED8';
        cCtx.lineWidth = 4;
        cCtx.beginPath();
        const steps = Math.floor(signProgress * 28);
        for (let i = 0; i <= steps; i++) {
          const sx = 42 + i * 6;
          const sy = 254 + Math.sin(i * 1.15) * 9 - Math.cos(i * 0.5) * 4;
          if (i === 0) cCtx.moveTo(sx, sy);
          else cCtx.lineTo(sx, sy);
        }
        cCtx.stroke();
      }
    };
    drawContract(0);
    const contractTex = new THREE.CanvasTexture(contractCanvas);
    contractTex.colorSpace = THREE.SRGBColorSpace;

    const contractFolder = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.018, 0.56),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45 })
    );
    contractFolder.position.set(-0.34, 1.02, 0.36);
    deskGroup.add(contractFolder);

    const contractPaper = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.48),
      new THREE.MeshStandardMaterial({ map: contractTex, roughness: 0.65 })
    );
    contractPaper.rotation.x = -Math.PI / 2;
    contractPaper.position.set(-0.34, 1.032, 0.36);
    deskGroup.add(contractPaper);

    // Fallback procedural actors (hidden immediately once real GLB humans load!)
    const fallbackPlayer = createArticulatedAthlete({
      kit,
      clubShortCode: club.shortCode,
      sponsorText,
      surname,
      jerseyNumber: jerseyNum,
      skinColor: appearance.skin,
      hairColor: appearance.hair,
      scale: 1.04,
    });
    scene.add(fallbackPlayer.root);

    const fallbackManager = createArticulatedAthlete({
      kit,
      clubShortCode: club.shortCode,
      sponsorText,
      surname: 'BOSS',
      jerseyNumber: 1,
      skinColor: managerAppearance.skin,
      hairColor: '#475569',
      formalSuit: true,
      scale: 1.02,
    });
    studioGroup.add(fallbackManager.root);

    // Stretched 3D Club Display Jersey (visible in Act 2!)
    const displayJersey = createDisplayJerseyMesh(
      kit,
      club.shortCode,
      sponsorText,
      surname,
      jerseyNum
    );
    displayJersey.position.set(0.05, 1.38, 0.42);
    displayJersey.visible = false;
    studioGroup.add(displayJersey);

    // ================================================================
    // STAGE B: NIGHT STADIUM PITCH — BALL JUGGLING / SKILLS (Act 3)
    // ================================================================
    const pitchGroup = new THREE.Group();
    pitchGroup.visible = false;
    scene.add(pitchGroup);

    const turfTex = createStadiumTurfTexture();
    const turf = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.86 })
    );
    turf.rotation.x = -Math.PI / 2;
    turf.receiveShadow = true;
    pitchGroup.add(turf);

    const spotlightRing = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 1.62, 48),
      new THREE.MeshBasicMaterial({
        color: kit.primary || '#38BDF8',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    spotlightRing.rotation.x = -Math.PI / 2;
    spotlightRing.position.y = 0.02;
    pitchGroup.add(spotlightRing);

    const coneMat = new THREE.MeshBasicMaterial({
      color: '#FEF08A',
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pitchBeams: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(2.4, 14, 16, 1, true), coneMat);
      beam.position.set(-4.5 + i * 4.5, 5.8, -5.5);
      pitchGroup.add(beam);
      pitchBeams.push(beam);
    }

    const sportBall = create3DSportBall(athlete.sportId);
    sportBall.position.set(0.18, 0.4, 0.45);
    pitchGroup.add(sportBall);

    // ================================================================
    // OPTION 3 REALISTIC GLB HYDRATION (athlete.glb / athlete_women.glb +
    // cheering-signing-kicking-kneeing-animations.glb + optional manager.glb)
    // ================================================================
    let realPlayer: RealActor | null = null;
    let realManager: RealActor | null = null;
    let usingRealGLB = false;

    const switchActorBucket = (actor: RealActor, desired: CinematicClipBucket, speed = 1) => {
      if (actor.activeBucket === desired) {
        const cur = actor.actions[desired];
        if (cur) cur.timeScale = speed;
        return;
      }
      const next =
        actor.actions[desired] ||
        actor.actions.cheer ||
        actor.actions.sign ||
        actor.actions.kick ||
        actor.actions.knee;
      if (!next) return;

      const prev = actor.activeBucket ? actor.actions[actor.activeBucket] : null;
      next.reset();
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.timeScale = speed;
      next.play();
      if (prev && prev !== next) {
        prev.crossFadeTo(next, 0.25, false);
      }
      actor.activeBucket = desired;
    };

    const gltfLoader = new GLTFLoader();
    void (async () => {
      const [athleteGltf, managerGltf] = await Promise.all([
        loadPreferredAthleteGLB(gltfLoader, athlete.sportId),
        loadGLBOptional(gltfLoader, CINEMATIC_MODEL_PATHS.managerModel),
      ]);
      if (disposed || !athleteGltf) return;

      const { boneNames, prefix } = extractSkeletonMeta(athleteGltf.scene);
      const { buckets, totalLoaded } = await loadCinematicAnimationBuckets(
        gltfLoader,
        boneNames,
        prefix
      );
      if (disposed) return;

      const targetHeight = athleteGltf.isFemale ? 1.82 : 1.94;
      const pHolder = new THREE.Group();
      const pInst = instantiateRealisticAthlete({
        sourceScene: athleteGltf.scene,
        targetHeight,
        jerseyHex: kit.primary || '#0EA5E9',
        shortHex: kit.secondary || '#0F172A',
        variantIdx: 0,
      });
      pHolder.add(pInst.model);
      scene.add(pHolder);

      const buildActions = (mixer: THREE.AnimationMixer, fallbackClips: THREE.AnimationClip[]) => {
        const map: Partial<Record<CinematicClipBucket, THREE.AnimationAction>> = {};
        const fallbackClip = fallbackClips[0] || null;
        for (const key of ['cheer', 'sign', 'kick', 'knee'] as CinematicClipBucket[]) {
          const clip = buckets[key]?.[0] || fallbackClip;
          if (clip) {
            const act = mixer.clipAction(clip);
            act.setLoop(THREE.LoopRepeat, Infinity);
            map[key] = act;
          }
        }
        return map;
      };

      realPlayer = {
        root: pHolder,
        mixer: pInst.mixer,
        actions: buildActions(pInst.mixer, athleteGltf.animations),
        activeBucket: null,
      };
      switchActorBucket(realPlayer, 'sign', 1.0);
      realPlayer.mixer.update(0.016);

      // Manager: use dedicated /models/cinematics/manager.glb if present, else realistic suited athlete.glb!
      const mgrSource = managerGltf?.scene || athleteGltf.scene;
      const mHolder = new THREE.Group();
      const mInst = instantiateRealisticAthlete({
        sourceScene: mgrSource,
        targetHeight: 1.92,
        jerseyHex: '#111827',
        shortHex: '#0B1120',
        variantIdx: 5,
        formalSuit: !managerGltf,
      });
      mHolder.add(mInst.model);
      studioGroup.add(mHolder);

      const mgrMeta = extractSkeletonMeta(mgrSource);
      const mgrBuckets = managerGltf
        ? (await loadCinematicAnimationBuckets(gltfLoader, mgrMeta.boneNames, mgrMeta.prefix)).buckets
        : buckets;
      if (disposed) return;

      const mgrActions: Partial<Record<CinematicClipBucket, THREE.AnimationAction>> = {};
      for (const key of ['cheer', 'sign', 'kick', 'knee'] as CinematicClipBucket[]) {
        const clip = mgrBuckets[key]?.[0] || managerGltf?.animations?.[0] || athleteGltf.animations[0];
        if (clip) {
          mgrActions[key] = mInst.mixer.clipAction(clip);
        }
      }

      realManager = {
        root: mHolder,
        mixer: mInst.mixer,
        actions: mgrActions,
        activeBucket: null,
      };
      switchActorBucket(realManager, 'cheer', 0.45);
      realManager.mixer.update(0.016);

      fallbackPlayer.root.visible = false;
      fallbackManager.root.visible = false;
      usingRealGLB = true;

      onAssetStatusRef.current?.(
        `Real GLB 3D · ${totalLoaded > 0 ? `${totalLoaded} mocap clips` : 'Mixamo Rig'}`
      );
    })();

    const onResize = () => {
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(220, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastNow = performance.now();
    let lastSignDrawn = -1;

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const tSec = clockRef.current.elapsedMs / 1000;
      const isPaused = clockRef.current.paused;
      const isPortrait = camera.aspect < 0.85;

      // Paparazzi camera strobe flash bursts during Press Conference & Jersey Reveal
      let flashIntensity = 0;
      if (tSec < 6.6) {
        const beat = (tSec * 2.4) % 1;
        if (beat < 0.08) {
          flashIntensity = (1 - beat / 0.08) * 32;
          flashLight.position.set(Math.sin(tSec * 19) * 2.6, 1.9 + Math.cos(tSec * 13) * 0.4, 3.6);
        }
      }
      flashLight.intensity = flashIntensity;

      // Update real Mixamo animation mixers
      if (usingRealGLB && !isPaused) {
        realPlayer?.mixer.update(dt);
        realManager?.mixer.update(dt);
      }

      // Horizontal framing offset: desktop places athlete slightly left of the right-side Stats HUD;
      // mobile portrait centers the athlete cleanly in the upper 60% above the bottom Stats strip!
      const lookShiftX = isPortrait ? 0 : 0.42;
      const portraitZAdd = isPortrait ? 1.45 : 0;
      const portraitLookYOffset = isPortrait ? -0.22 : 0;

      // ================================================================
      // ACT 1 (0.0s – 3.4s): PRESS CONFERENCE & CONTRACT SIGNING
      // ================================================================
      if (tSec < 3.4) {
        studioGroup.visible = true;
        deskGroup.visible = true;
        displayJersey.visible = false;
        pitchGroup.visible = false;

        const signT = clamp01((tSec - 0.3) / 1.85);
        if (Math.abs(signT - lastSignDrawn) > 0.025) {
          lastSignDrawn = signT;
          drawContract(signT);
          contractTex.needsUpdate = true;
        }

        if (usingRealGLB && realPlayer && realManager) {
          // Real Mixamo player playing the `sign` mocap animation behind the press desk!
          realPlayer.root.position.set(-0.52, -0.32, -0.18);
          realPlayer.root.rotation.set(0, 0.14, 0);
          switchActorBucket(realPlayer, tSec < 2.4 ? 'sign' : 'cheer', tSec < 2.4 ? 1.0 : 0.75);

          realManager.root.position.set(0.56, -0.32, -0.18);
          realManager.root.rotation.set(0, -0.22, 0);
          switchActorBucket(realManager, 'cheer', 0.45);
        } else {
          fallbackPlayer.root.position.set(-0.48, -0.34, -0.15);
          fallbackPlayer.torso.rotation.x = tSec < 2.15 ? 0.25 : 0.05;
          fallbackPlayer.rightShoulder.rotation.set(-0.98 + Math.sin(tSec * 16) * 0.06, -0.15, -0.1);
          fallbackManager.root.position.set(0.56, -0.34, -0.15);
        }

        const camP = clamp01(tSec / 3.4);
        camera.position.set(
          THREE.MathUtils.lerp(-0.15, 0.45, camP),
          THREE.MathUtils.lerp(1.78, 1.66, camP),
          THREE.MathUtils.lerp(3.65, 3.25, camP) + portraitZAdd
        );
        camera.lookAt(lookShiftX, 1.24 + portraitLookYOffset, 0.1);
      }

      // ================================================================
      // ACT 2 (3.4s – 6.6s): OFFICIAL CLUB JERSEY HOLDING PHOTO-OP
      // ================================================================
      else if (tSec < 6.6) {
        studioGroup.visible = true;
        deskGroup.visible = false;
        displayJersey.visible = true;
        pitchGroup.visible = false;

        const a2 = tSec - 3.4;
        const holdPop = easeOutCubic(a2 / 0.55);
        const sway = Math.sin(a2 * 2.0) * 0.09;

        if (usingRealGLB && realPlayer && realManager) {
          realPlayer.root.position.set(-0.74, 0, -0.1);
          realPlayer.root.rotation.set(0, 0.22, 0);
          switchActorBucket(realPlayer, 'cheer', 0.65);

          realManager.root.position.set(0.76, 0, -0.1);
          realManager.root.rotation.set(0, -0.22, 0);
          switchActorBucket(realManager, 'cheer', 0.45);
        } else {
          fallbackPlayer.root.position.set(-0.66, 0, -0.05);
          fallbackPlayer.rightShoulder.rotation.set(-1.1 * holdPop, -0.4, -0.1);
          fallbackManager.root.position.set(0.68, 0, -0.05);
          fallbackManager.leftShoulder.rotation.set(-1.1 * holdPop, 0.4, 0.1);
        }

        displayJersey.position.set(0.01, 1.24 + holdPop * 0.15, 0.48);
        displayJersey.rotation.set(-0.04, sway, Math.sin(a2 * 2.6) * 0.025);
        displayJersey.scale.setScalar(0.86 + holdPop * 0.14);

        const camP = clamp01(a2 / 3.2);
        camera.position.set(
          THREE.MathUtils.lerp(0.15, 0.72, camP),
          THREE.MathUtils.lerp(1.62, 1.52, camP),
          THREE.MathUtils.lerp(4.0, 3.45, camP) + portraitZAdd
        );
        camera.lookAt(lookShiftX, 1.34 + portraitLookYOffset, 0.15);
      }

      // ================================================================
      // ACT 3 (6.6s – 10.0s): PITCH DEBUT — KICKING / KNEEING BALL SKILLS
      // ================================================================
      else {
        studioGroup.visible = false;
        pitchGroup.visible = true;

        const a3 = tSec - 6.6;
        for (let i = 0; i < pitchBeams.length; i++) {
          pitchBeams[i].rotation.z = Math.sin(tSec * 1.5 + i * 1.2) * 0.35;
        }

        const starX = isPortrait ? 0 : -0.35;

        // Sync realistic Mixamo `kick` -> `knee` -> `cheer` clips with the 3D ball juggling arc!
        if (usingRealGLB && realPlayer) {
          realPlayer.root.position.set(starX, 0, 0);
          realPlayer.root.rotation.set(0, 0.25, 0);
          if (a3 < 1.55) {
            switchActorBucket(realPlayer, 'kick', 1.05);
          } else if (a3 < 2.65) {
            switchActorBucket(realPlayer, 'knee', 1.05);
          } else {
            switchActorBucket(realPlayer, 'cheer', 1.15);
          }
        } else {
          fallbackPlayer.root.position.set(starX, 0, 0);
          fallbackPlayer.root.rotation.set(0, 0.25, 0);
        }

        // Physics ball juggling arc synced to Kicking (0-1.55s) -> Kneeing (1.55-2.65s) -> Flair Flick (2.65-3.4s)
        const touchDur = 0.65;
        const touchIdx = Math.floor(a3 / touchDur);
        const u = (a3 % touchDur) / touchDur;

        if (touchIdx < 4) {
          const isKneePhase = a3 >= 1.55;
          const isRight = touchIdx % 2 === 0;
          const ballArc = 4 * u * (1 - u);
          const baseH = isKneePhase ? 0.68 : 0.26;
          const peakH = isKneePhase ? 1.65 : 1.42;

          sportBall.position.set(
            starX + (isRight ? 0.18 : -0.14) + Math.sin(a3 * 2.5) * 0.06,
            baseH + ballArc * (peakH - baseH),
            0.52
          );
          sportBall.rotation.x = -a3 * 9;
          sportBall.rotation.z = a3 * 4;
        } else {
          const fin = clamp01((a3 - 4 * touchDur) / 0.85);
          const ballArc = 4 * Math.min(1, fin * 0.95) * (1 - Math.min(1, fin * 0.95));
          sportBall.position.set(starX + 0.45 * fin, 0.24 + ballArc * 2.2, 0.56 + fin * 0.5);
          sportBall.rotation.x = -a3 * 12;
        }

        const camAngle = THREE.MathUtils.lerp(-0.22, 0.52, clamp01(a3 / 3.4));
        const radius = THREE.MathUtils.lerp(4.45, 3.95, clamp01(a3 / 3.4)) + portraitZAdd;
        camera.position.set(
          Math.sin(camAngle) * radius + (isPortrait ? 0 : 0.35),
          THREE.MathUtils.lerp(1.45, 1.72, clamp01(a3 / 3.4)),
          Math.cos(camAngle) * radius
        );
        camera.lookAt(isPortrait ? 0 : 0.25, 1.05 + portraitLookYOffset, 0.15);
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      fallbackPlayer.dispose();
      fallbackManager.dispose();
      sponsorTex.dispose();
      contractTex.dispose();
      turfTex.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [club, payload, runKey]);

  return <div ref={containerRef} className="absolute inset-0 h-full w-full" />;
};
