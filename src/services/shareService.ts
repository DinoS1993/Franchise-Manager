/**
 * One-Tap Shareable Brag Card Generator & Native Share Service (`@capacitor/share` / Canvas PNG).
 *
 * Generates a crisp 16:9 (1280x720) dark-navy stadium composite PNG featuring:
 * - Club crest shield (`AC VALEN` or custom club identity)
 * - Trophy Lift / Star Signing / Big Rivalry Victory highlight plaque
 * - Clean `Franchise Manager` branding
 *
 * Triggers Android's native share sheet when `@capacitor/share` is present, Web Share API on
 * supported mobile browsers, or direct PNG download fallback on desktop browsers.
 */

import type { ClubIdentity } from '../types/game';
import { hapticsService } from './hapticsService';

export type BragCardKind = 'trophy' | 'signing' | 'rivalry';

export interface BragCardPayload {
  kind: BragCardKind;
  club: ClubIdentity;
  eyebrow: string;
  headline: string;
  subtitle: string;
  highlightBadge: string;
  statPills: string[];
  accentHex?: string;
}

interface CapacitorSharePlugin {
  share?: (opts: {
    title?: string;
    text?: string;
    url?: string;
    files?: string[];
    dialogTitle?: string;
  }) => Promise<void>;
}

interface CapacitorFilesystemPlugin {
  writeFile?: (opts: {
    path: string;
    data: string;
    directory?: string;
  }) => Promise<{ uri?: string }>;
}

interface CapacitorShareWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      Share?: CapacitorSharePlugin;
      Filesystem?: CapacitorFilesystemPlugin;
    };
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawClubCrest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  club: ClubIdentity
): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx + radius * 0.86, cy - radius * 0.62);
  ctx.lineTo(cx + radius * 0.74, cy + radius * 0.28);
  ctx.quadraticCurveTo(cx + radius * 0.52, cy + radius * 0.84, cx, cy + radius);
  ctx.quadraticCurveTo(cx - radius * 0.52, cy + radius * 0.84, cx - radius * 0.74, cy + radius * 0.28);
  ctx.lineTo(cx - radius * 0.86, cy - radius * 0.62);
  ctx.closePath();

  const grad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  grad.addColorStop(0, club.primaryColor || '#0EA5E9');
  grad.addColorStop(1, club.secondaryColor || '#F59E0B');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = '#F8FAFC';
  ctx.stroke();

  // Diagonal gloss
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy + radius * 0.15);
  ctx.lineTo(cx + radius, cy - radius * 0.65);
  ctx.lineTo(cx + radius, cy - radius * 0.2);
  ctx.lineTo(cx - radius, cy + radius * 0.6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 ${Math.round(radius * 0.56)}px "Barlow Condensed", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
  ctx.shadowBlur = 10;
  ctx.fillText((club.shortCode || 'AVA').slice(0, 4).toUpperCase(), cx, cy + 4);
  ctx.restore();
}

/**
 * Renders a crisp 1280×720 (16:9) composite brag card to an offscreen `<canvas>`
 * and returns a PNG data URL + Blob.
 */
export async function renderBragCardPng(
  payload: BragCardPayload
): Promise<{ dataUrl: string; blob: Blob | null; fileName: string }> {
  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: '', blob: null, fileName: 'franchise-manager-card.png' };
  }

  const primary = payload.club.primaryColor || '#0EA5E9';
  const accent = payload.accentHex || (payload.kind === 'trophy' ? '#FBBF24' : primary);

  // 1. Dark Navy Stadium Background + Radial Floodlight Glows
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#050B18');
  bg.addColorStop(0.55, '#0B1833');
  bg.addColorStop(1, '#040914');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const glowLeft = ctx.createRadialGradient(230, 140, 20, 230, 140, 520);
  glowLeft.addColorStop(0, `${primary}44`);
  glowLeft.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, width, height);

  const glowRight = ctx.createRadialGradient(1040, 560, 20, 1040, 560, 540);
  glowRight.addColorStop(0, `${accent}3D`);
  glowRight.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural stadium diagonal speed lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 2;
  for (let i = -300; i < width + 300; i += 90) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - 220, height);
    ctx.stroke();
  }

  // Top club accent stripe
  const stripe = ctx.createLinearGradient(0, 0, width, 0);
  stripe.addColorStop(0, primary);
  stripe.addColorStop(0.5, accent);
  stripe.addColorStop(1, payload.club.secondaryColor || '#F59E0B');
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 0, width, 8);

  // Outer glass stadium card frame
  drawRoundedRect(ctx, 48, 44, width - 96, height - 88, 28);
  ctx.fillStyle = 'rgba(8, 16, 34, 0.82)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = `${accent}66`;
  ctx.stroke();

  // Left: Club Crest + Identity
  drawClubCrest(ctx, 215, 290, 108, payload.club);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '900 34px "Barlow Condensed", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(payload.club.name.toUpperCase().slice(0, 22), 215, 442);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('7 SPORTS · 8 DIVISIONS', 215, 476);

  // Divider line between crest column and highlight showcase
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(375, 106);
  ctx.lineTo(375, 566);
  ctx.stroke();

  // Right: Hero Highlight Content
  const rx = 425;
  drawRoundedRect(ctx, rx, 108, 320, 42, 21);
  ctx.fillStyle = `${accent}26`;
  ctx.fill();
  ctx.strokeStyle = `${accent}99`;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = '900 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(payload.eyebrow.toUpperCase().slice(0, 32), rx + 20, 136);

  // Big Headline
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 62px "Barlow Condensed", system-ui, sans-serif';
  ctx.fillText(payload.headline.toUpperCase().slice(0, 28), rx, 232);

  // Subtitle
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(payload.subtitle.slice(0, 52), rx, 286);

  // Highlight Score / Trophy / OVR Plaque
  drawRoundedRect(ctx, rx, 322, 760, 108, 18);
  const plaqueGrad = ctx.createLinearGradient(rx, 322, rx + 760, 430);
  plaqueGrad.addColorStop(0, `${primary}36`);
  plaqueGrad.addColorStop(1, `${accent}28`);
  ctx.fillStyle = plaqueGrad;
  ctx.fill();
  ctx.strokeStyle = `${accent}88`;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 44px "JetBrains Mono", "Barlow Condensed", monospace';
  ctx.fillText(payload.highlightBadge.slice(0, 34), rx + 28, 391);

  // Stat pills row
  let pillX = rx;
  const pillY = 468;
  for (const rawPill of payload.statPills.slice(0, 3)) {
    const label = rawPill.slice(0, 24);
    ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.min(244, textW + 34);
    if (pillX + pillW > width - 80) break;
    drawRoundedRect(ctx, pillX, pillY, pillW, 44, 12);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(label, pillX + 17, pillY + 29);
    pillX += pillW + 14;
  }

  // Footer Bar: Clean Franchise Manager Branding
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fillRect(48, height - 104, width - 96, 60);
  ctx.fillStyle = '#38BDF8';
  ctx.font = '900 22px "Barlow Condensed", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FRANCHISE MANAGER', 82, height - 67);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('MULTI-SPORT CLUB DYNASTY', width - 82, height - 68);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), 'image/png');
    } catch {
      resolve(null);
    }
  });
  const slug = `${payload.club.shortCode || 'club'}_${payload.kind}_${Date.now()}`
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');

  return { dataUrl, blob, fileName: `${slug}.png` };
}

/**
 * Generates and shares a 16:9 brag card via Capacitor Share (Android), Web Share API,
 * or direct PNG download fallback on desktop browsers.
 */
export async function shareBragCard(
  payload: BragCardPayload
): Promise<{ ok: boolean; method: 'capacitor' | 'web_share' | 'download' | 'failed' }> {
  hapticsService.medium();
  const { dataUrl, blob, fileName } = await renderBragCardPng(payload);
  if (!dataUrl) return { ok: false, method: 'failed' };

  const shareText = `${payload.club.name} — ${payload.headline} (${payload.highlightBadge}) · Franchise Manager`;
  const cap =
    typeof window !== 'undefined' ? (window as CapacitorShareWindow).Capacitor : undefined;

  // 1. Native Android Share Sheet via `@capacitor/share` (+ optional `@capacitor/filesystem` PNG attachment)
  if (cap?.isNativePlatform?.() && cap.Plugins?.Share?.share) {
    try {
      let fileUri: string | undefined;
      if (cap.Plugins.Filesystem?.writeFile) {
        const base64 = dataUrl.split(',')[1] ?? '';
        const writeRes = await cap.Plugins.Filesystem.writeFile({
          path: fileName,
          data: base64,
          directory: 'CACHE',
        });
        fileUri = writeRes?.uri;
      }
      await cap.Plugins.Share.share({
        title: `${payload.club.name} · ${payload.headline}`,
        text: shareText,
        ...(fileUri ? { files: [fileUri] } : {}),
        dialogTitle: 'Share Club Highlight',
      });
      return { ok: true, method: 'capacitor' };
    } catch {
      // Fall through to Web Share / download
    }
  }

  // 2. Web Share API with PNG File attachment (mobile Chrome / Safari)
  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      const navWithCanShare = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
      };
      if (!navWithCanShare.canShare || navWithCanShare.canShare({ files: [file] })) {
        await navigator.share({
          title: `${payload.club.name} · ${payload.headline}`,
          text: shareText,
          files: [file],
        });
        return { ok: true, method: 'web_share' };
      }
    } catch {
      // Fall through to download
    }
  }

  // 3. Desktop PNG download fallback
  try {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { ok: true, method: 'download' };
  } catch {
    return { ok: false, method: 'failed' };
  }
}
