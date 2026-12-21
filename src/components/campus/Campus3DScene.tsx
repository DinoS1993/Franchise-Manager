import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FACILITY_ORDER, FACILITY_SPECS, getFacilityRemainingMs } from '../../engine/facilities';
import { getFacilityVisualTier, type FacilityVisualTier } from '../../engine/facilityVisuals';
import type { FacilityId, FranchiseState } from '../../types/game';
import { formatCountdown } from '../../utils/format';

interface Campus3DSceneProps {
  franchise: FranchiseState;
  now: number;
  selectedId: FacilityId;
  previewOverride?: { facilityId: FacilityId; tier: FacilityVisualTier } | null;
  onSelectFacility: (id: FacilityId) => void;
}

interface PlotLayout {
  x: number;
  z: number;
  w: number;
  d: number;
  rotY?: number;
}

/**
 * Balanced isometric sports island layout matching the 8 Campus landmarks.
 */
const CAMPUS_PLOTS: Record<FacilityId, PlotLayout> = {
  stadium: { x: -8.6, z: -0.8, w: 10.6, d: 8.2, rotY: 0.12 },
  arena: { x: 0.2, z: -8.2, w: 8.4, d: 6.4, rotY: 0 },
  aquatic_center: { x: 9.2, z: -3.2, w: 8.0, d: 6.4, rotY: -0.08 },
  analytics_hub: { x: -0.6, z: -1.4, w: 4.4, d: 4.4, rotY: 0.25 },
  medical_lab: { x: 3.6, z: 2.2, w: 6.4, d: 5.4, rotY: -0.15 },
  commercial_plaza: { x: -10.8, z: 6.4, w: 5.4, d: 4.8, rotY: 0.2 },
  youth_academy: { x: -3.4, z: 8.4, w: 8.4, d: 5.6, rotY: 0.05 },
  tennis_center: { x: 9.0, z: 6.4, w: 7.4, d: 5.6, rotY: -0.1 },
};

function createGrassTerrainTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Rich twilight landscaped lawn base
  ctx.fillStyle = '#1C3526';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle organic lawn variation & mowed park texture
  for (let i = 0; i < 420; i++) {
    const x = (i * 197) % 1024;
    const y = (i * 353) % 1024;
    const r = 18 + (i % 40);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(40, 82, 54, 0.26)' : 'rgba(15, 32, 22, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Architectural stone walkways & central ring boulevard
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 34;
  ctx.beginPath();
  ctx.arc(512, 512, 250, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(140, 512);
  ctx.lineTo(884, 512);
  ctx.moveTo(512, 160);
  ctx.lineTo(512, 864);
  ctx.stroke();

  // Warm illuminated sidewalk curbing
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(512, 512, 267, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(512, 512, 233, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPitchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1E7A38';
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 12; i++) {
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(i * (512 / 12), 0, 512 / 12, 256);
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 16, 476, 224);
  ctx.beginPath();
  ctx.moveTo(256, 16);
  ctx.lineTo(256, 240);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 128, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(18, 66, 62, 124);
  ctx.strokeRect(432, 66, 62, 124);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWindowFacadeTexture(accentHex: string, warm = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#162032';
  ctx.fillRect(0, 0, 256, 128);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 10; col++) {
      const lit = (row * 7 + col * 5) % 4 !== 0;
      ctx.fillStyle = lit ? (warm ? '#FDE68A' : '#7DD3FC') : '#0F172A';
      ctx.globalAlpha = lit ? 0.85 : 0.9;
      ctx.fillRect(8 + col * 24, 10 + row * 28, 16, 16);
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 256, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createPoolWaterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0284C7');
  grad.addColorStop(0.5, '#22D3EE');
  grad.addColorStop(1, '#0369A1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // Swimming lane lines
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  for (let i = 1; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(14, i * 42);
    ctx.lineTo(242, i * 42);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTennisCourtTexture(surface: 'clay' | 'hard'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = surface === 'clay' ? '#B4532A' : '#1D4ED8';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = surface === 'clay' ? '#C25E32' : '#2563EB';
  ctx.fillRect(24, 16, 208, 96);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 16, 208, 96);
  ctx.beginPath();
  ctx.moveTo(128, 12);
  ctx.lineTo(128, 116);
  ctx.moveTo(72, 16);
  ctx.lineTo(72, 112);
  ctx.moveTo(184, 16);
  ctx.lineTo(184, 112);
  ctx.moveTo(72, 64);
  ctx.lineTo(184, 64);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTree(scale = 1, pine = false): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11 * scale, 0.16 * scale, 0.7 * scale, 6),
    new THREE.MeshStandardMaterial({ color: 0x452b1a, roughness: 0.9 })
  );
  trunk.position.y = 0.35 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: pine ? 0x163d28 : 0x204e32,
    roughness: 0.85,
  });
  if (pine) {
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.65 * scale, 1.4 * scale, 7), foliageMat);
    cone1.position.y = 1.2 * scale;
    cone1.castShadow = true;
    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.45 * scale, 1.0 * scale, 7), foliageMat);
    cone2.position.y = 1.85 * scale;
    cone2.castShadow = true;
    g.add(cone1, cone2);
  } else {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68 * scale, 1), foliageMat);
    crown.position.y = 1.15 * scale;
    crown.scale.y = 0.82;
    crown.castShadow = true;
    g.add(crown);
  }
  return g;
}

function buildConstructionCrane(height = 4.6): THREE.Group {
  const crane = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.35, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.5 });

  // Vertical tower mast
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.28, height, 0.28), yellowMat);
  mast.position.y = height / 2;
  mast.castShadow = true;
  crane.add(mast);

  // Rotating jib group
  const jibGroup = new THREE.Group();
  jibGroup.name = 'rotating_crane_jib';
  jibGroup.position.y = height;

  const boom = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 0.24), yellowMat);
  boom.position.x = 1.2;
  boom.castShadow = true;
  jibGroup.add(boom);

  const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.55), darkMat);
  counterWeight.position.x = -0.9;
  jibGroup.add(counterWeight);

  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 5), darkMat);
  cable.position.set(2.4, -0.95, 0);
  jibGroup.add(cable);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  beacon.position.set(0, 0.32, 0);
  jibGroup.add(beacon);

  crane.add(jibGroup);
  return crane;
}

function buildFacilityMesh(
  facilityId: FacilityId,
  tier: FacilityVisualTier,
  plot: PlotLayout,
  primaryHex: string,
  secondaryHex: string,
  isUpgrading: boolean,
  textures: {
    pitch: THREE.CanvasTexture;
    warmFacade: THREE.CanvasTexture;
    coolFacade: THREE.CanvasTexture;
    pool: THREE.CanvasTexture;
    clay: THREE.CanvasTexture;
    hard: THREE.CanvasTexture;
  }
): THREE.Group {
  const root = new THREE.Group();
  root.userData.facilityId = facilityId;

  const primaryCol = new THREE.Color(primaryHex);
  const secondaryCol = new THREE.Color(secondaryHex);
  const goldCol = new THREE.Color(0xfbbf24);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x3b485b, roughness: 0.72, metalness: 0.15 });
  const lightConcreteMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5, metalness: 0.15 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    metalness: 0.25,
    roughness: 0.12,
    transmission: 0.35,
    transparent: true,
    opacity: 0.82,
  });
  const clubMat = new THREE.MeshStandardMaterial({ color: primaryCol, roughness: 0.4, metalness: 0.25 });
  const clubGlowMat = new THREE.MeshStandardMaterial({
    color: primaryCol,
    emissive: primaryCol,
    emissiveIntensity: tier >= 4 ? 1.5 : 0.9,
    roughness: 0.25,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: goldCol,
    emissive: goldCol,
    emissiveIntensity: 0.55,
    metalness: 0.82,
    roughness: 0.22,
  });
  const warmFacadeMat = new THREE.MeshStandardMaterial({ map: textures.warmFacade, roughness: 0.45, metalness: 0.2 });
  const coolFacadeMat = new THREE.MeshStandardMaterial({ map: textures.coolFacade, roughness: 0.35, metalness: 0.35 });

  // Clean architectural plaza slab under every building
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(plot.w, 0.22, plot.d),
    new THREE.MeshStandardMaterial({
      color: tier === 0 ? 0x3b3228 : 0x243044,
      roughness: 0.85,
    })
  );
  pad.position.y = 0.11;
  pad.receiveShadow = true;
  root.add(pad);

  // Subtle rim trim around plaza pad (golden for Tier 4!)
  if (tier >= 3) {
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(plot.w + 0.16, 0.08, plot.d + 0.16),
      tier === 4 ? goldMat : clubGlowMat
    );
    rim.position.y = 0.06;
    root.add(rim);
  }

  // STAGE 0: Cleared Construction Plot with yellow fence & dirt mound
  if (tier === 0) {
    const dirt = new THREE.Mesh(
      new THREE.BoxGeometry(plot.w - 0.8, 0.14, plot.d - 0.8),
      new THREE.MeshStandardMaterial({ color: 0x574433, roughness: 0.96 })
    );
    dirt.position.y = 0.24;
    dirt.receiveShadow = true;
    root.add(dirt);

    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 });
    const postPositions: [number, number][] = [
      [-plot.w / 2 + 0.3, -plot.d / 2 + 0.3],
      [plot.w / 2 - 0.3, -plot.d / 2 + 0.3],
      [-plot.w / 2 + 0.3, plot.d / 2 - 0.3],
      [plot.w / 2 - 0.3, plot.d / 2 - 0.3],
    ];
    for (const [px, pz] of postPositions) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.65, 0.16), fenceMat);
      post.position.set(px, 0.5, pz);
      post.castShadow = true;
      root.add(post);
    }
    // Small material crate stack
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.55, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 })
    );
    crate.position.set(-0.9, 0.54, 0.4);
    crate.castShadow = true;
    root.add(crate);

    if (isUpgrading) {
      const crane = buildConstructionCrane(4.0);
      crane.position.set(plot.w / 2 - 0.8, 0.22, -plot.d / 2 + 0.8);
      root.add(crane);
    }
    return root;
  }

  // Helper: Add skyward spotlight beams for Tier 4 Iconic landmarks
  const addIconicBeams = (positions: [number, number, number][]) => {
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const [bx, by, bz] of positions) {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(1.3, 6.2, 12, 1, true), beamMat);
      beam.position.set(bx, by + 3.0, bz);
      beam.rotation.x = Math.PI;
      root.add(beam);
    }
  };

  // -------------------------------------------------------------------------
  // 1. MAIN STADIUM (Tier 1 -> 4)
  // -------------------------------------------------------------------------
  if (facilityId === 'stadium') {
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.6),
      new THREE.MeshStandardMaterial({ map: textures.pitch, roughness: 0.85 })
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.26;
    pitch.receiveShadow = true;
    root.add(pitch);

    if (tier === 1) {
      // Humble local ground: 2 low open bleachers + 4 slim light poles
      for (const zSide of [-2.45, 2.45]) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.85, 1.15), concreteMat);
        stand.position.set(0, 0.64, zSide);
        stand.castShadow = true;
        stand.receiveShadow = true;
        root.add(stand);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.42, 0.16, 1.18), clubMat);
        stripe.position.set(0, 1.08, zSide);
        root.add(stripe);
      }
    } else if (tier === 2) {
      // Pro Regional Stadium: 4-sided stands + covered main stands + scoreboard
      for (const zSide of [-2.6, 2.6]) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.45, 1.5), concreteMat);
        stand.position.set(0, 0.92, zSide);
        stand.castShadow = true;
        root.add(stand);

        const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 1.65), lightConcreteMat);
        roof.position.set(0, 1.82, zSide);
        roof.castShadow = true;
        root.add(roof);
      }
      for (const xSide of [-3.55, 3.55]) {
        const endStand = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 4.1), concreteMat);
        endStand.position.set(xSide, 0.78, 0);
        endStand.castShadow = true;
        root.add(endStand);
      }
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.18, 0.12), clubGlowMat);
      fascia.position.set(0, 1.65, 3.36);
      root.add(fascia);
    } else {
      // Tier 3 (Continental Bowl) & Tier 4 (Iconic World Cathedral)
      const bowlHeight = tier === 4 ? 2.55 : 2.05;
      // Sculpted elliptical multi-tier stadium bowl built from radial segments
      const segments = 24;
      const rx = 4.2;
      const rz = 3.1;
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const cx = Math.cos(a) * rx;
        const cz = Math.sin(a) * rz;
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(1.45, bowlHeight, 1.55),
          i % 2 === 0 ? concreteMat : warmFacadeMat
        );
        block.position.set(cx, 0.22 + bowlHeight / 2, cz);
        block.rotation.y = -a + Math.PI / 2;
        block.castShadow = true;
        block.receiveShadow = true;
        root.add(block);
      }

      // Sweeping Cantilevered Stadium Roof Ring
      const roofRing = new THREE.Mesh(
        new THREE.TorusGeometry(3.75, tier === 4 ? 0.68 : 0.56, 10, 36),
        tier === 4 ? lightConcreteMat : new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.4, roughness: 0.35 })
      );
      roofRing.rotation.x = Math.PI / 2;
      roofRing.scale.set(1.15, 0.85, 0.34);
      roofRing.position.y = 0.25 + bowlHeight + 0.15;
      roofRing.castShadow = true;
      root.add(roofRing);

      // Glowing Club LED Exterior Ring
      const ledRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.15, 0.11, 8, 36),
        clubGlowMat
      );
      ledRing.rotation.x = Math.PI / 2;
      ledRing.scale.set(1.15, 0.85, 1);
      ledRing.position.y = 0.25 + bowlHeight * 0.78;
      root.add(ledRing);

      if (tier === 4) {
        // Monumental Golden Arch spanning the stadium + Sky Beams
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(4.3, 0.14, 10, 32, Math.PI),
          goldMat
        );
        arch.position.y = 0.25 + bowlHeight;
        arch.rotation.z = 0;
        root.add(arch);
        addIconicBeams([
          [-3.8, 3.3, -2.5],
          [3.8, 3.3, -2.5],
          [-3.8, 3.3, 2.5],
          [3.8, 3.3, 2.5],
        ]);
      }
    }

    // Stadium Floodlight Towers (grow taller with tier)
    const towerH = tier === 1 ? 2.4 : tier === 2 ? 3.2 : tier === 3 ? 3.8 : 4.4;
    const lampMat = new THREE.MeshBasicMaterial({ color: tier === 4 ? 0xfef08a : 0xf8fafc });
    for (const [tx, tz] of [
      [-3.8, -2.7],
      [3.8, -2.7],
      [-3.8, 2.7],
      [3.8, 2.7],
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, towerH, 6), lightConcreteMat);
      pole.position.set(tx, 0.22 + towerH / 2, tz);
      pole.castShadow = true;
      root.add(pole);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 0.22), lampMat);
      head.position.set(tx, 0.22 + towerH, tz);
      head.lookAt(0, 0.5, 0);
      root.add(head);
    }
  }

  // -------------------------------------------------------------------------
  // 2. INDOOR MULTI-PURPOSE ARENA (Tier 1 -> 4)
  // -------------------------------------------------------------------------
  else if (facilityId === 'arena') {
    if (tier === 1) {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.5, 4.0), concreteMat);
      hall.position.y = 0.97;
      hall.castShadow = true;
      root.add(hall);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 4.2), clubMat);
      roof.position.y = 1.82;
      root.add(roof);
    } else if (tier === 2) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.75, 4.6), warmFacadeMat);
      base.position.y = 1.08;
      base.castShadow = true;
      root.add(base);
      const vault = new THREE.Mesh(
        new THREE.CylinderGeometry(2.3, 2.3, 6.5, 18, 1, false, 0, Math.PI),
        lightConcreteMat
      );
      vault.rotation.z = Math.PI / 2;
      vault.scale.set(0.55, 1, 1);
      vault.position.y = 1.92;
      vault.castShadow = true;
      root.add(vault);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.55, 0.18, 4.72), clubGlowMat);
      stripe.position.y = 1.9;
      root.add(stripe);
    } else {
      // Tier 3-4 Sleek Elliptical Championship Dome
      const domeH = tier === 4 ? 2.8 : 2.2;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.6, domeH * 0.72, 24),
        warmFacadeMat
      );
      body.scale.set(1.15, 1, 0.85);
      body.position.y = 0.22 + domeH * 0.36;
      body.castShadow = true;
      root.add(body);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(3.45, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.45),
        tier === 4 ? lightConcreteMat : new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.55, roughness: 0.25 })
      );
      dome.scale.set(1.12, 0.62, 0.84);
      dome.position.y = 0.22 + domeH * 0.6;
      dome.castShadow = true;
      root.add(dome);

      const ribbon = new THREE.Mesh(
        new THREE.TorusGeometry(3.48, 0.12, 8, 32),
        clubGlowMat
      );
      ribbon.rotation.x = Math.PI / 2;
      ribbon.scale.set(1.14, 0.85, 1);
      ribbon.position.y = 0.22 + domeH * 0.68;
      root.add(ribbon);

      if (tier === 4) {
        const crown = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.12, 8, 24), goldMat);
        crown.rotation.x = Math.PI / 2;
        crown.position.y = 0.22 + domeH + 0.55;
        root.add(crown);
        addIconicBeams([[0, domeH + 0.6, 0]]);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 3. AQUATIC CENTER (Tier 1 -> 4)
  // -------------------------------------------------------------------------
  else if (facilityId === 'aquatic_center') {
    // Glowing turquoise competition pool always visible
    const poolMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 3.8),
      new THREE.MeshStandardMaterial({
        map: textures.pool,
        emissive: new THREE.Color(0x0284c7),
        emissiveIntensity: tier >= 3 ? 0.55 : 0.25,
        roughness: 0.15,
        metalness: 0.1,
      })
    );
    poolMesh.rotation.x = -Math.PI / 2;
    poolMesh.position.y = 0.27;
    root.add(poolMesh);

    if (tier >= 2) {
      // Diving tower
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.5, 0.4), lightConcreteMat);
      tower.position.set(-2.6, 0.95, 0);
      root.add(tower);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.32), clubMat);
      board.position.set(-2.1, 1.65, 0);
      root.add(board);
    }

    if (tier === 2) {
      // Mid-tier skylight walls
      const hall = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.55, 4.8), glassMat);
      hall.position.y = 1.0;
      root.add(hall);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(6.75, 0.18, 4.95), lightConcreteMat);
      frame.position.y = 1.82;
      root.add(frame);
    } else if (tier >= 3) {
      // Sculptural curved glass Olympic Wave Natatorium
      const glassDome = new THREE.Mesh(
        new THREE.CylinderGeometry(2.7, 2.9, 6.8, 20, 1, false, 0, Math.PI),
        glassMat
      );
      glassDome.rotation.z = Math.PI / 2;
      glassDome.scale.set(tier === 4 ? 0.92 : 0.72, 1, 0.92);
      glassDome.position.y = 0.45;
      root.add(glassDome);

      // Structural architectural ribs across the glass vault
      for (let i = -2; i <= 2; i++) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(2.72, 0.08, 8, 20, Math.PI),
          tier === 4 ? goldMat : lightConcreteMat
        );
        rib.rotation.y = Math.PI / 2;
        rib.scale.set(0.92, tier === 4 ? 0.92 : 0.72, 1);
        rib.position.set(i * 1.35, 0.45, 0);
        root.add(rib);
      }
      if (tier === 4) {
        addIconicBeams([
          [-2.4, 2.8, 0],
          [2.4, 2.8, 0],
        ]);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. TENNIS & RACQUET CENTER (Tier 1 -> 4)
  // -------------------------------------------------------------------------
  else if (facilityId === 'tennis_center') {
    // 2 Clay courts (Tier 1+) + Blue Hard Show Court (Tier 2+)
    const clay1 = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 1.7),
      new THREE.MeshStandardMaterial({ map: textures.clay, roughness: 0.9 })
    );
    clay1.rotation.x = -Math.PI / 2;
    clay1.position.set(-1.6, 0.27, 1.1);
    root.add(clay1);

    const clay2 = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 1.7),
      new THREE.MeshStandardMaterial({ map: textures.clay, roughness: 0.9 })
    );
    clay2.rotation.x = -Math.PI / 2;
    clay2.position.set(1.6, 0.27, 1.1);
    root.add(clay2);

    if (tier >= 2) {
      const hardCourt = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 1.9),
        new THREE.MeshStandardMaterial({ map: textures.hard, roughness: 0.75 })
      );
      hardCourt.rotation.x = -Math.PI / 2;
      hardCourt.position.set(0.8, 0.27, -1.2);
      root.add(hardCourt);

      const clubhouse = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.15, 1.7), warmFacadeMat);
      clubhouse.position.set(-2.2, 0.78, -1.2);
      clubhouse.castShadow = true;
      root.add(clubhouse);
    }

    if (tier >= 3) {
      // Grand Slam Show-Court Bowl around the main court
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.35, tier === 4 ? 1.75 : 1.25, 16, 1, true),
        concreteMat
      );
      bowl.scale.set(1.2, 1, 0.85);
      bowl.position.set(0.8, 0.22 + (tier === 4 ? 0.87 : 0.62), -1.2);
      bowl.castShadow = true;
      root.add(bowl);

      const canopy = new THREE.Mesh(
        new THREE.TorusGeometry(2.05, 0.34, 8, 24),
        tier === 4 ? goldMat : lightConcreteMat
      );
      canopy.rotation.x = Math.PI / 2;
      canopy.scale.set(1.2, 0.85, 0.35);
      canopy.position.set(0.8, 0.22 + (tier === 4 ? 1.8 : 1.3), -1.2);
      root.add(canopy);
    }
  }

  // -------------------------------------------------------------------------
  // 5. YOUTH ACADEMY (Tier 1 -> 4)
  // -------------------------------------------------------------------------
  else if (facilityId === 'youth_academy') {
    // Training pitches beside academy dorms
    const tp1 = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 2.2),
      new THREE.MeshStandardMaterial({ map: textures.pitch, roughness: 0.85 })
    );
    tp1.rotation.x = -Math.PI / 2;
    tp1.position.set(1.9, 0.27, 0.8);
    root.add(tp1);

    if (tier >= 2) {
      const tp2 = new THREE.Mesh(
        new THREE.PlaneGeometry(3.0, 1.9),
        new THREE.MeshStandardMaterial({ map: textures.pitch, roughness: 0.85 })
      );
      tp2.rotation.x = -Math.PI / 2;
      tp2.position.set(1.9, 0.27, -1.4);
      root.add(tp2);
    }

    // Academy Dorm & Classroom Complex (grows stories & L-wing)
    const storiesH = tier === 1 ? 1.1 : tier === 2 ? 1.85 : tier === 3 ? 2.55 : 3.2;
    const mainWing = new THREE.Mesh(new THREE.BoxGeometry(3.2, storiesH, 1.8), warmFacadeMat);
    mainWing.position.set(-2.1, 0.22 + storiesH / 2, 0.8);
    mainWing.castShadow = true;
    root.add(mainWing);

    const mainRoof = new THREE.Mesh(
      new THREE.BoxGeometry(3.35, 0.16, 1.95),
      tier === 4 ? goldMat : clubMat
    );
    mainRoof.position.set(-2.1, 0.22 + storiesH + 0.08, 0.8);
    root.add(mainRoof);

    if (tier >= 2) {
      const sideWing = new THREE.Mesh(new THREE.BoxGeometry(1.7, storiesH * 0.85, 2.6), coolFacadeMat);
      sideWing.position.set(-2.85, 0.22 + (storiesH * 0.85) / 2, -1.1);
      sideWing.castShadow = true;
      root.add(sideWing);
    }

    if (tier === 4) {
      // Indoor Training Bubble Dome
      const bubble = new THREE.Mesh(
        new THREE.SphereGeometry(1.5, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        lightConcreteMat
      );
      bubble.scale.set(1.25, 0.72, 0.85);
      bubble.position.set(1.9, 0.25, -1.4);
      bubble.castShadow = true;
      root.add(bubble);
      addIconicBeams([[-2.1, storiesH + 0.4, 0.8]]);
    }
  }

  // -------------------------------------------------------------------------
  // 6. MEDICAL & PERFORMANCE LAB (Tier 1 -> 4)
  // -------------------------------------------------------------------------
  else if (facilityId === 'medical_lab') {
    const h = tier === 1 ? 1.2 : tier === 2 ? 2.0 : tier === 3 ? 2.8 : 3.6;
    const body = new THREE.Mesh(
      tier >= 3 ? new THREE.CylinderGeometry(2.1, 2.3, h, 20) : new THREE.BoxGeometry(3.8, h, 3.0),
      tier >= 2 ? coolFacadeMat : lightConcreteMat
    );
    body.position.y = 0.22 + h / 2;
    body.castShadow = true;
    root.add(body);

    // Sleek rooftop rim
    const cap = new THREE.Mesh(
      tier >= 3 ? new THREE.CylinderGeometry(2.2, 2.2, 0.18, 20) : new THREE.BoxGeometry(4.0, 0.18, 3.2),
      tier === 4 ? goldMat : lightConcreteMat
    );
    cap.position.y = 0.22 + h + 0.08;
    root.add(cap);

    // Glowing Red Medical Cross on Roof
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.34), crossMat);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 1.1), crossMat);
    c1.position.y = 0.22 + h + 0.2;
    c2.position.y = 0.22 + h + 0.2;
    root.add(c1, c2);

    if (tier >= 3) {
      // Glowing Cyan Cryotherapy Dome Wing
      const cryo = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        glassMat
      );
      cryo.position.set(1.9, 0.25, 1.1);
      root.add(cryo);
    }
    if (tier === 4) {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.08, 8, 24), clubGlowMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.22 + h * 0.65;
      root.add(halo);
    }
  }

  // -------------------------------------------------------------------------
  // 7. COMMERCIAL & FAN PLAZA (Tier 1 -> 4)
  // -------------------------------------------------------------------------
  else if (facilityId === 'commercial_plaza') {
    const h = tier === 1 ? 1.15 : tier === 2 ? 1.9 : tier === 3 ? 2.6 : 3.4;
    const mall = new THREE.Mesh(new THREE.BoxGeometry(3.6, h, 2.8), warmFacadeMat);
    mall.position.y = 0.22 + h / 2;
    mall.castShadow = true;
    root.add(mall);

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.2, 3.0),
      tier === 4 ? goldMat : clubMat
    );
    awning.position.y = 0.22 + h + 0.1;
    root.add(awning);

    if (tier >= 2) {
      // Glowing outdoor LED Jumbotron screen
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.9, 0.14),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      screen.position.set(0, 0.22 + h * 0.62, 1.48);
      root.add(screen);
    }

    if (tier >= 3) {
      // Club Broadcast TV Spire
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 2.4, 8), lightConcreteMat);
      spire.position.set(-1.3, 0.22 + h + 1.2, -0.8);
      root.add(spire);
      const redTip = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      redTip.position.set(-1.3, 0.22 + h + 2.45, -0.8);
      root.add(redTip);
    }

    if (tier === 4) {
      // Golden Trophy Museum Dome
      const museum = new THREE.Mesh(
        new THREE.SphereGeometry(1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        goldMat
      );
      museum.position.set(0.4, 0.22 + h + 0.2, 0);
      root.add(museum);
    }
  }

  // -------------------------------------------------------------------------
  // 8. TACTICAL ANALYTICS HUB (Tier 1 -> 4)
  // -------------------------------------------------------------------------
  else if (facilityId === 'analytics_hub') {
    const h = tier === 1 ? 1.3 : tier === 2 ? 2.1 : tier === 3 ? 2.9 : 3.9;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.65, h, 6), coolFacadeMat);
    tower.position.y = 0.22 + h / 2;
    tower.castShadow = true;
    root.add(tower);

    // Spinning Radar / Orbital Telemetry Array
    const radarGroup = new THREE.Group();
    radarGroup.name = 'spinning_radar';
    radarGroup.position.y = 0.22 + h + 0.35;

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.8, 8), lightConcreteMat);
    radarGroup.add(mast);

    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(tier >= 3 ? 0.68 : 0.48, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
      tier === 4 ? goldMat : lightConcreteMat
    );
    dish.rotation.x = Math.PI * 0.65;
    dish.position.set(0, 0.45, 0.15);
    radarGroup.add(dish);
    root.add(radarGroup);

    if (tier >= 3) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.9, 0.08, 8, 24),
        tier === 4 ? goldMat : new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.22 + h * 0.72;
      root.add(ring);
    }
  }

  // Active Construction Crane whenever facility is upgrading
  if (isUpgrading) {
    const crane = buildConstructionCrane(4.6);
    crane.position.set(plot.w / 2 - 0.5, 0.22, -plot.d / 2 + 0.5);
    root.add(crane);
  }

  // Secondary accent flag / pillar on Tier 2+
  if (tier >= 2) {
    const marker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6),
      new THREE.MeshStandardMaterial({ color: secondaryCol, emissive: secondaryCol, emissiveIntensity: 0.35 })
    );
    marker.position.set(-plot.w / 2 + 0.35, 0.75, plot.d / 2 - 0.35);
    root.add(marker);
  }

  return root;
}

export const Campus3DScene: React.FC<Campus3DSceneProps> = ({
  franchise,
  now,
  selectedId,
  previewOverride = null,
  onSelectFacility,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Partial<Record<FacilityId, HTMLButtonElement | null>>>({});
  const onSelectRef = useRef(onSelectFacility);
  onSelectRef.current = onSelectFacility;

  const [orbitAngle, setOrbitAngle] = useState(0.68);
  const orbitRef = useRef({ angle: 0.68, pitch: 0.64, distance: 31, dragging: false, lastX: 0, lastY: 0, moved: false });

  // Sync preset button changes into ref
  useEffect(() => {
    orbitRef.current.angle = orbitAngle;
  }, [orbitAngle]);

  // Build compact signature of building visual states so Three.js only rebuilds meshes when a tier/upgrade/color changes!
  const visualSignature = FACILITY_ORDER.map((fid) => {
    const fState = franchise.facilities[fid];
    const lvl = fState?.level ?? FACILITY_SPECS[fid].initialLevel;
    const tier =
      previewOverride && previewOverride.facilityId === fid
        ? previewOverride.tier
        : getFacilityVisualTier(lvl);
    const busy = getFacilityRemainingMs(fState, now) > 0 ? 1 : 0;
    return `${fid}:${tier}:${busy}`;
  }).join('|') + `|${franchise.club.primaryColor}|${franchise.club.secondaryColor}`;

  const buildingsGroupRef = useRef<THREE.Group | null>(null);
  const selectionRingRef = useRef<THREE.Mesh | null>(null);
  const selectedIdRef = useRef<FacilityId>(selectedId);
  selectedIdRef.current = selectedId;

  const texturesRef = useRef<{
    pitch: THREE.CanvasTexture;
    warmFacade: THREE.CanvasTexture;
    coolFacade: THREE.CanvasTexture;
    pool: THREE.CanvasTexture;
    clay: THREE.CanvasTexture;
    hard: THREE.CanvasTexture;
  } | null>(null);

  // 1) Initialize WebGL Renderer, Isometric Island, Trees, Streetlamps & Animation Loop ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(220, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x09111f);
    scene.fog = new THREE.FogExp2(0x09111f, 0.014);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.5, 160);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // Twilight Lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.72);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.65);
    sun.position.set(18, 28, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 75;
    const d = 22;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.6);
    rimLight.position.set(-20, 14, -18);
    scene.add(rimLight);

    // Floating Hexagonal Sports Island Base
    const grassTex = createGrassTerrainTexture();
    const islandTop = new THREE.Mesh(
      new THREE.CylinderGeometry(18.8, 19.2, 0.8, 6),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9, metalness: 0.05 })
    );
    islandTop.rotation.y = Math.PI / 6;
    islandTop.position.y = -0.4;
    islandTop.receiveShadow = true;
    scene.add(islandTop);

    // Rocky twilight cliff underside
    const islandRock = new THREE.Mesh(
      new THREE.CylinderGeometry(19.1, 16.5, 2.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x16202e, roughness: 0.95 })
    );
    islandRock.rotation.y = Math.PI / 6;
    islandRock.position.y = -1.9;
    scene.add(islandRock);

    // Landscaped Trees around campus perimeter
    const treeCoords: [number, number, number, boolean][] = [
      [-15.2, -5.5, 1.1, true], [-14.8, 1.8, 0.95, false], [-14.2, 10.2, 1.0, true],
      [-7.2, -11.5, 1.15, false], [-5.2, -12.6, 0.9, true], [6.2, -11.8, 1.05, true],
      [8.2, -10.4, 0.9, false], [14.8, -7.2, 1.1, true], [15.2, 2.2, 1.0, false],
      [14.2, 9.8, 1.05, true], [3.2, 12.6, 1.1, false], [-8.8, 12.2, 0.95, true],
      [0.2, 5.2, 0.8, false], [-5.8, 3.6, 0.85, false], [6.4, -7.8, 0.85, true],
    ];
    for (const [tx, tz, sc, isPine] of treeCoords) {
      const tree = buildTree(sc, isPine);
      tree.position.set(tx, 0, tz);
      scene.add(tree);
    }

    // Warm glowing Campus Streetlamps along ring road
    const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 });
    const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const lx = Math.cos(a) * 6.8;
      const lz = Math.sin(a) * 6.8;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 5), lampPostMat);
      post.position.set(lx, 0.55, lz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), lampBulbMat);
      bulb.position.set(lx, 1.15, lz);
      scene.add(post, bulb);
    }

    // Selection Glowing Ring
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.06, 36),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = 0.25;
    scene.add(selRing);
    selectionRingRef.current = selRing;

    const buildingsGroup = new THREE.Group();
    scene.add(buildingsGroup);
    buildingsGroupRef.current = buildingsGroup;

    // Shared procedural textures
    texturesRef.current = {
      pitch: createPitchTexture(),
      warmFacade: createWindowFacadeTexture(franchise.club.primaryColor, true),
      coolFacade: createWindowFacadeTexture('#38BDF8', false),
      pool: createPoolWaterTexture(),
      clay: createTennisCourtTexture('clay'),
      hard: createTennisCourtTexture('hard'),
    };

    // Pointer Drag Orbit + Raycast Click Selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.moved = false;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) orbitRef.current.moved = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.angle -= dx * 0.007;
      orbitRef.current.pitch = Math.max(0.38, Math.min(1.05, orbitRef.current.pitch + dy * 0.005));
    };
    const onPointerUp = (e: PointerEvent) => {
      const wasClick = orbitRef.current.dragging && !orbitRef.current.moved;
      orbitRef.current.dragging = false;
      if (!wasClick) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(buildingsGroup.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          if (obj.userData?.facilityId) {
            onSelectRef.current(obj.userData.facilityId as FacilityId);
            return;
          }
          obj = obj.parent;
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObs = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(220, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObs.observe(container);

    // 60fps Render & Label Projection Loop
    const projVec = new THREE.Vector3();
    let rafId = 0;
    const startTs = performance.now();

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const t = (performance.now() - startTs) * 0.001;

      const { angle, pitch, distance } = orbitRef.current;
      camera.position.set(
        Math.sin(angle) * Math.cos(pitch) * distance,
        Math.sin(pitch) * distance,
        Math.cos(angle) * Math.cos(pitch) * distance
      );
      camera.lookAt(0, 0.6, 0.6);

      // Animate cranes, radar dishes & selection pulse
      buildingsGroup.traverse((child) => {
        if (child.name === 'rotating_crane_jib') {
          child.rotation.y = Math.sin(t * 0.7) * 0.8;
        } else if (child.name === 'spinning_radar') {
          child.rotation.y = t * 1.1;
        }
      });

      const selPlot = CAMPUS_PLOTS[selectedIdRef.current];
      if (selectionRingRef.current && selPlot) {
        const pulse = 1 + Math.sin(t * 3.5) * 0.035;
        selectionRingRef.current.position.set(selPlot.x, 0.25, selPlot.z);
        selectionRingRef.current.scale.set(
          (selPlot.w * 0.62) * pulse,
          (selPlot.d * 0.62) * pulse,
          1
        );
      }

      renderer.render(scene, camera);

      // Project crisp HTML pin labels cleanly above each 3D building
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      for (const fid of FACILITY_ORDER) {
        const el = labelRefs.current[fid];
        if (!el) continue;
        const plot = CAMPUS_PLOTS[fid];
        projVec.set(plot.x, 3.1, plot.z).project(camera);
        if (projVec.z > 1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = (projVec.x * 0.5 + 0.5) * cw;
        const sy = (-projVec.y * 0.5 + 0.5) * ch;
        el.style.opacity = '1';
        el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
      }
    };
    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      grassTex.dispose();
      Object.values(texturesRef.current ?? {}).forEach((tx) => tx.dispose());
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const franchiseRef = useRef(franchise);
  franchiseRef.current = franchise;
  const nowRef = useRef(now);
  nowRef.current = now;
  const previewRef = useRef(previewOverride);
  previewRef.current = previewOverride;

  // 2) Rebuild ONLY the 8 Facility 3D Models when a tier, preview, upgrade state, or club color actually changes
  useEffect(() => {
    const group = buildingsGroupRef.current;
    const textures = texturesRef.current;
    if (!group || !textures) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
    }

    const curFranchise = franchiseRef.current;
    const curNow = nowRef.current;
    const curPreview = previewRef.current;

    for (const fid of FACILITY_ORDER) {
      const fSpec = FACILITY_SPECS[fid];
      const fState = curFranchise.facilities[fid];
      const lvl = fState?.level ?? fSpec.initialLevel;
      const isPreviewed = curPreview?.facilityId === fid;
      const tier: FacilityVisualTier = isPreviewed
        ? curPreview!.tier
        : getFacilityVisualTier(lvl);
      const busy = !isPreviewed && getFacilityRemainingMs(fState, curNow) > 0;
      const plot = CAMPUS_PLOTS[fid];

      const meshGroup = buildFacilityMesh(
        fid,
        tier,
        plot,
        curFranchise.club.primaryColor,
        curFranchise.club.secondaryColor,
        busy,
        textures
      );
      meshGroup.position.set(plot.x, 0, plot.z);
      meshGroup.rotation.y = plot.rotY ?? 0;
      group.add(meshGroup);
    }
  }, [visualSignature]);

  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#09111F] select-none">
      {/* Live 3D WebGL Canvas */}
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Camera Orbit Quick Controls */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950/75 p-1 text-[10px] font-bold text-slate-300 backdrop-blur-md">
        <button
          type="button"
          onClick={() => {
            orbitRef.current.angle -= 0.55;
            setOrbitAngle(orbitRef.current.angle);
          }}
          className="rounded-lg px-2 py-1 hover:bg-slate-800 hover:text-white"
          title="Rotate Campus Left"
        >
          ↺
        </button>
        <button
          type="button"
          onClick={() => {
            orbitRef.current.angle = 0.68;
            orbitRef.current.pitch = 0.64;
            setOrbitAngle(0.68);
          }}
          className="rounded-lg px-2 py-1 hover:bg-slate-800 hover:text-white"
        >
          Reset View
        </button>
        <button
          type="button"
          onClick={() => {
            orbitRef.current.angle += 0.55;
            setOrbitAngle(orbitRef.current.angle);
          }}
          className="rounded-lg px-2 py-1 hover:bg-slate-800 hover:text-white"
          title="Rotate Campus Right"
        >
          ↻
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-2.5 left-3 z-20 rounded-lg bg-slate-950/70 px-2.5 py-1 text-[10px] font-semibold text-slate-400 backdrop-blur-md">
        Drag to rotate 3D Campus · Click any building to inspect &amp; upgrade
      </div>

      {/* Projected Clean Glassmorphic 3D Pins */}
      {FACILITY_ORDER.map((fid) => {
        const fSpec = FACILITY_SPECS[fid];
        const fState = franchise.facilities[fid];
        const lvl = fState?.level ?? fSpec.initialLevel;
        const rem = getFacilityRemainingMs(fState, now);
        const busy = rem > 0;
        const isSel = selectedId === fid;
        const isPreviewed = previewOverride?.facilityId === fid;
        const tier = isPreviewed ? previewOverride!.tier : getFacilityVisualTier(lvl);

        return (
          <button
            key={fid}
            id={`campus-pin-${fid}`}
            ref={(el) => {
              labelRefs.current[fid] = el;
            }}
            type="button"
            onClick={() => onSelectFacility(fid)}
            style={{ left: 0, top: 0 }}
            className={`absolute z-10 flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10px] shadow-xl backdrop-blur-md transition-colors ${
              busy
                ? 'border-amber-400 bg-amber-950/90 text-amber-200'
                : isSel
                  ? 'z-20 border-sky-400 bg-slate-950/95 text-white ring-2 ring-sky-400/50'
                  : tier === 4
                    ? 'border-amber-300/75 bg-slate-950/88 text-amber-100'
                    : 'border-white/15 bg-slate-950/80 text-slate-200 hover:border-sky-400/60'
            }`}
          >
            <span className="whitespace-nowrap font-bold">{fSpec.shortName}</span>
            <span
              className={`font-mono-num text-[9px] font-extrabold ${
                busy
                  ? 'text-amber-300'
                  : isPreviewed
                    ? 'text-amber-300'
                    : lvl === 0
                      ? 'text-slate-400'
                      : tier === 4
                        ? 'text-amber-300'
                        : 'text-sky-300'
              }`}
            >
              {busy
                ? formatCountdown(rem)
                : isPreviewed
                  ? `T${tier} Preview`
                  : lvl === 0
                    ? 'Plot'
                    : `Lv.${lvl}`}
            </span>
          </button>
        );
      })}
    </div>
  );
};
