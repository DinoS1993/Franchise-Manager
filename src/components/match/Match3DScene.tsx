import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { MatchEvent, SportId, StadiumThemeId, TacticStyle } from '../../types/game';

export type CameraMode = 'broadcast' | 'tactical' | 'endzone';

interface Match3DSceneProps {
  sportId: SportId;
  homeColor: string;
  awayColor: string;
  userIsHome: boolean;
  userTactic: TacticStyle;
  cameraMode: CameraMode;
  theme: StadiumThemeId;
  latestEvent: MatchEvent | null;
  isPlaying: boolean;
}

interface VenueDimensions {
  length: number;
  width: number;
  playersPerSide: number;
  ballRadius: number;
  ballColor: number;
  hasNetCenter: boolean;
  hasHoops: boolean;
  hasGoals: boolean;
  isPool: boolean;
  isIce: boolean;
}

function getVenueDimensions(sportId: SportId): VenueDimensions {
  switch (sportId) {
    case 'basketball':
      return {
        length: 30,
        width: 17,
        playersPerSide: 5,
        ballRadius: 0.42,
        ballColor: 0xf97316,
        hasNetCenter: false,
        hasHoops: true,
        hasGoals: false,
        isPool: false,
        isIce: false,
      };
    case 'volleyball':
      return {
        length: 24,
        width: 14,
        playersPerSide: 6,
        ballRadius: 0.4,
        ballColor: 0xfef08a,
        hasNetCenter: true,
        hasHoops: false,
        hasGoals: false,
        isPool: false,
        isIce: false,
      };
    case 'handball':
      return {
        length: 34,
        width: 18,
        playersPerSide: 7,
        ballRadius: 0.36,
        ballColor: 0xfbbf24,
        hasNetCenter: false,
        hasHoops: false,
        hasGoals: true,
        isPool: false,
        isIce: false,
      };
    case 'water_polo':
      return {
        length: 32,
        width: 18,
        playersPerSide: 7,
        ballRadius: 0.38,
        ballColor: 0xfacc15,
        hasNetCenter: false,
        hasHoops: false,
        hasGoals: true,
        isPool: true,
        isIce: false,
      };
    case 'tennis':
      return {
        length: 26,
        width: 13,
        playersPerSide: 2,
        ballRadius: 0.3,
        ballColor: 0xbef264,
        hasNetCenter: true,
        hasHoops: false,
        hasGoals: false,
        isPool: false,
        isIce: false,
      };
    case 'ice_hockey':
      return {
        length: 38,
        width: 19,
        playersPerSide: 6,
        ballRadius: 0.28,
        ballColor: 0x0f172a,
        hasNetCenter: false,
        hasHoops: false,
        hasGoals: true,
        isPool: false,
        isIce: true,
      };
    default:
      // Men's & Women's Football
      return {
        length: 44,
        width: 28,
        playersPerSide: 11,
        ballRadius: 0.42,
        ballColor: 0xffffff,
        hasNetCenter: false,
        hasHoops: false,
        hasGoals: true,
        isPool: false,
        isIce: false,
      };
  }
}

function createCourtTexture(sportId: SportId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  if (sportId === 'basketball') {
    ctx.fillStyle = '#C98A4B';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(130, 74, 24, 0.16)';
    for (let y = 0; y < h; y += 22) ctx.fillRect(0, y, w, 10);
    // Painted keys
    ctx.fillStyle = 'rgba(14, 165, 233, 0.48)';
    ctx.fillRect(28, h * 0.32, 165, h * 0.36);
    ctx.fillRect(w - 193, h * 0.32, 165, h * 0.36);
    // Lines
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.beginPath();
    ctx.moveTo(w / 2, 28);
    ctx.lineTo(w / 2, h - 28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
    ctx.stroke();
    // 3PT arcs
    ctx.beginPath();
    ctx.arc(70, h / 2, 210, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - 70, h / 2, 210, Math.PI * 0.58, Math.PI * 1.42);
    ctx.stroke();
  } else if (sportId === 'water_polo') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0284C7');
    grad.addColorStop(0.5, '#0EA5E9');
    grad.addColorStop(1, '#0369A1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(24, (h / 6) * i);
      ctx.lineTo(w - 24, (h / 6) * i);
      ctx.stroke();
    }
    // 2m (red) & 6m (yellow) lines
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(110, 20);
    ctx.lineTo(110, h - 20);
    ctx.moveTo(w - 110, 20);
    ctx.lineTo(w - 110, h - 20);
    ctx.stroke();
    ctx.strokeStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(240, 20);
    ctx.lineTo(240, h - 20);
    ctx.moveTo(w - 240, 20);
    ctx.lineTo(w - 240, h - 20);
    ctx.stroke();
  } else if (sportId === 'ice_hockey') {
    ctx.fillStyle = '#E2EEF8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w / 2, 24);
    ctx.lineTo(w / 2, h - 24);
    ctx.stroke();
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(w * 0.34, 24);
    ctx.lineTo(w * 0.34, h - 24);
    ctx.moveTo(w * 0.66, 24);
    ctx.lineTo(w * 0.66, h - 24);
    ctx.stroke();
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 72, 0, Math.PI * 2);
    ctx.stroke();
    // Goal creases
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.beginPath();
    ctx.arc(72, h / 2, 42, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w - 72, h / 2, 42, Math.PI / 2, -Math.PI / 2);
    ctx.fill();
  } else if (sportId === 'tennis') {
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#C25E3A';
    ctx.fillRect(60, 56, w - 120, h - 112);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.strokeRect(60, 56, w - 120, h - 112);
    ctx.strokeRect(60, 118, w - 120, h - 236);
    ctx.beginPath();
    ctx.moveTo(w / 2, 56);
    ctx.lineTo(w / 2, h - 56);
    ctx.moveTo(w * 0.27, 118);
    ctx.lineTo(w * 0.27, h - 118);
    ctx.moveTo(w * 0.73, 118);
    ctx.lineTo(w * 0.73, h - 118);
    ctx.moveTo(w * 0.27, h / 2);
    ctx.lineTo(w * 0.73, h / 2);
    ctx.stroke();
  } else if (sportId === 'volleyball') {
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#D97706';
    ctx.fillRect(72, 64, w - 144, h - 128);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.strokeRect(72, 64, w - 144, h - 128);
    ctx.beginPath();
    ctx.moveTo(w / 2, 64);
    ctx.lineTo(w / 2, h - 64);
    ctx.moveTo(w * 0.36, 64);
    ctx.lineTo(w * 0.36, h - 64);
    ctx.moveTo(w * 0.64, 64);
    ctx.lineTo(w * 0.64, h - 64);
    ctx.stroke();
  } else if (sportId === 'handball') {
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0EA5E9';
    ctx.fillRect(36, 36, w - 72, h - 72);
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.arc(36, h / 2, 130, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w - 36, h / 2, 130, Math.PI / 2, -Math.PI / 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.strokeRect(36, 36, w - 72, h - 72);
    ctx.beginPath();
    ctx.moveTo(w / 2, 36);
    ctx.lineTo(w / 2, h - 36);
    ctx.stroke();
  } else {
    // Lush striped Football stadium turf
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#166534' : '#15803D';
      ctx.fillRect((w / stripes) * i, 0, w / stripes + 1, h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 5;
    ctx.strokeRect(34, 30, w - 68, h - 60);
    ctx.beginPath();
    ctx.moveTo(w / 2, 30);
    ctx.lineTo(w / 2, h - 30);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
    ctx.stroke();
    // Penalty boxes
    ctx.strokeRect(34, h * 0.24, 138, h * 0.52);
    ctx.strokeRect(w - 172, h * 0.24, 138, h * 0.52);
    ctx.strokeRect(34, h * 0.37, 56, h * 0.26);
    ctx.strokeRect(w - 90, h * 0.37, 56, h * 0.26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Non-obstructing Stadium Perimeter LED Sponsor Board texture
 */
function createLedBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#091122';
  ctx.fillRect(0, 0, 1024, 96);

  const banners = [
    { bg: '#0EA5E9', fg: '#031224', text: 'FRANCHISE MANAGER PRO' },
    { bg: '#F59E0B', fg: '#0B101B', text: 'EUROAIRWAYS OFFICIAL' },
    { bg: '#10B981', fg: '#041E14', text: 'HELIOS FINTECH ARENA' },
    { bg: '#E2E8F0', fg: '#0F172A', text: 'METROSPORT APPAREL' },
  ];
  const segW = 1024 / banners.length;
  banners.forEach((b, i) => {
    ctx.fillStyle = b.bg;
    ctx.fillRect(i * segW + 6, 12, segW - 12, 72);
    ctx.fillStyle = b.fg;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, i * segW + segW / 2, 48);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function getFormationOffsets(count: number, halfLen: number, halfWid: number): [number, number][] {
  if (count === 2) {
    return [
      [-halfLen * 0.68, -halfWid * 0.3],
      [-halfLen * 0.52, halfWid * 0.3],
    ];
  }
  if (count === 5) {
    return [
      [-halfLen * 0.72, 0],
      [-halfLen * 0.45, -halfWid * 0.55],
      [-halfLen * 0.45, halfWid * 0.55],
      [-halfLen * 0.22, -halfWid * 0.35],
      [-halfLen * 0.18, halfWid * 0.35],
    ];
  }
  if (count === 6) {
    return [
      [-halfLen * 0.78, 0],
      [-halfLen * 0.55, -halfWid * 0.48],
      [-halfLen * 0.55, halfWid * 0.48],
      [-halfLen * 0.26, -halfWid * 0.52],
      [-halfLen * 0.22, 0],
      [-halfLen * 0.26, halfWid * 0.52],
    ];
  }
  if (count === 7) {
    return [
      [-halfLen * 0.84, 0],
      [-halfLen * 0.56, -halfWid * 0.55],
      [-halfLen * 0.58, 0],
      [-halfLen * 0.56, halfWid * 0.55],
      [-halfLen * 0.28, -halfWid * 0.6],
      [-halfLen * 0.24, 0],
      [-halfLen * 0.28, halfWid * 0.6],
    ];
  }
  // 11-a-side Football 4-3-3
  return [
    [-halfLen * 0.86, 0], // GK
    [-halfLen * 0.62, -halfWid * 0.64],
    [-halfLen * 0.66, -halfWid * 0.22],
    [-halfLen * 0.66, halfWid * 0.22],
    [-halfLen * 0.62, halfWid * 0.64],
    [-halfLen * 0.36, -halfWid * 0.44],
    [-halfLen * 0.4, 0],
    [-halfLen * 0.36, halfWid * 0.44],
    [-halfLen * 0.14, -halfWid * 0.56],
    [-halfLen * 0.1, 0],
    [-halfLen * 0.14, halfWid * 0.56],
  ];
}

export const Match3DScene: React.FC<Match3DSceneProps> = ({
  sportId,
  homeColor,
  awayColor,
  userIsHome,
  userTactic,
  cameraMode,
  theme,
  latestEvent,
  isPlaying,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    userTactic,
    cameraMode,
    latestEvent,
    isPlaying,
    eventPulseAt: 0,
    lastEventId: '',
  });

  stateRef.current.userTactic = userTactic;
  stateRef.current.cameraMode = cameraMode;
  stateRef.current.isPlaying = isPlaying;
  if (latestEvent && latestEvent.id !== stateRef.current.lastEventId) {
    stateRef.current.lastEventId = latestEvent.id;
    stateRef.current.latestEvent = latestEvent;
    stateRef.current.eventPulseAt = performance.now();
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const dims = getVenueDimensions(sportId);
    const halfLen = dims.length / 2;
    const halfWid = dims.width / 2;

    const scene = new THREE.Scene();
    const bgHex =
      theme === 'champions_gold' ? 0x101222 : theme === 'cyber_arena' ? 0x05121d : 0x090f1d;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.0085);

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 220);
    camera.position.set(0, dims.length * 0.56, dims.width * 0.96);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Lighting tailored to Stadium Theme
    const ambientColor =
      theme === 'champions_gold' ? 0xfff3d6 : theme === 'cyber_arena' ? 0xcffafe : 0xdbeafe;
    scene.add(new THREE.AmbientLight(ambientColor, 0.72));

    const mainLight = new THREE.DirectionalLight(
      theme === 'champions_gold' ? 0xfde68a : theme === 'cyber_arena' ? 0x7dd3fc : 0xffffff,
      1.15
    );
    mainLight.position.set(16, 36, 22);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.width = 1024;
    mainLight.shadow.mapSize.height = 1024;
    scene.add(mainLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-22, 18, -18);
    scene.add(rimLight);

    // Outer apron & stadium floor
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(dims.length + 14, 0.5, dims.width + 12),
      apronMat
    );
    apron.position.y = -0.35;
    apron.receiveShadow = true;
    scene.add(apron);

    // Playing surface
    const courtTex = createCourtTexture(sportId);
    const surfaceMat = new THREE.MeshStandardMaterial({
      map: courtTex,
      roughness: dims.isIce || dims.isPool ? 0.25 : 0.78,
      metalness: dims.isPool ? 0.15 : 0.05,
    });
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(dims.length, dims.width), surfaceMat);
    surface.rotation.x = -Math.PI / 2;
    surface.receiveShadow = true;
    scene.add(surface);

    // Tiered Stadium Stands (Far side + Ends)
    const standMat = new THREE.MeshStandardMaterial({ color: 0x162238, roughness: 0.85 });
    const farStand = new THREE.Mesh(new THREE.BoxGeometry(dims.length + 8, 5.5, 5.5), standMat);
    farStand.position.set(0, 2.4, -(halfWid + 5.2));
    scene.add(farStand);

    const leftStand = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4.5, dims.width + 4), standMat);
    leftStand.position.set(-(halfLen + 5.2), 2.0, 0);
    scene.add(leftStand);

    const rightStand = new THREE.Mesh(new THREE.BoxGeometry(4.5, 4.5, dims.width + 4), standMat);
    rightStand.position.set(halfLen + 5.2, 2.0, 0);
    scene.add(rightStand);

    // Stadium Floodlight Pylons in 4 corners
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 });
    const lampMat = new THREE.MeshBasicMaterial({
      color: theme === 'champions_gold' ? 0xfef08a : theme === 'cyber_arena' ? 0x38bdf8 : 0xffffff,
    });
    const corners: [number, number][] = [
      [-halfLen - 3.2, -halfWid - 3.2],
      [halfLen + 3.2, -halfWid - 3.2],
      [-halfLen - 3.2, halfWid + 3.2],
      [halfLen + 3.2, halfWid + 3.2],
    ];
    for (const [cx, cz] of corners) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 12, 8), pylonMat);
      pole.position.set(cx, 6, cz);
      scene.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 0.7), lampMat);
      lamp.position.set(cx, 12.2, cz);
      lamp.lookAt(0, 0, 0);
      scene.add(lamp);
    }

    // Non-Intrusive Stadium Perimeter LED Sponsor Boards along far touchline
    const ledTex = createLedBoardTexture();
    const ledBoard = new THREE.Mesh(
      new THREE.BoxGeometry(dims.length, 1.05, 0.25),
      new THREE.MeshBasicMaterial({ map: ledTex })
    );
    ledBoard.position.set(0, 0.55, -(halfWid + 1.4));
    scene.add(ledBoard);

    // Sport-Specific 3D Goals / Hoops / Center Net
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const netMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.32,
      wireframe: true,
    });

    if (dims.hasGoals) {
      const goalW = sportId === 'football' || sportId === 'womens_football' ? 5.2 : 3.2;
      const goalH = sportId === 'football' || sportId === 'womens_football' ? 2.4 : 1.8;
      for (const side of [-1, 1]) {
        const gx = side * (halfLen - 0.15);
        const frame = new THREE.Group();
        const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, goalH, 8), whiteMat);
        postL.position.set(0, goalH / 2, -goalW / 2);
        const postR = postL.clone();
        postR.position.z = goalW / 2;
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, goalW, 8), whiteMat);
        bar.rotation.x = Math.PI / 2;
        bar.position.set(0, goalH, 0);
        const net = new THREE.Mesh(new THREE.BoxGeometry(1.3, goalH, goalW), netMat);
        net.position.set(side * 0.65, goalH / 2, 0);
        frame.add(postL, postR, bar, net);
        frame.position.x = gx;
        scene.add(frame);
      }
    }

    if (dims.hasHoops) {
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.4 });
      const boardMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.72,
      });
      for (const side of [-1, 1]) {
        const gx = side * (halfLen - 1.1);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 8), pylonMat);
        pole.position.set(gx + side * 0.7, 1.8, 0);
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 2.2), boardMat);
        board.position.set(gx, 3.4, 0);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 8, 20), rimMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(gx - side * 0.5, 3.05, 0);
        scene.add(pole, board, rim);
      }
    }

    if (dims.hasNetCenter) {
      const netH = sportId === 'volleyball' ? 2.6 : 1.25;
      const centerNet = new THREE.Mesh(
        new THREE.PlaneGeometry(dims.width + 0.8, netH, 16, 4),
        new THREE.MeshBasicMaterial({
          color: 0xf8fafc,
          wireframe: true,
          transparent: true,
          opacity: 0.65,
        })
      );
      centerNet.rotation.y = Math.PI / 2;
      centerNet.position.set(0, netH / 2 + (sportId === 'volleyball' ? 0.6 : 0), 0);
      scene.add(centerNet);
    }

    // Build 3D Animated Players for Home & Away
    interface PlayerMesh {
      group: THREE.Group;
      baseX: number;
      baseZ: number;
      isHome: boolean;
      phase: number;
    }
    const players: PlayerMesh[] = [];
    const baseOffsets = getFormationOffsets(dims.playersPerSide, halfLen, halfWid);

    const createPlayer = (colorHex: string, x: number, z: number, isHome: boolean, idx: number) => {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex),
        roughness: 0.45,
      });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
      const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity: 0.45,
      });

      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.68, 6, 10), bodyMat);
      torso.position.y = dims.isPool ? 0.25 : 0.85;
      torso.castShadow = true;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 10), skinMat);
      head.position.y = dims.isPool ? 0.82 : 1.56;
      head.castShadow = true;

      const shadowRing = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.52, 16), ringMat);
      shadowRing.rotation.x = -Math.PI / 2;
      shadowRing.position.y = 0.04;

      group.add(torso, head, shadowRing);
      group.position.set(x, 0, z);
      scene.add(group);
      players.push({ group, baseX: x, baseZ: z, isHome, phase: idx * 0.9 });
    };

    baseOffsets.forEach(([ox, oz], idx) => {
      createPlayer(homeColor, ox, oz, true, idx);
      createPlayer(awayColor, -ox, -oz, false, idx + 20);
    });

    // 3D Ball / Puck
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(dims.ballRadius, 16, 16),
      new THREE.MeshStandardMaterial({
        color: dims.ballColor,
        roughness: 0.3,
        emissive: dims.ballColor === 0x0f172a ? 0x000000 : 0x222222,
      })
    );
    ball.castShadow = true;
    ball.position.set(0, dims.ballRadius, 0);
    scene.add(ball);

    // Goal Celebration Flash Light
    const flashLight = new THREE.PointLight(0x38bdf8, 0, 50);
    flashLight.position.set(0, 10, 0);
    scene.add(flashLight);

    const ballTarget = new THREE.Vector3(0, dims.ballRadius, 0);
    const camTarget = new THREE.Vector3();
    const lookTarget = new THREE.Vector3(0, 0, 0);

    let rafId = 0;
    const animate = (timeMs: number) => {
      rafId = window.requestAnimationFrame(animate);
      const t = timeMs * 0.001;
      const cur = stateRef.current;

      // Scroll non-intrusive LED sponsor boards smoothly
      ledTex.offset.x = (t * 0.045) % 1;

      const ev = cur.latestEvent;
      const sinceEv = (timeMs - cur.eventPulseAt) / 1000;
      const isScorePulse = ev?.type === 'score' && sinceEv < 2.2;

      // Drive 3D ball choreography from live MatchEvent
      if (ev && ev.team !== 'neutral' && sinceEv < 2.4) {
        const dir = ev.team === 'home' ? 1 : -1;
        if (ev.type === 'score') {
          ballTarget.set(
            dir * (halfLen - 1.2),
            dims.hasHoops ? 3.1 : dims.hasNetCenter ? 2.4 : 1.4,
            Math.sin(t * 4) * 1.4
          );
          flashLight.intensity = Math.max(0, (2.2 - sinceEv) * 3.5);
          flashLight.color.set(ev.team === 'home' ? homeColor : awayColor);
        } else {
          ballTarget.set(
            dir * halfLen * 0.52,
            dims.hasNetCenter ? 3.2 : 1.1,
            Math.sin(t * 2.2) * (halfWid * 0.45)
          );
          flashLight.intensity *= 0.88;
        }
      } else {
        flashLight.intensity *= 0.9;
        // Organic live rally / midfield circulation between highlights
        const sweepX = Math.sin(t * 0.85) * (halfLen * 0.55);
        const sweepZ = Math.cos(t * 1.15) * (halfWid * 0.52);
        const arcY = dims.hasNetCenter
          ? Math.abs(Math.cos(t * 2.4)) * 3.8 + 0.8
          : dims.hasHoops
            ? Math.abs(Math.sin(t * 4.5)) * 1.6 + 0.5
            : dims.isIce
              ? dims.ballRadius
              : Math.abs(Math.sin(t * 2.2)) * 1.1 + dims.ballRadius;
        ballTarget.set(sweepX, arcY, sweepZ);
      }

      ball.position.lerp(ballTarget, cur.isPlaying ? 0.08 : 0.02);

      // Animate players with tactical formation shift (Attacking pushes upfield, Defensive drops!)
      const tacticShift =
        cur.userTactic === 'attacking'
          ? halfLen * 0.14
          : cur.userTactic === 'defensive'
            ? -halfLen * 0.12
            : 0;

      for (const p of players) {
        const isUserPlayer = p.isHome === userIsHome;
        const shift = isUserPlayer ? (p.isHome ? tacticShift : -tacticShift) : 0;
        const ballPullX = (ball.position.x - p.baseX) * (dims.hasNetCenter ? 0.08 : 0.24);
        const ballPullZ = (ball.position.z - p.baseZ) * 0.22;

        let targetX = p.baseX + shift + ballPullX + Math.sin(t * 1.8 + p.phase) * 0.7;
        const targetZ = p.baseZ + ballPullZ + Math.cos(t * 1.6 + p.phase) * 0.6;

        // Keep net-sport players on their own half
        if (dims.hasNetCenter) {
          targetX = p.isHome ? Math.min(-1.2, targetX) : Math.max(1.2, targetX);
        } else {
          targetX = Math.max(-halfLen + 1.2, Math.min(halfLen - 1.2, targetX));
        }

        p.group.position.x += (targetX - p.group.position.x) * 0.07;
        p.group.position.z +=
          (Math.max(-halfWid + 1, Math.min(halfWid - 1, targetZ)) - p.group.position.z) * 0.07;

        // Celebration hop on goal/score!
        const celebTeamMatch =
          isScorePulse && ((ev?.team === 'home' && p.isHome) || (ev?.team === 'away' && !p.isHome));
        p.group.position.y = celebTeamMatch
          ? Math.abs(Math.sin(t * 11 + p.phase)) * 0.85
          : Math.abs(Math.sin(t * 4.5 + p.phase)) * 0.08;
      }

      // Smooth Camera Mode Transitions
      if (cur.cameraMode === 'tactical') {
        camTarget.set(ball.position.x * 0.22, dims.length * 0.88, dims.width * 0.55);
      } else if (cur.cameraMode === 'endzone') {
        camTarget.set(-(halfLen + 11), dims.length * 0.34, ball.position.z * 0.35);
      } else {
        // Broadcast TV Angle following ball gently
        camTarget.set(ball.position.x * 0.38, dims.length * 0.48, dims.width * 0.92);
      }
      camera.position.lerp(camTarget, 0.05);
      lookTarget.lerp(new THREE.Vector3(ball.position.x * 0.4, 0.4, ball.position.z * 0.25), 0.07);
      camera.lookAt(lookTarget);

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      courtTex.dispose();
      ledTex.dispose();
      renderer.dispose();
    };
  }, [sportId, homeColor, awayColor, userIsHome, theme]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden rounded-xl" />;
};
