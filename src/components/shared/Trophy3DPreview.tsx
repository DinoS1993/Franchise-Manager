import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  attachWebGLContextGuards,
  createMobileRenderer,
  createStudioEnvironment,
  disposeSceneResources,
} from '../../three/renderCore';
import {
  loadTrophyFromRegistry,
  type TrophyCompetitionType,
} from '../../three/trophyModelRegistry';
import { create3DTrophyMesh } from '../cinematics/cinematic3DUtils';
import type { TrophyCategory } from '../../engine/trophies';
import type { SportId } from '../../types/game';
import { telemetryService } from '../../services/telemetryService';

interface Trophy3DPreviewProps {
  sportId: SportId | 'pvp';
  category: TrophyCategory;
  divisionTier?: number;
  pedestalStyle?: 'default' | 'obsidian_gold';
  fallbackImageUrl: string;
  alt: string;
  className?: string;
}

/**
 * Lightweight on-demand 3D Trophy Museum pedestal viewer.
 * Resolves sport/cup `.glb` from `TrophyModelRegistry` (falling back seamlessly to
 * `default_trophy.glb` with metallic tier accents or procedural trophy mesh), supports
 * touch/mouse drag spin, guards against `webglcontextlost`, and strictly disposes GPU memory on unmount.
 */
export const Trophy3DPreview: React.FC<Trophy3DPreviewProps> = ({
  sportId,
  category,
  divisionTier = 1,
  pedestalStyle = 'default',
  fallbackImageUrl,
  alt,
  className = 'h-full w-full',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [failedWebGL, setFailedWebGL] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setFailedWebGL(false);
    let disposed = false;
    let rafId = 0;
    let contextPaused = false;
    let dragActive = false;
    let lastPointerX = 0;
    let userYaw = 0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = createMobileRenderer(container, {
        alpha: true,
        exposure: 1.08,
        enableShadows: false,
      });
    } catch (err) {
      telemetryService.logWebGLInitError('Trophy3DPreview', err);
      setFailedWebGL(true);
      return;
    }

    const scene = new THREE.Scene();
    const width = Math.max(180, container.clientWidth);
    const height = Math.max(180, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 40);
    camera.position.set(0, 0.52, 3.05);
    camera.lookAt(0, 0.42, 0);

    const envRT = createStudioEnvironment(renderer, scene, 1.05);

    scene.add(new THREE.HemisphereLight('#F8FAFC', '#0F172A', 0.85));
    const key = new THREE.DirectionalLight('#FFF7ED', 1.55);
    key.position.set(2.5, 4.2, 3.0);
    scene.add(key);
    const frontFill = new THREE.DirectionalLight('#E2E8F0', 0.65);
    frontFill.position.set(-1.2, 1.4, 3.4);
    scene.add(frontFill);
    const rim = new THREE.DirectionalLight('#FBBF24', 1.15);
    rim.position.set(-2.5, 2.8, -2.5);
    scene.add(rim);

    // Sleek museum pedestal plinth (upgrades to Obsidian Gold when equipped from Token Boutique)
    const isObsidianGold = pedestalStyle === 'obsidian_gold';
    const showcaseRoot = new THREE.Group();
    scene.add(showcaseRoot);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.48, 0.12, isObsidianGold ? 8 : 28),
      new THREE.MeshStandardMaterial({
        color: isObsidianGold ? '#05070E' : '#0F172A',
        metalness: isObsidianGold ? 0.88 : 0.75,
        roughness: isObsidianGold ? 0.14 : 0.25,
      })
    );
    pedestal.position.y = -0.06;
    showcaseRoot.add(pedestal);

    const pedestalRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.43, isObsidianGold ? 0.02 : 0.014, 10, 36),
      new THREE.MeshStandardMaterial({
        color: isObsidianGold ? '#FDE047' : '#FBBF24',
        metalness: 0.94,
        roughness: 0.15,
      })
    );
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = 0.0;
    showcaseRoot.add(pedestalRing);
    if (isObsidianGold) {
      const lowerGoldRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.016, 10, 36),
        new THREE.MeshStandardMaterial({
          color: '#F59E0B',
          metalness: 0.92,
          roughness: 0.18,
        })
      );
      lowerGoldRing.rotation.x = Math.PI / 2;
      lowerGoldRing.position.y = -0.11;
      showcaseRoot.add(lowerGoldRing);
    }

    const mount = new THREE.Group();
    showcaseRoot.add(mount);

    const fitBox = new THREE.Box3();
    const fitSize = new THREE.Vector3();
    const fitCenter = new THREE.Vector3();

    const fitCameraToShowcase = () => {
      showcaseRoot.updateMatrixWorld(true);
      fitBox.setFromObject(showcaseRoot);
      if (fitBox.isEmpty()) return;
      fitBox.getSize(fitSize);
      fitBox.getCenter(fitCenter);

      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(0.5, camera.aspect));
      // Generous vertical margin clears top badges + bottom 3D/Artwork toggle with zero top/bottom cutoff
      const paddedHeight = Math.max(1.05, fitSize.y) * 1.46;
      const paddedWidth = Math.max(0.95, Math.max(fitSize.x, fitSize.z)) * 1.32;
      const distV = paddedHeight / (2 * Math.tan(vFov / 2));
      const distH = paddedWidth / (2 * Math.tan(hFov / 2));
      const halfDepth = Math.max(fitSize.x, fitSize.z) * 0.52;
      const dist = Math.max(distV, distH) + halfDepth;

      const lookY = fitCenter.y;
      camera.position.set(0, lookY + dist * 0.08, dist);
      camera.lookAt(0, lookY, 0);
      camera.updateProjectionMatrix();
    };

    const fallbackMesh = create3DTrophyMesh(category);
    fallbackMesh.scale.setScalar(0.8);
    mount.add(fallbackMesh);
    fitCameraToShowcase();

    const competitionType: TrophyCompetitionType = category;
    void loadTrophyFromRegistry({
      sportId,
      competitionType,
      divisionTier,
      targetHeight: 0.88,
    }).then((loaded) => {
      if (disposed || !loaded) return;
      mount.clear();
      mount.add(loaded.group);
      fitCameraToShowcase();
    });

    const detachGuards = attachWebGLContextGuards(renderer, {
      surface: 'Trophy3DPreview',
      sportId,
      restoreTimeoutMs: 2200,
      onContextLost: () => {
        contextPaused = true;
      },
      onContextRestored: () => {
        contextPaused = false;
      },
      onFallback: () => {
        if (!disposed) setFailedWebGL(true);
      },
    });

    const onPointerDown = (e: PointerEvent) => {
      dragActive = true;
      lastPointerX = e.clientX;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragActive) return;
      const dx = e.clientX - lastPointerX;
      lastPointerX = e.clientX;
      userYaw += dx * 0.014;
    };
    const onPointerUp = () => {
      dragActive = false;
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let prevTs = performance.now();
    const tick = (nowTs: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (nowTs - prevTs) / 1000));
      prevTs = nowTs;
      if (contextPaused) return;
      if (!dragActive) {
        userYaw += dt * 0.55;
      }
      mount.rotation.y = userYaw;
      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(tick);

    const ro = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(180, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      renderer.setSize(w, h);
      fitCameraToShowcase();
    });
    ro.observe(container);

    return () => {
      disposed = true;
      detachGuards();
      ro.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      disposeSceneResources({ renderer, scene, envRT, rafId });
    };
  }, [sportId, category, divisionTier, pedestalStyle]);

  if (failedWebGL) {
    return (
      <img
        src={fallbackImageUrl}
        alt={alt}
        className={`${className} object-contain`}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className={`${className} cursor-grab touch-none active:cursor-grabbing`}
      aria-label={`Interactive 3D view of ${alt}`}
    />
  );
};
