import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createMobileRenderer,
  createPostProcessingPipeline,
  createStudioEnvironment,
  createVolumetricLightCone,
  disposeSceneResources,
  getGraphicsQuality,
  makeContactShadow,
  resolveAssetUrl,
  subscribeGraphicsQuality,
  type GraphicsQuality,
  type PostProcessingHandle,
} from '../../three/renderCore';
import {
  BAKED_SET_PATHS,
  bindClipToSkeleton,
  findMatchingClips,
  instantiateNormalizedPlayer,
  loadCachedGLB,
  loadNormalizedTrophyGLB,
  loadSharedAnimationClips,
  pickSquadModelEntries,
} from '../../three/playerAssetManager';
import type { ClubIdentity, SportId } from '../../types/game';
import { getCeremonyVenueBackdrop } from '../../utils/venueArt';
import { create3DTrophyMesh, resolveHomeKit } from './cinematic3DUtils';
import type { TrophyCeremonyPayload } from './cinematicTypes';

interface TrophyCeremony3DStageProps {
  payload: TrophyCeremonyPayload;
  club: ClubIdentity;
  elapsedMs: number;
  paused: boolean;
  runKey: number;
  quality?: GraphicsQuality;
  onAssetStatus?: (label: string) => void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutQuad(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

/**
 * Returns sport-matched ground floor aesthetics beneath the championship podium so
 * every sport's trophy lift feels grounded inside its real venue (grass, hardwood, ice, pool deck, court).
 */
function getCeremonyFloorMaterial(sportId: SportId | 'pvp'): THREE.MeshStandardMaterial {
  switch (sportId) {
    case 'football':
    case 'womens_football':
      return new THREE.MeshStandardMaterial({ color: '#14532D', roughness: 0.82, metalness: 0.05 });
    case 'basketball':
      return new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.24, metalness: 0.16 });
    case 'ice_hockey':
      return new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.14, metalness: 0.26 });
    case 'water_polo':
      return new THREE.MeshStandardMaterial({ color: '#0E7490', roughness: 0.2, metalness: 0.28 });
    case 'handball':
    case 'volleyball':
      return new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.44, metalness: 0.12 });
    case 'tennis':
      return new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.58, metalness: 0.08 });
    case 'pvp':
      return new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.22, metalness: 0.45 });
  }
}

/**
 * Returns sport-accurate squad counts for the championship podium celebration.
 * Caps football at 7 on `'performance'` mobile mode (11 on `'high'`) to guarantee smooth WebView FPS.
 */
function getCelebrationSquadCount(sportId: SportId | 'pvp', quality: GraphicsQuality): number {
  switch (sportId) {
    case 'football':
    case 'womens_football':
    case 'pvp':
      return quality === 'high' ? 11 : 7;
    case 'handball':
    case 'water_polo':
      return 7;
    case 'ice_hockey':
    case 'volleyball':
      return 6;
    case 'basketball':
      return 5;
    case 'tennis':
      return 2;
    default:
      return 7;
  }
}

/**
 * Clean 2-tier championship podium fallback matching the exact `trophy-podium-baked.glb` dimensions:
 * lower tier radius 3.85m (y = 0.22m), upper tier radius 2.70m (y = 0.40m), central trophy pedestal top y = 1.02m.
 */
function buildFallbackPodium(clubPrimary: string): THREE.Group {
  const group = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.3,
    metalness: 0.72,
  });
  const slateTop = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.45,
    metalness: 0.45,
  });

  // Lower tier (radius 3.85m, height 0.22m)
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.0, 0.22, 48), darkMetal);
  lower.position.y = 0.11;
  group.add(lower);

  const ringClub = new THREE.Mesh(
    new THREE.TorusGeometry(3.86, 0.04, 14, 64),
    new THREE.MeshStandardMaterial({
      color: clubPrimary,
      emissive: new THREE.Color(clubPrimary),
      emissiveIntensity: 1.7,
      roughness: 0.2,
    })
  );
  ringClub.name = 'RingClub';
  ringClub.rotation.x = Math.PI / 2;
  ringClub.position.y = 0.22;
  group.add(ringClub);

  // Upper tier (radius 2.70m, top at y = 0.40m)
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.82, 0.18, 48), slateTop);
  upper.position.y = 0.31;
  group.add(upper);

  const ringGoldUpper = new THREE.Mesh(
    new THREE.TorusGeometry(2.71, 0.032, 12, 64),
    new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      emissive: new THREE.Color('#F59E0B'),
      emissiveIntensity: 1.5,
      roughness: 0.18,
      metalness: 0.85,
    })
  );
  ringGoldUpper.name = 'RingGold';
  ringGoldUpper.rotation.x = Math.PI / 2;
  ringGoldUpper.position.y = 0.4;
  group.add(ringGoldUpper);

  // Central trophy pedestal (radius 0.46m, top at y = 1.02m)
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.62, 32), darkMetal);
  pedestal.position.y = 0.71;
  group.add(pedestal);

  const ringGoldPedestal = new THREE.Mesh(
    new THREE.TorusGeometry(0.47, 0.025, 12, 40),
    new THREE.MeshStandardMaterial({
      color: '#FDE68A',
      emissive: new THREE.Color('#FBBF24'),
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.9,
    })
  );
  ringGoldPedestal.name = 'RingGoldPedestal';
  ringGoldPedestal.rotation.x = Math.PI / 2;
  ringGoldPedestal.position.y = 1.02;
  group.add(ringGoldPedestal);

  return group;
}

export const TrophyCeremony3DStage: React.FC<TrophyCeremony3DStageProps> = ({
  payload,
  club,
  elapsedMs,
  paused,
  runKey,
  quality,
  onAssetStatus,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const clockRef = useRef({ elapsedMs, paused });
  clockRef.current.elapsedMs = elapsedMs;
  clockRef.current.paused = paused;
  const onAssetStatusRef = useRef(onAssetStatus);
  onAssetStatusRef.current = onAssetStatus;
  const postRef = useRef<PostProcessingHandle | null>(null);

  useEffect(() => {
    if (quality && postRef.current) {
      postRef.current.setQuality(quality);
    }
  }, [quality]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    const { kit } = resolveHomeKit(club);
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    const activeQuality = quality ?? getGraphicsQuality();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040814');

    // Tighter 28° broadcast telephoto lens pulls packed arena stands dramatically close behind the podium
    const camera = new THREE.PerspectiveCamera(28, width / height, 0.2, 160);
    camera.position.set(0, 1.85, 9.2);

    const renderer = createMobileRenderer(container, { exposure: 1.08 });
    const envRT = createStudioEnvironment(renderer, scene, 1.32);

    // Sport-matched 3D ground surface beneath the podium
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(12.6, 48),
      getCeremonyFloorMaterial(payload.sportId)
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // Close curved 16:9 panoramic sport-specific arena backdrop (works identically in Bloom High & Performance)
    const backdropMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      side: THREE.BackSide,
      toneMapped: false,
      fog: false,
    });
    const backdropMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(12.2, 12.2, 12.8, 56, 1, true, Math.PI - 0.9325, 1.865),
      backdropMat
    );
    backdropMesh.position.set(0, 4.65, 0);
    scene.add(backdropMesh);

    let ceremonyBackdropTex: THREE.Texture | null = null;
    const backdropLoader = new THREE.TextureLoader();
    backdropLoader.load(
      resolveAssetUrl(getCeremonyVenueBackdrop(payload.sportId)),
      (tex) => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.repeat.x = -1;
        tex.offset.x = 1;
        ceremonyBackdropTex = tex;
        backdropMat.map = tex;
        backdropMat.needsUpdate = true;
      }
    );

    const post = createPostProcessingPipeline(renderer, scene, camera, width, height, activeQuality);
    postRef.current = post;

    const unsubQuality = subscribeGraphicsQuality((nextQ) => {
      post.setQuality(nextQ);
    });

    // Night championship floodlights & warm gold rim lighting
    scene.add(new THREE.HemisphereLight('#FEF3C7', '#091124', 0.78));
    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.88);
    keyLight.position.set(4.5, 9.5, 7.5);
    scene.add(keyLight);

    const goldRim = new THREE.DirectionalLight('#FBBF24', 1.48);
    goldRim.position.set(-5.5, 7.5, -5.5);
    scene.add(goldRim);

    const clubAccent = new THREE.PointLight(club.primaryColor, 10, 16);
    clubAccent.position.set(0, 3.2, -3.4);
    scene.add(clubAccent);

    const podiumShadow = makeContactShadow(4.6, 0.85);
    podiumShadow.position.y = 0.01;
    scene.add(podiumShadow);

    // Championship Podium (loads Blender-baked `trophy-podium-baked.glb` if present, else clean fallback)
    const podiumHolder = new THREE.Group();
    scene.add(podiumHolder);
    podiumHolder.add(buildFallbackPodium(club.primaryColor));

    let usedBakedPodium = false;
    void loadCachedGLB(BAKED_SET_PATHS.trophyPodium).then((baked) => {
      if (disposed || !baked) return;
      usedBakedPodium = true;
      podiumHolder.clear();
      const setClone = baked.scene.clone(true);
      setClone.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const n = mesh.name.toLowerCase();
        if (n.includes('ringclub')) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: club.primaryColor,
            emissive: new THREE.Color(club.primaryColor),
            emissiveIntensity: 1.75,
            roughness: 0.2,
          });
        } else if (n.includes('ringgold')) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: '#FBBF24',
            emissive: new THREE.Color('#F59E0B'),
            emissiveIntensity: 1.55,
            roughness: 0.18,
            metalness: 0.85,
          });
        }
      });
      podiumHolder.add(setClone);
    });

    // 4 custom GLSL Fresnel Volumetric Uplight Cones around the podium rim
    const beamConfigs = [
      { angle: -Math.PI * 0.72, color: club.primaryColor },
      { angle: -Math.PI * 0.28, color: '#FBBF24' },
      { angle: Math.PI * 0.28, color: club.primaryColor },
      { angle: Math.PI * 0.72, color: '#FBBF24' },
    ];
    const beams: THREE.Mesh[] = [];
    for (const bc of beamConfigs) {
      const cone = createVolumetricLightCone({
        color: bc.color,
        height: 9.5,
        topRadius: 1.85,
        bottomRadius: 0.24,
        opacity: 0.22,
      });
      const r = 3.55;
      cone.position.set(Math.cos(bc.angle) * r, 4.9, Math.sin(bc.angle) * r);
      cone.rotation.z = Math.cos(bc.angle) * 0.16;
      cone.rotation.x = -Math.sin(bc.angle) * 0.16;
      scene.add(cone);
      beams.push(cone);
    }

    // Center Trophy Mount (normalized `public/models/stadiums/trophy.glb` @ 0.95m tall)
    const trophyMount = new THREE.Group();
    trophyMount.position.set(0, 1.02, 0);
    scene.add(trophyMount);
    const fallbackTrophy = create3DTrophyMesh(payload.category);
    fallbackTrophy.scale.setScalar(0.85);
    trophyMount.add(fallbackTrophy);

    void loadNormalizedTrophyGLB(0.95).then((realTrophy) => {
      if (disposed || !realTrophy) return;
      trophyMount.clear();
      trophyMount.add(realTrophy);
    });

    // 220 InstancedMesh metallic confetti strips
    const confettiCount = 220;
    const confettiGeo = new THREE.PlaneGeometry(0.08, 0.17);
    const confettiMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.28,
      metalness: 0.72,
      side: THREE.DoubleSide,
    });
    const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, confettiCount);
    const confettiColors = [
      new THREE.Color(club.primaryColor),
      new THREE.Color(club.secondaryColor),
      new THREE.Color('#FBBF24'),
      new THREE.Color('#FFFFFF'),
    ];
    const confettiData: {
      x: number;
      y: number;
      z: number;
      speed: number;
      sway: number;
      phase: number;
      rotSpeed: number;
    }[] = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < confettiCount; i++) {
      confettiMesh.setColorAt(i, confettiColors[i % confettiColors.length]);
      confettiData.push({
        x: (Math.random() - 0.5) * 10,
        y: 1.5 + Math.random() * 7.5,
        z: (Math.random() - 0.5) * 7.5,
        speed: 0.9 + Math.random() * 1.15,
        sway: 0.4 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        rotSpeed: 2.0 + Math.random() * 3.5,
      });
    }
    if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
    scene.add(confettiMesh);

    // Spawn sport-accurate diverse squad in a symmetric 2-row semi-circle arc centered behind the trophy
    const mixers: THREE.AnimationMixer[] = [];
    const squadCount = getCelebrationSquadCount(payload.sportId, activeQuality);

    void (async () => {
      const [clips] = await Promise.all([loadSharedAnimationClips()]);
      if (disposed) return;

      const celebrationClips = findMatchingClips(clips, ['cheering', 'victory', 'clapping', 'waving']);
      const entries = pickSquadModelEntries(
        payload.sportId,
        squadCount,
        `${club.shortCode}_${payload.sportId}_${payload.season}`
      );

      // Symmetric arc around x=0:
      // - Front row strictly inside upper tier (r <= 2.15m < 2.70m, y = 0.40m)
      // - Back row strictly on lower tier (2.85m <= r <= 3.50m < 3.85m, y = 0.22m)
      const frontCount = Math.min(squadCount, squadCount <= 2 ? squadCount : Math.ceil(squadCount * 0.48));
      const backCount = Math.max(0, squadCount - frontCount);

      const placements: { x: number; y: number; z: number; yaw: number }[] = [];
      for (let i = 0; i < frontCount; i++) {
        const t = frontCount === 1 ? 0.5 : i / (frontCount - 1);
        const angle = -Math.PI * 0.42 + t * (Math.PI * 0.84);
        const x = Math.sin(angle) * 1.95;
        const z = -Math.cos(angle) * 1.15 - 0.65;
        placements.push({ x, y: 0.4, z, yaw: Math.atan2(-x * 0.22, 4.5 - z) });
      }
      for (let i = 0; i < backCount; i++) {
        const t = backCount === 1 ? 0.5 : i / (backCount - 1);
        const angle = -Math.PI * 0.48 + t * (Math.PI * 0.96);
        const x = Math.sin(angle) * 3.12;
        const z = -Math.cos(angle) * 1.52 - 1.32;
        placements.push({ x, y: 0.22, z, yaw: Math.atan2(-x * 0.2, 4.8 - z) });
      }

      const rigs = await Promise.all(
        entries.map((entry, idx) =>
          instantiateNormalizedPlayer({
            sportId: payload.sportId,
            seed: `${entry.key}_${idx}`,
            primaryColor: kit.primary,
            secondaryColor: kit.secondary,
            heightVariance: 0.95 + ((idx * 37) % 11) * 0.01,
            targetHeight: 1.8,
          })
        )
      );

      if (disposed) return;

      let loadedCount = 0;
      rigs.forEach((rig, idx) => {
        if (!rig) return;
        loadedCount++;
        const spot = placements[idx] ?? { x: 0, y: 0.4, z: -1.8, yaw: 0 };
        rig.container.position.set(spot.x, spot.y, spot.z);
        rig.container.rotation.y = spot.yaw;

        const footShadow = makeContactShadow(0.48, 0.58);
        footShadow.position.set(spot.x, spot.y + 0.012, spot.z);
        scene.add(footShadow);

        scene.add(rig.container);
        mixers.push(rig.mixer);

        const rawClip =
          celebrationClips[idx % Math.max(1, celebrationClips.length)] ?? clips[0] ?? null;
        if (rawClip) {
          const bound = bindClipToSkeleton(rawClip, rig.modelRoot, { stripAllPosition: true });
          const action = rig.mixer.clipAction(bound);
          action.setLoop(THREE.LoopRepeat, Infinity);
          // Stagger playback speed (0.90–1.10) & phase offset so squad celebrates organically
          action.timeScale = 0.9 + ((idx * 29) % 21) * 0.01;
          action.play();
          action.time = ((idx * 0.37) % 1) * Math.max(0.5, bound.duration);
        }
      });

      onAssetStatusRef.current?.(
        loadedCount > 0
          ? `${usedBakedPodium ? 'Baked Stage' : '3D Stage'} · ${loadedCount} Athletes`
          : 'Championship Stage'
      );
    })();

    const onResize = () => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      post.resize(w, h);
    };
    window.addEventListener('resize', onResize);

    let lastTs = performance.now();
    const lookTarget = new THREE.Vector3(0, 1.38, -0.3);

    const animate = (nowTs: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (nowTs - lastTs) / 1000);
      lastTs = nowTs;

      const { elapsedMs: ms, paused: isPaused } = clockRef.current;
      const sec = ms / 1000;

      if (!isPaused) {
        for (const m of mixers) m.update(dt);
        trophyMount.rotation.y += dt * 0.65;
        trophyMount.position.y = 1.02 + Math.sin(sec * 2.1) * 0.025;

        // Animate metallic confetti strips
        for (let i = 0; i < confettiCount; i++) {
          const c = confettiData[i];
          c.y -= c.speed * dt;
          if (c.y < 0.05) c.y = 6.8 + Math.random() * 2.2;
          dummy.position.set(
            c.x + Math.sin(sec * c.sway + c.phase) * 0.32,
            c.y,
            c.z + Math.cos(sec * c.sway + c.phase) * 0.25
          );
          dummy.rotation.set(sec * c.rotSpeed + c.phase, sec * 1.4, c.phase);
          dummy.updateMatrix();
          confettiMesh.setMatrixAt(i, dummy.matrix);
        }
        confettiMesh.instanceMatrix.needsUpdate = true;
      }

      // Subtle uplight beam sway
      beams.forEach((b, i) => {
        b.rotation.z += Math.sin(sec * 0.9 + i * 1.5) * 0.0005;
      });

      // Shallow broadcast crane sweep tuned to 28° telephoto lens so packed arena stands stay close & seamless
      const sweep = easeInOutQuad(clamp01(ms / 9000));
      const orbitAngle = -0.24 + sweep * 0.48;
      const dist = 9.15 - Math.sin(sweep * Math.PI) * 1.15;
      const breathX = Math.sin(sec * 0.9) * 0.04;
      const breathY = Math.cos(sec * 0.7) * 0.03;
      camera.position.set(
        Math.sin(orbitAngle) * dist + breathX,
        1.72 + Math.sin(sweep * Math.PI) * 0.42 + breathY,
        Math.cos(orbitAngle) * dist
      );
      lookTarget.set(0, 1.38, -0.35);
      camera.lookAt(lookTarget);

      post.render();
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      unsubQuality();
      window.removeEventListener('resize', onResize);
      postRef.current = null;
      ceremonyBackdropTex?.dispose();
      backdropMat.dispose();
      disposeSceneResources({ renderer, scene, post, envRT, mixers, rafId });
    };
  }, [payload.category, payload.sportId, payload.season, payload.accentColor, club, runKey]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 h-full w-full overflow-hidden"
      aria-label="3D Championship Trophy Ceremony Stage"
    />
  );
};
