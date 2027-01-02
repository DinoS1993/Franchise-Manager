import * as THREE from 'three';
import type { AthleteRegion, ClubCrestConfig, ClubIdentity, ClubKitStyle, SportId } from '../../types/game';
import type { TrophyCategory } from '../../engine/trophies';

export interface ArticulatedAthleteRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftHand: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightHand: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  dispose: () => void;
}

const SKIN_BY_REGION: Record<AthleteRegion, string[]> = {
  africa: ['#6F4428', '#56331D', '#835133'],
  asia: ['#E7BE9B', '#DCAC85', '#EEC8A8'],
  north_america: ['#D5A17D', '#8C583A', '#EAC0A0'],
  south_america: ['#C98F68', '#A66D48', '#DFAC88'],
  western_europe: ['#EAC0A2', '#DFB08E', '#C98E6B'],
  balkans_east: ['#E9BF9F', '#DFB18F', '#F1CCB0'],
  oceania: ['#DCAB87', '#A56D49', '#EBC1A0'],
};

const HAIR_PALETTE = ['#151210', '#2B1F17', '#4B3222', '#6C4A2B', '#1E1A18', '#9B7647'];

export function pickAthleteAppearance(seed: string, region?: AthleteRegion): {
  skin: string;
  hair: string;
} {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const skinList = SKIN_BY_REGION[region || 'balkans_east'] || SKIN_BY_REGION.balkans_east;
  return {
    skin: skinList[hash % skinList.length],
    hair: HAIR_PALETTE[(hash >>> 3) % HAIR_PALETTE.length],
  };
}

export function resolveHomeKit(club: ClubIdentity): {
  kit: ClubKitStyle;
  sponsorText: string;
} {
  if (club.kits?.home) {
    return {
      kit: club.kits.home,
      sponsorText: club.kits.sponsorText || club.shortCode || 'FRANCHISE',
    };
  }
  return {
    kit: {
      primary: club.primaryColor || '#0EA5E9',
      secondary: club.secondaryColor || '#F59E0B',
      accent: '#FFFFFF',
      pattern: 'stripes',
    },
    sponsorText: club.shortCode || 'FRANCHISE',
  };
}

export function createKitJerseyTexture(
  kit: ClubKitStyle,
  clubShortCode: string,
  sponsorText: string,
  surname: string,
  jerseyNumber: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base primary color
  ctx.fillStyle = kit.primary;
  ctx.fillRect(0, 0, 512, 512);

  // Kit pattern
  ctx.fillStyle = kit.secondary;
  if (kit.pattern === 'stripes') {
    for (let x = 0; x < 512; x += 64) {
      ctx.fillRect(x, 0, 30, 512);
    }
  } else if (kit.pattern === 'hoops') {
    for (let y = 0; y < 512; y += 72) {
      ctx.fillRect(0, y, 512, 34);
    }
  } else if (kit.pattern === 'sash') {
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(-0.55);
    ctx.fillRect(-380, -45, 760, 90);
    ctx.restore();
  } else if (kit.pattern === 'chevron') {
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.lineTo(128, 220);
    ctx.lineTo(256, 120);
    ctx.lineTo(384, 220);
    ctx.lineTo(512, 120);
    ctx.lineTo(512, 190);
    ctx.lineTo(384, 290);
    ctx.lineTo(256, 190);
    ctx.lineTo(128, 290);
    ctx.lineTo(0, 190);
    ctx.closePath();
    ctx.fill();
  }

  // Collar trim
  ctx.fillStyle = kit.accent || '#FFFFFF';
  ctx.fillRect(0, 0, 512, 22);

  // Front half (center-left around x=128) — crest badge + sponsor
  ctx.fillStyle = '#0F172A';
  ctx.globalAlpha = 0.25;
  ctx.fillRect(40, 195, 176, 56);
  ctx.globalAlpha = 1;

  // Club badge on left chest
  ctx.fillStyle = kit.accent || '#FBBF24';
  ctx.beginPath();
  ctx.arc(178, 128, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((clubShortCode || 'FC').slice(0, 3).toUpperCase(), 178, 129);

  // Sponsor bar on chest
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText((sponsorText || 'APEX').slice(0, 10).toUpperCase(), 128, 224);

  // Back half (center-right around x=384) — surname + bold number
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0B1120';
  ctx.lineWidth = 6;
  const cleanSurname = (surname || 'STAR').toUpperCase().slice(0, 12);
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.strokeText(cleanSurname, 384, 138);
  ctx.fillText(cleanSurname, 384, 138);

  ctx.font = '900 132px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeText(String(jerseyNumber), 384, 286);
  ctx.fillText(String(jerseyNumber), 384, 286);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getCrestShapeSvgPath(shape: ClubCrestConfig['shape']): string {
  switch (shape) {
    case 'hexagon':
      return 'M50 5 L91 27 L91 78 L50 107 L9 78 L9 27 Z';
    case 'circle':
      return 'M50 7 A45 45 0 1 1 49.99 7 Z';
    case 'royal':
      return 'M14 14 Q32 22 50 7 Q68 22 86 14 L89 56 C89 82 69 98 50 107 C31 98 11 82 11 56 Z';
    case 'diamond':
      return 'M50 4 L92 48 L50 108 L8 48 Z';
    case 'vanguard':
      return 'M12 10 L50 20 L88 10 L92 52 C90 79 70 97 50 107 C30 97 10 79 8 52 Z';
    case 'classic':
    default:
      return 'M50 5 L90 18 V54 C90 80 71 97 50 107 C29 97 10 80 10 54 V18 Z';
  }
}

function getCrestFrameStroke(frame: ClubCrestConfig['frame']): string {
  switch (frame) {
    case 'platinum':
      return '#E2E8F0';
    case 'carbon':
      return '#38BDF8';
    case 'gold':
    default:
      return '#FDE047';
  }
}

function drawClubCrestOnCanvas(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  heightPx: number,
  primary: string,
  secondary: string,
  crest?: ClubCrestConfig,
  wallAspectComp = 0.903
): void {
  const cfg: ClubCrestConfig = crest ?? {
    shape: 'classic',
    pattern: 'stripes',
    icon: 'crown',
    frame: 'gold',
    accentColor: '#FDE047',
  };
  const scaleY = heightPx / 112;
  const scaleX = scaleY * wallAspectComp;
  const accent = cfg.accentColor || '#FDE047';
  const frameStroke = getCrestFrameStroke(cfg.frame);

  ctx.save();
  ctx.translate(centerX - 50 * scaleX, centerY - 56 * scaleY);
  ctx.scale(scaleX, scaleY);

  const shapePath =
    typeof Path2D !== 'undefined' ? new Path2D(getCrestShapeSvgPath(cfg.shape)) : null;

  // Clip & fill shield pattern
  ctx.save();
  if (shapePath) {
    ctx.clip(shapePath);
  } else {
    ctx.beginPath();
    ctx.rect(10, 6, 80, 100);
    ctx.clip();
  }

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 100, 112);

  ctx.fillStyle = secondary;
  switch (cfg.pattern) {
    case 'stripes':
      ctx.globalAlpha *= 0.92;
      ctx.fillRect(16, 0, 14, 112);
      ctx.fillRect(43, 0, 14, 112);
      ctx.fillRect(70, 0, 14, 112);
      break;
    case 'sash':
      ctx.beginPath();
      ctx.moveTo(-10, 95);
      ctx.lineTo(85, -10);
      ctx.lineTo(112, 12);
      ctx.lineTo(18, 118);
      ctx.closePath();
      ctx.fill();
      break;
    case 'half':
      ctx.fillRect(50, 0, 50, 112);
      break;
    case 'chevron':
      ctx.beginPath();
      ctx.moveTo(0, 34);
      ctx.lineTo(50, 62);
      ctx.lineTo(100, 34);
      ctx.lineTo(100, 56);
      ctx.lineTo(50, 84);
      ctx.lineTo(0, 56);
      ctx.closePath();
      ctx.fill();
      break;
    case 'quartered':
      ctx.fillRect(50, 0, 50, 56);
      ctx.fillRect(0, 56, 50, 56);
      break;
    case 'solid':
    default:
      ctx.globalAlpha *= 0.24;
      ctx.beginPath();
      ctx.arc(50, 40, 46, 0, Math.PI * 2);
      ctx.fill();
      break;
  }

  // Gloss top sheen
  const sheen = ctx.createLinearGradient(0, 0, 0, 60);
  sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 100, 60);
  ctx.restore();

  // Emblem icon (matching ClubShield.tsx)
  ctx.save();
  ctx.fillStyle = accent;
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (typeof Path2D !== 'undefined') {
    if (cfg.icon === 'crown') {
      const p = new Path2D('M27 56 L31 36 L42 45 L50 30 L58 45 L69 36 L73 56 Z M28 59 H72 V65 H28 Z');
      ctx.fill(p);
      ctx.stroke(p);
    } else if (cfg.icon === 'wings') {
      const p = new Path2D(
        'M50 54 L20 36 L27 48 L18 50 L31 59 L25 64 L46 63 Z M50 54 L80 36 L73 48 L82 50 L69 59 L75 64 L54 63 Z M50 30 L55 45 L50 61 L45 45 Z'
      );
      ctx.fill(p);
      ctx.stroke(p);
    } else if (cfg.icon === 'bolt') {
      const p = new Path2D('M56 26 L31 57 L48 57 L42 81 L69 49 L52 49 Z');
      ctx.fill(p);
      ctx.stroke(p);
    } else if (cfg.icon === 'flame') {
      const p = new Path2D(
        'M50 26 C59 38 67 46 64 60 C62 68 56 73 50 74 C42 73 35 66 36 56 C37 48 43 43 45 38 C47 42 49 43 50 26 Z'
      );
      ctx.fill(p);
      ctx.stroke(p);
    } else if (cfg.icon === 'trophy') {
      const p = new Path2D(
        'M34 30 H66 V44 C66 54 59 60 50 61 C41 60 34 54 34 44 Z M46 61 H54 V69 H62 V74 H38 V69 H46 Z'
      );
      ctx.fill(p);
      ctx.stroke(p);
    } else if (cfg.icon === 'swords') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(30, 32);
      ctx.lineTo(70, 72);
      ctx.moveTo(70, 32);
      ctx.lineTo(30, 72);
      ctx.stroke();
      ctx.fillStyle = '#020617';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(50, 52, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (cfg.icon === 'laurel') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.stroke(new Path2D('M35 69 C23 60 23 41 36 31 M65 69 C77 60 77 41 64 31'));
      const star = new Path2D('M50 32 L54 42 L64 42 L56 48 L59 58 L50 52 L41 58 L44 48 L36 42 L46 42 Z');
      ctx.fill(star);
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 2;
      ctx.stroke(star);
    } else {
      const star = new Path2D('M50 28 L57 44 L74 45 L61 56 L65 73 L50 64 L35 73 L39 56 L26 45 L43 44 Z');
      ctx.fill(star);
      ctx.stroke(star);
    }
  }
  ctx.restore();

  // Metallic outer shield border
  if (shapePath) {
    ctx.strokeStyle = frameStroke;
    ctx.lineWidth = 5.5;
    ctx.stroke(shapePath);
  }
  ctx.restore();
}

export function createSponsorWallTexture(
  clubName: string,
  shortCode: string,
  primary: string,
  secondary: string,
  bannerText: string,
  crest?: ClubCrestConfig
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich broadcast dark-navy backdrop with subtle studio center glow
  const grad = ctx.createLinearGradient(0, 0, 1024, 512);
  grad.addColorStop(0, '#060C1A');
  grad.addColorStop(0.5, '#101D36');
  grad.addColorStop(1, '#060C1A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  const spot = ctx.createRadialGradient(512, 230, 30, 512, 240, 480);
  spot.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
  spot.addColorStop(0.55, 'rgba(15, 23, 42, 0.04)');
  spot.addColorStop(1, 'rgba(2, 6, 23, 0.35)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle diagonal club accent stripes
  ctx.fillStyle = primary;
  ctx.globalAlpha = 0.13;
  for (let i = -2; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 190, 0);
    ctx.lineTo(i * 190 + 68, 0);
    ctx.lineTo(i * 190 - 92, 512);
    ctx.lineTo(i * 190 - 160, 512);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Full club name + custom partner label (never fall back to the 3-letter shortCode!)
  const fullClubUpper = (clubName || 'AC VALEN').trim().toUpperCase().slice(0, 22);
  const cleanBanner = (bannerText || '').trim().toUpperCase();
  const shortUpper = (shortCode || '').trim().toUpperCase();
  const hasDistinctSponsor =
    cleanBanner.length > 0 &&
    cleanBanner !== shortUpper &&
    cleanBanner !== fullClubUpper &&
    cleanBanner !== 'FRANCHISE';
  const partnerLabels = hasDistinctSponsor
    ? [cleanBanner.slice(0, 18), 'FRANCHISE PRO']
    : ['OFFICIAL PRESENTATION', 'FRANCHISE PRO'];

  // Fit club name cleanly inside each lockup tile
  let clubFontSize = 21;
  ctx.font = `900 ${clubFontSize}px system-ui, -apple-system, sans-serif`;
  while (clubFontSize > 13 && ctx.measureText(fullClubUpper).width > 158) {
    clubFontSize -= 1;
    ctx.font = `900 ${clubFontSize}px system-ui, -apple-system, sans-serif`;
  }
  const clubTextWidth = ctx.measureText(fullClubUpper).width;

  // Staggered 5x4 broadcast step-and-repeat grid: [Club Logo + Full Club Name] alternating with Partner lockups
  ctx.textBaseline = 'middle';
  const cols = 4;
  const rows = 5;
  const colStep = 248;
  const rowStep = 92;

  for (let row = 0; row < rows; row++) {
    const rowOffset = row % 2 === 0 ? 0 : 72;
    for (let col = 0; col < cols; col++) {
      const cx = 112 + col * colStep + rowOffset;
      if (cx > 985) continue;
      const cy = 68 + row * rowStep;
      const isClubTile = (row + col) % 2 === 0;

      if (isClubTile) {
        const crestH = 38;
        const crestW = crestH * (100 / 112) * 0.903;
        const gap = 10;
        const totalW = crestW + gap + clubTextWidth;
        const startX = cx - totalW / 2;

        ctx.save();
        ctx.globalAlpha = 0.88;
        drawClubCrestOnCanvas(ctx, startX + crestW / 2, cy, crestH, primary, secondary, crest);
        ctx.restore();

        ctx.textAlign = 'left';
        ctx.font = `900 ${clubFontSize}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
        ctx.fillText(fullClubUpper, startX + crestW + gap, cy + 1);
      } else {
        const partnerLabel = partnerLabels[(row + Math.floor(col / 2)) % partnerLabels.length];
        ctx.textAlign = 'center';
        ctx.font = '800 15px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = 'rgba(251, 191, 36, 0.34)';
        ctx.fillText(partnerLabel, cx, cy);

        // Subtle club-color hairline under partner wordmark
        ctx.fillStyle = primary;
        ctx.globalAlpha = 0.45;
        ctx.fillRect(cx - 28, cy + 14, 56, 2);
        ctx.globalAlpha = 1;
      }
    }
  }

  // Top & bottom glowing club bars
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillStyle = secondary;
  ctx.fillRect(0, 14, 1024, 6);
  ctx.fillStyle = primary;
  ctx.fillRect(0, 496, 1024, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createStadiumTurfTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0F4D2A';
  ctx.fillRect(0, 0, 1024, 1024);

  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#145A32' : '#0E4625';
    ctx.fillRect(0, (1024 / 12) * i, 1024, 1024 / 12);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(512, 512, 180, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 512);
  ctx.lineTo(1024, 512);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createArticulatedAthlete(options: {
  kit: ClubKitStyle;
  clubShortCode: string;
  sponsorText: string;
  surname: string;
  jerseyNumber: number;
  skinColor: string;
  hairColor: string;
  isCaptain?: boolean;
  formalSuit?: boolean;
  scale?: number;
}): ArticulatedAthleteRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const s = options.scale ?? 1;
  root.scale.setScalar(s);

  const skinMat = track(
    new THREE.MeshStandardMaterial({
      color: options.skinColor,
      roughness: 0.62,
      metalness: 0.04,
    })
  );
  const hairMat = track(
    new THREE.MeshStandardMaterial({
      color: options.hairColor,
      roughness: 0.82,
    })
  );

  let torsoMat: THREE.MeshStandardMaterial;
  let sleeveMat: THREE.MeshStandardMaterial;
  let shortsMat: THREE.MeshStandardMaterial;
  let sockMat: THREE.MeshStandardMaterial;

  if (options.formalSuit) {
    torsoMat = track(new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.55, metalness: 0.1 }));
    sleeveMat = torsoMat;
    shortsMat = track(new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.6 }));
    sockMat = track(new THREE.MeshStandardMaterial({ color: '#0B0F1A', roughness: 0.5 }));
  } else {
    const jerseyTex = track(
      createKitJerseyTexture(
        options.kit,
        options.clubShortCode,
        options.sponsorText,
        options.surname,
        options.jerseyNumber
      )
    );
    torsoMat = track(
      new THREE.MeshStandardMaterial({
        map: jerseyTex,
        roughness: 0.52,
        metalness: 0.08,
      })
    );
    sleeveMat = track(
      new THREE.MeshStandardMaterial({
        color: options.kit.primary,
        roughness: 0.52,
      })
    );
    shortsMat = track(
      new THREE.MeshStandardMaterial({
        color: options.kit.secondary || '#0F172A',
        roughness: 0.62,
      })
    );
    sockMat = track(
      new THREE.MeshStandardMaterial({
        color: options.kit.primary,
        roughness: 0.72,
      })
    );
  }

  const bootMat = track(new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.35, metalness: 0.2 }));
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: options.kit.accent || '#FBBF24',
      roughness: 0.35,
      metalness: 0.35,
    })
  );

  // Hips / pelvis root at y = 0.94
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  const pelvis = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 0.26, 16)), shortsMat);
  pelvis.scale.set(1.12, 1, 0.78);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Torso group
  const torso = new THREE.Group();
  torso.position.y = 0.12;
  hips.add(torso);

  const chest = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.18, 0.56, 20)), torsoMat);
  chest.scale.set(1.16, 1, 0.74);
  chest.position.y = 0.28;
  chest.rotation.y = -Math.PI / 2; // Put front of texture facing +Z
  chest.castShadow = true;
  torso.add(chest);

  if (options.formalSuit) {
    // Crisp white shirt V + club-colored tie
    const shirt = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.11, 0.28, 4)),
      track(new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.5 }))
    );
    shirt.rotation.z = Math.PI;
    shirt.position.set(0, 0.42, 0.14);
    torso.add(shirt);

    const tie = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.055, 0.28, 0.03)),
      track(new THREE.MeshStandardMaterial({ color: options.kit.primary, roughness: 0.35 }))
    );
    tie.position.set(0, 0.38, 0.175);
    torso.add(tie);
  }

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.58;
  torso.add(headPivot);

  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.072, 0.088, 0.12, 12)), skinMat);
  neck.position.y = 0.05;
  headPivot.add(neck);

  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.165, 20, 18)), skinMat);
  head.scale.set(0.92, 1.08, 0.96);
  head.position.y = 0.21;
  head.castShadow = true;
  headPivot.add(head);

  const hair = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.175, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    hairMat
  );
  hair.scale.set(0.94, 1.04, 1.02);
  hair.position.set(0, 0.23, -0.01);
  headPivot.add(hair);

  // Subtle stylized eyes & brows so face reads toward camera
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: '#0F172A' }));
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.017, 8, 8)), eyeMat);
    eye.position.set(side * 0.055, 0.22, 0.145);
    headPivot.add(eye);
  }

  // Articulated Arms: Shoulder -> UpperArm -> Elbow -> Forearm -> Hand
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.3, 0.49, 0);
    torso.add(shoulder);

    const deltoid = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 12, 10)), sleeveMat);
    shoulder.add(deltoid);

    const upperArm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.06, 0.21, 6, 10)),
      options.formalSuit ? sleeveMat : skinMat
    );
    upperArm.position.y = -0.15;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    if (!options.formalSuit) {
      const sleeve = new THREE.Mesh(track(new THREE.CylinderGeometry(0.072, 0.066, 0.16, 12)), sleeveMat);
      sleeve.position.y = -0.07;
      shoulder.add(sleeve);
    }

    // Captain armband on left bicep
    if (options.isCaptain && side === -1 && !options.formalSuit) {
      const band = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.068, 0.068, 0.065, 12)),
        track(new THREE.MeshStandardMaterial({ color: '#FBBF24', emissive: '#F59E0B', emissiveIntensity: 0.45 }))
      );
      band.position.y = -0.18;
      shoulder.add(band);
    }

    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.052, 0.2, 6, 10)),
      options.formalSuit ? sleeveMat : skinMat
    );
    forearm.position.y = -0.13;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.position.y = -0.27;
    elbow.add(hand);

    const palm = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 10, 8)), skinMat);
    hand.add(palm);

    return { shoulder, elbow, hand };
  };

  const leftA = buildArm(-1);
  const rightA = buildArm(1);

  // Articulated Legs: Hip -> Thigh -> Knee -> Shin -> Boot
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, -0.08, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.082, 0.26, 6, 10)),
      options.formalSuit ? shortsMat : skinMat
    );
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    if (!options.formalSuit) {
      const shortLeg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.088, 0.22, 12)), shortsMat);
      shortLeg.position.y = -0.1;
      hip.add(shortLeg);
    }

    const knee = new THREE.Group();
    knee.position.y = -0.39;
    hip.add(knee);

    const shin = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.064, 0.28, 6, 10)),
      options.formalSuit ? shortsMat : sockMat
    );
    shin.position.y = -0.19;
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.085, 0.24)), bootMat);
    boot.position.set(0, -0.39, 0.055);
    boot.castShadow = true;
    knee.add(boot);

    if (!options.formalSuit) {
      const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.115, 0.025, 0.16)), accentMat);
      stripe.position.set(0, -0.38, 0.04);
      knee.add(stripe);
    }

    return { hip, knee };
  };

  const leftL = buildLeg(-1);
  const rightL = buildLeg(1);

  return {
    root,
    hips,
    torso,
    headPivot,
    leftShoulder: leftA.shoulder,
    leftElbow: leftA.elbow,
    leftHand: leftA.hand,
    rightShoulder: rightA.shoulder,
    rightElbow: rightA.elbow,
    rightHand: rightA.hand,
    leftHip: leftL.hip,
    leftKnee: leftL.knee,
    rightHip: rightL.hip,
    rightKnee: rightL.knee,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Sculpted PBR Golden Championship Trophy (chalice + twin curved handles + marble plinth).
 */
export function create3DTrophyMesh(category: TrophyCategory): THREE.Group {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshStandardMaterial({
    color: category === 'legend' ? '#FDE047' : '#FBBF24',
    metalness: 0.94,
    roughness: 0.14,
    emissive: '#78350F',
    emissiveIntensity: 0.14,
  });
  const silverTrimMat = new THREE.MeshStandardMaterial({
    color: '#F8FAFC',
    metalness: 0.92,
    roughness: 0.18,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    metalness: 0.25,
    roughness: 0.22,
  });

  // Plinth base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.12, 24), marbleMat);
  base.position.y = 0.06;
  base.castShadow = true;
  group.add(base);

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.02), goldMat);
  plaque.position.set(0, 0.06, 0.17);
  group.add(plaque);

  // Lathe-turned chalice profile
  const pts: THREE.Vector2[] =
    category === 'cup'
      ? [
          new THREE.Vector2(0.0, 0.12),
          new THREE.Vector2(0.12, 0.12),
          new THREE.Vector2(0.065, 0.18),
          new THREE.Vector2(0.048, 0.34),
          new THREE.Vector2(0.14, 0.44),
          new THREE.Vector2(0.24, 0.62),
          new THREE.Vector2(0.26, 0.78),
          new THREE.Vector2(0.23, 0.8),
          new THREE.Vector2(0.2, 0.62),
          new THREE.Vector2(0.0, 0.42),
        ]
      : [
          new THREE.Vector2(0.0, 0.12),
          new THREE.Vector2(0.13, 0.12),
          new THREE.Vector2(0.075, 0.2),
          new THREE.Vector2(0.055, 0.36),
          new THREE.Vector2(0.15, 0.46),
          new THREE.Vector2(0.22, 0.64),
          new THREE.Vector2(0.25, 0.82),
          new THREE.Vector2(0.22, 0.84),
          new THREE.Vector2(0.18, 0.66),
          new THREE.Vector2(0.0, 0.46),
        ];

  const chalice = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), goldMat);
  chalice.castShadow = true;
  group.add(chalice);

  // Silver decorative band
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.015, 10, 28), silverTrimMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.62;
  group.add(ring);

  // Twin sweeping trophy handles (where the captain grips!)
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.022, 10, 24, Math.PI * 1.15),
      goldMat
    );
    handle.position.set(side * 0.22, 0.6, 0);
    handle.rotation.z = side === -1 ? Math.PI * 0.44 : -Math.PI * 0.56;
    handle.castShadow = true;
    group.add(handle);
  }

  // Crown finial for League / Legend trophies
  if (category !== 'cup') {
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), silverTrimMat);
    crown.position.y = 0.88;
    group.add(crown);
  }

  return group;
}

/**
 * Stretched 3D Club Match Jersey held up by player & manager during the official signing photo-op.
 */
export function createDisplayJerseyMesh(
  kit: ClubKitStyle,
  clubShortCode: string,
  sponsorText: string,
  surname: string,
  jerseyNumber: number
): THREE.Group {
  const group = new THREE.Group();

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = kit.primary;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = kit.secondary;
  if (kit.pattern === 'stripes') {
    for (let x = 24; x < 512; x += 72) ctx.fillRect(x, 0, 34, 512);
  } else if (kit.pattern === 'hoops') {
    for (let y = 24; y < 512; y += 76) ctx.fillRect(0, y, 512, 34);
  } else if (kit.pattern === 'sash') {
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(-0.62);
    ctx.fillRect(-400, -48, 800, 96);
    ctx.restore();
  } else if (kit.pattern === 'chevron') {
    ctx.beginPath();
    ctx.moveTo(0, 110);
    ctx.lineTo(256, 250);
    ctx.lineTo(512, 110);
    ctx.lineTo(512, 190);
    ctx.lineTo(256, 330);
    ctx.lineTo(0, 190);
    ctx.closePath();
    ctx.fill();
  }

  // Collar
  ctx.fillStyle = kit.accent || '#FFFFFF';
  ctx.beginPath();
  ctx.arc(256, 10, 68, 0, Math.PI);
  ctx.fill();

  // Surname & big bold squad number on display side
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#090D1A';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 10;
  ctx.font = '900 44px system-ui, sans-serif';
  const cleanSurname = (surname || 'STAR').toUpperCase().slice(0, 13);
  ctx.strokeText(cleanSurname, 256, 126);
  ctx.fillText(cleanSurname, 256, 126);

  ctx.font = '900 198px system-ui, sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeText(String(jerseyNumber), 256, 315);
  ctx.fillText(String(jerseyNumber), 256, 315);

  // Small club tag at hem
  ctx.fillStyle = kit.accent || '#FBBF24';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(`${(clubShortCode || 'FC').toUpperCase()} · ${(sponsorText || 'OFFICIAL').toUpperCase().slice(0, 12)}`, 256, 464);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const jerseyMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.45,
    metalness: 0.08,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: kit.primary,
    roughness: 0.5,
  });

  // Main shirt torso panel
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.78, 0.055), jerseyMat);
  body.castShadow = true;
  group.add(body);

  // Left & Right sleeves angled outward
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.055), sleeveMat);
    sleeve.position.set(side * 0.41, 0.25, 0);
    sleeve.rotation.z = side * -0.28;
    sleeve.castShadow = true;
    group.add(sleeve);
  }

  return group;
}

/**
 * Sport-specific 3D match ball / puck for the Star Signing skill showcase act.
 */
export function create3DSportBall(sportId: SportId): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (sportId === 'basketball') {
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(256, 64);
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 64, 46, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(192, 64, 46, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();
  } else if (sportId === 'volleyball') {
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(0, 0, 86, 128);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(172, 0, 84, 128);
  } else if (sportId === 'tennis') {
    ctx.fillStyle = '#BEF264';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(64, 64, 44, -1.1, 1.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(192, 64, 44, Math.PI - 1.1, Math.PI + 1.1);
    ctx.stroke();
  } else if (sportId === 'water_polo') {
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 4;
    for (let x = 24; x < 256; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }
  } else if (sportId === 'handball') {
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#1E293B';
    for (let x = 0; x < 256; x += 48) {
      ctx.fillRect(x, 22, 22, 28);
      ctx.fillRect(x + 22, 74, 22, 28);
    }
  } else {
    // Classic white & black-pentagon football
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#0F172A';
    const spots = [
      [32, 32],
      [96, 86],
      [160, 32],
      [224, 86],
      [64, 96],
      [192, 96],
      [128, 30],
    ];
    for (const [cx, cy] of spots) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  if (sportId === 'ice_hockey') {
    const puck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.3, metalness: 0.2 })
    );
    puck.castShadow = true;
    return puck;
  }

  const radius = sportId === 'basketball' ? 0.18 : sportId === 'tennis' ? 0.095 : 0.155;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 20),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.08 })
  );
  ball.castShadow = true;
  return ball;
}
