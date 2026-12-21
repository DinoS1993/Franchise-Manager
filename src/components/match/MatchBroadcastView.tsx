import React, { useEffect, useMemo, useRef } from 'react';
import { Radio, Sparkles } from 'lucide-react';
import { getFormationPreset } from '../../engine/tactics';
import type { Athlete, MatchEvent, SportId, TacticStyle } from '../../types/game';
import { getSportVenueBackdrop } from '../../utils/venueArt';
import { AthletePortrait } from '../shared/AthletePortrait';

interface MatchBroadcastViewProps {
  sportId: SportId;
  homeColor: string;
  awayColor: string;
  homeTeamName: string;
  awayTeamName: string;
  userIsHome: boolean;
  userTactic: TacticStyle;
  userFormation?: string;
  userStarters: Athlete[];
  latestEvent: MatchEvent | null;
  isPlaying: boolean;
  isFinished: boolean;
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
  homeTeamName,
  awayTeamName,
  userIsHome,
  userTactic,
  userFormation,
  userStarters,
  latestEvent,
  isPlaying,
  isFinished,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const backdrop = useMemo(() => getSportVenueBackdrop(sportId), [sportId]);

  const stateRef = useRef({
    userTactic,
    latestEvent,
    isPlaying,
    eventPulseAt: 0,
    lastEventId: '',
  });
  stateRef.current.userTactic = userTactic;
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

    const pad = 34;
    const fw = W - pad * 2;
    const fh = H - pad * 2;
    const perSide = getPlayersPerSide(sportId);
    const formation = getFormationPreset(sportId, userFormation);
    const slots = formation.slots;

    const dots: SimDot[] = [];
    for (let side = 0; side < 2; side++) {
      const isHome = side === 0;
      const isUserSide = (isHome && userIsHome) || (!isHome && !userIsHome);
      for (let i = 0; i < perSide; i++) {
        const slot = slots[i];
        const fracX = slot ? slot.x / 100 : 0.25 + (i % 3) * 0.22;
        const fracY = slot ? slot.y / 100 : (i + 1) / (perSide + 1);
        const bx = isHome ? pad + fw * (0.06 + fracX * 0.42) : W - pad - fw * (0.06 + fracX * 0.42);
        const by = pad + fh * (0.1 + fracY * 0.8);
        const athlete = isUserSide ? userStarters[i] : undefined;
        dots.push({
          x: bx,
          y: by,
          baseX: bx,
          baseY: by,
          vx: 0,
          vy: 0,
          isHome,
          jersey: athlete?.jerseyNumber ?? i + 1,
          name: athlete ? athlete.name.split(' ').slice(-1)[0] : `${isHome ? homeTeamName.slice(0, 3) : awayTeamName.slice(0, 3)} #${i + 1}`,
          condition: athlete?.condition ?? 90,
          phase: i * 1.15 + side * 2.4,
        });
      }
    }

    const ball = { x: W / 2, y: H / 2, tx: W / 2, ty: H / 2, trail: [] as { x: number; y: number }[] };
    let carrierIdx = 0;
    let lastPassSwitchSimMs = 0;
    let simTimeMs = 0;
    let prevTs = performance.now();
    let rafId = 0;

    const renderFrame = (nowTs: number) => {
      rafId = requestAnimationFrame(renderFrame);
      const dtMs = Math.min(50, Math.max(1, nowTs - prevTs));
      prevTs = nowTs;
      const st = stateRef.current;
      if (st.isPlaying) {
        simTimeMs += dtMs;
      }
      const t = simTimeMs / 1000;
      const ev = st.latestEvent;
      const pulseAge = (nowTs - st.eventPulseAt) / 1000;

      drawSportSurface(ctx, sportId, W, H, homeColor);

      const attackingHome = ev?.team === 'home' ? true : ev?.team === 'away' ? false : Math.sin(t * 0.35) > 0;
      const isGoalPulse = st.isPlaying && ev?.type === 'score' && pulseAge < 2.2;
      const tacticShift = st.userTactic === 'attacking' ? 44 : st.userTactic === 'defensive' ? -38 : 0;

      // Choose ball target & advance ball ONLY while playing
      if (st.isPlaying) {
        if (isGoalPulse) {
          ball.tx = ev.team === 'home' ? W - pad - 8 : pad + 8;
          ball.ty = H / 2 + Math.sin(t * 14) * 14;
        } else {
          if (simTimeMs - lastPassSwitchSimMs > 1300) {
            lastPassSwitchSimMs = simTimeMs;
            const teamIndices = dots
              .map((d, idx) => ({ d, idx }))
              .filter((o) => o.d.isHome === attackingHome && o.idx % perSide !== 0);
            if (teamIndices.length > 0) {
              carrierIdx = teamIndices[Math.floor(Math.abs(Math.sin(t * 3.7) * 99)) % teamIndices.length].idx;
            }
          }
          const carrier = dots[carrierIdx];
          if (carrier) {
            ball.tx = carrier.x + (carrier.isHome ? 12 : -12);
            ball.ty = carrier.y;
          }
        }

        ball.x += (ball.tx - ball.x) * 0.14;
        ball.y += (ball.ty - ball.y) * 0.14;
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 18) ball.trail.shift();
      }

      // Draw glowing passing / shot trail
      if (ball.trail.length > 2) {
        for (let i = 1; i < ball.trail.length; i++) {
          const alpha = (i / ball.trail.length) * (isGoalPulse ? 0.85 : 0.45);
          ctx.strokeStyle = isGoalPulse
            ? `rgba(251, 191, 36, ${alpha})`
            : `rgba(56, 189, 248, ${alpha})`;
          ctx.lineWidth = (i / ball.trail.length) * (isGoalPulse ? 6 : 3.5);
          ctx.beginPath();
          ctx.moveTo(ball.trail[i - 1].x, ball.trail[i - 1].y);
          ctx.lineTo(ball.trail[i].x, ball.trail[i].y);
          ctx.stroke();
        }
      }

      // Move and draw athletes as sleek FM broadcast tactical discs
      dots.forEach((d, idx) => {
        const isUserSide = (d.isHome && userIsHome) || (!d.isHome && !userIsHome);
        const isGk = idx % perSide === 0 && sportId !== 'basketball' && sportId !== 'volleyball' && sportId !== 'tennis';
        const dir = d.isHome ? 1 : -1;
        const ballBias = isGk ? 0.08 : 0.28;
        const tac = isUserSide ? tacticShift * dir : 0;
        const attPush = d.isHome === attackingHome ? 38 * dir : -22 * dir;

        const targetX = Math.max(
          pad + 16,
          Math.min(
            W - pad - 16,
            d.baseX + tac + (isGk ? 0 : attPush) + (ball.x - W / 2) * ballBias + Math.sin(t * 1.4 + d.phase) * 14
          )
        );
        const targetY = Math.max(
          pad + 16,
          Math.min(H - pad - 16, d.baseY + (ball.y - H / 2) * (isGk ? 0.18 : 0.25) + Math.cos(t * 1.2 + d.phase) * 12)
        );

        if (st.isPlaying) {
          const prevX = d.x;
          const prevY = d.y;
          d.x += (targetX - d.x) * 0.065;
          d.y += (targetY - d.y) * 0.065;
          d.vx = d.x - prevX;
          d.vy = d.y - prevY;
        }

        const isCarrier = idx === carrierIdx && !isGoalPulse;
        const col = d.isHome ? homeColor : awayColor;

        // Soft broadcast shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y + 8, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Possession pulse ring
        if (isCarrier) {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(d.x, d.y, 17 + Math.sin(t * 9) * 2.5, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Direction chevron
        const speed = Math.hypot(d.vx, d.vy);
        if (speed > 0.15) {
          const ang = Math.atan2(d.vy, d.vx);
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(d.x + Math.cos(ang) * 13.5, d.y + Math.sin(ang) * 13.5, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Outer condition ring
        ctx.strokeStyle = d.condition > 75 ? '#34D399' : d.condition > 55 ? '#FBBF24' : '#FB7185';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 13, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * d.condition) / 100);
        ctx.stroke();

        // Main broadcast jersey disc
        const discGrad = ctx.createRadialGradient(d.x - 3, d.y - 4, 2, d.x, d.y, 12);
        discGrad.addColorStop(0, '#FFFFFF');
        discGrad.addColorStop(0.28, col);
        discGrad.addColorStop(1, '#0F172A');
        ctx.fillStyle = discGrad;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 11.5, 0, Math.PI * 2);
        ctx.fill();

        // Crisp jersey number
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 10px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(d.jersey), d.x, d.y + 0.5);

        // Nameplate for active carrier or user starters
        if (isCarrier || (isUserSide && perSide <= 7)) {
          ctx.font = '600 9px system-ui, sans-serif';
          const tw = ctx.measureText(d.name).width + 8;
          ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
          ctx.fillRect(d.x - tw / 2, d.y + 14, tw, 13);
          ctx.fillStyle = isCarrier ? '#FDE047' : '#E2E8F0';
          ctx.fillText(d.name, d.x, d.y + 20.5);
        }
      });

      // Draw crisp glowing ball / puck
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(ball.x + 2, ball.y + 4, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle =
        sportId === 'basketball'
          ? '#F97316'
          : sportId === 'tennis'
            ? '#BEF264'
            : sportId === 'ice_hockey'
              ? '#0F172A'
              : '#FFFFFF';
      ctx.strokeStyle = isGoalPulse ? '#FACC15' : '#020617';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Goal shockwave ripple
      if (isGoalPulse) {
        const ringR = 14 + pulseAge * 45;
        ctx.strokeStyle = `rgba(251, 191, 36, ${Math.max(0, 1 - pulseAge / 2.2)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [sportId, homeColor, awayColor, homeTeamName, awayTeamName, userIsHome, userFormation, userStarters]);

  const showHighlightCard = latestEvent?.type === 'score' && !isFinished;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl bg-slate-950">
      {/* Photorealistic Stadium / Arena / Pool Photography Backdrop */}
      <img
        src={backdrop.imageUrl}
        alt={backdrop.venueLabel}
        style={{ filter: backdrop.filterCss }}
        className="absolute inset-0 h-full w-full scale-105 object-cover opacity-55"
      />
      <div className="absolute inset-0" style={{ background: backdrop.overlayGradient }} />

      {/* Broadcast Live Pill */}
      <div className="pointer-events-none absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-200 backdrop-blur-md">
        <Radio className="h-3 w-3 animate-pulse text-rose-400" />
        <span>TV Tactical Cam · {backdrop.venueLabel}</span>
      </div>

      {/* 2.5D Angled Broadcast Tactical Surface */}
      <div className="relative z-10 flex h-full w-full items-center justify-center p-3 pt-11">
        <div
          className="relative aspect-[11/6] w-full max-w-[780px] overflow-hidden rounded-2xl border border-white/20 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
          style={{
            transform: 'perspective(1100px) rotateX(12deg)',
          }}
        >
          <canvas ref={canvasRef} className="h-full w-full block" />
        </div>
      </div>

      {/* Photorealistic Scorer TV Cut-In Highlight Overlay */}
      {showHighlightCard && latestEvent && (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex justify-center">
          <div className="flex max-w-md items-center gap-3 rounded-2xl border border-amber-400/70 bg-slate-950/92 px-3.5 py-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-md">
            {highlightScorer && (
              <AthletePortrait
                athlete={highlightScorer}
                clubPrimary={latestEvent.team === 'home' ? homeColor : awayColor}
                size="md"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-display text-sm font-extrabold uppercase tracking-wider text-amber-300">
                  {sportId === 'basketball'
                    ? 'CLUTCH BUCKET!'
                    : sportId === 'tennis'
                      ? 'SET / RUBBER WON!'
                      : sportId === 'volleyball'
                        ? 'MONSTER POINT!'
                        : 'GOAL!!'}
                </span>
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-200">
                  {latestEvent.clock}
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs text-slate-200">{latestEvent.text}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
