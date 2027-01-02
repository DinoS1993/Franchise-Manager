import React, { useEffect, useMemo, useRef } from 'react';
import { Radio, Sparkles } from 'lucide-react';
import { getFormationPreset } from '../../engine/tactics';
import { clampGoaliePosition2D, getSportGoalieZone2D } from '../../three/goalieZone';
import type { Athlete, ClubKitStyle, MatchEvent, SportId, TacticStyle } from '../../types/game';
import { getSportVenueBackdrop } from '../../utils/venueArt';
import { AthletePortrait } from '../shared/AthletePortrait';

interface MatchBroadcastViewProps {
  sportId: SportId;
  homeColor: string;
  awayColor: string;
  userKit?: ClubKitStyle | null;
  homeTeamName: string;
  awayTeamName: string;
  userIsHome: boolean;
  userTactic: TacticStyle;
  userFormation?: string;
  userStarters: Athlete[];
  latestEvent: MatchEvent | null;
  sidesSwapped?: boolean;
  isPlaying: boolean;
  isFinished: boolean;
  playbackSpeed?: number;
}

interface SimDot {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  isHome: boolean;
  jersey: number;
  name: string;
  condition: number;
  phase: number;
}

function getPlayersPerSide(sportId: SportId): number {
  switch (sportId) {
    case 'basketball':
      return 5;
    case 'volleyball':
    case 'ice_hockey':
      return 6;
    case 'handball':
    case 'water_polo':
      return 7;
    case 'tennis':
      return 2;
    default:
      return 11;
  }
}

function drawSportSurface(
  ctx: CanvasRenderingContext2D,
  sportId: SportId,
  w: number,
  h: number,
  homeColor: string
) {
  const pad = 28;
  const fw = w - pad * 2;
  const fh = h - pad * 2;

  ctx.clearRect(0, 0, w, h);

  if (sportId === 'basketball') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#B9783C');
    grad.addColorStop(0.5, '#CE8E4F');
    grad.addColorStop(1, '#A96B33');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) {
      ctx.fillStyle = y % 24 === 0 ? 'rgba(92,45,12,0.12)' : 'rgba(255,235,205,0.06)';
      ctx.fillRect(0, y, w, 10);
    }
    ctx.fillStyle = homeColor;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(pad, h * 0.32, fw * 0.17, fh * 0.36);
    ctx.fillRect(w - pad - fw * 0.17, h * 0.32, fw * 0.17, fh * 0.36);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, fh * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(pad, pad, fw, fh);
    ctx.beginPath();
    ctx.moveTo(w / 2, pad);
    ctx.lineTo(w / 2, h - pad);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, fh * 0.15, 0, Math.PI * 2);
    ctx.stroke();
    // 3PT Arcs
    ctx.beginPath();
    ctx.arc(pad + 42, h / 2, fh * 0.4, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - pad - 42, h / 2, fh * 0.4, Math.PI * 0.58, Math.PI * 1.42);
    ctx.stroke();
  } else if (sportId === 'water_polo') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0369A1');
    grad.addColorStop(0.5, '#0EA5E9');
    grad.addColorStop(1, '#0284C7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(224,242,254,0.22)';
    ctx.lineWidth = 2;
    for (let x = pad; x < w - pad; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, pad);
      ctx.lineTo(x + 14, h - pad);
      ctx.stroke();
    }
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(pad, pad, fw, fh);
    ctx.strokeStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(pad + fw * 0.2, pad);
    ctx.lineTo(pad + fw * 0.2, h - pad);
    ctx.moveTo(w - pad - fw * 0.2, pad);
    ctx.lineTo(w - pad - fw * 0.2, h - pad);
    ctx.stroke();
    ctx.strokeStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(pad + fw * 0.08, pad);
    ctx.lineTo(pad + fw * 0.08, h - pad);
    ctx.moveTo(w - pad - fw * 0.08, pad);
    ctx.lineTo(w - pad - fw * 0.08, h - pad);
    ctx.stroke();
  } else if (sportId === 'ice_hockey') {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.6);
    grad.addColorStop(0, '#F1F5F9');
    grad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(pad + fw * 0.33, pad);
    ctx.lineTo(pad + fw * 0.33, h - pad);
    ctx.moveTo(pad + fw * 0.67, pad);
    ctx.lineTo(pad + fw * 0.67, h - pad);
    ctx.stroke();
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w / 2, pad);
    ctx.lineTo(w / 2, h - pad);
    ctx.stroke();
    // Red goal lines, behind-line goal cages, and painted blue goal creases facing center ice
    const goalLineX = pad + 44; // aligns with sim pad(34) + goalLineInset(38) = 72px
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(goalLineX, pad);
    ctx.lineTo(goalLineX, h - pad);
    ctx.moveTo(w - goalLineX, pad);
    ctx.lineTo(w - goalLineX, h - pad);
    ctx.stroke();
    // Blue semi-circular goal creases extending toward center ice
    ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(goalLineX, h / 2, 18, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w - goalLineX, h / 2, 18, Math.PI / 2, Math.PI * 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Goal nets tucked strictly behind the red goal lines
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = 2;
    ctx.fillRect(goalLineX - 12, h / 2 - 14, 12, 28);
    ctx.strokeRect(goalLineX - 12, h / 2 - 14, 12, 28);
    ctx.fillRect(w - goalLineX, h / 2 - 14, 12, 28);
    ctx.strokeRect(w - goalLineX, h / 2 - 14, 12, 28);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#0F172A';
    ctx.strokeRect(pad, pad, fw, fh);
    ctx.strokeStyle = '#1D4ED8';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, fh * 0.16, 0, Math.PI * 2);
    ctx.stroke();
  } else if (sportId === 'tennis') {
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(pad + 20, pad + 12, fw - 40, fh - 24);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(pad + 20, pad + 12, fw - 40, fh - 24);
    ctx.strokeRect(pad + 20, pad + 42, fw - 40, fh - 84);
    ctx.beginPath();
    ctx.moveTo(w / 2, pad + 6);
    ctx.lineTo(w / 2, h - pad - 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.28, pad + 42);
    ctx.lineTo(w * 0.28, h - pad - 42);
    ctx.moveTo(w * 0.72, pad + 42);
    ctx.lineTo(w * 0.72, h - pad - 42);
    ctx.moveTo(w * 0.28, h / 2);
    ctx.lineTo(w * 0.72, h / 2);
    ctx.stroke();
  } else if (sportId === 'volleyball' || sportId === 'handball') {
    ctx.fillStyle = '#0F4C81';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = sportId === 'volleyball' ? '#E07A38' : '#0284C7';
    ctx.fillRect(pad, pad, fw, fh);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(pad, pad, fw, fh);
    ctx.beginPath();
    ctx.moveTo(w / 2, pad);
    ctx.lineTo(w / 2, h - pad);
    ctx.stroke();
    if (sportId === 'handball') {
      ctx.beginPath();
      ctx.arc(pad, h / 2, fh * 0.32, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w - pad, h / 2, fh * 0.32, Math.PI / 2, Math.PI * 1.5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(w / 2 - fw * 0.16, pad);
      ctx.lineTo(w / 2 - fw * 0.16, h - pad);
      ctx.moveTo(w / 2 + fw * 0.16, pad);
      ctx.lineTo(w / 2 + fw * 0.16, h - pad);
      ctx.stroke();
    }
  } else {
    // Football / Women's Football: Broadcast Stadium Mow Stripes
    const stripes = 14;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#156C3D' : '#1A8048';
      ctx.fillRect(i * sw, 0, sw + 1, h);
    }
    // Subtle floodlight sheen across midfield
    const sheen = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * 0.55);
    sheen.addColorStop(0, 'rgba(255,255,255,0.11)');
    sheen.addColorStop(1, 'rgba(2,6,23,0.22)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(pad, pad, fw, fh);
    ctx.beginPath();
    ctx.moveTo(w / 2, pad);
    ctx.lineTo(w / 2, h - pad);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, fh * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    // Penalty boxes
    ctx.strokeRect(pad, h * 0.22, fw * 0.15, fh * 0.56);
    ctx.strokeRect(w - pad - fw * 0.15, h * 0.22, fw * 0.15, fh * 0.56);
    ctx.strokeRect(pad, h * 0.36, fw * 0.055, fh * 0.28);
    ctx.strokeRect(w - pad - fw * 0.055, h * 0.36, fw * 0.055, fh * 0.28);
  }
}

/**
 * Football Manager + Sky Sports Broadcast Tactical 2.5D Match Engine.
 * Combines real photorealistic venue photography with a smooth 60fps tactical camera,
 * neon passing/shot trails, numbered athlete discs (zero blocky polygons!), and
 * photorealistic scorer cut-in cards on big moments.
 */
export const MatchBroadcastView: React.FC<MatchBroadcastViewProps> = ({
  sportId,
  homeColor,
  awayColor,
  userKit,
  homeTeamName,
  awayTeamName,
  userIsHome,
  userTactic,
  userFormation,
  userStarters,
  latestEvent,
  sidesSwapped = false,
  isPlaying,
  isFinished,
  playbackSpeed = 1,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const backdrop = useMemo(() => getSportVenueBackdrop(sportId), [sportId]);

  const startersRef = useRef(userStarters);
  startersRef.current = userStarters;

  // Extract primitive kit fields so unmemoized parent objects NEVER tear down the RAF loop!
  const kitPattern = userKit?.pattern ?? 'solid';
  const kitSecondary = userKit?.secondary ?? '#F59E0B';

  const stateRef = useRef({
    userTactic,
    userFormation,
    playbackSpeed,
    latestEvent,
    sidesSwapped,
    isPlaying,
    eventPulseAt: 0,
    lastEventId: '',
  });
  stateRef.current.userTactic = userTactic;
  stateRef.current.userFormation = userFormation;
  stateRef.current.playbackSpeed = playbackSpeed;
  stateRef.current.sidesSwapped = sidesSwapped;
  stateRef.current.isPlaying = isPlaying;
  if (latestEvent && latestEvent.id !== stateRef.current.lastEventId) {
    stateRef.current.lastEventId = latestEvent.id;
    stateRef.current.latestEvent = latestEvent;
    stateRef.current.eventPulseAt = performance.now();
  }

  // Match scorer athlete for photorealistic broadcast cut-in card
  const highlightScorer = useMemo(() => {
    if (!latestEvent || latestEvent.type !== 'score') return null;
    if (latestEvent.actorName) {
      const found = userStarters.find((a) =>
        latestEvent.actorName!.toLowerCase().includes(a.name.split(' ').slice(-1)[0].toLowerCase())
      );
      if (found) return found;
    }
    return userStarters[0] ?? null;
  }, [latestEvent, userStarters]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 880;
    const H = 480;
    canvas.width = W;
    canvas.height = H;

    // Pre-render static pitch/court ONCE onto an offscreen canvas for rock-solid 60fps!
    const pitchCache = document.createElement('canvas');
    pitchCache.width = W;
    pitchCache.height = H;
    const pitchCtx = pitchCache.getContext('2d');
    if (pitchCtx) {
      drawSportSurface(pitchCtx, sportId, W, H, homeColor);
    }

    // Pre-bake glossy athlete disc sprites (with kit pattern) ONCE so renderFrame avoids
    // 22 radial gradients + 22 save/clip/restore passes every single frame!
    const DISC_SPRITE_SIZE = 32;
    const DISC_HALF = DISC_SPRITE_SIZE / 2;
    const bakeDiscSprite = (
      col: string,
      pattern: ClubKitStyle['pattern'] | 'solid',
      secondary: string
    ): HTMLCanvasElement => {
      const spr = document.createElement('canvas');
      spr.width = DISC_SPRITE_SIZE;
      spr.height = DISC_SPRITE_SIZE;
      const sctx = spr.getContext('2d');
      if (!sctx) return spr;
      const cx = DISC_HALF;
      const cy = DISC_HALF;

      const discGrad = sctx.createRadialGradient(cx - 3, cy - 4, 2, cx, cy, 12);
      discGrad.addColorStop(0, '#FFFFFF');
      discGrad.addColorStop(0.28, col);
      discGrad.addColorStop(1, '#0F172A');
      sctx.fillStyle = discGrad;
      sctx.beginPath();
      sctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
      sctx.fill();

      if (pattern !== 'solid') {
        sctx.save();
        sctx.beginPath();
        sctx.arc(cx, cy, 11.2, 0, Math.PI * 2);
        sctx.clip();
        sctx.fillStyle = secondary;
        sctx.globalAlpha = 0.72;
        if (pattern === 'stripes') {
          sctx.fillRect(cx - 7, cy - 12, 3.2, 24);
          sctx.fillRect(cx - 1.6, cy - 12, 3.2, 24);
          sctx.fillRect(cx + 3.8, cy - 12, 3.2, 24);
        } else if (pattern === 'hoops') {
          sctx.fillRect(cx - 12, cy - 6.5, 24, 3.2);
          sctx.fillRect(cx - 12, cy + 2.5, 24, 3.2);
        } else if (pattern === 'sash') {
          sctx.beginPath();
          sctx.moveTo(cx - 11, cy - 9);
          sctx.lineTo(cx - 5, cy - 12);
          sctx.lineTo(cx + 12, cy + 8);
          sctx.lineTo(cx + 6, cy + 12);
          sctx.closePath();
          sctx.fill();
        } else if (pattern === 'chevron') {
          sctx.beginPath();
          sctx.moveTo(cx - 12, cy - 4);
          sctx.lineTo(cx, cy + 4);
          sctx.lineTo(cx + 12, cy - 4);
          sctx.lineTo(cx + 12, cy);
          sctx.lineTo(cx, cy + 8);
          sctx.lineTo(cx - 12, cy);
          sctx.closePath();
          sctx.fill();
        }
        sctx.restore();
      }
      return spr;
    };

    const homeDiscSprite = bakeDiscSprite(
      homeColor,
      userIsHome ? kitPattern : 'solid',
      kitSecondary
    );
    const awayDiscSprite = bakeDiscSprite(
      awayColor,
      !userIsHome ? kitPattern : 'solid',
      kitSecondary
    );
    const homeLiberoSprite = bakeDiscSprite('#F8FAFC', 'solid', kitSecondary);
    const awayLiberoSprite = bakeDiscSprite('#1E293B', 'solid', kitSecondary);
    const nameWidthCache = new Map<string, number>();

    const pad = 34;
    const fw = W - pad * 2;
    const fh = H - pad * 2;
    const perSide = getPlayersPerSide(sportId);
    const goalieZone2D = getSportGoalieZone2D(sportId, fh);
    const hasGk = goalieZone2D.hasGoalie;
    const hasNetCenter = sportId === 'volleyball' || sportId === 'tennis';
    const isTennis = sportId === 'tennis';
    const isVolleyball = sportId === 'volleyball';
    const isIceHockey = sportId === 'ice_hockey';
    const isBasketball = sportId === 'basketball';

    let appliedSidesSwapped = Boolean(stateRef.current.sidesSwapped);
    const isLeftSide = (teamIsHome: boolean) => teamIsHome !== appliedSidesSwapped;

    const computeSlotBasePos = (
      isHome: boolean,
      i: number,
      slots: { x: number; y: number }[],
      swapped: boolean
    ): { bx: number; by: number } => {
      const onLeft = isHome !== swapped;
      const slot = slots[i];
      const fracX = slot ? slot.x / 100 : 0.25 + (i % 3) * 0.22;
      const fracY = slot ? slot.y / 100 : (i + 1) / (perSide + 1);
      let bx = onLeft ? pad + fw * (0.06 + fracX * 0.42) : W - pad - fw * (0.06 + fracX * 0.42);
      const rawBy = pad + fh * (0.1 + fracY * 0.8);
      let by = swapped ? H - rawBy : rawBy;
      if (isTennis) {
        bx = onLeft
          ? i === 0
            ? pad + 34
            : W / 2 - fw * 0.16
          : i === 0
            ? W - pad - 34
            : W / 2 + fw * 0.16;
        by = i === 0 ? (onLeft ? H * 0.62 : H * 0.38) : onLeft ? H * 0.32 : H * 0.68;
      } else if (isVolleyball) {
        // Authentic 6v6 Pro Volleyball rows strictly on own side of center net (4 = back-row center Libero!)
        const isFront = i < 3;
        const lane = ((i % 3) - 1) * (swapped ? -1 : 1);
        bx = onLeft
          ? W / 2 - (isFront ? fw * 0.11 : fw * 0.3)
          : W / 2 + (isFront ? fw * 0.11 : fw * 0.3);
        by = H / 2 + lane * (fh * 0.28);
      } else if (hasGk && i === 0) {
        bx = onLeft ? pad + goalieZone2D.restInset : W - pad - goalieZone2D.restInset;
        by = H / 2;
      }
      return { bx, by };
    };

    let appliedFormation = stateRef.current.userFormation;
    const initialSlots = getFormationPreset(sportId, appliedFormation).slots;

    const dots: SimDot[] = [];
    for (let side = 0; side < 2; side++) {
      const isHome = side === 0;
      const isUserSide = (isHome && userIsHome) || (!isHome && !userIsHome);
      for (let i = 0; i < perSide; i++) {
        const { bx, by } = computeSlotBasePos(isHome, i, initialSlots, appliedSidesSwapped);
        const athlete = isUserSide ? startersRef.current[i] : undefined;
        dots.push({
          x: bx,
          y: by,
          baseX: bx,
          baseY: by,
          vx: 0,
          vy: 0,
          isHome,
          jersey: athlete?.jerseyNumber ?? i + 1,
          name: athlete
            ? athlete.name.split(' ').slice(-1)[0]
            : `${isHome ? homeTeamName.slice(0, 3) : awayTeamName.slice(0, 3)} #${i + 1}`,
          condition: athlete?.condition ?? 90,
          phase: i * 1.15 + side * 2.4,
        });
      }
    }

    const getTeamOutfield = (isHome: boolean) =>
      dots
        .map((d, idx) => ({ d, idx }))
        .filter((o) => o.d.isHome === isHome && (!hasGk || o.idx % perSide !== 0));
    const getTeamGkIdx = (isHome: boolean) => (isHome ? 0 : perSide);

    interface ActivePlay {
      id: string;
      kind: 'score' | 'defense' | 'build';
      attackHome: boolean;
      attackFromLeft: boolean;
      startSim: number;
      passerIdx: number;
      shooterIdx: number;
      defenderIdx: number;
      goalX: number;
      goalY: number;
      shotOriginX: number;
      shotOriginY: number;
      passOriginX: number;
      passOriginY: number;
      clearX: number;
      clearY: number;
      callout: string;
      calloutColor: string;
    }

    interface TennisShot2D {
      fromHome: boolean;
      startSim: number;
      dur: number;
      bounceU: number;
      bounced: boolean;
      bounceAtSim: number;
      fromX: number;
      fromY: number;
      fromZ: number;
      bounceX: number;
      bounceY: number;
      targetX: number;
      targetY: number;
      peakZ: number;
      kind: 'serve' | 'rally' | 'lob' | 'winner' | 'ace';
      hitterIdx: number;
      receiverIdx: number;
      pointOverUntil: number;
      callout: string;
      calloutColor: string;
    }

    const ball = {
      x: W / 2,
      y: H / 2,
      z: 0, // loft height above turf for realistic pass & shot arcs
      trail: [] as { x: number; y: number; z: number }[],
    };

    let activePlay: ActivePlay | null = null;
    let lastEventIdSeen = '';
    let simTime = 0;
    let prevTs = performance.now();
    let carrierIdx = Math.min(perSide - 1, 2);
    let nextBuildPassAt = 0.8;
    let buildFromX = W / 2;
    let buildFromY = H / 2;
    let buildPassStart = 0;
    let buildPassDur = 0.75;
    let attackingHome = true;
    let rafId = 0;

    let tennisShot: TennisShot2D | null = null;
    let tennisServeHome = true;
    let tennisServeDeuce = true;
    let tennisRallySeq = 0;
    let pendingTennisOutcome: {
      kind: 'winner' | 'ace' | 'lob';
      sideHome: boolean;
    } | null = null;

    const courtLeft = pad + 20;
    const courtRight = W - pad - 20;
    const courtW = courtRight - courtLeft;
    const singlesTop = pad + 42;
    const singlesBottom = H - pad - 42;
    const doublesTop = pad + 16;
    const doublesBottom = H - pad - 16;

    const launchTennisShot2D = (opts: {
      fromHome: boolean;
      kind: TennisShot2D['kind'];
      isDoubles: boolean;
      startSim: number;
      seed?: number;
    }): TennisShot2D => {
      tennisRallySeq++;
      const seq = (opts.seed ?? tennisRallySeq) + tennisRallySeq;
      const fromBase = opts.fromHome ? 0 : perSide;
      const toBase = opts.fromHome ? perSide : 0;
      const fromLeft = isLeftSide(opts.fromHome);
      const hitterSub = opts.isDoubles && opts.kind === 'rally' && seq % 3 === 0 ? 1 : 0;
      const receiverSub = opts.isDoubles && opts.kind === 'rally' && seq % 4 === 1 ? 1 : 0;
      const hitterIdx = fromBase + hitterSub;
      const receiverIdx = toBase + receiverSub;
      const hitter = dots[hitterIdx];

      const topBound = opts.isDoubles ? doublesTop + 14 : singlesTop + 14;
      const botBound = opts.isDoubles ? doublesBottom - 14 : singlesBottom - 14;
      const halfSpanY = (botBound - topBound) * 0.5;
      const midY = (topBound + botBound) * 0.5;
      const isServeLike = opts.kind === 'serve' || opts.kind === 'ace';

      let fromX = hitter ? hitter.x : fromLeft ? courtLeft + 10 : courtRight - 10;
      let fromY = hitter ? hitter.y : midY;
      let fromZ = 10;

      if (isServeLike) {
        const serveSign = tennisServeDeuce ? 1 : -1;
        fromX = fromLeft ? courtLeft - 4 : courtRight + 4;
        fromY = midY + serveSign * halfSpanY * 0.44;
        fromZ = 20;
        if (hitter) {
          hitter.x = fromX;
          hitter.y = fromY;
        }
      }

      let bounceX = fromLeft ? W / 2 + courtW * 0.34 : W / 2 - courtW * 0.34;
      let bounceY = midY + (((seq * 37) % 11) / 5 - 1) * halfSpanY * 0.82;
      let targetX = fromLeft ? courtRight - 4 : courtLeft + 4;
      let targetY = bounceY;
      let dur = 0.88;
      let peakZ = 22;
      let bounceU = 0.66;
      let callout = '';
      let calloutColor = '#BEF264';

      if (opts.kind === 'serve') {
        const serveSign = tennisServeDeuce ? 1 : -1;
        bounceX = fromLeft ? W / 2 + courtW * 0.17 : W / 2 - courtW * 0.17;
        bounceY = midY - serveSign * halfSpanY * 0.52;
        targetX = fromLeft ? courtRight - 6 : courtLeft + 6;
        targetY = Math.max(topBound, Math.min(botBound, bounceY * 1.02));
        dur = 0.76;
        peakZ = 17;
        bounceU = 0.62;
        tennisServeDeuce = !tennisServeDeuce;
      } else if (opts.kind === 'ace') {
        const serveSign = tennisServeDeuce ? 1 : -1;
        bounceX = fromLeft ? W / 2 + courtW * 0.19 : W / 2 - courtW * 0.19;
        bounceY = midY - serveSign * halfSpanY * (seq % 2 === 0 ? 0.14 : 0.82);
        targetX = fromLeft ? W - 18 : 18;
        targetY = Math.max(doublesTop, Math.min(doublesBottom, bounceY + (bounceY - midY) * 0.25));
        dur = 0.62;
        peakZ = 14;
        bounceU = 0.6;
        callout = 'ACE!';
        calloutColor = '#FACC15';
        tennisServeDeuce = !tennisServeDeuce;
      } else if (opts.kind === 'winner') {
        const cornerSign = seq % 2 === 0 ? 1 : -1;
        bounceX = fromLeft ? courtRight - courtW * 0.1 : courtLeft + courtW * 0.1;
        bounceY = midY + cornerSign * halfSpanY * 0.86;
        targetX = fromLeft ? W - 18 : 18;
        targetY = Math.max(doublesTop, Math.min(doublesBottom, bounceY + cornerSign * 16));
        dur = 0.65;
        peakZ = 16;
        bounceU = 0.64;
        callout = 'WINNER!';
        calloutColor = '#FACC15';
      } else if (opts.kind === 'lob') {
        bounceX = fromLeft ? courtRight - courtW * 0.08 : courtLeft + courtW * 0.08;
        bounceY = midY - Math.sign(fromY - midY || 1) * halfSpanY * 0.44;
        targetX = fromLeft ? courtRight + 2 : courtLeft - 2;
        targetY = bounceY;
        dur = 1.18;
        peakZ = 48;
        bounceU = 0.72;
        callout = 'CLUTCH LOB!';
        calloutColor = '#38BDF8';
      } else {
        const pattern = seq % 4;
        if (pattern === 0) {
          bounceX = fromLeft ? W / 2 + courtW * 0.34 : W / 2 - courtW * 0.34;
          bounceY = midY - Math.sign(fromY - midY || 1) * halfSpanY * 0.74;
        } else if (pattern === 1) {
          bounceX = fromLeft ? W / 2 + courtW * 0.36 : W / 2 - courtW * 0.36;
          bounceY = midY + Math.sign(fromY - midY || 1) * halfSpanY * 0.68;
        } else if (pattern === 2 && !opts.isDoubles) {
          bounceX = fromLeft ? W / 2 + courtW * 0.21 : W / 2 - courtW * 0.21;
          bounceY = midY - Math.sign(fromY - midY || 1) * halfSpanY * 0.58;
          dur = 0.82;
          peakZ = 25;
        } else {
          bounceX = fromLeft ? W / 2 + courtW * 0.37 : W / 2 - courtW * 0.37;
          bounceY = midY + (seq % 2 === 0 ? 1 : -1) * halfSpanY * 0.28;
        }
        targetX =
          receiverSub === 1
            ? fromLeft
              ? W / 2 + courtW * 0.17
              : W / 2 - courtW * 0.17
            : fromLeft
              ? Math.min(courtRight + 4, bounceX + courtW * 0.1)
              : Math.max(courtLeft - 4, bounceX - courtW * 0.1);
        targetY = Math.max(topBound, Math.min(botBound, bounceY));
      }

      carrierIdx = hitterIdx;

      return {
        fromHome: opts.fromHome,
        startSim: opts.startSim,
        dur,
        bounceU,
        bounced: false,
        bounceAtSim: 0,
        fromX,
        fromY,
        fromZ,
        bounceX,
        bounceY,
        targetX,
        targetY,
        peakZ,
        kind: opts.kind,
        hitterIdx,
        receiverIdx,
        pointOverUntil: opts.kind === 'winner' || opts.kind === 'ace' ? opts.startSim + dur + 1.05 : 0,
        callout,
        calloutColor,
      };
    };

    interface VolleyArc2D {
      fromHome: boolean;
      touch: 'serve' | 'dig' | 'set' | 'spike' | 'kill' | 'block_win' | 'ace';
      startSim: number;
      dur: number;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      peakZ: number;
      hitterIdx: number;
      receiverIdx: number;
      blockerIdx: number | null;
      landed: boolean;
      pointOverUntil: number;
      callout: string;
      calloutColor: string;
    }

    let volleyArc2D: VolleyArc2D | null = null;
    let volleyServeHome2D = true;
    let volleySeq2D = 0;
    let pendingVolleyOutcome2D: { kind: 'kill' | 'block_win' | 'ace'; sideHome: boolean } | null = null;

    const launchVolleyArc2D = (opts: {
      fromHome: boolean;
      touch: VolleyArc2D['touch'];
      startSim: number;
      fromIdx?: number;
      seed?: number;
    }): VolleyArc2D => {
      volleySeq2D++;
      const seq = (opts.seed ?? volleySeq2D) + volleySeq2D;
      const fromBase = opts.fromHome ? 0 : perSide;
      const toBase = opts.fromHome ? perSide : 0;
      const sideSign = isLeftSide(opts.fromHome) ? -1 : 1;
      const oppSign = -sideSign;
      const yRange = fh * 0.34;

      let hitterIdx = opts.fromIdx ?? fromBase + 4;
      let receiverIdx = toBase + 4;
      let blockerIdx: number | null = null;
      let fromX = dots[hitterIdx]?.x ?? W / 2 + sideSign * fw * 0.25;
      let fromY = dots[hitterIdx]?.y ?? H / 2;
      let toX = dots[receiverIdx]?.x ?? W / 2 + oppSign * fw * 0.25;
      let toY = dots[receiverIdx]?.y ?? H / 2;
      let peakZ = 24;
      let dur = 0.85;
      let callout = '';
      let calloutColor = '#FACC15';

      if (opts.touch === 'serve' || opts.touch === 'ace') {
        // Libero (4) never serves — back-row wings (3 or 5) serve; opposing Libero (4) anchors ~75% of receptions!
        hitterIdx = fromBase + (seq % 2 === 0 ? 3 : 5);
        const recvOff = seq % 4 === 3 ? (Math.floor(seq / 4) % 2 === 0 ? 3 : 5) : 4;
        receiverIdx = toBase + recvOff;
        fromX = W / 2 + sideSign * (fw * 0.42);
        fromY = H / 2 + ((seq % 3) - 1) * (yRange * 0.65);
        toX = W / 2 + oppSign * (opts.touch === 'ace' ? fw * 0.39 : fw * 0.31);
        toY = H / 2 + (seq % 2 === 0 ? 1 : -1) * (yRange * (opts.touch === 'ace' ? 0.82 : 0.45));
        peakZ = opts.touch === 'ace' ? 22 : 28;
        dur = opts.touch === 'ace' ? 0.72 : 0.92;
        if (opts.touch === 'ace') callout = 'SERVICE ACE!';
      } else if (opts.touch === 'dig') {
        // Libero / defender digs cleanly to front-row Setter (idx 1)
        receiverIdx = fromBase + 1;
        toX = W / 2 + sideSign * (fw * 0.11);
        toY = H / 2 + (seq % 2 === 0 ? 1 : -1) * (fh * 0.1);
        peakZ = 24;
        dur = 0.7;
      } else if (opts.touch === 'set') {
        // Setter lofts high set to Left (0) or Right (2) wing spiker near the net
        const spikerOff = seq % 2 === 0 ? 0 : 2;
        receiverIdx = fromBase + spikerOff;
        toX = W / 2 + sideSign * (fw * 0.08);
        toY = H / 2 + (spikerOff === 0 ? -1 : 1) * (yRange * 0.78);
        peakZ = 30;
        dur = 0.78;
      } else if (opts.touch === 'block_win') {
        blockerIdx = toBase + (seq % 3);
        receiverIdx = hitterIdx;
        fromX = W / 2 + sideSign * 14;
        toX = W / 2 + sideSign * (fw * 0.18);
        toY = fromY;
        peakZ = 18;
        dur = 0.54;
        callout = 'ROOF BLOCK!';
        calloutColor = '#38BDF8';
      } else {
        const isKill = opts.touch === 'kill';
        blockerIdx = toBase + (fromY < H / 2 ? 0 : 2);
        const digOff = seq % 4 === 2 ? (Math.floor(seq / 4) % 2 === 0 ? 3 : 5) : 4;
        receiverIdx = toBase + digOff;
        fromX = W / 2 + sideSign * (fw * 0.08);
        toX = W / 2 + oppSign * (isKill ? fw * 0.24 + (seq % 3) * 26 : fw * 0.31);
        toY = H / 2 + (seq % 2 === 0 ? -1 : 1) * (yRange * (isKill ? 0.78 : 0.48));
        peakZ = isKill ? 18 : 22;
        dur = isKill ? 0.56 : 0.74;
        if (isKill) callout = 'SPIKE KILL!';
      }

      carrierIdx = hitterIdx;
      return {
        fromHome: opts.fromHome,
        touch: opts.touch,
        startSim: opts.startSim,
        dur,
        fromX,
        fromY,
        toX,
        toY,
        peakZ,
        hitterIdx,
        receiverIdx,
        blockerIdx,
        landed: false,
        pointOverUntil:
          opts.touch === 'kill' || opts.touch === 'block_win' || opts.touch === 'ace'
            ? opts.startSim + dur + 0.95
            : 0,
        callout,
        calloutColor,
      };
    };

    const easeOutCubic = (u: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 3);
    const easeInOut = (u: number) => {
      const c = Math.max(0, Math.min(1, u));
      return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
    };

    const startPlayForEvent = (ev: MatchEvent) => {
      if (isTennis) {
        const isDoubles = (ev.period ?? 1) >= 5;
        if (ev.type === 'score') {
          const winnerHome = ev.team === 'home';
          const isAce = /\bace\b/i.test(ev.text);
          if (isAce) {
            tennisServeHome = winnerHome;
            pendingTennisOutcome = null;
            tennisShot = launchTennisShot2D({
              fromHome: winnerHome,
              kind: 'ace',
              isDoubles,
              startSim: simTime,
              seed: ev.id.charCodeAt(ev.id.length - 1),
            });
            ball.trail = [];
          } else {
            pendingTennisOutcome = { kind: 'winner', sideHome: winnerHome };
            if (!tennisShot) {
              tennisShot = launchTennisShot2D({
                fromHome: !winnerHome,
                kind: 'rally',
                isDoubles,
                startSim: simTime,
              });
            }
          }
        } else if (ev.type === 'defense') {
          const defHome = ev.team === 'home';
          pendingTennisOutcome = { kind: 'lob', sideHome: defHome };
          if (!tennisShot) {
            tennisShot = launchTennisShot2D({
              fromHome: !defHome,
              kind: 'rally',
              isDoubles,
              startSim: simTime,
            });
          }
        } else if (!tennisShot) {
          tennisShot = launchTennisShot2D({
            fromHome: tennisServeHome,
            kind: 'serve',
            isDoubles,
            startSim: simTime,
          });
        }
        return;
      }

      if (isVolleyball) {
        const evText = `${ev.text ?? ''}`.toLowerCase();
        if (ev.type === 'score') {
          const winnerHome = ev.team !== 'away';
          const isAceEv = /ace|serve/i.test(evText);
          const isBlockEv = /block|stuff|roof/i.test(evText);
          pendingVolleyOutcome2D = {
            kind: isAceEv ? 'ace' : isBlockEv ? 'block_win' : 'kill',
            sideHome: winnerHome,
          };
          if (!volleyArc2D) {
            volleyArc2D = launchVolleyArc2D({
              fromHome: winnerHome,
              touch: isAceEv ? 'ace' : 'serve',
              startSim: simTime,
              seed: ev.id.charCodeAt(ev.id.length - 1),
            });
            ball.trail = [];
          }
        } else if (ev.type === 'defense') {
          pendingVolleyOutcome2D = { kind: 'block_win', sideHome: ev.team === 'home' };
        } else if (!volleyArc2D) {
          volleyArc2D = launchVolleyArc2D({
            fromHome: volleyServeHome2D,
            touch: 'serve',
            startSim: simTime,
          });
        }
        return;
      }

      // For 'defense', ev.team is the defending team, so the OTHER side is attacking into their box!
      const isDefense = ev.type === 'defense';
      const isScore = ev.type === 'score';
      const attHome =
        ev.team === 'neutral'
          ? attackingHome
          : isDefense
            ? ev.team === 'away'
            : ev.team === 'home';
      attackingHome = attHome;

      const attFromLeft = isLeftSide(attHome);
      const attPool = getTeamOutfield(attHome);
      const defPool = getTeamOutfield(!attHome);
      const sortedAtt = [...attPool].sort((a, b) =>
        attFromLeft ? b.d.baseX - a.d.baseX : a.d.baseX - b.d.baseX
      );
      const shooterObj = sortedAtt[0] ?? attPool[0];
      const passerObj = sortedAtt[Math.min(2, sortedAtt.length - 1)] ?? attPool[0];
      const defObj = hasGk
        ? { d: dots[getTeamGkIdx(!attHome)], idx: getTeamGkIdx(!attHome) }
        : defPool[0] ?? { d: dots[0], idx: 0 };

      const dir = attFromLeft ? 1 : -1;
      const evHash =
        ev.id.charCodeAt(ev.id.length - 1) +
        ev.id.charCodeAt(Math.max(0, ev.id.length - 2)) * 7;
      const laneSeed = (evHash % 3) - 1; // -1, 0, 1
      const shotPts = ev.points ?? 1;
      const goalX = isBasketball
        ? attFromLeft
          ? W - pad - 24
          : pad + 24
        : hasGk
          ? attFromLeft
            ? W - pad - goalieZone2D.goalInsideInset
            : pad + goalieZone2D.goalInsideInset
          : attFromLeft
            ? W - pad - 6
            : pad + 6;
      const goalOffset = laneSeed * (isIceHockey ? 14 : 24);
      const goalY = isBasketball ? H / 2 : H / 2 + goalOffset;

      let shotOriginX: number;
      let shotOriginY: number;
      if (isBasketball) {
        // Painted 3PT arc is centered at (28+42, H/2) with radius (H-56)*0.40; paint ends at 28 + (W-56)*0.17
        const drawPad = 28;
        const drawFw = W - drawPad * 2;
        const drawFh = H - drawPad * 2;
        const arcCenterX = attFromLeft ? W - drawPad - 42 : drawPad + 42;
        const arcRadius = drawFh * 0.4 + 9;
        if (shotPts === 3) {
          const isCorner3 = evHash % 5 === 4;
          if (isCorner3) {
            shotOriginX = attFromLeft ? W - drawPad - 30 : drawPad + 30;
            shotOriginY = H / 2 + (laneSeed >= 0 ? 1 : -1) * (drawFh * 0.41);
          } else {
            const angle = laneSeed * 0.62; // ~±35° wing or top of key
            shotOriginX = arcCenterX - dir * Math.cos(angle) * arcRadius;
            shotOriginY = H / 2 + Math.sin(angle) * arcRadius;
          }
        } else if (shotPts === 1) {
          // Exact free-throw line at top of the painted key
          shotOriginX = attFromLeft ? W - drawPad - drawFw * 0.17 : drawPad + drawFw * 0.17;
          shotOriginY = H / 2;
        } else {
          // 2PT: layup/dunk near rim, paint floater, or elbow mid-range strictly inside the 3PT arc
          const twoPtVariant = evHash % 3;
          const depthFrac = twoPtVariant === 0 ? 0.068 : twoPtVariant === 1 ? 0.11 : 0.155;
          shotOriginX = attFromLeft ? W - drawPad - drawFw * depthFrac : drawPad + drawFw * depthFrac;
          shotOriginY =
            twoPtVariant === 2
              ? H / 2 + (laneSeed === 0 ? 1 : laneSeed) * (drawFh * 0.16)
              : H / 2 + laneSeed * (drawFh * 0.09);
        }
      } else if (hasNetCenter) {
        shotOriginX = attFromLeft ? W / 2 - fw * 0.14 : W / 2 + fw * 0.14;
        shotOriginY = H / 2 + goalOffset * 1.4;
      } else if (sportId === 'football' || sportId === 'womens_football') {
        // Football penalty box is 0.15 * fw deep — keep ~83% of shots inside the box, only rare edge-of-box curlers
        const fbVariant = evHash % 6;
        const boxDepthFrac =
          fbVariant <= 1 ? 0.075 : fbVariant <= 3 ? 0.105 : fbVariant === 4 ? 0.132 : 0.162;
        shotOriginX = attFromLeft ? W - pad - fw * boxDepthFrac : pad + fw * boxDepthFrac;
        shotOriginY =
          fbVariant === 4
            ? H / 2 + (laneSeed === 0 ? 1 : laneSeed) * (fh * 0.16)
            : H / 2 + laneSeed * (fh * 0.1);
      } else {
        // Handball / Water Polo / Ice Hockey: crisp realistic slot & 6m/9m shooting arcs
        const slotFrac = isIceHockey ? 0.165 : sportId === 'water_polo' ? 0.14 : 0.175;
        shotOriginX = attFromLeft ? W - pad - fw * slotFrac : pad + fw * slotFrac;
        shotOriginY = H / 2 + goalOffset * 1.25;
      }
      const clearX = attFromLeft ? W - pad - fw * 0.38 : pad + fw * 0.38;
      const clearY = H / 2 - goalOffset * 1.6;

      if (isScore || isDefense) {
        activePlay = {
          id: ev.id,
          kind: isScore ? 'score' : 'defense',
          attackHome: attHome,
          attackFromLeft: attFromLeft,
          startSim: simTime,
          passerIdx: passerObj.idx,
          shooterIdx: shooterObj.idx,
          defenderIdx: defObj.idx,
          goalX,
          goalY,
          shotOriginX,
          shotOriginY,
          passOriginX: ball.x,
          passOriginY: ball.y,
          clearX,
          clearY,
          callout: isScore
            ? isBasketball
              ? shotPts === 3
                ? '3PT SPLASH!'
                : shotPts === 1
                  ? 'FREE THROW!'
                  : 'BUCKET!'
              : 'GOAL!'
            : hasGk
              ? 'BIG SAVE!'
              : 'BLOCKED!',
          calloutColor: isScore ? '#FACC15' : '#38BDF8',
        };
        carrierIdx = passerObj.idx;
      } else {
        activePlay = null;
        // Start clean same-team passing move
        const nextReceiver = attPool[Math.floor((simTime * 13) % Math.max(1, attPool.length))];
        if (nextReceiver) {
          buildFromX = ball.x;
          buildFromY = ball.y;
          buildPassStart = simTime;
          buildPassDur = 0.72;
          carrierIdx = nextReceiver.idx;
          nextBuildPassAt = simTime + 1.35;
        }
      }
      // Subtle push of carrier forward
      if (dir && activePlay) {
        ball.trail = [];
      }
    };

    const renderFrame = (nowTs: number) => {
      rafId = requestAnimationFrame(renderFrame);
      const rawDt = Math.min(0.05, Math.max(0.001, (nowTs - prevTs) / 1000));
      prevTs = nowTs;
      const st = stateRef.current;
      const speedScale = st.playbackSpeed >= 4 ? 2.1 : st.playbackSpeed >= 2 ? 1.45 : 1.0;
      const dt = rawDt * speedScale;
      const currentRubber = st.latestEvent?.period ?? 1;
      const isDoublesRubber = isTennis && currentRubber >= 5;

      // Apply official sport side switches BEFORE processing the new period's event!
      const nextSidesSwapped = Boolean(st.sidesSwapped);
      if (nextSidesSwapped !== appliedSidesSwapped) {
        appliedSidesSwapped = nextSidesSwapped;
        const curSlots = getFormationPreset(sportId, appliedFormation).slots;
        for (let side = 0; side < 2; side++) {
          const teamIsHome = side === 0;
          const baseOffset = side * perSide;
          for (let i = 0; i < perSide; i++) {
            const d = dots[baseOffset + i];
            if (!d) continue;
            const { bx, by } = computeSlotBasePos(teamIsHome, i, curSlots, appliedSidesSwapped);
            d.baseX = bx;
            d.baseY = by;
            d.x = bx;
            d.y = by;
            d.vx = 0;
            d.vy = 0;
          }
        }
        activePlay = null;
        tennisShot = null;
        volleyArc2D = null;
        ball.x = W / 2;
        ball.y = H / 2;
        ball.z = 0;
        ball.trail = [];
      }

      // Smoothly transition base slots on mid-match formation changes without tearing down the canvas!
      if (st.userFormation !== appliedFormation) {
        appliedFormation = st.userFormation;
        const nextSlots = getFormationPreset(sportId, appliedFormation).slots;
        const userBase = userIsHome ? 0 : perSide;
        for (let i = 0; i < perSide; i++) {
          const d = dots[userBase + i];
          if (!d) continue;
          const { bx, by } = computeSlotBasePos(userIsHome, i, nextSlots, appliedSidesSwapped);
          d.baseX = bx;
          d.baseY = by;
        }
      }

      // Keep starter labels/condition fresh without tearing down the canvas loop
      if (isTennis) {
        const starters = startersRef.current;
        const userBase = userIsHome ? 0 : perSide;
        if (isDoublesRubber) {
          const dblLead = starters[0];
          const dblSpec = starters[3] ?? starters[1] ?? starters[0];
          if (dblLead && dots[userBase]) {
            dots[userBase].jersey = dblLead.jerseyNumber ?? 1;
            dots[userBase].name = dblLead.name.split(' ').slice(-1)[0];
            dots[userBase].condition = dblLead.condition ?? 90;
          }
          if (dblSpec && dots[userBase + 1]) {
            dots[userBase + 1].jersey = dblSpec.jerseyNumber ?? 4;
            dots[userBase + 1].name = dblSpec.name.split(' ').slice(-1)[0];
            dots[userBase + 1].condition = dblSpec.condition ?? 90;
          }
        } else {
          const singlesIdx = Math.max(0, Math.min(starters.length - 1, (currentRubber - 1) % Math.max(1, starters.length)));
          const activeSingles = starters[singlesIdx] ?? starters[0];
          if (activeSingles && dots[userBase]) {
            dots[userBase].jersey = activeSingles.jerseyNumber ?? singlesIdx + 1;
            dots[userBase].name = activeSingles.name.split(' ').slice(-1)[0];
            dots[userBase].condition = activeSingles.condition ?? 90;
          }
        }
      } else {
        for (let i = 0; i < perSide; i++) {
          const ath = startersRef.current[i];
          if (!ath) continue;
          const dotIdx = userIsHome ? i : perSide + i;
          if (dots[dotIdx]) {
            dots[dotIdx].jersey = ath.jerseyNumber ?? i + 1;
            dots[dotIdx].name = ath.name.split(' ').slice(-1)[0];
            dots[dotIdx].condition = ath.condition ?? 90;
          }
        }
      }

      const ev = st.latestEvent;
      if (ev && ev.id !== lastEventIdSeen) {
        lastEventIdSeen = ev.id;
        startPlayForEvent(ev);
      }

      if (st.isPlaying) {
        simTime += dt;
      }

      // 1. Blit cached static pitch surface (ultra-fast!)
      ctx.drawImage(pitchCache, 0, 0);

      // Subtle court-side rubber mode indicator for Tennis (Singles R1–4 vs Deciding Doubles R5)
      if (isTennis) {
        ctx.save();
        ctx.font = '800 10px system-ui, sans-serif';
        const rubberTag = isDoublesRubber ? 'RUBBER 5 · DECIDING DOUBLES (2v2)' : `RUBBER ${Math.min(4, currentRubber)} · SINGLES (1v1)`;
        const rw = ctx.measureText(rubberTag).width + 18;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
        ctx.beginPath();
        ctx.roundRect(W / 2 - rw / 2, 10, rw, 20, 6);
        ctx.fill();
        ctx.fillStyle = isDoublesRubber ? '#FACC15' : '#BEF264';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rubberTag, W / 2, 20);
        ctx.restore();
      }

      const play = activePlay;
      const elapsed = play ? simTime - play.startSim : 0;
      const isShotPhase = isTennis
        ? Boolean(tennisShot && (tennisShot.kind === 'winner' || tennisShot.kind === 'ace' || tennisShot.kind === 'lob'))
        : Boolean(play && elapsed >= 1.55 && elapsed <= 2.45);
      const isImpactPhase = isTennis
        ? Boolean(tennisShot && tennisShot.bounced && (simTime - tennisShot.bounceAtSim) < 1.35 && Boolean(tennisShot.callout))
        : Boolean(play && elapsed > 2.35 && elapsed <= 3.9);

      if (isTennis) {
        // =========================================================================
        // DEDICATED TENNIS 2D BROADCAST RALLY ENGINE (ZERO TEAM PASSING!)
        // =========================================================================
        if (st.isPlaying) {
          if (!tennisShot) {
            tennisShot = launchTennisShot2D({
              fromHome: tennisServeHome,
              kind: 'serve',
              isDoubles: isDoublesRubber,
              startSim: simTime,
            });
            ball.trail = [];
          }

          const shot = tennisShot;
          const uRaw = (simTime - shot.startSim) / shot.dur;
          const isPointEnding = shot.kind === 'winner' || shot.kind === 'ace';

          if (uRaw <= 1.0) {
            const u = Math.max(0, uRaw);
            if (u <= shot.bounceU) {
              const seg = u / shot.bounceU;
              ball.x = shot.fromX + (shot.bounceX - shot.fromX) * seg;
              ball.y = shot.fromY + (shot.bounceY - shot.fromY) * seg;
              ball.z = Math.max(0, shot.fromZ * (1 - seg) + Math.sin(seg * Math.PI) * shot.peakZ);
            } else {
              if (!shot.bounced) {
                shot.bounced = true;
                shot.bounceAtSim = simTime;
              }
              const seg = (u - shot.bounceU) / (1 - shot.bounceU);
              ball.x = shot.bounceX + (shot.targetX - shot.bounceX) * seg;
              ball.y = shot.bounceY + (shot.targetY - shot.bounceY) * seg;
              ball.z = isPointEnding
                ? Math.sin(seg * Math.PI) * 9 * (1 - seg * 0.4)
                : Math.sin(seg * Math.PI * 0.55) * 11;
            }
            carrierIdx = u < 0.35 ? shot.hitterIdx : shot.receiverIdx;
          } else if (isPointEnding && simTime < shot.pointOverUntil) {
            const settle = 1 - Math.exp(-5 * dt);
            ball.x += (shot.targetX - ball.x) * settle;
            ball.y += (shot.targetY - ball.y) * settle;
            ball.z *= 0.85;
          } else {
            if (isPointEnding) {
              tennisServeHome = !tennisServeHome;
              tennisShot = launchTennisShot2D({
                fromHome: tennisServeHome,
                kind: 'serve',
                isDoubles: isDoublesRubber,
                startSim: simTime,
              });
              ball.trail = [];
            } else {
              const nextFromHome = !shot.fromHome;
              let nextKind: TennisShot2D['kind'] = 'rally';
              if (pendingTennisOutcome && pendingTennisOutcome.sideHome === nextFromHome) {
                nextKind = pendingTennisOutcome.kind;
                pendingTennisOutcome = null;
              }
              tennisShot = launchTennisShot2D({
                fromHome: nextFromHome,
                kind: nextKind,
                isDoubles: isDoublesRubber,
                startSim: simTime,
              });
            }
            ball.x = tennisShot.fromX;
            ball.y = tennisShot.fromY;
            ball.z = tennisShot.fromZ;
          }

          ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
          if (ball.trail.length > 22) ball.trail.shift();

          // Authentic baseline / net footwork for active tennis players
          const activeShot = tennisShot;
          const tMove = 1 - Math.exp(-6.2 * dt);
          const tSprint = 1 - Math.exp(-9.0 * dt);
          dots.forEach((d, idx) => {
            const subIdx = idx % perSide;
            if (!isDoublesRubber && subIdx > 0) return;

            const isBaseline = subIdx === 0;
            const onLeft = isLeftSide(d.isHome);
            let tx = onLeft
              ? isBaseline
                ? courtLeft - 2
                : W / 2 - courtW * 0.17
              : isBaseline
                ? courtRight + 2
                : W / 2 + courtW * 0.17;
            let ty = isDoublesRubber
              ? isBaseline
                ? H / 2 - Math.sign(activeShot.bounceY - H / 2 || 1) * 58
                : H / 2 + Math.sign(activeShot.bounceY - H / 2 || 1) * 78
              : H / 2;
            let sprinting = false;

            if (idx === activeShot.receiverIdx) {
              sprinting = true;
              if (activeShot.kind === 'winner' || activeShot.kind === 'ace') {
                ty = H / 2 + (activeShot.bounceY - H / 2) * 0.54;
              } else {
                tx = activeShot.targetX;
                ty = activeShot.targetY;
              }
            } else if (idx === activeShot.hitterIdx) {
              const sinceHit = simTime - activeShot.startSim;
              if (sinceHit < 0.25) {
                tx = activeShot.fromX;
                ty = activeShot.fromY;
              } else {
                ty = isDoublesRubber
                  ? isBaseline
                    ? H / 2 - 48
                    : H / 2 + 64
                  : H / 2 + (activeShot.bounceY - H / 2) * 0.16;
              }
            }

            tx = onLeft
              ? Math.max(pad + 10, Math.min(W / 2 - 22, tx))
              : Math.max(W / 2 + 22, Math.min(W - pad - 10, tx));
            ty = Math.max(pad + 18, Math.min(H - pad - 18, ty));

            const prevX = d.x;
            const prevY = d.y;
            const k = sprinting ? tSprint : tMove;
            d.x += (tx - d.x) * k;
            d.y += (ty - d.y) * k;
            d.vx = d.x - prevX;
            d.vy = d.y - prevY;
          });
        }

        // Crisp chalk/gold bounce ripple on court surface
        if (tennisShot?.bounced) {
          const bAge = simTime - tennisShot.bounceAtSim;
          const isBig = tennisShot.kind === 'winner' || tennisShot.kind === 'ace';
          const maxAge = isBig ? 1.15 : 0.45;
          if (bAge >= 0 && bAge < maxAge) {
            const fade = 1 - bAge / maxAge;
            ctx.strokeStyle = isBig
              ? `rgba(250, 204, 21, ${fade})`
              : tennisShot.kind === 'lob'
                ? `rgba(56, 189, 248, ${fade})`
                : `rgba(248, 250, 252, ${fade * 0.8})`;
            ctx.lineWidth = isBig ? 3.2 : 2.0;
            ctx.beginPath();
            ctx.arc(tennisShot.bounceX, tennisShot.bounceY, 8 + bAge * (isBig ? 42 : 28), 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      } else if (isVolleyball) {
        // Dedicated 6v6 Olympic Volleyball 3-touch rally engine (Serve -> Libero Dig -> Set -> Spike/Block)
        if (st.isPlaying) {
          if (!volleyArc2D) {
            volleyArc2D = launchVolleyArc2D({
              fromHome: volleyServeHome2D,
              touch: 'serve',
              startSim: simTime,
            });
            ball.trail = [];
          }
          const arc = volleyArc2D;
          const uRaw = (simTime - arc.startSim) / arc.dur;
          const isPointEnding =
            arc.touch === 'kill' || arc.touch === 'block_win' || arc.touch === 'ace';

          if (uRaw <= 1.0) {
            const u = Math.max(0, uRaw);
            ball.x = arc.fromX + (arc.toX - arc.fromX) * u;
            ball.y = arc.fromY + (arc.toY - arc.fromY) * u;
            ball.z = Math.sin(u * Math.PI) * arc.peakZ;
            carrierIdx = u < 0.35 ? arc.hitterIdx : arc.receiverIdx;
          } else if (isPointEnding && simTime < arc.pointOverUntil) {
            arc.landed = true;
            ball.x += (arc.toX - ball.x) * (1 - Math.exp(-7 * dt));
            ball.y += (arc.toY - ball.y) * (1 - Math.exp(-7 * dt));
            ball.z *= 0.78;
          } else {
            if (isPointEnding) {
              volleyServeHome2D = arc.touch === 'block_win' ? !arc.fromHome : arc.fromHome;
              let nextServe: VolleyArc2D['touch'] = 'serve';
              if (pendingVolleyOutcome2D?.kind === 'ace') {
                volleyServeHome2D = pendingVolleyOutcome2D.sideHome;
                nextServe = 'ace';
                pendingVolleyOutcome2D = null;
              }
              volleyArc2D = launchVolleyArc2D({
                fromHome: volleyServeHome2D,
                touch: nextServe,
                startSim: simTime,
              });
              ball.trail = [];
            } else if (arc.touch === 'serve' || arc.touch === 'spike') {
              volleyArc2D = launchVolleyArc2D({
                fromHome: !arc.fromHome,
                touch: 'dig',
                fromIdx: arc.receiverIdx,
                startSim: simTime,
              });
            } else if (arc.touch === 'dig') {
              volleyArc2D = launchVolleyArc2D({
                fromHome: arc.fromHome,
                touch: 'set',
                fromIdx: arc.receiverIdx,
                startSim: simTime,
              });
            } else {
              let nextAttack: VolleyArc2D['touch'] = 'spike';
              if (pendingVolleyOutcome2D) {
                if (pendingVolleyOutcome2D.kind === 'kill' && pendingVolleyOutcome2D.sideHome === arc.fromHome) {
                  nextAttack = 'kill';
                  pendingVolleyOutcome2D = null;
                } else if (
                  pendingVolleyOutcome2D.kind === 'block_win' &&
                  pendingVolleyOutcome2D.sideHome !== arc.fromHome
                ) {
                  nextAttack = 'block_win';
                  pendingVolleyOutcome2D = null;
                }
              }
              volleyArc2D = launchVolleyArc2D({
                fromHome: arc.fromHome,
                touch: nextAttack,
                fromIdx: arc.receiverIdx,
                startSim: simTime,
              });
            }
          }

          ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
          if (ball.trail.length > 22) ball.trail.shift();

          const cur = volleyArc2D;
          const vMove = 1 - Math.exp(-5.0 * dt);
          const vSprint = 1 - Math.exp(-8.2 * dt);
          dots.forEach((d, idx) => {
            let tx = d.baseX + Math.sin(simTime * 1.4 + d.phase) * 8;
            let ty = d.baseY + Math.cos(simTime * 1.3 + d.phase) * 10;
            let sprint = false;
            const onLeft = isLeftSide(d.isHome);
            if (idx === cur.receiverIdx && cur.touch !== 'block_win') {
              tx = cur.toX;
              ty = cur.toY;
              sprint = true;
            } else if (idx === cur.hitterIdx) {
              tx = cur.fromX;
              ty = cur.fromY;
            } else if (idx === cur.blockerIdx) {
              tx = onLeft ? W / 2 - 24 : W / 2 + 24;
              ty = cur.fromY;
              sprint = true;
            }
            // Strictly keep all 12 Volleyball players on their own half of the center net!
            tx = onLeft
              ? Math.max(pad + 18, Math.min(W / 2 - 22, tx))
              : Math.max(W / 2 + 22, Math.min(W - pad - 18, tx));
            ty = Math.max(pad + 18, Math.min(H - pad - 18, ty));
            const prevX = d.x;
            const prevY = d.y;
            const k = sprint ? vSprint : vMove;
            d.x += (tx - d.x) * k;
            d.y += (ty - d.y) * k;
            d.vx = d.x - prevX;
            d.vy = d.y - prevY;
          });
        }
      } else {
        const tacticShift = st.userTactic === 'attacking' ? 48 : st.userTactic === 'defensive' ? -42 : 0;

        // 2. Choreograph players smoothly with dt-independent exponential damping
        const moveAlpha = 1 - Math.exp(-3.8 * dt);
        const sprintAlpha = 1 - Math.exp(-6.2 * dt);
        const driveAlpha = 1 - Math.exp(-9.5 * dt);

        dots.forEach((d, idx) => {
          const isUserSide = (d.isHome && userIsHome) || (!d.isHome && !userIsHome);
          const isGk = hasGk && idx % perSide === 0;
          const onLeft = isLeftSide(d.isHome);
          const dir = onLeft ? 1 : -1;
          const tac = isUserSide ? tacticShift * dir : 0;
          const attPush = d.isHome === attackingHome ? 52 * dir : -28 * dir;

          let targetX =
            d.baseX +
            (isGk ? 0 : tac) +
            (isGk ? 0 : attPush) +
            (ball.x - W / 2) * (isGk ? 0.04 : 0.3) +
            Math.sin(simTime * 1.1 + d.phase) * (isGk ? 2.5 : 11);
          let targetY =
            d.baseY +
            (ball.y - H / 2) * (isGk ? 0.2 : 0.26) +
            Math.cos(simTime * 0.95 + d.phase) * (isGk ? 4 : 10);

          // Role-specific choreography during Score / Save chances so the user clearly sees the play unfold!
          let useSprint = false;
          let useDriveBurst = false;
          if (play) {
            if (idx === play.shooterIdx) {
              useSprint = true;
              if (elapsed < 1.6) {
                useDriveBurst = true;
                targetX = play.shotOriginX;
                targetY = play.shotOriginY;
              } else if (play.kind === 'score' && elapsed > 2.4) {
                // Celebrate near the corner of the box
                targetX = play.shotOriginX + (play.attackFromLeft ? 28 : -28);
                targetY = play.shotOriginY + (play.shotOriginY > H / 2 ? 26 : -26);
              } else {
                targetX = play.shotOriginX + (play.attackFromLeft ? 12 : -12);
                targetY = play.shotOriginY;
              }
            } else if (idx === play.defenderIdx) {
              useSprint = true;
              if (isGk) {
                // GK steps to top of crease / 6-yard box and tracks across goalmouth toward the shot!
                targetX = play.attackFromLeft
                  ? W - pad - goalieZone2D.challengeInset
                  : pad + goalieZone2D.challengeInset;
                targetY =
                  elapsed >= 1.55
                    ? play.goalY
                    : H / 2 + (play.shotOriginY - H / 2) * (isIceHockey ? 0.22 : 0.35);
              } else {
                targetX = play.shotOriginX + (play.attackFromLeft ? 22 : -22);
                targetY = play.shotOriginY;
              }
            } else if (idx === play.passerIdx && elapsed < 1.0) {
              targetX = (d.baseX + play.shotOriginX) * 0.52;
              targetY = (d.baseY + play.shotOriginY) * 0.52;
            }
          }

          if (hasNetCenter) {
            targetX = onLeft
              ? Math.max(pad + 18, Math.min(W / 2 - 22, targetX))
              : Math.max(W / 2 + 22, Math.min(W - pad - 18, targetX));
          } else if (isGk) {
            const clampedGk = clampGoaliePosition2D(goalieZone2D, onLeft, targetX, targetY, W, H, pad);
            targetX = clampedGk.x;
            targetY = clampedGk.y;
          } else {
            targetX = Math.max(pad + 16, Math.min(W - pad - 16, targetX));
          }
          targetY = Math.max(pad + 16, Math.min(H - pad - 16, targetY));

          if (st.isPlaying) {
            const prevX = d.x;
            const prevY = d.y;
            const k = useDriveBurst ? driveAlpha : useSprint ? sprintAlpha : moveAlpha;
            d.x += (targetX - d.x) * k;
            d.y += (targetY - d.y) * k;
            if (isGk) {
              const clampedLive = clampGoaliePosition2D(goalieZone2D, onLeft, d.x, d.y, W, H, pad);
              d.x = clampedLive.x;
              d.y = clampedLive.y;
            }
            d.vx = d.x - prevX;
            d.vy = d.y - prevY;
          }
        });

        // 3. Choreograph ball / puck flight with smooth sport-authentic loft
        if (st.isPlaying) {
          if (play) {
            const shooter = dots[play.shooterIdx];
            const passer = dots[play.passerIdx];
            if (elapsed < 0.95) {
              // Phase 1: Crisp through-pass (flat tape-to-tape ice glide in Ice Hockey!)
              const u = easeInOut(elapsed / 0.95);
              const sx = passer ? passer.x : play.passOriginX;
              const sy = passer ? passer.y : play.passOriginY;
              const tx = shooter ? shooter.x : play.shotOriginX;
              const ty = shooter ? shooter.y : play.shotOriginY;
              ball.x = sx + (tx - sx) * u;
              ball.y = sy + (ty - sy) * u;
              ball.z = isIceHockey ? 0 : Math.sin(u * Math.PI) * (hasNetCenter ? 22 : 10);
              carrierIdx = u > 0.72 ? play.shooterIdx : play.passerIdx;
            } else if (elapsed < 1.6) {
              // Phase 2: Striker controls & drives into shooting zone
              const tx = (shooter?.x ?? play.shotOriginX) + (play.attackFromLeft ? 11 : -11);
              const ty = shooter?.y ?? play.shotOriginY;
              const bAlpha = 1 - Math.exp(-12 * dt);
              ball.x += (tx - ball.x) * bAlpha;
              ball.y += (ty - ball.y) * bAlpha;
              ball.z = isIceHockey ? 0 : Math.abs(Math.sin(elapsed * 8)) * (isBasketball ? 8 : 2);
              carrierIdx = play.shooterIdx;
            } else if (elapsed < 2.38) {
              // Phase 3: THE SHOT! Smooth, unmissable flight toward the goal/hoop!
              const u = easeOutCubic((elapsed - 1.6) / 0.78);
              const fromX = play.shotOriginX;
              const fromY = play.shotOriginY;
              const saveInset = hasGk ? goalieZone2D.saveInset : 24;
              const endX =
                play.kind === 'defense'
                  ? play.attackFromLeft
                    ? W - pad - saveInset
                    : pad + saveInset
                  : play.goalX;
              const endY = play.goalY;
              ball.x = fromX + (endX - fromX) * u;
              ball.y = fromY + (endY - fromY) * u;
              ball.z = Math.sin(u * Math.PI) * (isIceHockey ? 4 : isBasketball || hasNetCenter ? 26 : 16);
            } else if (play.kind === 'score') {
              // Ball / puck settles cleanly inside the net!
              const settle = 1 - Math.exp(-7 * dt);
              ball.x += (play.goalX - ball.x) * settle;
              ball.y += (play.goalY - ball.y) * settle;
              ball.z *= 0.85;
            } else {
              // Defense: GK parry / defender clearance rebound away from goal!
              const u = easeOutCubic(Math.min(1, (elapsed - 2.38) / 0.95));
              const saveInset = hasGk ? goalieZone2D.saveInset : 24;
              const startX = play.attackFromLeft ? W - pad - saveInset : pad + saveInset;
              ball.x = startX + (play.clearX - startX) * u;
              ball.y = play.goalY + (play.clearY - play.goalY) * u;
              ball.z = Math.sin(u * Math.PI) * (isIceHockey ? 3 : 14);
              carrierIdx = play.defenderIdx;
            }
          } else {
            // Clean same-team passing progression between events
            if (simTime >= nextBuildPassAt) {
              const teamPool = getTeamOutfield(attackingHome);
              const others = teamPool.filter((o) => o.idx !== carrierIdx);
              const chosen =
                others[Math.floor(Math.abs(Math.sin(simTime * 5.3) * 997)) % Math.max(1, others.length)] ??
                teamPool[0];
              if (chosen) {
                buildFromX = ball.x;
                buildFromY = ball.y;
                buildPassStart = simTime;
                buildPassDur = 0.68;
                carrierIdx = chosen.idx;
                nextBuildPassAt = simTime + 1.45;
              }
            }
            const receiver = dots[carrierIdx];
            if (receiver) {
              const u = Math.min(1, (simTime - buildPassStart) / buildPassDur);
              if (u < 1) {
                const e = easeInOut(u);
                ball.x = buildFromX + (receiver.x - buildFromX) * e;
                ball.y = buildFromY + (receiver.y - buildFromY) * e;
                ball.z = isIceHockey ? 0 : Math.sin(u * Math.PI) * (hasNetCenter ? 20 : 8);
              } else {
                const follow = 1 - Math.exp(-10 * dt);
                ball.x += (receiver.x + (isLeftSide(receiver.isHome) ? 10 : -10) - ball.x) * follow;
                ball.y += (receiver.y - ball.y) * follow;
                ball.z = isIceHockey ? 0 : ball.z * 0.82;
              }
            }
          }

          ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
          if (ball.trail.length > 22) ball.trail.shift();
        }
      }

      // 4. Draw subtle targeting lane during shot windup/flight so chances are 100% readable
      if (!isTennis && play && elapsed >= 1.15 && elapsed <= 2.45) {
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle =
          play.kind === 'score' ? 'rgba(250, 204, 21, 0.55)' : 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(play.shotOriginX, play.shotOriginY);
        ctx.lineTo(play.goalX, play.goalY);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Draw glowing curved ball trail
      if (ball.trail.length > 2) {
        for (let i = 1; i < ball.trail.length; i++) {
          const frac = i / ball.trail.length;
          const alpha = frac * (isShotPhase || isImpactPhase ? 0.9 : 0.5);
          ctx.strokeStyle = isTennis
            ? tennisShot?.kind === 'winner' || tennisShot?.kind === 'ace'
              ? `rgba(251, 191, 36, ${alpha})`
              : tennisShot?.kind === 'lob'
                ? `rgba(56, 189, 248, ${alpha})`
                : `rgba(190, 242, 100, ${alpha})`
            : play?.kind === 'score' && elapsed > 1.5
              ? `rgba(251, 191, 36, ${alpha})`
              : play?.kind === 'defense' && elapsed > 1.5
                ? `rgba(56, 189, 248, ${alpha})`
                : `rgba(125, 211, 252, ${alpha})`;
          ctx.lineWidth = frac * (isShotPhase ? 6.5 : 3.5);
          ctx.beginPath();
          ctx.moveTo(ball.trail[i - 1].x, ball.trail[i - 1].y - ball.trail[i - 1].z);
          ctx.lineTo(ball.trail[i].x, ball.trail[i].y - ball.trail[i].z);
          ctx.stroke();
        }
      }

      // 6. Draw sleek broadcast tactical athlete discs using pre-baked offscreen sprites (zero per-frame gradient allocations!)
      dots.forEach((d, idx) => {
        if (isTennis && !isDoublesRubber && idx % perSide > 0) return;

        const isUserSide = (d.isHome && userIsHome) || (!d.isHome && !userIsHome);
        const isCarrier = idx === carrierIdx && !isShotPhase;
        const isLibero = sportId === 'volleyball' && idx % perSide === 4;
        const discSprite = isLibero
          ? d.isHome
            ? homeLiberoSprite
            : awayLiberoSprite
          : d.isHome
            ? homeDiscSprite
            : awayDiscSprite;

        ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y + 8, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        if (isCarrier) {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(d.x, d.y, 17 + Math.sin(simTime * 7) * 2.2, 0, Math.PI * 2);
          ctx.stroke();
        }

        const speed = Math.hypot(d.vx, d.vy);
        if (speed > 0.12) {
          const ang = isTennis ? (isLeftSide(d.isHome) ? 0 : Math.PI) : Math.atan2(d.vy, d.vx);
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(d.x + Math.cos(ang) * 13.5, d.y + Math.sin(ang) * 13.5, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.strokeStyle = d.condition > 75 ? '#34D399' : d.condition > 55 ? '#FBBF24' : '#FB7185';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 13, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * d.condition) / 100);
        ctx.stroke();

        ctx.drawImage(discSprite, d.x - DISC_HALF, d.y - DISC_HALF);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(d.jersey), d.x, d.y + 0.5);

        if (isCarrier || isTennis || (isUserSide && perSide <= 7)) {
          ctx.font = '600 9px system-ui, sans-serif';
          let tw = nameWidthCache.get(d.name);
          if (tw === undefined) {
            tw = ctx.measureText(d.name).width + 8;
            nameWidthCache.set(d.name, tw);
          }
          ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
          ctx.fillRect(d.x - tw / 2, d.y + 14, tw, 13);
          ctx.fillStyle = isCarrier ? '#FDE047' : '#E2E8F0';
          ctx.fillText(d.name, d.x, d.y + 20.5);
        }
      });

      // 7. Draw sport-authentic ball / flat hockey puck with separated ground shadow
      const ballDrawY = ball.y - ball.z;
      const ballScale = isIceHockey ? 1 : 1 + ball.z * 0.022;
      if (!isIceHockey) {
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(ball.x + 2, ball.y + 4, Math.max(4, 6.2 - ball.z * 0.08), 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const ballR = isIceHockey
        ? 4.6
        : sportId === 'tennis'
          ? 4.8 * ballScale
          : sportId === 'handball'
            ? 5.0 * ballScale
            : 5.8 * ballScale;
      ctx.fillStyle =
        sportId === 'basketball'
          ? '#F97316'
          : sportId === 'tennis'
            ? '#BEF264'
            : sportId === 'volleyball' || sportId === 'water_polo'
              ? '#FACC15'
              : sportId === 'handball'
                ? '#F59E0B'
                : sportId === 'ice_hockey'
                  ? '#0F172A'
                  : '#FFFFFF';
      ctx.strokeStyle = isShotPhase || isImpactPhase ? '#FACC15' : '#020617';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(ball.x, ballDrawY, ballR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (sportId === 'volleyball') {
        // Blue panel stripe across the yellow volleyball
        ctx.strokeStyle = '#1D4ED8';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ball.x, ballDrawY, ballR * 0.65, -0.5, Math.PI * 0.75);
        ctx.stroke();
      }

      // 8. Impact Shockwave & On-Pitch Broadcast Callout ("ACE!" / "SPIKE KILL!" / "3PT SPLASH!" / "GOAL!" / "BIG SAVE!")
      if (isTennis && tennisShot && tennisShot.bounced && tennisShot.callout) {
        const impactAge = simTime - tennisShot.bounceAtSim;
        if (impactAge >= 0 && impactAge < 1.35) {
          const fade = Math.max(0, 1 - impactAge / 1.35);
          const pillX = Math.max(110, Math.min(W - 110, tennisShot.bounceX));
          const pillY = Math.max(46, Math.min(H - 46, tennisShot.bounceY - 28));
          ctx.save();
          ctx.globalAlpha = Math.min(1, fade * 1.4);
          ctx.font = '800 13px system-ui, sans-serif';
          const labelW = ctx.measureText(tennisShot.callout).width + 20;
          ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
          ctx.strokeStyle = tennisShot.calloutColor;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(pillX - labelW / 2, pillY - 13, labelW, 26, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = tennisShot.calloutColor;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tennisShot.callout, pillX, pillY);
          ctx.restore();
        }
      } else if (isVolleyball && volleyArc2D && volleyArc2D.landed && volleyArc2D.callout) {
        const impactAge = simTime - (volleyArc2D.startSim + volleyArc2D.dur);
        if (impactAge >= 0 && impactAge < 1.25) {
          const fade = Math.max(0, 1 - impactAge / 1.25);
          const pillX = Math.max(110, Math.min(W - 110, volleyArc2D.toX));
          const pillY = Math.max(46, Math.min(H - 46, volleyArc2D.toY - 26));
          ctx.save();
          ctx.globalAlpha = Math.min(1, fade * 1.4);
          ctx.font = '800 13px system-ui, sans-serif';
          const labelW = ctx.measureText(volleyArc2D.callout).width + 20;
          ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
          ctx.strokeStyle = volleyArc2D.calloutColor;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(pillX - labelW / 2, pillY - 13, labelW, 26, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = volleyArc2D.calloutColor;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(volleyArc2D.callout, pillX, pillY);
          ctx.restore();
        }
      } else if (!isTennis && !isVolleyball && play && isImpactPhase) {
        const impactAge = elapsed - 2.35;
        const ringR = 14 + impactAge * 42;
        const fade = Math.max(0, 1 - impactAge / 1.55);
        ctx.strokeStyle =
          play.kind === 'score'
            ? `rgba(251, 191, 36, ${fade})`
            : `rgba(56, 189, 248, ${fade})`;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(play.goalX, play.goalY, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp floating callout pill near the action
        const pillX = Math.max(110, Math.min(W - 110, play.goalX + (play.attackFromLeft ? -72 : 72)));
        const pillY = Math.max(46, Math.min(H - 46, play.goalY - 28));
        ctx.save();
        ctx.globalAlpha = Math.min(1, fade * 1.4);
        ctx.font = '800 13px system-ui, sans-serif';
        const labelW = ctx.measureText(play.callout).width + 20;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
        ctx.strokeStyle = play.calloutColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(pillX - labelW / 2, pillY - 13, labelW, 26, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = play.calloutColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(play.callout, pillX, pillY);
        ctx.restore();
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [sportId, homeColor, awayColor, kitPattern, kitSecondary, homeTeamName, awayTeamName, userIsHome]);

  const showHighlightCard = latestEvent?.type === 'score' && !isFinished;
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const [fitSize, setFitSize] = React.useState<{ w: number; h: number }>({ w: 520, h: 284 });

  useEffect(() => {
    const box = stageBoxRef.current;
    if (!box) return;
    const recompute = () => {
      const style = window.getComputedStyle(box);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const availW = Math.max(180, box.clientWidth - padX - 4);
      const availH = Math.max(110, box.clientHeight - padY - 4);
      const aspect = 11 / 6;
      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      setFitSize({ w: Math.floor(w), h: Math.floor(h) });
    };
    recompute();
    const ro = new ResizeObserver(recompute);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-lg bg-slate-950">
      {/* Photorealistic Stadium / Arena / Pool Photography Backdrop */}
      <img
        src={backdrop.imageUrl}
        alt={backdrop.venueLabel}
        style={{ filter: backdrop.filterCss }}
        className="absolute inset-0 h-full w-full scale-105 object-cover opacity-50"
      />
      <div className="absolute inset-0" style={{ background: backdrop.overlayGradient }} />

      {/* Broadcast Live Pill (pinned above the playing surface with full venue title clearance) */}
      <div className="pointer-events-none absolute right-2 top-1.5 z-20 flex max-w-[52%] items-center gap-1.5 rounded-md border border-white/20 bg-slate-950/90 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-100 shadow-lg sm:text-[10px]">
        <Radio className="h-3 w-3 shrink-0 animate-pulse text-rose-400" />
        <span className="truncate">{backdrop.venueLabel}</span>
      </div>

      {/* Auto-Fit 2.5D Broadcast Tactical Surface (Clears top scorebug & venue pill with zero overlap) */}
      <div
        ref={stageBoxRef}
        className="relative z-10 flex min-h-0 flex-1 w-full items-center justify-center overflow-hidden px-2 pb-2 pt-9"
      >
        <div
          className="relative overflow-hidden rounded-xl border border-white/25 shadow-[0_14px_36px_rgba(0,0,0,0.75)]"
          style={{
            width: `${fitSize.w}px`,
            height: `${fitSize.h}px`,
            transform: 'perspective(1200px) rotateX(6deg)',
            willChange: 'transform',
          }}
        >
          <canvas ref={canvasRef} className="block h-full w-full" />
        </div>
      </div>

      {/* Photorealistic Scorer TV Lower-Third Cut-In (tucked bottom-left above controls — never centered over action) */}
      {showHighlightCard && latestEvent && (
        <div className="pointer-events-none absolute bottom-14 left-2.5 z-20 flex max-w-[72vw] sm:max-w-sm">
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/75 bg-slate-950/94 px-2.5 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.85)]">
            {highlightScorer && (
              <AthletePortrait
                athlete={highlightScorer}
                clubPrimary={latestEvent.team === 'home' ? homeColor : awayColor}
                size="sm"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 shrink-0 text-amber-400" />
                <span className="truncate font-display text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  {sportId === 'basketball'
                    ? latestEvent.points === 3
                      ? '3PT SPLASH!'
                      : latestEvent.points === 1
                        ? 'FREE THROW!'
                        : 'CLUTCH BUCKET!'
                    : sportId === 'tennis'
                      ? 'SET / RUBBER WON!'
                      : sportId === 'volleyball'
                        ? 'MONSTER POINT!'
                        : 'GOAL!!'}
                </span>
                <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[9.5px] font-bold text-amber-200">
                  {latestEvent.clock}
                </span>
              </div>
              <p className="line-clamp-1 text-[10.5px] text-slate-100">{latestEvent.text}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
