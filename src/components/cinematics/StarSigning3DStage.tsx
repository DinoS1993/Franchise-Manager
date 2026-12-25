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
  crossFadeAction,
  findBestClip,
  instantiateNormalizedPlayer,
  loadCachedGLB,
  loadSharedAnimationClips,
} from '../../three/playerAssetManager';
import type { ClubIdentity, SportId } from '../../types/game';
import { getCeremonyVenueBackdrop } from '../../utils/venueArt';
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

const ACT2_START_MS = 3600;
const ACT3_START_MS = 6800;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const u = clamp01(t);
  return 1 - Math.pow(1 - u, 3);
}

/**
 * Press conferences (Acts 1 & 2) always dress the player in a clean Soccer or Basketball kit
 * so Water Polo athletes aren't shirtless and Ice Hockey players aren't in full pads at the desk.
 * Act 3 (Arena Debut) switches to the athlete's real sport gear model inside their sport's venue!
 */
function getPressConferenceSportId(sportId: SportId): SportId {
  switch (sportId) {
    case 'womens_football':
      return 'womens_football';
    case 'basketball':
    case 'handball':
    case 'volleyball':
      return 'basketball';
    default:
      return 'football';
  }
}

function getArenaSurfaceStyle(sportId: SportId): {
  color: string;
  lineColor: string;
  roughness: number;
  metalness: number;
} {
  switch (sportId) {
    case 'football':
    case 'womens_football':
      return { color: '#14532D', lineColor: '#E2E8F0', roughness: 0.78, metalness: 0.05 };
    case 'basketball':
      return { color: '#92400E', lineColor: '#FEF3C7', roughness: 0.24, metalness: 0.14 };
    case 'ice_hockey':
      return { color: '#CBD5E1', lineColor: '#2563EB', roughness: 0.12, metalness: 0.25 };
    case 'water_polo':
      return { color: '#0E7490', lineColor: '#67E8F9', roughness: 0.2, metalness: 0.26 };
    case 'handball':
    case 'volleyball':
      return { color: '#1D4ED8', lineColor: '#F8FAFC', roughness: 0.42, metalness: 0.1 };
    case 'tennis':
      return { color: '#1E3A8A', lineColor: '#F8FAFC', roughness: 0.56, metalness: 0.08 };
  }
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

/**
 * Act 3 Sport-Specific Arena Debut Stage:
 * Curved panoramic arena backdrop (exact 16:9 aspect ratio, works in BOTH High Bloom & Performance modes)
 * + sport-matched 3D playing surface disc + glowing club presentation ring + floodlight cones.
 */
function buildArenaDebutStage(
  sportId: SportId,
  clubPrimary: string,
  backdropMat: THREE.MeshBasicMaterial
): THREE.Group {
  const arena = new THREE.Group();
  const surface = getArenaSurfaceStyle(sportId);

  // Curved 16:9 arena backdrop wall right behind the athlete (radius 9.0m, height 9.6m, arc 17.1m)
  const backdrop = new THREE.Mesh(
    new THREE.CylinderGeometry(9.0, 9.0, 9.6, 48, 1, true, Math.PI - 0.95, 1.9),
    backdropMat
  );
  backdrop.position.set(0, 3.35, 0);
  arena.add(backdrop);

  // Sport-matched playing surface floor
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(9.2, 48),
    new THREE.MeshStandardMaterial({
      color: surface.color,
      roughness: surface.roughness,
      metalness: surface.metalness,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  arena.add(floor);

  // Subtle sport center-circle / presentation court ring
  const outerLine = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 1.83, 48),
    new THREE.MeshBasicMaterial({ color: surface.lineColor, transparent: true, opacity: 0.55 })
  );
  outerLine.rotation.x = -Math.PI / 2;
  outerLine.position.y = 0.008;
  arena.add(outerLine);

  const clubRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.12, 48),
    new THREE.MeshStandardMaterial({
      color: clubPrimary,
      emissive: new THREE.Color(clubPrimary),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  clubRing.rotation.x = -Math.PI / 2;
  clubRing.position.y = 0.012;
  arena.add(clubRing);

  const arenaShadow = makeContactShadow(0.75, 0.72);
  arenaShadow.position.set(0, 0.015, 0);
  arena.add(arenaShadow);

  // Dramatic stadium floodlight cones
  const beamL = createVolumetricLightCone({
    color: clubPrimary,
    height: 7.5,
    topRadius: 0.32,
    bottomRadius: 2.4,
    opacity: 0.2,
  });
  beamL.position.set(-2.5, 3.6, -2.2);
  beamL.rotation.z = -0.22;
  arena.add(beamL);

  const beamR = createVolumetricLightCone({
    color: '#FBBF24',
    height: 7.5,
    topRadius: 0.32,
    bottomRadius: 2.4,
    opacity: 0.16,
  });
  beamR.position.set(2.5, 3.6, -2.2);
  beamR.rotation.z = 0.22;
  arena.add(beamR);

  return arena;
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
    const studioFog = new THREE.FogExp2('#060B16', 0.032);
    scene.fog = studioFog;

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.15, 80);
    camera.position.set(0.35, 1.48, 3.65);

    const renderer = createMobileRenderer(container, { exposure: 1.06 });
    const envRT = createStudioEnvironment(renderer, scene, 0.95);
    const activeQuality = quality ?? getGraphicsQuality();
    const post = createPostProcessingPipeline(renderer, scene, camera, width, height, activeQuality);
    postRef.current = post;

    const unsubQuality = subscribeGraphicsQuality((nextQ) => {
      post.setQuality(nextQ);
    });

    // Soft studio + arena lighting & photographer flashes
    scene.add(new THREE.HemisphereLight('#E0F2FE', '#0B1222', 0.78));
    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.72);
    keyLight.position.set(2.5, 4.5, 4.2);
    scene.add(keyLight);

    const clubRim = new THREE.PointLight(club.primaryColor, 5.8, 12);
    clubRim.position.set(-2.8, 2.5, -1.1);
    scene.add(clubRim);

    const flashLeft = new THREE.PointLight('#FFFFFF', 0, 14);
    flashLeft.position.set(-2.6, 1.9, 3.2);
    scene.add(flashLeft);
    const flashRight = new THREE.PointLight('#E0F2FE', 0, 14);
    flashRight.position.set(2.8, 2.0, 3.0);
    scene.add(flashRight);

    // Acts 1 & 2 container (Press Studio)
    const pressRoot = new THREE.Group();
    scene.add(pressRoot);

    const leftBeam = createVolumetricLightCone({
      color: club.primaryColor,
      height: 5.5,
      topRadius: 0.25,
      bottomRadius: 1.9,
      opacity: 0.14,
    });
    leftBeam.position.set(-2.1, 2.7, -1.2);
    leftBeam.rotation.z = -0.18;
    pressRoot.add(leftBeam);

    const rightBeam = createVolumetricLightCone({
      color: '#FBBF24',
      height: 5.5,
      topRadius: 0.25,
      bottomRadius: 1.9,
      opacity: 0.12,
    });
    rightBeam.position.set(2.1, 2.7, -1.2);
    rightBeam.rotation.z = 0.18;
    pressRoot.add(rightBeam);

    // Dynamic club textures swapped onto SponsorWall & HeaderLED
    const sponsorTex = createSponsorWallTexture(
      club.name,
      club.shortCode,
      kit.primary,
      kit.secondary,
      sponsorText
    );
    const headerLedTex = createHeaderLedTexture(club, payload.athlete.name);

    const studioHolder = new THREE.Group();
    pressRoot.add(studioHolder);
    studioHolder.add(buildFallbackPressStudio(club, sponsorTex, headerLedTex));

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

    const standingShadow = makeContactShadow(0.68, 0.72);
    standingShadow.position.set(0, 0.015, 0.92);
    standingShadow.visible = false;
    pressRoot.add(standingShadow);

    // Act 3 container (Sport-Specific Arena Debut Stage)
    const arenaBackdropMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      side: THREE.BackSide,
      toneMapped: false,
      fog: false,
    });
    let arenaBackdropTex: THREE.Texture | null = null;
    const texLoader = new THREE.TextureLoader();
    texLoader.load(
      resolveAssetUrl(getCeremonyVenueBackdrop(payload.athlete.sportId)),
      (tex) => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.repeat.x = -1;
        tex.offset.x = 1;
        arenaBackdropTex = tex;
        arenaBackdropMat.map = tex;
        arenaBackdropMat.needsUpdate = true;
      }
    );

    const arenaRoot = buildArenaDebutStage(
      payload.athlete.sportId,
      club.primaryColor,
      arenaBackdropMat
    );
    arenaRoot.visible = false;
    scene.add(arenaRoot);

    const mixers: THREE.AnimationMixer[] = [];
    const pressSportId = getPressConferenceSportId(payload.athlete.sportId);
    const sameModelForArena = pressSportId === payload.athlete.sportId;

    let pressRig: Awaited<ReturnType<typeof instantiateNormalizedPlayer>> = null;
    let arenaRig: Awaited<ReturnType<typeof instantiateNormalizedPlayer>> = null;
    let sitAction: THREE.AnimationAction | null = null;
    let standAction: THREE.AnimationAction | null = null;
    let pressArenaAction: THREE.AnimationAction | null = null;
    let activePressAction: THREE.AnimationAction | null = null;
    let currentAct: 1 | 2 | 3 = 1;

    void (async () => {
      const seed = `${payload.athlete.id}_${payload.athlete.name}`;
      const [loadedPressRig, loadedArenaRig, clips] = await Promise.all([
        instantiateNormalizedPlayer({
          sportId: pressSportId,
          seed,
          nationality: payload.athlete.nationality,
          primaryColor: kit.primary,
          secondaryColor: kit.secondary,
          targetHeight: 1.8,
        }),
        sameModelForArena
          ? Promise.resolve(null)
          : instantiateNormalizedPlayer({
              sportId: payload.athlete.sportId,
              seed,
              nationality: payload.athlete.nationality,
              primaryColor: kit.primary,
              secondaryColor: kit.secondary,
              targetHeight: 1.8,
            }),
        loadSharedAnimationClips(),
      ]);

      if (disposed || !loadedPressRig) {
        onAssetStatusRef.current?.('Studio Preview');
        return;
      }

      pressRig = loadedPressRig;
      arenaRig = loadedArenaRig ?? loadedPressRig;
      mixers.push(loadedPressRig.mixer);

      // Act 1 seated behind press desk (knees cleanly below 0.76m desk top)
      loadedPressRig.container.position.set(0, -0.34, -0.44);
      scene.add(loadedPressRig.container);

      const sitRaw = findBestClip(clips, 'sitting_talking', 0);
      const standRaw =
        findBestClip(clips, 'waving', 1) ??
        findBestClip(clips, 'clapping', 1) ??
        findBestClip(clips, 'cheering', 0);
      const arenaRaw =
        findBestClip(clips, 'cheering', 0) ??
        findBestClip(clips, 'victory', 0) ??
        standRaw;

      if (sitRaw) {
        const bound = bindClipToSkeleton(sitRaw, loadedPressRig.modelRoot, { stripAllPosition: true });
        sitAction = loadedPressRig.mixer.clipAction(bound);
        sitAction.setLoop(THREE.LoopRepeat, Infinity);
      }
      if (standRaw) {
        const bound = bindClipToSkeleton(standRaw, loadedPressRig.modelRoot, { stripAllPosition: true });
        standAction = loadedPressRig.mixer.clipAction(bound);
        standAction.setLoop(THREE.LoopRepeat, Infinity);
      }
      if (sameModelForArena && arenaRaw) {
        const bound = bindClipToSkeleton(arenaRaw, loadedPressRig.modelRoot, { stripAllPosition: true });
        pressArenaAction = loadedPressRig.mixer.clipAction(bound);
        pressArenaAction.setLoop(THREE.LoopRepeat, Infinity);
      }

      if (loadedArenaRig) {
        mixers.push(loadedArenaRig.mixer);
        loadedArenaRig.container.position.set(0, 0, 0);
        loadedArenaRig.container.visible = false;
        scene.add(loadedArenaRig.container);

        if (arenaRaw) {
          const bound = bindClipToSkeleton(arenaRaw, loadedArenaRig.modelRoot, { stripAllPosition: true });
          const act3Action = loadedArenaRig.mixer.clipAction(bound);
          act3Action.setLoop(THREE.LoopRepeat, Infinity);
          act3Action.play();
        }
      }

      const syncRigsToAct = (actNum: 1 | 2 | 3) => {
        if (!pressRig) return;
        if (actNum === 1) {
          pressRig.container.visible = true;
          pressRig.container.position.set(0, -0.34, -0.44);
          standingShadow.visible = false;
          if (arenaRig && arenaRig !== pressRig) arenaRig.container.visible = false;
          activePressAction = crossFadeAction(activePressAction, sitAction ?? standAction, 0.2);
        } else if (actNum === 2) {
          pressRig.container.visible = true;
          pressRig.container.position.set(0, 0, 0.92);
          standingShadow.visible = true;
          if (arenaRig && arenaRig !== pressRig) arenaRig.container.visible = false;
          activePressAction = crossFadeAction(activePressAction, standAction ?? sitAction, 0.2);
        } else {
          standingShadow.visible = false;
          if (arenaRig && arenaRig !== pressRig) {
            pressRig.container.visible = false;
            arenaRig.container.visible = true;
            arenaRig.container.position.set(0, 0, 0);
          } else {
            pressRig.container.visible = true;
            pressRig.container.position.set(0, 0, 0);
            activePressAction = crossFadeAction(
              activePressAction,
              pressArenaAction ?? standAction,
              0.2
            );
          }
        }
      };

      syncRigsToAct(currentAct);
      onAssetStatusRef.current?.(
        usedBakedStudio ? 'Baked Studio · Arena Debut' : 'Press Studio · Arena Debut'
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
      const nextAct: 1 | 2 | 3 = ms < ACT2_START_MS ? 1 : ms < ACT3_START_MS ? 2 : 3;

      if (nextAct !== currentAct) {
        currentAct = nextAct;
        const inArena = nextAct === 3;
        pressRoot.visible = !inArena;
        arenaRoot.visible = inArena;
        scene.fog = inArena ? null : studioFog;

        if (pressRig) {
          if (nextAct === 1) {
            pressRig.container.visible = true;
            pressRig.container.position.set(0, -0.34, -0.44);
            standingShadow.visible = false;
            if (arenaRig && arenaRig !== pressRig) arenaRig.container.visible = false;
            activePressAction = crossFadeAction(activePressAction, sitAction ?? standAction, 0.22);
          } else if (nextAct === 2) {
            pressRig.container.visible = true;
            pressRig.container.position.set(0, 0, 0.92);
            standingShadow.visible = true;
            if (arenaRig && arenaRig !== pressRig) arenaRig.container.visible = false;
            activePressAction = crossFadeAction(activePressAction, standAction ?? sitAction, 0.22);
          } else {
            standingShadow.visible = false;
            if (arenaRig && arenaRig !== pressRig) {
              pressRig.container.visible = false;
              arenaRig.container.visible = true;
              arenaRig.container.position.set(0, 0, 0);
            } else {
              pressRig.container.visible = true;
              pressRig.container.position.set(0, 0, 0);
              activePressAction = crossFadeAction(
                activePressAction,
                pressArenaAction ?? standAction,
                0.22
              );
            }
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

      // Smooth 3-Act broadcast framing
      if (nextAct === 1) {
        const p = easeOutCubic(clamp01(ms / ACT2_START_MS));
        camera.position.set(
          0.32 - p * 0.42 + Math.sin(sec * 0.65) * 0.04,
          1.46 - p * 0.14,
          3.45 - p * 0.8
        );
        lookTarget.set(0, 1.12, -0.4);
      } else if (nextAct === 2) {
        const p = easeOutCubic(clamp01((ms - ACT2_START_MS) / (ACT3_START_MS - ACT2_START_MS)));
        camera.position.set(
          Math.sin(p * 0.65 - 0.32) * 0.85 - 0.3,
          1.34 + Math.sin(sec * 0.7) * 0.03,
          3.72 - p * 0.32
        );
        lookTarget.set(0.28, 1.14, 0.92);
      } else {
        // Act 3: Heroic low-angle orbit inside the sport's dedicated arena with full gear
        const p = easeOutCubic(clamp01((ms - ACT3_START_MS) / 4000));
        const sweep = -0.34 + p * 0.64;
        const dist = 4.35 - p * 0.45;
        camera.position.set(
          Math.sin(sweep) * dist - 0.25,
          1.28 + Math.sin(sec * 0.8) * 0.04,
          Math.cos(sweep) * dist
        );
        lookTarget.set(0.32, 1.08, 0);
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
      arenaBackdropTex?.dispose();
      arenaBackdropMat.dispose();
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
