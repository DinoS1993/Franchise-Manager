import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  attachWebGLContextGuards,
  compileSceneSafe,
  createMobileRenderer,
  createPostProcessingPipeline,
  createStudioEnvironment,
  createVolumetricLightCone,
  disposeSceneResources,
  ensurePlanarScreenUVs,
  getGraphicsQuality,
  makeContactShadow,
  subscribeGraphicsQuality,
  yieldToMainFrame,
  type GraphicsQuality,
  type PostProcessingHandle,
} from '../../three/renderCore';
import {
  applyOrganicHeroMotion,
  BAKED_SET_PATHS,
  bindClipToSkeleton,
  findMatchingClips,
  instantiateNormalizedPlayer,
  loadCachedGLB,
  loadSharedAnimationClips,
  pickSquadModelEntries,
  preloadPlayerModels,
  type NormalizedPlayerRig,
} from '../../three/playerAssetManager';
import { loadTrophyFromRegistry } from '../../three/trophyModelRegistry';
import {
  buildArchitecturalTrophyStage,
  buildArchSpotlightCones,
  createFull3DVenueEnvironment,
  createPerimeterLedTexture,
} from '../../three/venue3DBuilder';
import type { ClubIdentity, SportId } from '../../types/game';
import { create3DTrophyMesh, resolveHomeKit } from './cinematic3DUtils';
import type { TrophyCeremonyPayload } from './cinematicTypes';

interface TrophyCeremony3DStageProps {
  payload: TrophyCeremonyPayload;
  club: ClubIdentity;
  elapsedMs?: number;
  elapsedMsRef?: React.RefObject<number>;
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

export const TrophyCeremony3DStage: React.FC<TrophyCeremony3DStageProps> = React.memo(({
  payload,
  club,
  elapsedMs = 0,
  elapsedMsRef,
  paused,
  runKey,
  quality,
  onAssetStatus,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [venueReady, setVenueReady] = useState(false);
  const clockRef = useRef({ elapsedMs, paused });
  clockRef.current.elapsedMs = elapsedMs;
  clockRef.current.paused = paused;
  const elapsedMsRefHolder = useRef(elapsedMsRef);
  elapsedMsRefHolder.current = elapsedMsRef;
  const clubRef = useRef(club);
  clubRef.current = club;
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

    setVenueReady(false);
    const activeClub = clubRef.current;
    let disposed = false;
    let rafId = 0;
    const { kit } = resolveHomeKit(activeClub);
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    const activeQuality = quality ?? getGraphicsQuality();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040814');
    const isOutdoorVenue =
      payload.sportId === 'football' ||
      payload.sportId === 'womens_football' ||
      payload.sportId === 'tennis' ||
      payload.sportId === 'pvp';
    scene.fog = isOutdoorVenue ? null : new THREE.FogExp2('#040814', 0.0024);

    // 30° broadcast telephoto lens frames the sculpted stage, squad, overhead arch & custom 3D stadium cleanly
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.2, 460);
    camera.position.set(0, 1.95, 9.5);

    const isHockeyVenue = payload.sportId === 'ice_hockey';
    const renderer = createMobileRenderer(container, {
      exposure: isHockeyVenue ? 0.92 : 0.94,
      enableShadows: true,
    });
    let contextLostPaused = false;
    const detachContextGuards = attachWebGLContextGuards(renderer, {
      surface: 'TrophyCeremony3DStage',
      sportId: payload.sportId,
      onContextLost: () => {
        contextLostPaused = true;
      },
      onContextRestored: () => {
        contextLostPaused = false;
        void compileSceneSafe(renderer, scene, camera);
      },
    });
    const envRT = createStudioEnvironment(renderer, scene, isHockeyVenue ? 0.56 : 0.76);

    // Unified Full-3D Sport Venue (loads custom GLB stadium directly + packed seat-sampled 3D crowd)
    let usedBakedVenue = false;
    const venueHandle = createFull3DVenueEnvironment({
      sportId: payload.sportId,
      club: activeClub,
      headline: payload.trophyName,
      compactForCeremony: true,
      renderer,
      onBakedLoaded: () => {
        usedBakedVenue = true;
      },
    });
    scene.add(venueHandle.root);
    void venueHandle.ready.then(() => {
      if (disposed) return;
      setVenueReady(true);
      void compileSceneSafe(renderer, scene, camera);
    });

    const post = createPostProcessingPipeline(renderer, scene, camera, width, height, activeQuality);
    postRef.current = post;

    const unsubQuality = subscribeGraphicsQuality((nextQ) => {
      post.setQuality(nextQ);
    });

    // Balanced night championship floodlights & warm gold rim lighting + soft hero podium shadows
    scene.add(new THREE.HemisphereLight('#E0F2FE', '#070D1C', isHockeyVenue ? 0.52 : 0.56));
    const keyLight = new THREE.DirectionalLight('#FFF7ED', isHockeyVenue ? 1.32 : 1.4);
    keyLight.position.set(4.5, 9.5, 7.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1.5;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0008;
    keyLight.shadow.normalBias = 0.036;
    keyLight.shadow.radius = 3.5;
    scene.add(keyLight);

    const goldRim = new THREE.DirectionalLight('#FBBF24', isHockeyVenue ? 0.98 : 1.15);
    goldRim.position.set(-5.5, 7.5, -5.5);
    scene.add(goldRim);

    const clubAccent = new THREE.PointLight(activeClub.primaryColor, 8.5, 16);
    clubAccent.position.set(0, 3.4, -3.4);
    scene.add(clubAccent);

    const podiumShadow = makeContactShadow(4.8, 0.72);
    podiumShadow.position.y = 0.006;
    scene.add(podiumShadow);

    // Front Stage LED banner texture (`CHAMPIONS · SEASON N`)
    const stageLedTex = createPerimeterLedTexture(activeClub, `CHAMPIONS · SEASON ${payload.season}`);
    const stageLedMat = new THREE.MeshStandardMaterial({
      map: stageLedTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap: stageLedTex,
      emissiveIntensity: 0.85,
      roughness: 0.24,
    });

    // Sculpted Architectural Championship Stage (swaps seamlessly to Cycles-baked `trophy-podium-baked.glb` when present)
    // Raised by 0.012m above y=0 floor/poolside deck so LowerTier base NEVER coplanar-flickers!
    const STAGE_Y_OFFSET = 0.012;
    const podiumHolder = new THREE.Group();
    podiumHolder.position.y = STAGE_Y_OFFSET;
    scene.add(podiumHolder);
    const fallbackPodium = buildArchitecturalTrophyStage(activeClub, stageLedTex);
    fallbackPodium.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.receiveShadow = true;
        m.castShadow = false;
      }
    });
    podiumHolder.add(fallbackPodium);

    // Solid architectural brushed-titanium footing plinths anchoring both curved ends of the overhead arch cleanly onto the deck!
    const archFootingMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.34,
      metalness: 0.72,
    });
    const archCapMat = new THREE.MeshStandardMaterial({
      color: '#94A3B8',
      roughness: 0.24,
      metalness: 0.86,
    });
    for (const side of [-1, 1]) {
      const footing = new THREE.Group();
      const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.76), archFootingMat);
      basePlate.position.y = 0.07;
      basePlate.receiveShadow = true;
      const column = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.56), archFootingMat);
      column.position.y = 0.5;
      column.receiveShadow = true;
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.62), archCapMat);
      collar.position.y = 0.9;
      footing.add(basePlate, column, collar);
      footing.position.set(side * 4.2, STAGE_Y_OFFSET, -2.45);
      scene.add(footing);
    }

    scene.add(buildArchSpotlightCones(activeClub.primaryColor));
    venueHandle.triggerCrowdReaction(0.85);

    let usedBakedPodium = false;
    void loadCachedGLB(BAKED_SET_PATHS.trophyPodium).then((baked) => {
      if (disposed || !baked) return;
      usedBakedPodium = true;
      stageLedTex.flipY = false;
      stageLedTex.needsUpdate = true;
      podiumHolder.clear();
      const setClone = baked.scene.clone(true);
      podiumHolder.add(setClone);
      setClone.updateMatrixWorld(true);
      setClone.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        const n = `${mesh.name} ${mesh.parent?.name ?? ''}`.toLowerCase();
        if (n.includes('ringclub')) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: activeClub.primaryColor,
            emissive: new THREE.Color(activeClub.primaryColor),
            emissiveIntensity: 1.4,
            roughness: 0.22,
          });
        } else if (n.includes('ringgold')) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: '#FBBF24',
            emissive: new THREE.Color('#F59E0B'),
            emissiveIntensity: 1.35,
            roughness: 0.2,
            metalness: 0.88,
          });
        } else if (n.includes('stageled')) {
          ensurePlanarScreenUVs(mesh, true);
          stageLedMat.side = THREE.DoubleSide;
          mesh.material = stageLedMat;
        } else if (!n.includes('_night')) {
          const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          if (srcMat instanceof THREE.MeshStandardMaterial) {
            const toned = srcMat.clone();
            toned.color.set('#7A879C');
            toned.roughness = 0.3;
            mesh.material = toned;
          }
        }
      });
      void compileSceneSafe(renderer, scene, camera);
    });

    // 4 custom GLSL Fresnel Volumetric Uplight Cones around the stage rim
    const beamConfigs = [
      { angle: -Math.PI * 0.72, color: activeClub.primaryColor },
      { angle: -Math.PI * 0.28, color: '#FBBF24' },
      { angle: Math.PI * 0.28, color: activeClub.primaryColor },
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
      const r = 3.6;
      cone.position.set(Math.cos(bc.angle) * r, 4.9, Math.sin(bc.angle) * r);
      cone.rotation.z = Math.cos(bc.angle) * 0.16;
      cone.rotation.x = -Math.sin(bc.angle) * 0.16;
      scene.add(cone);
      beams.push(cone);
    }

    // Center Trophy Mount resolved via multi-sport TrophyModelRegistry (auto-scaled & grounded)
    const trophyMount = new THREE.Group();
    trophyMount.position.set(0, 1.02 + STAGE_Y_OFFSET, 0);
    scene.add(trophyMount);
    const fallbackTrophy = create3DTrophyMesh(payload.category);
    fallbackTrophy.scale.setScalar(0.85);
    trophyMount.add(fallbackTrophy);

    void loadTrophyFromRegistry({
      sportId: payload.sportId,
      competitionType: payload.category,
      divisionTier: payload.tier ?? 1,
      targetHeight: 1.12,
    }).then((loaded) => {
      if (disposed || !loaded) return;
      trophyMount.clear();
      trophyMount.add(loaded.group);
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
      new THREE.Color(activeClub.primaryColor),
      new THREE.Color(activeClub.secondaryColor),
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
    const squadRigs: NormalizedPlayerRig[] = [];
    const squadCount = getCelebrationSquadCount(payload.sportId, activeQuality);

    void (async () => {
      const entries = pickSquadModelEntries(
        payload.sportId,
        squadCount,
        `${activeClub.shortCode}_${payload.sportId}_${payload.season}`
      );
      const [clips] = await Promise.all([
        loadSharedAnimationClips(),
        preloadPlayerModels(entries, 'hero'),
      ]);
      if (disposed) return;

      const celebrationClips = findMatchingClips(clips, ['cheering', 'victory', 'clapping', 'waving']);

      // Symmetric arc around x=0 (front row on upper tier y=0.40, back row on lower tier y=0.22)
      const frontCount = Math.min(squadCount, squadCount <= 2 ? squadCount : Math.ceil(squadCount * 0.48));
      const backCount = Math.max(0, squadCount - frontCount);

      const placements: { x: number; y: number; z: number; yaw: number }[] = [];
      for (let i = 0; i < frontCount; i++) {
        const t = frontCount === 1 ? 0.5 : i / (frontCount - 1);
        const angle = -Math.PI * 0.42 + t * (Math.PI * 0.84);
        const x = Math.sin(angle) * 1.95;
        const z = -Math.cos(angle) * 1.15 - 0.65;
        placements.push({ x, y: 0.4 + STAGE_Y_OFFSET, z, yaw: Math.atan2(-x * 0.22, 4.5 - z) });
      }
      for (let i = 0; i < backCount; i++) {
        const t = backCount === 1 ? 0.5 : i / (backCount - 1);
        const angle = -Math.PI * 0.48 + t * (Math.PI * 0.96);
        const x = Math.sin(angle) * 3.12;
        const z = -Math.cos(angle) * 1.52 - 1.32;
        placements.push({ x, y: 0.22 + STAGE_Y_OFFSET, z, yaw: Math.atan2(-x * 0.2, 4.8 - z) });
      }

      // Time-slice hero rig instantiation & PBR tinting across frames so the opening crane sweep never stutters
      let loadedCount = 0;
      let chunkStart = performance.now();
      let chunkCount = 0;

      for (let idx = 0; idx < entries.length; idx++) {
        if (disposed) return;
        const entry = entries[idx];
        const rig = await instantiateNormalizedPlayer({
          sportId: payload.sportId,
          seed: `${entry.key}_${idx}`,
          modelEntry: entry,
          qualityTier: 'hero',
          primaryColor: kit.primary,
          secondaryColor: kit.secondary,
          heightVariance: 0.95 + ((idx * 37) % 11) * 0.01,
          targetHeight: 1.8,
          castShadow: true,
        });
        if (disposed) return;
        if (!rig) continue;

        loadedCount++;
        const spot = placements[idx] ?? { x: 0, y: 0.4, z: -1.8, yaw: 0 };
        rig.container.position.set(spot.x, spot.y, spot.z);
        rig.container.rotation.y = spot.yaw;

        const footShadow = makeContactShadow(0.48, 0.58);
        footShadow.position.set(spot.x, spot.y + 0.012, spot.z);
        scene.add(footShadow);

        scene.add(rig.container);
        mixers.push(rig.mixer);
        squadRigs.push(rig);

        const rawClip =
          celebrationClips[idx % Math.max(1, celebrationClips.length)] ?? clips[0] ?? null;
        if (rawClip) {
          const bound = bindClipToSkeleton(rawClip, rig.modelRoot, { stripAllPosition: true });
          const action = rig.mixer.clipAction(bound);
          action.setLoop(THREE.LoopRepeat, Infinity);
          action.timeScale = 0.9 + ((idx * 29) % 21) * 0.01;
          action.play();
          action.time = ((idx * 0.37) % 1) * Math.max(0.5, bound.duration);
        }

        chunkCount++;
        if (idx + 1 < entries.length && (chunkCount >= 2 || performance.now() - chunkStart >= 6)) {
          await yieldToMainFrame();
          chunkStart = performance.now();
          chunkCount = 0;
        }
      }

      if (disposed) return;
      void compileSceneSafe(renderer, scene, camera);

      const modeTag =
        usedBakedPodium || usedBakedVenue ? 'Baked 3D Arena' : 'Full 3D Arena';
      onAssetStatusRef.current?.(
        loadedCount > 0 ? `${modeTag} · ${loadedCount} Athletes` : modeTag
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
    let isFirstFrame = true;
    const lookTarget = new THREE.Vector3(0, 1.45, -0.45);

    const animate = (nowTs: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);
      const dt = isFirstFrame ? 0.016 : Math.min(0.034, Math.max(0, (nowTs - lastTs) / 1000));
      isFirstFrame = false;
      lastTs = nowTs;

      const ms = elapsedMsRefHolder.current?.current ?? clockRef.current.elapsedMs;
      const isPaused = clockRef.current.paused;
      const sec = ms / 1000;

      if (!isPaused) {
        for (const m of mixers) m.update(dt);
        for (let r = 0; r < squadRigs.length; r++) {
          applyOrganicHeroMotion(squadRigs[r], sec, { phaseOffset: r * 0.85, breatheAmp: 0.9 });
        }
        venueHandle.update(sec, dt);
        stageLedTex.offset.x = (stageLedTex.offset.x + dt * 0.14) % 1;
        trophyMount.rotation.y += dt * 0.65;
        trophyMount.position.y = 1.02 + STAGE_Y_OFFSET + Math.sin(sec * 2.1) * 0.025;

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

      beams.forEach((b, i) => {
        b.rotation.z += Math.sin(sec * 0.9 + i * 1.5) * 0.0005;
      });

      // Smooth broadcast crane sweep showcasing the sculpted stage, arch & live cheering 3D stands behind
      const sweep = easeInOutQuad(clamp01(ms / 9000));
      const orbitAngle = -0.32 + sweep * 0.64;
      const dist = 9.2 - Math.sin(sweep * Math.PI) * 1.3;
      const breathX = Math.sin(sec * 0.9) * 0.04;
      const breathY = Math.cos(sec * 0.7) * 0.03;
      camera.position.set(
        Math.sin(orbitAngle) * dist + breathX,
        1.72 + Math.sin(sweep * Math.PI) * 0.48 + breathY,
        Math.cos(orbitAngle) * dist
      );
      lookTarget.set(0, 1.24, -0.45);
      camera.lookAt(lookTarget);

      if (!contextLostPaused) {
        post.render();
      }
    };
    void compileSceneSafe(renderer, scene, camera);
    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      detachContextGuards();
      unsubQuality();
      window.removeEventListener('resize', onResize);
      postRef.current = null;
      stageLedTex.dispose();
      stageLedMat.dispose();
      venueHandle.dispose();
      disposeSceneResources({ renderer, scene, post, envRT, mixers, rafId });
    };
  }, [
    payload.category,
    payload.sportId,
    payload.season,
    payload.accentColor,
    club.name,
    club.shortCode,
    club.primaryColor,
    club.secondaryColor,
    club.kits?.home?.primary,
    club.kits?.home?.secondary,
    club.kits?.home?.accent,
    club.kits?.home?.pattern,
    club.kits?.sponsorText,
    runKey,
  ]);

  return (
    <div className="absolute inset-0 h-full w-full overflow-hidden bg-[#040814]">
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full overflow-hidden"
        aria-label="3D Championship Trophy Ceremony Stage"
      />
      {!venueReady && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#040814]">
          <div className="flex items-center gap-2 rounded-lg border border-amber-400/35 bg-slate-950/95 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200 shadow-lg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
            <span>Preparing Ceremony Arena…</span>
          </div>
        </div>
      )}
    </div>
  );
});
