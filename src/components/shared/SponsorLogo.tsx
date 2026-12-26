import React from 'react';
import type { SponsorBrandId } from '../../types/game';

interface SponsorLogoProps {
  brandId?: SponsorBrandId;
  name?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function inferSponsorBrandId(name?: string, brandId?: SponsorBrandId): SponsorBrandId {
  if (brandId) return brandId;
  const lower = (name ?? '').toLowerCase();
  if (lower.includes('adria')) return 'adriatel';
  if (lower.includes('veloce')) return 'veloce';
  if (lower.includes('airway') || lower.includes('aether')) return 'euroairways';
  if (lower.includes('helios')) return 'helios';
  if (lower.includes('omni')) return 'omniglobal';
  if (lower.includes('voltrix')) return 'voltrix';
  if (lower.includes('kronos')) return 'kronos';
  return 'metrosport';
}

const BRAND_PALETTES: Record<
  SponsorBrandId,
  { bg: string; accent: string; accent2: string; mono: string }
> = {
  metrosport: { bg: '#0F172A', accent: '#38BDF8', accent2: '#F8FAFC', mono: 'MS' },
  adriatel: { bg: '#0C1E35', accent: '#22D3EE', accent2: '#3B82F6', mono: 'AT' },
  veloce: { bg: '#1F1016', accent: '#F43F5E', accent2: '#FB923C', mono: 'VL' },
  euroairways: { bg: '#0B1B36', accent: '#60A5FA', accent2: '#FBBF24', mono: 'EA' },
  helios: { bg: '#1E1608', accent: '#F59E0B', accent2: '#FDE047', mono: 'HF' },
  omniglobal: { bg: '#0F172A', accent: '#A855F7', accent2: '#38BDF8', mono: 'OG' },
  voltrix: { bg: '#0A1F18', accent: '#10B981', accent2: '#A3E635', mono: 'VX' },
  kronos: { bg: '#18181B', accent: '#E4E4E7', accent2: '#D4AF37', mono: 'KR' },
};

export const SponsorLogo: React.FC<SponsorLogoProps> = ({ brandId, name, size = 'md' }) => {
  const id = inferSponsorBrandId(name, brandId);
  const pal = BRAND_PALETTES[id];
  const dim = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';

  return (
    <div
      className={`${dim} relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 shadow-md`}
      style={{ backgroundColor: pal.bg }}
      aria-label={`${name ?? id} Sponsor Logo`}
    >
      <svg viewBox="0 0 48 48" className="h-full w-full">
        <defs>
          <linearGradient id={`sp_${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={pal.accent} />
            <stop offset="100%" stopColor={pal.accent2} />
          </linearGradient>
        </defs>
        {id === 'metrosport' && (
          <>
            <path d="M8 34 L16 14 L24 27 L32 14 L40 34" fill="none" stroke={`url(#sp_${id})`} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="24" cy="11" r="3" fill={pal.accent} />
          </>
        )}
        {id === 'adriatel' && (
          <>
            <path d="M10 34 Q24 10 38 34" fill="none" stroke={`url(#sp_${id})`} strokeWidth="3.5" strokeLinecap="round" />
            <path d="M16 34 Q24 19 32 34" fill="none" stroke={pal.accent2} strokeWidth="3" strokeLinecap="round" />
            <circle cx="24" cy="34" r="3.5" fill={pal.accent} />
          </>
        )}
        {id === 'veloce' && (
          <>
            <path d="M8 14 L22 36 L40 12 L28 12 L22 24 L16 14 Z" fill={`url(#sp_${id})`} />
            <path d="M30 34 L40 34" stroke={pal.accent2} strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        {id === 'euroairways' && (
          <>
            <path d="M8 30 L40 14 L28 34 L22 26 Z" fill={`url(#sp_${id})`} />
            <path d="M10 35 L34 35" stroke={pal.accent2} strokeWidth="2.5" strokeLinecap="round" />
          </>
        )}
        {id === 'helios' && (
          <>
            <circle cx="24" cy="24" r="9" fill={`url(#sp_${id})`} />
            <path d="M24 7 V12 M24 36 V41 M7 24 H12 M36 24 H41 M12 12 L16 16 M32 32 L36 36 M36 12 L32 16 M16 32 L12 36" stroke={pal.accent2} strokeWidth="2.6" strokeLinecap="round" />
          </>
        )}
        {id === 'omniglobal' && (
          <>
            <circle cx="24" cy="24" r="14" fill="none" stroke={`url(#sp_${id})`} strokeWidth="3.2" />
            <ellipse cx="24" cy="24" rx="6.5" ry="14" fill="none" stroke={pal.accent2} strokeWidth="2.2" />
            <line x1="10" y1="24" x2="38" y2="24" stroke={pal.accent} strokeWidth="2.2" />
          </>
        )}
        {id === 'voltrix' && (
          <path d="M27 7 L12 26 H23 L20 41 L36 21 H25 Z" fill={`url(#sp_${id})`} />
        )}
        {id === 'kronos' && (
          <>
            <polygon points="24,8 38,24 24,40 10,24" fill="none" stroke={pal.accent2} strokeWidth="3" />
            <circle cx="24" cy="24" r="5" fill={pal.accent} />
            <line x1="24" y1="24" x2="29" y2="18" stroke={pal.bg} strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
      </svg>
    </div>
  );
};
