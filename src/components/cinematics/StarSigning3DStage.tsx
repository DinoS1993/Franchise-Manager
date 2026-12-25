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
  subscribeGraphicsQuality,
  type GraphicsQuality,
  type PostProcessingHandle,
} from '../../three/renderCore';
import {
  BAKED_SET_PATHS,
  bindClipToSkeleton,
  crossFadeAction,
  findBestClip,
  instantiateNormalizedPlayer,
  loadCachedGLB,
  loadSharedAnimationClips,
} from '../../three/playerAssetManager';
import type { ClubIdentity } from '../../types/game';
import {
  createSponsorWallTexture,
  resolveHomeKit,
} from './cinematic3DUtils';
import type { StarSigningPayload } from './cinematicTypes';

interface StarSigning3DStageProps {
  payload: StarSigningPayload;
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

function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

function createHeaderLedTexture(club: ClubIdentity, athleteName: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#070E1F');
  grad.addColorStop(0.5, club.primaryColor);
  grad.addColorStop(1, '#070E1F');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `OFFICIAL PRESENTATION  ·  ${club.name.toUpperCase()}  ·  ${athleteName.toUpperCase()}`,
    512,
    66
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Fallback broadcast press studio when `public/models/baked/press-studio-baked.glb`
 * has not been baked on the user's PC yet. Uses named meshes matching the baked contract
 * (`SponsorWall`, `HeaderLED`, `DeskAccentStrip`) so runtime textures work identically.
 */
function buildFallbackPressStudio(
  club: ClubIdentity,
  sponsorTex: THREE.CanvasTexture,
  headerLedTex: THREE.CanvasTexture
): THREE.Group {
  const studio = new THREE.Group();

  // Glossy dark broadcast floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 14),
    new THREE.MeshStandardMaterial({ color: '#0A101D', roughness: 0.24, metalness: 0.35 })
  );
  floor.rotation.x = -Math.PI / 2;
  studio.add(floor);

  // Sponsor backdrop wall
  const sponsorWall = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 3.2),
    new THREE.MeshStandardMaterial({ map: sponsorTex, roughness: 0.55, metalness: 0.08 })
  );
  sponsorWall.name = 'SponsorWall';
  sponsorWall.position.set(0, 1.7, -1.85);
  studio.add(sponsorWall);

  // Header LED banner
  const headerLed = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 0.42),
    new THREE.MeshStandardMaterial({
      map: headerLedTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap: headerLedTex,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    })
  );
  headerLed.name = 'HeaderLED';
  headerLed.position.set(0, 3.42, -1.82);
  studio.add(headerLed);

  // Acoustic flanking curtains
  const curtainMat = new THREE.MeshStandardMaterial({ color: '#0B1324', roughness: 0.92, metalness: 0.05 });
  for (const side of [-1, 1]) {
    const curtain = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.9, 0.3), curtainMat);
    curtain.position.set(side * 4.75, 1.95, -1.7);
    studio.add(curtain);
  }

  // Beveled-look broadcast press desk (height 0.76m, depth 0.75m, modesty front hides seated knees)
  const deskGroup = new THREE.Group();
  deskGroup.name = 'PressDesk';
  const deskTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, 0.07, 0.78),
    new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.28, metalness: 0.35 })
  );
  deskTop.position.set(0, 0.76, 0.15);
  deskGroup.add(deskTop);

  const deskFront = new THREE.Mesh(
    new THREE.BoxGeometry(2.75, 0.73, 0.12),
    new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.4, metalness: 0.25 })
  );
  deskFront.position.set(0, 0.365, 0.48);
  deskGroup.add(deskFront);

  const accentStrip = new THREE.Mesh(
    new THREE.BoxGeometry(2.78, 0.055, 0.04),
    new THREE.MeshStandardMaterial({
      color: club.primaryColor,
      emissive: new THREE.Color(club.primaryColor),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  accentStrip.name = 'DeskAccentStrip';
  accentStrip.position.set(0, 0.64, 0.55);
  deskGroup.add(accentStrip);

  // Dual curved broadcast mics
  const micMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.35, metalness: 0.75 });
  for (const mx of [-0.26, 0.26]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.025, 16), micMat);
    base.position.set(mx, 0.805, 0.25);
    deskGroup.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 10), micMat);
    stem.position.set(mx, 0.91, 0.21);
    stem.rotation.x = -0.35;
    deskGroup.add(stem);
    const foam = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.9 })
    );
    foam.position.set(mx, 1.02, 0.17);
    deskGroup.add(foam);
  }
  studio.add(deskGroup);

  // Sleek leather chair behind desk
  const chairMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.45, metalness: 0.18 });
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.08), chairMat);
  chairBack.position.set(0, 0.88, -0.78);
  studio.add(chairBack);
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.48), chairMat);
  chairSeat.position.set(0, 0.46, -0.52);
  studio.add(chairSeat);

  return studio;
}

export const StarSigning3DStage: React.FC<StarSigning3DStageProps> = ({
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
    const { kit, sponsorText } = resolveHomeKit(club);
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(200, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060B16');
    scene.fog = new THREE.FogExp2('#060B16', 0.032);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.15, 80);
    camera.position.set(0.35, 1.48, 3.65);

    const renderer = createMobileRenderer(container, { exposure: 1.06 });
    const envRT = createStudioEnvironment(renderer, scene, 0.92);
    const activeQuality = quality ?? getGraphicsQuality();
    const post = createPostProcessingPipeline(renderer, scene, camera, width, height, activeQuality);
    postRef.current = post;

    const unsubQuality = subscribeGraphicsQuality((nextQ) => {
      post.setQuality(nextQ);
    });

    // Soft studio lighting + subtle camera flashes
    scene.add(new THREE.HemisphereLight('#E0F2FE', '#0B1222', 0.72));
    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.65);
    keyLight.position.set(2.5, 4.5, 4.2);
    scene.add(keyLight);

    const clubRim = new THREE.PointLight(club.primaryColor, 5.5, 12);
    clubRim.position.set(-2.8, 2.5, -1.1);
    scene.add(clubRim);

    const flashLeft = new THREE.PointLight('#FFFFFF', 0, 14);
    flashLeft.position.set(-2.6, 1.9, 3.2);
    scene.add(flashLeft);
    const flashRight = new THREE.PointLight('#E0F2FE', 0, 14);
    flashRight.position.set(2.8, 2.0, 3.0);
    scene.add(flashRight);

    // Subtle volumetric studio accent cones
    const leftBeam = createVolumetricLightCone({
      color: club.primaryColor,
      height: 5.5,
      topRadius: 0.25,
      bottomRadius: 1.9,
      opacity: 0.14,
    });
    leftBeam.position.set(-2.1, 2.7, -1.2);
    leftBeam.rotation.z = -0.18;
    scene.add(leftBeam);

    const rightBeam = createVolumetricLightCone({
      color: '#FBBF24',
      height: 5.5,
      topRadius: 0.25,
      bottomRadius: 1.9,
      opacity: 0.12,
    });
    rightBeam.position.set(2.1, 2.7, -1.2);
    rightBeam.rotation.z = 0.18;
    scene.add(rightBeam);

    // Dynamic club textures swapped onto SponsorWall & HeaderLED
    const sponsorTex = createSponsorWallTexture(club, sponsorText);
    const headerLedTex = createHeaderLedTexture(club, payload.athlete.name);

    const studioHolder = new THREE.Group();
    scene.add(studioHolder);

    const fallbackStudio = buildFallbackPressStudio(club, sponsorTex, headerLedTex);
    studioHolder.add(fallbackStudio);

    // Try loading Blender-baked `press-studio-baked.glb`; swap dynamically if present
    let usedBakedStudio = false;
    void loadCachedGLB(BAKED_SET_PATHS.pressStudio).then((baked) => {
      if (disposed || !baked) return;
      usedBakedStudio = true;
      studioHolder.clear();
      const setClone = baked.scene.clone(true);
      setClone.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const nameLower = mesh.name.toLowerCase();
        if (nameLower.includes('sponsorwall')) {
          mesh.material = new THREE.MeshStandardMaterial({
            map: sponsorTex,
            roughness: 0.55,
            metalness: 0.08,
          });
        } else if (nameLower.includes('headerled')) {
          mesh.material = new THREE.MeshStandardMaterial({
            map: headerLedTex,
            emissive: new THREE.Color('#FFFFFF'),
            emissiveMap: headerLedTex,
            emissiveIntensity: 0.9,
            roughness: 0.25,
          });
        } else if (nameLower.includes('deskaccentstrip')) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: club.primaryColor,
            emissive: new THREE.Color(club.primaryColor),
            emissiveIntensity: 1.65,
            roughness: 0.2,
          });
        }
      });
      studioHolder.add(setClone);
    });

    // Contact shadow under standing presentation spot
    const standingShadow = makeContactShadow(0.68, 0.72);
    standingShadow.position.set(0, 0.015, -0.95);
    standingShadow.visible = false;
    scene.add(standingShadow);

    const mixers: THREE.AnimationMixer[] = [];
    let activeRig: Awaited<ReturnType<typeof instantiateNormalizedPlayer>> = null;
    let sitAction: THREE.AnimationAction | null = null;
    let standAction: THREE.AnimationAction | null = null;
    let activeAction: THREE.AnimationAction | null = null;
    let currentPhase: 'seated' | 'standing' = 'seated';

    void (async () => {
      const [rig, clips] = await Promise.all([
        instantiateNormalizedPlayer({
          sportId: payload.athlete.sportId,
          seed: `${payload.athlete.id}_${payload.athlete.name}`,
          nationality: payload.athlete.nationality,
          primaryColor: kit.primary,
          secondaryColor: kit.secondary,
          targetHeight: 1.8,
        }),
        loadSharedAnimationClips(),
      ]);

      if (disposed || !rig) {
        onAssetStatusRef.current?.('Studio Preview');
        return;
      }

      activeRig = rig;
      mixers.push(rig.mixer);

      // Phase 1 seated position behind desk (knees tucked cleanly below 0.76m desk top)
      rig.container.position.set(0, -0.34, -0.44);
      scene.add(rig.container);

      const sitRaw = findBestClip(clips, 'sitting_talking', 0);
      const standRaw =
        findBestClip(clips, 'waving', 1) ??
        findBestClip(clips, 'clapping', 1) ??
        findBestClip(clips, 'cheering', 0);

      if (sitRaw) {
        const bound = bindClipToSkeleton(sitRaw, rig.modelRoot, { stripAllPosition: true });
        sitAction = rig.mixer.clipAction(bound);
        sitAction.setLoop(THREE.LoopRepeat, Infinity);
      }
      if (standRaw) {
        const bound = bindClipToSkeleton(standRaw, rig.modelRoot, { stripAllPosition: true });
        standAction = rig.mixer.clipAction(bound);
        standAction.setLoop(THREE.LoopRepeat, Infinity);
      }

      activeAction = crossFadeAction(null, sitAction ?? standAction, 0.1);
      onAssetStatusRef.current?.(
        usedBakedStudio ? 'Baked Studio · 3D Athlete' : 'Press Studio · 3D Athlete'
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
    const lookTarget = new THREE.Vector3(0, 1.18, -0.4);

    const animate = (nowTs: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (nowTs - lastTs) / 1000);
      lastTs = nowTs;

      const { elapsedMs: ms, paused: isPaused } = clockRef.current;
      const sec = ms / 1000;
      const isStandingPhase = ms >= 4600;

      if (activeRig) {
        const nextPhase = isStandingPhase ? 'standing' : 'seated';
        if (nextPhase !== currentPhase) {
          currentPhase = nextPhase;
          if (nextPhase === 'standing') {
            // Move smoothly in front of SponsorWall (behind desk line / presentation mark)
            activeRig.container.position.set(0, 0, -1.05);
            standingShadow.visible = true;
            const deskObj = studioHolder.getObjectByName('PressDesk');
            if (deskObj) deskObj.visible = false;
            activeAction = crossFadeAction(activeAction, standAction ?? sitAction, 0.25);
          } else {
            activeRig.container.position.set(0, -0.34, -0.44);
            standingShadow.visible = false;
            const deskObj = studioHolder.getObjectByName('PressDesk');
            if (deskObj) deskObj.visible = true;
            activeAction = crossFadeAction(activeAction, sitAction ?? standAction, 0.25);
          }
        }
      }

      if (!isPaused) {
        for (const m of mixers) m.update(dt);
      }

      // Pulsing photographer camera flashes
      const flashWaveA = Math.max(0, Math.sin(sec * 5.2) * Math.sin(sec * 13.7));
      const flashWaveB = Math.max(0, Math.sin(sec * 4.1 + 1.4) * Math.cos(sec * 11.3));
      flashLeft.intensity = flashWaveA > 0.72 ? (flashWaveA - 0.72) * 32 : 0;
      flashRight.intensity = flashWaveB > 0.76 ? (flashWaveB - 0.76) * 28 : 0;

      // Smooth 2-phase broadcast framing
      if (!isStandingPhase) {
        const p = easeOutCubic(clamp01(ms / 4600));
        camera.position.set(
          0.32 - p * 0.42 + Math.sin(sec * 0.65) * 0.04,
          1.46 - p * 0.14,
          3.45 - p * 0.85
        );
        lookTarget.set(0, 1.12, -0.4);
      } else {
        const p = easeOutCubic(clamp01((ms - 4600) / 5400));
        camera.position.set(
          Math.sin(p * 0.7 - 0.35) * 0.95,
          1.34 + Math.sin(sec * 0.7) * 0.03,
          2.15 - p * 0.32
        );
        lookTarget.set(0, 1.18, -1.05);
      }
      camera.lookAt(lookTarget);

      post.render();
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      unsubQuality();
      window.removeEventListener('resize', onResize);
      postRef.current = null;
      sponsorTex.dispose();
      headerLedTex.dispose();
      disposeSceneResources({ renderer, scene, post, envRT, mixers, rafId });
    };
  }, [payload.athlete.id, payload.athlete.name, payload.athlete.sportId, payload.athlete.nationality, club, runKey]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 h-full w-full overflow-hidden"
      aria-label="3D Star Signing Presentation Stage"
    />
  );
};
