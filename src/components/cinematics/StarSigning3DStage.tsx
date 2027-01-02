import React, { useEffect, useRef } from 'react';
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
  type GraphicsQuality,
  type PostProcessingHandle,
} from '../../three/renderCore';
import {
  applyOrganicHeroMotion,
  BAKED_SET_PATHS,
  bindClipToSkeleton,
  crossFadeAction,
  findBestClip,
  instantiateNormalizedPlayer,
  loadCachedGLB,
  loadSharedAnimationClips,
} from '../../three/playerAssetManager';
import { preloadCustomArena } from '../../three/customArenaLoader';
import {
  createFull3DVenueEnvironment,
  type Full3DVenueHandle,
} from '../../three/venue3DBuilder';
import type { ClubIdentity, SportId } from '../../types/game';
import { resolveAthletePortraitMeta } from '../shared/AthletePortrait';
import {
  createSponsorWallTexture,
  resolveHomeKit,
} from './cinematic3DUtils';
import type { StarSigningPayload } from './cinematicTypes';

interface StarSigning3DStageProps {
  payload: StarSigningPayload;
  club: ClubIdentity;
  elapsedMs?: number;
  elapsedMsRef?: React.RefObject<number>;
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
 * Keeps ONE consistent press-safe Club Kit model across all 3 acts of a signing
 * so the player's face, hair, and beard NEVER change mid-cutscene and water polo /
 * hockey signings look like authentic club unveilings.
 */
function getSigningKitSportId(sportId: SportId): SportId {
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
 * Luxury architectural fallback Press Studio matching `press-studio-baked.glb` 1:1
 * (walnut desk with chrome trim, contract folder, red-ring broadcast mics, executive chair,
 * warm vertical walnut acoustic slats, overhead truss + 6 spotlight cans).
 * Returns separate `furnitureGroup` so Act 2 Photo-Op can hide the desk cleanly when standing!
 */
function buildLuxuryFallbackPressStudio(
  club: ClubIdentity,
  sponsorTex: THREE.CanvasTexture,
  headerLedTex: THREE.CanvasTexture
): { studio: THREE.Group; furnitureGroup: THREE.Group } {
  const studio = new THREE.Group();
  const furnitureGroup = new THREE.Group();

  const floorMat = new THREE.MeshStandardMaterial({ color: '#0A101D', roughness: 0.24, metalness: 0.3 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: '#452616', roughness: 0.38, metalness: 0.06 });
  const deskBodyMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.36, metalness: 0.32 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.2, metalness: 0.9 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.42, metalness: 0.12 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.32, metalness: 0.8 });
  const spotLensMat = new THREE.MeshStandardMaterial({
    color: '#FFFBEB',
    emissive: new THREE.Color('#FDE68A'),
    emissiveIntensity: 3.0,
  });
  const warmCoveMat = new THREE.MeshStandardMaterial({
    color: '#FCD34D',
    emissive: new THREE.Color('#F59E0B'),
    emissiveIntensity: 1.8,
  });

  // Glossy dark broadcast floor + brushed chrome floor strips
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), floorMat);
  floor.rotation.x = -Math.PI / 2;
  studio.add(floor);

  for (const fz of [-1.55, 1.35]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.008, 0.04), chromeMat);
    strip.position.set(0, 0.004, fz);
    studio.add(strip);
  }

  // Sponsor backdrop wall + Header LED banner
  const sponsorWall = new THREE.Mesh(
    new THREE.PlaneGeometry(7.0, 3.16),
    new THREE.MeshStandardMaterial({
      map: sponsorTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap: sponsorTex,
      emissiveIntensity: 0.28,
      roughness: 0.52,
      metalness: 0.08,
    })
  );
  sponsorWall.name = 'SponsorWall';
  sponsorWall.position.set(0, 1.72, -1.84);
  studio.add(sponsorWall);

  const headerLed = new THREE.Mesh(
    new THREE.PlaneGeometry(7.0, 0.36),
    new THREE.MeshStandardMaterial({
      map: headerLedTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveMap: headerLedTex,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    })
  );
  headerLed.name = 'HeaderLED';
  headerLed.position.set(0, 3.48, -1.81);
  studio.add(headerLed);

  // Warm vertical walnut acoustic wood slat panels flanking the SponsorWall + cove uplight strips
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(14.5, 4.4, 0.18),
    new THREE.MeshStandardMaterial({ color: '#070C17', roughness: 0.9 })
  );
  backWall.position.set(0, 2.15, -2.02);
  studio.add(backWall);

  for (const side of [-1, 1]) {
    const cove = new THREE.Mesh(new THREE.BoxGeometry(0.04, 3.35, 0.04), warmCoveMat);
    cove.position.set(side * 3.62, 1.82, -1.88);
    studio.add(cove);
    for (let s = 0; s < 12; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.075, 3.95, 0.09), walnutMat);
      slat.position.set(side * (3.78 + s * 0.17), 2.0, -1.88);
      studio.add(slat);
    }
  }

  // Overhead aluminum lighting truss + 6 spotlight cans
  for (const ty of [3.78, 4.02]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 9.2, 10), chromeMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, ty, 0.35);
    studio.add(rail);
  }
  for (const sx of [-3.2, -1.9, -0.65, 0.65, 1.9, 3.2]) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.24, 14), darkMetal);
    can.position.set(sx, 3.6, 0.35);
    can.rotation.x = 0.45;
    studio.add(can);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.07, 14), spotLensMat);
    lens.position.set(sx, 3.49, 0.26);
    lens.rotation.x = 0.45 + Math.PI / 2;
    studio.add(lens);
  }

  // Furniture Group (Luxury Press Desk + Executive Chair — hidden cleanly during Act 2 Photo-Op!)
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.055, 0.8), walnutMat);
  deskTop.position.set(0, 0.745, 0.15);
  furnitureGroup.add(deskTop);

  const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.018, 0.76), chromeMat);
  deskTrim.position.set(0, 0.708, 0.15);
  furnitureGroup.add(deskTrim);

  const deskFront = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.7, 0.11), deskBodyMat);
  deskFront.position.set(0, 0.37, 0.45);
  deskFront.rotation.x = 0.1;
  furnitureGroup.add(deskFront);

  for (const sx of [-1.36, 1.36]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.72), deskBodyMat);
    leg.position.set(sx, 0.37, 0.15);
    furnitureGroup.add(leg);
  }

  const accentStrip = new THREE.Mesh(
    new THREE.BoxGeometry(2.74, 0.052, 0.032),
    new THREE.MeshStandardMaterial({
      color: club.primaryColor,
      emissive: new THREE.Color(club.primaryColor),
      emissiveIntensity: 1.65,
      roughness: 0.2,
    })
  );
  accentStrip.name = 'DeskAccentStrip';
  accentStrip.position.set(0, 0.63, 0.52);
  furnitureGroup.add(accentStrip);

  // Contract folder & paper on desk
  const folder = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.012, 0.3), leatherMat);
  folder.position.set(0.02, 0.78, 0.02);
  furnitureGroup.add(folder);
  const paper = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.004, 0.25),
    new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.75 })
  );
  paper.position.set(0.02, 0.788, 0.02);
  furnitureGroup.add(paper);

  // Dual broadcast mics with red live-LED rings
  const redLedMat = new THREE.MeshStandardMaterial({
    color: '#EF4444',
    emissive: new THREE.Color('#EF4444'),
    emissiveIntensity: 3.0,
  });
  for (const mx of [-0.3, 0.3]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.022, 16), darkMetal);
    base.position.set(mx, 0.784, 0.26);
    furnitureGroup.add(base);
    const liveRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.004, 8, 18), redLedMat);
    liveRing.rotation.x = Math.PI / 2;
    liveRing.position.set(mx, 0.797, 0.26);
    furnitureGroup.add(liveRing);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.24, 10), darkMetal);
    stem.position.set(mx * 0.94, 0.9, 0.21);
    stem.rotation.x = -0.35;
    furnitureGroup.add(stem);
    const foam = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#0B0F19', roughness: 0.95 })
    );
    foam.position.set(mx * 0.86, 1.01, 0.16);
    furnitureGroup.add(foam);
  }

  // Executive leather chair
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.5), leatherMat);
  chairSeat.position.set(0, 0.45, -0.52);
  furnitureGroup.add(chairSeat);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.82, 0.1), leatherMat);
  chairBack.position.set(0, 0.9, -0.77);
  chairBack.rotation.x = -0.12;
  furnitureGroup.add(chairBack);

  studio.add(furnitureGroup);
  return { studio, furnitureGroup };
}

/**
 * Sculpted 3D Presentation Dais for Act 3 Stadium/Arena Unveiling so the athlete stands
 * cleanly grounded inside the real 3D stadium, arena, or aquatic hall (zero flat sticker floor!).
 */
function buildUnveilingDais(_sportId: SportId, clubPrimary: string): THREE.Group {
  const dais = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.28, metalness: 0.78 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.2, metalness: 0.9 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.7, 0.172, 48), darkMetal);
  base.position.y = 0.094;
  dais.add(base);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.56, 0.03, 12, 48),
    new THREE.MeshStandardMaterial({
      color: clubPrimary,
      emissive: new THREE.Color(clubPrimary),
      emissiveIntensity: 1.85,
      roughness: 0.2,
    })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.18;
  dais.add(rim);

  const innerTrim = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.018, 10, 48), chrome);
  innerTrim.rotation.x = Math.PI / 2;
  innerTrim.position.y = 0.185;
  dais.add(innerTrim);

  const shadow = makeContactShadow(0.75, 0.72);
  shadow.position.set(0, 0.192, 0);
  dais.add(shadow);

  // Stadium floodlight volumetric cones framing the unveiling dais
  const beamL = createVolumetricLightCone({
    color: clubPrimary,
    height: 8.5,
    topRadius: 0.32,
    bottomRadius: 2.4,
    opacity: 0.18,
  });
  beamL.position.set(-2.6, 4.1, -2.0);
  beamL.rotation.z = -0.22;
  dais.add(beamL);

  const beamR = createVolumetricLightCone({
    color: '#FBBF24',
    height: 8.5,
    topRadius: 0.32,
    bottomRadius: 2.4,
    opacity: 0.15,
  });
  beamR.position.set(2.6, 4.1, -2.0);
  beamR.rotation.z = 0.22;
  dais.add(beamR);

  return dais;
}

export const StarSigning3DStage: React.FC<StarSigning3DStageProps> = React.memo(({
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

    const activeClub = clubRef.current;
    let disposed = false;
    let rafId = 0;
    const { kit, sponsorText } = resolveHomeKit(activeClub);
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(200, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050A15');
    const isOutdoorVenue =
      payload.athlete.sportId === 'football' ||
      payload.athlete.sportId === 'womens_football' ||
      payload.athlete.sportId === 'tennis';
    // CRITICAL: Keep ONE persistent FogExp2 instance across all 3 acts and ONLY mutate `.density`!
    // Setting `scene.fog = null` on Act 2 -> Act 3 toggles `#define USE_FOG` and forces Three.js to
    // synchronously recompile EVERY shader in the scene on the cut frame!
    const sceneFog = new THREE.FogExp2('#050A15', 0.024);
    const arenaFogDensity = isOutdoorVenue ? 0.00001 : 0.0018;
    scene.fog = sceneFog;

    // Warm the custom arena GLB binary during Act 1 so Act 3 cuts straight into the new stadium with zero delay
    preloadCustomArena(payload.athlete.sportId);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.15, 460);
    camera.position.set(0.35, 1.48, 3.65);

    const isHockeyVenue = payload.athlete.sportId === 'ice_hockey';
    const renderer = createMobileRenderer(container, {
      exposure: isHockeyVenue ? 0.93 : 0.96,
      enableShadows: true,
    });
    let contextLostPaused = false;
    const detachContextGuards = attachWebGLContextGuards(renderer, {
      surface: 'StarSigning3DStage',
      sportId: payload.athlete.sportId,
      onContextLost: () => {
        contextLostPaused = true;
      },
      onContextRestored: () => {
        contextLostPaused = false;
        void compileSceneSafe(renderer, scene, camera);
      },
    });
    const envRT = createStudioEnvironment(renderer, scene, isHockeyVenue ? 0.58 : 0.78);
    const activeQuality = quality ?? getGraphicsQuality();
    const post = createPostProcessingPipeline(renderer, scene, camera, width, height, activeQuality);
    postRef.current = post;

    const unsubQuality = subscribeGraphicsQuality((nextQ) => {
      post.setQuality(nextQ);
    });

    // Studio 3-point broadcast lighting + crisp soft hero shadow map (1024x1024) + camera flashes
    scene.add(new THREE.HemisphereLight('#E0F2FE', '#080E1E', isHockeyVenue ? 0.54 : 0.6));
    const keyLight = new THREE.DirectionalLight('#FFF7ED', isHockeyVenue ? 1.32 : 1.46);
    keyLight.position.set(3.2, 6.8, 5.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -4.2;
    keyLight.shadow.camera.right = 4.2;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -4.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 3.5;
    scene.add(keyLight);

    const studioBackRim = new THREE.DirectionalLight('#BAE6FD', 0.92);
    studioBackRim.position.set(-3.4, 4.4, -3.6);
    scene.add(studioBackRim);

    const clubRim = new THREE.PointLight(activeClub.primaryColor, 6.5, 14);
    clubRim.position.set(-2.8, 2.6, -1.2);
    scene.add(clubRim);

    const flashLeft = new THREE.PointLight('#FFFFFF', 0, 14);
    flashLeft.position.set(-2.6, 1.9, 3.2);
    scene.add(flashLeft);
    const flashRight = new THREE.PointLight('#E0F2FE', 0, 14);
    flashRight.position.set(2.8, 2.0, 3.0);
    scene.add(flashRight);

    // Acts 1 & 2 Container: Luxury Broadcast Press Studio
    const pressRoot = new THREE.Group();
    scene.add(pressRoot);

    const leftBeam = createVolumetricLightCone({
      color: activeClub.primaryColor,
      height: 5.5,
      topRadius: 0.25,
      bottomRadius: 1.9,
      opacity: 0.13,
    });
    leftBeam.position.set(-2.1, 2.7, -1.2);
    leftBeam.rotation.z = -0.18;
    pressRoot.add(leftBeam);

    const rightBeam = createVolumetricLightCone({
      color: '#FBBF24',
      height: 5.5,
      topRadius: 0.25,
      bottomRadius: 1.9,
      opacity: 0.11,
    });
    rightBeam.position.set(2.1, 2.7, -1.2);
    rightBeam.rotation.z = 0.18;
    pressRoot.add(rightBeam);

    const sponsorTex = createSponsorWallTexture(
      activeClub.name,
      activeClub.shortCode,
      kit.primary,
      kit.secondary,
      sponsorText,
      activeClub.crest
    );
    const headerLedTex = createHeaderLedTexture(activeClub, payload.athlete.name);

    const studioHolder = new THREE.Group();
    pressRoot.add(studioHolder);
    const { studio: fallbackStudio, furnitureGroup } = buildLuxuryFallbackPressStudio(
      activeClub,
      sponsorTex,
      headerLedTex
    );
    fallbackStudio.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) m.receiveShadow = true;
    });
    studioHolder.add(fallbackStudio);

    // Auto-load Cycles-baked `press-studio-baked.glb` if generated locally via Blender
    let usedBakedStudio = false;
    void loadCachedGLB(BAKED_SET_PATHS.pressStudio).then((baked) => {
      if (disposed || !baked) return;
      usedBakedStudio = true;
      // glTF meshes exported from Blender use top-left V=0 (`flipY = false`), whereas CanvasTexture
      // defaults to `flipY = true`. Flip cleanly so Press Desk backdrop & header text read upright!
      sponsorTex.flipY = false;
      sponsorTex.needsUpdate = true;
      headerLedTex.flipY = false;
      headerLedTex.needsUpdate = true;

      studioHolder.clear();
      const setClone = baked.scene.clone(true);
      studioHolder.add(setClone);
      setClone.updateMatrixWorld(true);
      setClone.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.receiveShadow = true;
        const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const idStr = `${mesh.name} ${mesh.parent?.name ?? ''} ${srcMat?.name ?? ''}`.toLowerCase();
        if (idStr.includes('sponsorwall') || idStr.includes('dynamicplaceholder')) {
          ensurePlanarScreenUVs(mesh, true);
          mesh.material = new THREE.MeshStandardMaterial({
            map: sponsorTex,
            emissive: new THREE.Color('#FFFFFF'),
            emissiveMap: sponsorTex,
            emissiveIntensity: 0.28,
            roughness: 0.54,
            metalness: 0.06,
            side: THREE.DoubleSide,
          });
        } else if (idStr.includes('headerled')) {
          ensurePlanarScreenUVs(mesh, true);
          mesh.material = new THREE.MeshStandardMaterial({
            map: headerLedTex,
            emissive: new THREE.Color('#FFFFFF'),
            emissiveMap: headerLedTex,
            emissiveIntensity: 0.9,
            roughness: 0.25,
            side: THREE.DoubleSide,
          });
        } else if (idStr.includes('deskaccent')) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: activeClub.primaryColor,
            emissive: new THREE.Color(activeClub.primaryColor),
            emissiveIntensity: 1.65,
            roughness: 0.2,
          });
        }
      });
      void compileSceneSafe(renderer, scene, camera);
    });

    const standingShadow = makeContactShadow(0.68, 0.72);
    standingShadow.position.set(0, 0.015, 0.35);
    standingShadow.visible = false;
    pressRoot.add(standingShadow);

    // Act 3 Container: Full-3D Sport Venue — lazily initialized ~500ms AFTER Act 1 opens cleanly
    // so grandstands, 3D crowd & pool construction NEVER compete with Act 1 Press Desk opening frames!
    const arenaRoot = new THREE.Group();
    arenaRoot.visible = false;
    scene.add(arenaRoot);

    const ACT3_HERO_X = -0.62;
    let venueHandle: Full3DVenueHandle | null = null;
    let arenaBuilt = false;

    const ensureArenaBuilt = () => {
      if (arenaBuilt || disposed) return;
      arenaBuilt = true;
      venueHandle = createFull3DVenueEnvironment({
        sportId: payload.athlete.sportId,
        club: activeClub,
        headline: payload.athlete.name,
        compactForCeremony: true,
        renderer,
      });
      arenaRoot.add(venueHandle.root);

      const unveilingDais = buildUnveilingDais(payload.athlete.sportId, activeClub.primaryColor);
      unveilingDais.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) m.receiveShadow = true;
      });
      // Offset dais slightly left so player + pedestal frame heroically beside the right-hand scouting card
      unveilingDais.position.x = ACT3_HERO_X;
      arenaRoot.add(unveilingDais);

      const daisContactShadow = makeContactShadow(0.56, 0.62);
      daisContactShadow.position.set(ACT3_HERO_X, 0.186, 0);
      arenaRoot.add(daisContactShadow);

      // Silently force WebGL to upload 100% of Act 3 arena textures, VBOs & crowd shaders during Act 1/2
      // while hidden behind the opaque studio wall so the Photo-Op -> Arena Debut cut has ZERO stutter!
      // Two passes: pass 1 uploads the arena GLB; pass 2 uploads the instanced 3D crowd once hydrated.
      void venueHandle.ready.then(() => {
        if (disposed || currentAct === 3) return;
        arenaPreWarmFrames = Math.max(arenaPreWarmFrames, 1);
        window.setTimeout(() => {
          if (disposed || currentAct === 3) return;
          arenaPreWarmFrames = Math.max(arenaPreWarmFrames, 1);
        }, 700);
      });
    };

    let arenaPreWarmFrames = 0;
    const arenaWarmTimer = window.setTimeout(() => {
      if (!disposed) {
        ensureArenaBuilt();
      }
    }, 320);

    // Load ONE single consistent athlete rig for all 3 acts (zero face/beard swap!)
    const mixers: THREE.AnimationMixer[] = [];
    const signingSportId = getSigningKitSportId(payload.athlete.sportId);

    let athleteRig: Awaited<ReturnType<typeof instantiateNormalizedPlayer>> = null;
    let sitAction: THREE.AnimationAction | null = null;
    let photoAction: THREE.AnimationAction | null = null;
    let debutAction: THREE.AnimationAction | null = null;
    let activeAction: THREE.AnimationAction | null = null;
    let currentAct: 1 | 2 | 3 = 1;

    const snapStandingAction = (
      target: THREE.AnimationAction | null,
      trimStartSec = 0
    ): THREE.AnimationAction | null => {
      if (!target || !athleteRig) return activeAction;
      // Hard broadcast camera cut (zero sitting-to-standing mid-air blend!)
      athleteRig.mixer.stopAllAction();
      target.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      const clipDur = target.getClip().duration || 1.2;
      const seekT = trimStartSec > 0 ? Math.min(trimStartSec, clipDur * 0.25) : 0;
      athleteRig.mixer.update(0);
      if (seekT > 0) {
        athleteRig.mixer.update(seekT);
      }
      return target;
    };

    const syncRigToAct = (actNum: 1 | 2 | 3, prevAct?: 1 | 2 | 3) => {
      const inArena = actNum === 3;
      if (inArena) {
        ensureArenaBuilt();
        arenaPreWarmFrames = 0;
        arenaRoot.position.set(0, 0, 0);
        arenaRoot.scale.setScalar(1);
      }
      pressRoot.visible = !inArena;
      arenaRoot.visible = inArena;
      // Mutate `.density` only (never swap `scene.fog` object/null) -> ZERO WebGL shader recompiles!
      sceneFog.density = inArena ? arenaFogDensity : 0.024;

      // Hide fallback desk/chair cleanly during Act 2 Photo-Op so nothing slices behind the player
      furnitureGroup.visible = actNum === 1;

      if (!athleteRig) return;
      if (actNum === 1) {
        athleteRig.container.position.set(0, -0.34, -0.44);
        standingShadow.visible = false;
        activeAction = snapStandingAction(sitAction ?? photoAction, 0.12);
      } else if (actNum === 2) {
        // Hard TV cut to standing Photo-Op in front of SponsorWall/desk — trimmed 0.34s past any
        // intro transition frames so the player NEVER appears rising from a mid-air sitting pose!
        const zPos = usedBakedStudio ? 1.05 : 0.35;
        athleteRig.container.position.set(0, 0, zPos);
        standingShadow.position.z = zPos;
        standingShadow.visible = true;
        activeAction = snapStandingAction(photoAction ?? sitAction, 0.34);
      } else {
        // Act 3: Standing flush atop the sculpted 3D unveiling dais (y = 0.18m), shifted left for right-side card
        athleteRig.container.position.set(ACT3_HERO_X, 0.18, 0);
        standingShadow.visible = false;
        venueHandle?.triggerCrowdReaction(1.0);
        // Hard-cut if jumping straight from sitting Act 1 -> Act 3; smooth crossfade if already standing in Act 2
        if (prevAct === 1 || activeAction === sitAction) {
          activeAction = snapStandingAction(debutAction ?? photoAction, 0.22);
        } else {
          activeAction = crossFadeAction(activeAction, debutAction ?? photoAction, 0.22);
        }
      }
    };

    void (async () => {
      const seed = `${payload.athlete.id}_${payload.athlete.name}`;
      const portraitMeta = resolveAthletePortraitMeta(payload.athlete);
      const [rig, clips] = await Promise.all([
        instantiateNormalizedPlayer({
          sportId: signingSportId,
          seed,
          nationality: portraitMeta.nationality,
          appearanceBand: portraitMeta.appearanceBand,
          hairHint: portraitMeta.hairHint,
          gender: portraitMeta.isFemale ? 'female' : 'male',
          qualityTier: 'hero',
          primaryColor: kit.primary,
          secondaryColor: kit.secondary,
          targetHeight: 1.8,
          castShadow: true,
        }),
        loadSharedAnimationClips(),
      ]);

      if (disposed || !rig) {
        onAssetStatusRef.current?.('3D Studio Preview');
        return;
      }

      athleteRig = rig;
      mixers.push(rig.mixer);
      scene.add(rig.container);

      const sitRaw = findBestClip(clips, 'sitting_talking', 0);
      const photoRaw =
        findBestClip(clips, 'waving', 1) ??
        findBestClip(clips, 'clapping', 1) ??
        findBestClip(clips, 'idle', 0);
      const debutRaw =
        findBestClip(clips, 'cheering', 0) ??
        findBestClip(clips, 'victory', 0) ??
        photoRaw;

      if (sitRaw) {
        const bound = bindClipToSkeleton(sitRaw, rig.modelRoot, { stripAllPosition: true });
        sitAction = rig.mixer.clipAction(bound);
        sitAction.setLoop(THREE.LoopRepeat, Infinity);
      }
      if (photoRaw) {
        const bound = bindClipToSkeleton(photoRaw, rig.modelRoot, { stripAllPosition: true });
        photoAction = rig.mixer.clipAction(bound);
        photoAction.setLoop(THREE.LoopRepeat, Infinity);
      }
      if (debutRaw) {
        const bound = bindClipToSkeleton(debutRaw, rig.modelRoot, { stripAllPosition: true });
        debutAction = rig.mixer.clipAction(bound);
        debutAction.setLoop(THREE.LoopRepeat, Infinity);
      }

      syncRigToAct(currentAct);
      void compileSceneSafe(renderer, scene, camera);
      onAssetStatusRef.current?.(
        usedBakedStudio ? 'Baked 3D Studio · Full 3D Venue' : 'Full 3D Studio · 3D Venue'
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
    const lookTarget = new THREE.Vector3(0, 1.18, -0.4);

    const animate = (nowTs: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(animate);
      const dt = isFirstFrame ? 0.016 : Math.min(0.034, Math.max(0, (nowTs - lastTs) / 1000));
      isFirstFrame = false;
      lastTs = nowTs;

      const ms = elapsedMsRefHolder.current?.current ?? clockRef.current.elapsedMs;
      const isPaused = clockRef.current.paused;
      const sec = ms / 1000;
      const nextAct: 1 | 2 | 3 = ms < ACT2_START_MS ? 1 : ms < ACT3_START_MS ? 2 : 3;

      if (nextAct !== currentAct) {
        const prevAct = currentAct;
        currentAct = nextAct;
        syncRigToAct(nextAct, prevAct);
      }

      if (!isPaused) {
        for (const m of mixers) m.update(dt);
        // Subtle procedural breathing + camera look-at engagement layered atop Mixamo clips
        const lookYaw =
          nextAct === 1 ? 0.08 : nextAct === 2 ? Math.sin(sec * 0.9) * 0.08 : 0.1;
        applyOrganicHeroMotion(athleteRig, sec, { headLookYaw: lookYaw, breatheAmp: 1.0 });
        if (nextAct === 3 && venueHandle) {
          venueHandle.update(sec, dt);
        }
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
          0.55 - p * 0.38 + Math.sin(sec * 0.65) * 0.04,
          1.46 - p * 0.14,
          3.55 - p * 0.75
        );
        lookTarget.set(0.32, 1.12, -0.4);
      } else if (nextAct === 2) {
        const p = easeOutCubic(clamp01((ms - ACT2_START_MS) / (ACT3_START_MS - ACT2_START_MS)));
        const zPos = usedBakedStudio ? 1.05 : 0.35;
        camera.position.set(
          Math.sin(p * 0.65 - 0.32) * 0.72 + 0.14,
          1.42 + Math.sin(sec * 0.7) * 0.03,
          zPos + 3.34 - p * 0.28
        );
        lookTarget.set(0.42, 1.24, zPos);
      } else {
        // Act 3: Heroic low-angle orbit with player & pedestal comfortably on the left ~38% of frame
        const p = easeOutCubic(clamp01((ms - ACT3_START_MS) / 4000));
        const sweep = -0.32 + p * 0.64;
        const dist = 4.95 - p * 0.5;
        camera.position.set(
          Math.sin(sweep) * dist + 0.15,
          1.46 + Math.sin(sec * 0.8) * 0.04,
          Math.cos(sweep) * dist
        );
        lookTarget.set(0.28, 1.18, -0.4);
      }
      camera.lookAt(lookTarget);

      // Silently pre-upload Act 3 textures, VBOs & crowd shaders behind the opaque studio wall during Act 1/2
      const doingArenaPreWarm = nextAct !== 3 && arenaPreWarmFrames > 0;
      if (doingArenaPreWarm) {
        arenaRoot.position.set(0, -0.5, -18);
        arenaRoot.scale.setScalar(0.001);
        arenaRoot.visible = true;
      }

      if (!contextLostPaused) {
        post.render();
      }

      if (doingArenaPreWarm) {
        arenaPreWarmFrames--;
        arenaRoot.visible = false;
        arenaRoot.position.set(0, 0, 0);
        arenaRoot.scale.setScalar(1);
      }
    };
    void compileSceneSafe(renderer, scene, camera);
    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      detachContextGuards();
      window.clearTimeout(arenaWarmTimer);
      unsubQuality();
      window.removeEventListener('resize', onResize);
      postRef.current = null;
      sponsorTex.dispose();
      headerLedTex.dispose();
      venueHandle?.dispose();
      disposeSceneResources({ renderer, scene, post, envRT, mixers, rafId });
    };
  }, [
    payload.athlete.id,
    payload.athlete.name,
    payload.athlete.sportId,
    payload.athlete.nationality,
    payload.athlete.region,
    payload.athlete.portraitVariant,
    club.name,
    club.shortCode,
    club.primaryColor,
    club.secondaryColor,
    club.kits?.home?.primary,
    club.kits?.home?.secondary,
    club.kits?.home?.accent,
    club.kits?.home?.pattern,
    club.kits?.sponsorText,
    club.crest?.shape,
    club.crest?.pattern,
    club.crest?.icon,
    club.crest?.frame,
    club.crest?.accentColor,
    runKey,
  ]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 h-full w-full overflow-hidden"
      aria-label="3D Star Signing Presentation Stage"
    />
  );
});
