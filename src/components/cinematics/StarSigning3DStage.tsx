import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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

interface StarSigning3DStageProps {
  payload: StarSigningPayload;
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

export const StarSigning3DStage: React.FC<StarSigning3DStageProps> = ({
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

    const { athlete } = payload;
    const { kit, sponsorText } = resolveHomeKit(club);
    const surname = athlete.name.split(' ').pop() || athlete.name;
    const jerseyNum = athlete.jerseyNumber ?? 10;
    const appearance = pickAthleteAppearance(athlete.id + athlete.name, athlete.region);
    const managerAppearance = pickAthleteAppearance('manager_' + club.name);

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050914');
    scene.fog = new THREE.FogExp2('#050914', 0.025);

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
    scene.environmentIntensity = 0.6;
    pmrem.dispose();

    // Lighting
    const hemi = new THREE.HemisphereLight('#F8FAFC', '#091020', 0.65);
    scene.add(hemi);

    const keyLight = new THREE.SpotLight('#FFFFFF', 46, 36, Math.PI / 4, 0.45, 1.1);
    keyLight.position.set(3.2, 8.2, 6.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const clubBacklight = new THREE.SpotLight(kit.primary || '#38BDF8', 36, 30, Math.PI / 3, 0.5, 1.0);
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

    // Official Contract Folder + Ink Signature Canvas on Desk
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
      // Signature line
      cCtx.strokeStyle = '#334155';
      cCtx.lineWidth = 2;
      cCtx.beginPath();
      cCtx.moveTo(32, 266);
      cCtx.lineTo(224, 266);
      cCtx.stroke();
      // Animated handwritten ink signature!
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

    // Golden Signing Pen attached to player's right hand during Act 1
    const pen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.008, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: '#FBBF24', metalness: 0.9, roughness: 0.2 })
    );
    pen.rotation.x = Math.PI / 2.6;
    pen.position.set(0, -0.04, 0.06);

    // Articulated Star Signing Athlete + Club Manager
    const player = createArticulatedAthlete({
      kit,
      clubShortCode: club.shortCode,
      sponsorText,
      surname,
      jerseyNumber: jerseyNum,
      skinColor: appearance.skin,
      hairColor: appearance.hair,
      scale: 1.04,
    });
    player.rightHand.add(pen);
    scene.add(player.root);

    const manager = createArticulatedAthlete({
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
    studioGroup.add(manager.root);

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

    // Glowing presentation circle under the juggling player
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

    // Sweeping stadium light cones behind the juggling star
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

    // Sport-specific 3D Ball / Puck for Act 3!
    const sportBall = create3DSportBall(athlete.sportId);
    sportBall.position.set(0.18, 0.4, 0.45);
    pitchGroup.add(sportBall);

    // Optional 3D Tennis Racket or Hockey Stick in hand for those sports
    let propInHand: THREE.Group | null = null;
    if (athlete.sportId === 'tennis') {
      propInHand = new THREE.Group();
      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.022, 0.34, 8),
        new THREE.MeshStandardMaterial({ color: '#1E293B' })
      );
      handle.position.y = -0.15;
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(0.15, 0.016, 8, 20),
        new THREE.MeshStandardMaterial({ color: kit.primary || '#22D3EE', metalness: 0.5 })
      );
      hoop.scale.set(0.82, 1.15, 1);
      hoop.position.y = -0.45;
      propInHand.add(handle, hoop);
      propInHand.visible = false;
      player.rightHand.add(propInHand);
    } else if (athlete.sportId === 'ice_hockey') {
      propInHand = new THREE.Group();
      const shaft = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 1.15, 0.025),
        new THREE.MeshStandardMaterial({ color: '#0F172A' })
      );
      shaft.position.y = -0.5;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.075, 0.025),
        new THREE.MeshStandardMaterial({ color: '#F8FAFC' })
      );
      blade.position.set(0.12, -1.08, 0);
      propInHand.add(shaft, blade);
      propInHand.visible = false;
      player.rightHand.add(propInHand);
    }

    const onResize = () => {
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastSignDrawn = -1;

    const resetRig = (rig: typeof player) => {
      rig.root.position.set(0, 0, 0);
      rig.root.rotation.set(0, 0, 0);
      rig.hips.position.set(0, 0.94, 0);
      rig.hips.rotation.set(0, 0, 0);
      rig.torso.rotation.set(0, 0, 0);
      rig.headPivot.rotation.set(0, 0, 0);
      rig.leftShoulder.rotation.set(0, 0, 0);
      rig.leftElbow.rotation.set(0, 0, 0);
      rig.rightShoulder.rotation.set(0, 0, 0);
      rig.rightElbow.rotation.set(0, 0, 0);
      rig.leftHip.rotation.set(0, 0, 0);
      rig.leftKnee.rotation.set(0, 0, 0);
      rig.rightHip.rotation.set(0, 0, 0);
      rig.rightKnee.rotation.set(0, 0, 0);
    };

    const animate = () => {
      const tSec = clockRef.current.elapsedMs / 1000;
      resetRig(player);
      resetRig(manager);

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

      // ================================================================
      // ACT 1 (0.0s – 3.4s): PRESS CONFERENCE & CONTRACT SIGNING
      // ================================================================
      if (tSec < 3.4) {
        studioGroup.visible = true;
        deskGroup.visible = true;
        displayJersey.visible = false;
        pitchGroup.visible = false;
        pen.visible = tSec < 2.15;
        if (propInHand) propInHand.visible = false;

        // Seated positions behind the press desk
        player.root.position.set(-0.48, -0.34, -0.15);
        player.leftHip.rotation.x = -1.45;
        player.rightHip.rotation.x = -1.45;
        player.leftKnee.rotation.x = 1.45;
        player.rightKnee.rotation.x = 1.45;

        manager.root.position.set(0.56, -0.34, -0.15);
        manager.leftHip.rotation.x = -1.45;
        manager.rightHip.rotation.x = -1.45;
        manager.leftKnee.rotation.x = 1.45;
        manager.rightKnee.rotation.x = 1.45;

        if (tSec < 2.15) {
          // Signing the official contract!
          const signT = clamp01((tSec - 0.3) / 1.7);
          if (Math.abs(signT - lastSignDrawn) > 0.025) {
            lastSignDrawn = signT;
            drawContract(signT);
            contractTex.needsUpdate = true;
          }

          const scribble = Math.sin(tSec * 18) * 0.09;
          player.torso.rotation.x = 0.28;
          player.headPivot.rotation.x = 0.34;
          player.rightShoulder.rotation.set(-0.98 + scribble * 0.4, -0.18 + signT * 0.24, -0.1);
          player.rightElbow.rotation.x = -0.62;
          player.leftShoulder.rotation.set(-0.85, 0.22, 0.14);
          player.leftElbow.rotation.x = -0.75;

          // Manager watches player sign and nods approvingly
          manager.headPivot.rotation.y = -0.38;
          manager.headPivot.rotation.x = 0.12 + Math.sin(tSec * 4) * 0.06;
          manager.leftShoulder.rotation.set(-0.75, 0.15, 0.12);
          manager.leftElbow.rotation.x = -0.8;
          manager.rightShoulder.rotation.set(-0.75, -0.15, -0.12);
          manager.rightElbow.rotation.x = -0.8;
        } else {
          // Contract signed! Sit up & firm handshake across the desk!
          if (lastSignDrawn < 1) {
            lastSignDrawn = 1;
            drawContract(1);
            contractTex.needsUpdate = true;
          }
          const shakeT = easeOutCubic((tSec - 2.15) / 0.4);
          const pump = Math.sin((tSec - 2.15) * 10) * 0.12 * shakeT;

          player.torso.rotation.y = 0.32 * shakeT;
          player.headPivot.rotation.y = 0.22 * shakeT;
          player.rightShoulder.rotation.set(-1.12 + pump, -0.42 * shakeT, -0.12);
          player.rightElbow.rotation.x = -0.35;
          player.leftShoulder.rotation.set(-0.5, 0.15, 0.12);
          player.leftElbow.rotation.x = -0.7;

          manager.torso.rotation.y = -0.32 * shakeT;
          manager.headPivot.rotation.y = -0.22 * shakeT;
          manager.leftShoulder.rotation.set(-1.12 + pump, 0.42 * shakeT, 0.12);
          manager.leftElbow.rotation.x = -0.35;
          manager.rightShoulder.rotation.set(-0.5, -0.15, -0.12);
          manager.rightElbow.rotation.x = -0.7;
        }

        // Camera glides subtly across the press room desk (shifted slightly left so right-side stats HUD stays clear!)
        const camP = clamp01(tSec / 3.4);
        camera.position.set(
          THREE.MathUtils.lerp(-0.15, 0.55, camP),
          THREE.MathUtils.lerp(1.75, 1.62, camP),
          THREE.MathUtils.lerp(3.55, 3.15, camP)
        );
        camera.lookAt(0.35, 1.24, 0.1);
      }

      // ================================================================
      // ACT 2 (3.4s – 6.6s): OFFICIAL CLUB JERSEY HOLDING PHOTO-OP
      // ================================================================
      else if (tSec < 6.6) {
        studioGroup.visible = true;
        deskGroup.visible = false;
        displayJersey.visible = true;
        pitchGroup.visible = false;
        pen.visible = false;
        if (propInHand) propInHand.visible = false;

        const a2 = tSec - 3.4;
        const holdPop = easeOutCubic(a2 / 0.55);
        const sway = Math.sin(a2 * 2.1) * 0.12;

        // Player on left, Manager on right, holding the stretched club jersey between them!
        player.root.position.set(-0.66, 0, -0.05);
        player.root.rotation.y = 0.18 + sway * 0.5;
        player.headPivot.rotation.y = -0.08 + Math.sin(a2 * 1.8) * 0.14;
        player.rightShoulder.rotation.set(-1.15 * holdPop, -0.42, -0.12);
        player.rightElbow.rotation.x = -0.45 * holdPop;
        player.leftShoulder.rotation.set(-0.82 * holdPop, 0.2, 0.18);
        player.leftElbow.rotation.x = -0.75 * holdPop;

        manager.root.position.set(0.68, 0, -0.05);
        manager.root.rotation.y = -0.18 + sway * 0.5;
        manager.headPivot.rotation.y = 0.08 + Math.sin(a2 * 1.8) * 0.1;
        manager.leftShoulder.rotation.set(-1.15 * holdPop, 0.42, 0.12);
        manager.leftElbow.rotation.x = -0.45 * holdPop;
        manager.rightShoulder.rotation.set(-0.25, -0.1, -0.15);
        manager.rightElbow.rotation.x = -0.35;

        // Stretched 3D club jersey prominently displayed in front of both!
        displayJersey.position.set(0.01, 1.22 + holdPop * 0.16, 0.42);
        displayJersey.rotation.set(-0.04, sway, Math.sin(a2 * 2.8) * 0.025);
        displayJersey.scale.setScalar(0.86 + holdPop * 0.14);

        const camP = clamp01(a2 / 3.2);
        camera.position.set(
          THREE.MathUtils.lerp(0.15, 0.85, camP),
          THREE.MathUtils.lerp(1.58, 1.5, camP),
          THREE.MathUtils.lerp(3.85, 3.25, camP)
        );
        camera.lookAt(0.42, 1.38, 0.15);
      }

      // ================================================================
      // ACT 3 (6.6s – 10.0s): PITCH DEBUT — BALL JUGGLING / SKILL ROUTINE
      // ================================================================
      else {
        studioGroup.visible = false;
        pitchGroup.visible = true;
        pen.visible = false;
        if (propInHand) propInHand.visible = true;

        const a3 = tSec - 6.6;
        for (let i = 0; i < pitchBeams.length; i++) {
          pitchBeams[i].rotation.z = Math.sin(tSec * 1.5 + i * 1.2) * 0.35;
        }

        // Put the star player slightly left of center so the right-side Stats HUD frames them like a TV broadcast!
        player.root.position.set(-0.35, 0, 0);
        player.root.rotation.y = 0.25;

        if (athlete.sportId === 'basketball') {
          // Basketball crossover dribble -> high finger-spin flourish!
          if (a3 < 1.8) {
            const cycle = (a3 * 2.3) % 1;
            const side = Math.floor(a3 * 2.3) % 2 === 0 ? 1 : -1;
            const bounce = Math.abs(Math.sin(cycle * Math.PI));
            sportBall.position.set(-0.35 + side * 0.42, 0.2 + bounce * 0.72, 0.36);
            sportBall.rotation.x += 0.2;
            player.hips.position.y = 0.84 + bounce * 0.06;
            player.torso.rotation.x = 0.22;
            player.leftHip.rotation.x = -0.25;
            player.rightHip.rotation.x = -0.25;
            player.leftKnee.rotation.x = 0.45;
            player.rightKnee.rotation.x = 0.45;
            player.rightShoulder.rotation.set(side > 0 ? -0.95 - bounce * 0.3 : -0.45, 0, -0.25);
            player.leftShoulder.rotation.set(side < 0 ? -0.95 - bounce * 0.3 : -0.45, 0, 0.25);
            player.rightElbow.rotation.x = -0.55;
            player.leftElbow.rotation.x = -0.55;
          } else {
            // Iconic spinning basketball on raised right index finger!
            const lift = easeOutCubic((a3 - 1.8) / 0.45);
            player.rightShoulder.rotation.set(-2.75 * lift, 0, -0.22);
            player.rightElbow.rotation.x = -0.12;
            player.leftShoulder.rotation.set(-0.35, 0, 0.35);
            player.leftElbow.rotation.x = -0.65;
            player.headPivot.rotation.x = -0.25 * lift;
            sportBall.position.set(-0.35 + 0.36, 0.95 + lift * 1.48, 0.12);
            sportBall.rotation.y = tSec * 16;
          }
        } else {
          // Iconic Keepy-Uppies / Ball Juggling Routine!
          // 4 rhythmic touches (0.62s each) alternating Right Foot -> Left Foot -> Right Knee -> Left Foot, then Flair Volley Salute!
          const touchDur = 0.62;
          const touchIdx = Math.floor(a3 / touchDur);
          const u = (a3 % touchDur) / touchDur;

          if (touchIdx < 4) {
            const isRight = touchIdx % 2 === 0;
            const isKnee = touchIdx === 2;
            const kickWindow = Math.sin(clamp01(u / 0.32) * Math.PI); // Quick crisp tap right at start of arc
            const ballArc = 4 * u * (1 - u); // Parabolic gravity arc 0 -> 1 -> 0
            const baseH = isKnee ? 0.64 : 0.26;
            const peakH = isKnee ? 1.55 : 1.38;

            sportBall.position.set(
              -0.35 + (isRight ? 0.16 : -0.14) + Math.sin(a3 * 2.5) * 0.06,
              baseH + ballArc * (peakH - baseH),
              0.46
            );
            sportBall.rotation.x = -a3 * 9;
            sportBall.rotation.z = a3 * 4;

            // Player balance & kicking leg articulation synced to every tap!
            player.torso.rotation.x = -0.06 + kickWindow * 0.08;
            player.headPivot.rotation.x = 0.34 - ballArc * 0.22; // Eyes track the ball!
            player.leftShoulder.rotation.set(-0.35, 0, 0.48 + kickWindow * 0.22);
            player.rightShoulder.rotation.set(-0.35, 0, -0.48 - kickWindow * 0.22);
            player.leftElbow.rotation.x = -0.5;
            player.rightElbow.rotation.x = -0.5;

            if (isRight) {
              player.rightHip.rotation.x = -(isKnee ? 1.45 : 1.05) * kickWindow;
              player.rightKnee.rotation.x = (isKnee ? 1.35 : 0.42) * kickWindow;
              player.leftKnee.rotation.x = 0.12;
            } else {
              player.leftHip.rotation.x = -1.05 * kickWindow;
              player.leftKnee.rotation.x = 0.42 * kickWindow;
              player.rightKnee.rotation.x = 0.12;
            }
          } else {
            // Finale: High flair kick & celebratory arms-wide stadium salute!
            const fin = clamp01((a3 - 4 * touchDur) / 0.9);
            const salute = easeOutCubic(fin);
            const ballArc = 4 * Math.min(1, fin * 0.95) * (1 - Math.min(1, fin * 0.95));
            sportBall.position.set(-0.35 + 0.45 * fin, 0.22 + ballArc * 2.15, 0.52 + fin * 0.5);
            sportBall.rotation.x = -a3 * 12;

            player.hips.position.y = 0.94 + Math.sin(fin * Math.PI) * 0.1;
            player.leftShoulder.rotation.set(-2.35 * salute, 0, 0.58 * salute);
            player.rightShoulder.rotation.set(-2.35 * salute, 0, -0.58 * salute);
            player.leftElbow.rotation.x = -0.2;
            player.rightElbow.rotation.x = -0.2;
            player.headPivot.rotation.x = -0.18 * salute;
          }
        }

        // Smooth heroic broadcast orbit camera framing the juggling star
        const camAngle = THREE.MathUtils.lerp(-0.22, 0.55, clamp01(a3 / 3.4));
        const radius = THREE.MathUtils.lerp(4.45, 3.95, clamp01(a3 / 3.4));
        camera.position.set(
          Math.sin(camAngle) * radius + 0.35,
          THREE.MathUtils.lerp(1.42, 1.72, clamp01(a3 / 3.4)),
          Math.cos(camAngle) * radius
        );
        camera.lookAt(0.25, 1.05, 0.15);
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      player.dispose();
      manager.dispose();
      sponsorTex.dispose();
      contractTex.dispose();
      turfTex.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [club, payload, runKey]);

  return <div ref={containerRef} className="absolute inset-0 h-full w-full" />;
};
