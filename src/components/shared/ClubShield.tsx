import React, { useId } from 'react';
import type {
  ClubCrestConfig,
  CrestFrameStyle,
  CrestIconId,
  CrestPatternId,
  CrestShapeId,
} from '../../types/game';

interface ClubShieldProps {
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  crest?: ClubCrestConfig;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const DEFAULT_CREST: ClubCrestConfig = {
  shape: 'classic',
  pattern: 'stripes',
  icon: 'crown',
  frame: 'gold',
  accentColor: '#FDE047',
};

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'h-10 w-9',
  md: 'h-12 w-11',
  lg: 'h-20 w-18',
  xl: 'h-32 w-28',
};

function getShapePath(shape: CrestShapeId): string {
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

function getFrameStops(frame: CrestFrameStyle): [string, string, string] {
  switch (frame) {
    case 'platinum':
      return ['#F8FAFC', '#94A3B8', '#E2E8F0'];
    case 'carbon':
      return ['#38BDF8', '#0F172A', '#38BDF8'];
    case 'gold':
    default:
      return ['#FEF08A', '#D97706', '#FDE047'];
  }
}

function renderPattern(pattern: CrestPatternId, primary: string, secondary: string) {
  switch (pattern) {
    case 'stripes':
      return (
        <>
          <rect x="0" y="0" width="100" height="112" fill={primary} />
          <rect x="16" y="0" width="14" height="112" fill={secondary} opacity="0.92" />
          <rect x="43" y="0" width="14" height="112" fill={secondary} opacity="0.92" />
          <rect x="70" y="0" width="14" height="112" fill={secondary} opacity="0.92" />
        </>
      );
    case 'sash':
      return (
        <>
          <rect x="0" y="0" width="100" height="112" fill={primary} />
          <polygon points="-10,95 85,-10 112,12 18,118" fill={secondary} opacity="0.95" />
        </>
      );
    case 'half':
      return (
        <>
          <rect x="0" y="0" width="50" height="112" fill={primary} />
          <rect x="50" y="0" width="50" height="112" fill={secondary} />
        </>
      );
    case 'chevron':
      return (
        <>
          <rect x="0" y="0" width="100" height="112" fill={primary} />
          <polygon points="0,34 50,62 100,34 100,56 50,84 0,56" fill={secondary} opacity="0.95" />
        </>
      );
    case 'quartered':
      return (
        <>
          <rect x="0" y="0" width="50" height="56" fill={primary} />
          <rect x="50" y="0" width="50" height="56" fill={secondary} />
          <rect x="0" y="56" width="50" height="56" fill={secondary} />
          <rect x="50" y="56" width="50" height="56" fill={primary} />
        </>
      );
    case 'solid':
    default:
      return (
        <>
          <rect x="0" y="0" width="100" height="112" fill={primary} />
          <circle cx="50" cy="40" r="46" fill={secondary} opacity="0.22" />
        </>
      );
  }
}

function renderEmblem(icon: CrestIconId, accent: string) {
  switch (icon) {
    case 'crown':
      return (
        <path
          d="M27 50 L31 30 L42 39 L50 24 L58 39 L69 30 L73 50 Z M28 53 H72 V58 H28 Z"
          fill={accent}
          stroke="#020617"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      );
    case 'wings':
      return (
        <g fill={accent} stroke="#020617" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M50 48 L20 30 L27 42 L18 44 L31 53 L25 58 L46 57 Z" />
          <path d="M50 48 L80 30 L73 42 L82 44 L69 53 L75 58 L54 57 Z" />
          <polygon points="50,24 55,39 50,55 45,39" />
        </g>
      );
    case 'bolt':
      return (
        <polygon
          points="56,21 31,52 48,52 42,76 69,44 52,44"
          fill={accent}
          stroke="#020617"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      );
    case 'flame':
      return (
        <path
          d="M50 21 C59 33 67 41 64 55 C62 63 56 68 50 69 C42 68 35 61 36 51 C37 43 43 38 45 33 C47 37 49 38 50 21 Z"
          fill={accent}
          stroke="#020617"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      );
    case 'trophy':
      return (
        <path
          d="M34 25 H66 V39 C66 49 59 55 50 56 C41 55 34 49 34 39 Z M34 29 H25 C25 39 29 44 35 44 M66 29 H75 C75 39 71 44 65 44 M46 56 H54 V64 H62 V69 H38 V64 H46 Z"
          fill={accent}
          stroke="#020617"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      );
    case 'swords':
      return (
        <g stroke={accent} strokeWidth="4.5" strokeLinecap="round">
          <line x1="30" y1="26" x2="70" y2="66" />
          <line x1="70" y1="26" x2="30" y2="66" />
          <circle cx="50" cy="46" r="7" fill="#020617" stroke={accent} strokeWidth="2.5" />
        </g>
      );
    case 'laurel':
      return (
        <g fill="none" stroke={accent} strokeWidth="3.2" strokeLinecap="round">
          <path d="M35 64 C23 55 23 36 36 26" />
          <path d="M65 64 C77 55 77 36 64 26" />
          <polygon
            points="50,27 54,37 64,37 56,43 59,53 50,47 41,53 44,43 36,37 46,37"
            fill={accent}
            stroke="#020617"
            strokeWidth="1.6"
          />
        </g>
      );
    case 'star':
    default:
      return (
        <polygon
          points="50,22 57,38 74,39 61,50 65,67 50,58 35,67 39,50 26,39 43,38"
          fill={accent}
          stroke="#020617"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      );
  }
}

/**
 * Modern 3D-lit Metallic SVG Pro Club Crest (EA FC / Champions League badge studio quality).
 */
export const ClubShield: React.FC<ClubShieldProps> = ({
  shortCode,
  primaryColor,
  secondaryColor,
  crest,
  size = 'md',
}) => {
  const uid = useId().replace(/:/g, '');
  const cfg = crest ?? DEFAULT_CREST;
  const shapePath = getShapePath(cfg.shape);
  const [f1, f2, f3] = getFrameStops(cfg.frame);
  const code = (shortCode || 'FMC').slice(0, 3).toUpperCase();

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${SIZE_CLASSES[size]}`}
      aria-label={`Club crest ${code}`}
    >
      <svg
        viewBox="0 0 100 112"
        className="h-full w-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)]"
      >
        <defs>
          <clipPath id={`clip-${uid}`}>
            <path d={shapePath} />
          </clipPath>
          <linearGradient id={`frame-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={f1} />
            <stop offset="50%" stopColor={f2} />
            <stop offset="100%" stopColor={f3} />
          </linearGradient>
          <linearGradient id={`gloss-${uid}`} x1="0" y1="0" x2="0.85" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.32" />
            <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="52%" stopColor="#020617" stopOpacity="0.0" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0.44" />
          </linearGradient>
        </defs>

        {/* Pattern Fill Clipped to Shield Shape */}
        <g clipPath={`url(#clip-${uid})`}>
          {renderPattern(cfg.pattern, primaryColor, secondaryColor)}
          {/* Inner dark vignette + 3D specular gloss sweep */}
          <path d={shapePath} fill={`url(#gloss-${uid})`} />
          {/* Sleek Lower Monogram Ribbon */}
          <rect x="6" y="72" width="88" height="22" fill="#020617" opacity="0.76" />
          <line x1="6" y1="72" x2="94" y2="72" stroke={`url(#frame-${uid})`} strokeWidth="1.5" opacity="0.8" />
        </g>

        {/* Center Metallic Emblem */}
        {renderEmblem(cfg.icon, cfg.accentColor || '#FDE047')}

        {/* Crisp Club Monogram */}
        <text
          data-i18n-ignore="true"
          x="50"
          y="87"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="14.5"
          fontWeight="900"
          letterSpacing="1.6"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {code}
        </text>

        {/* Outer Metallic Bevel Frame */}
        <path
          d={shapePath}
          fill="none"
          stroke={`url(#frame-${uid})`}
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <path
          d={shapePath}
          fill="none"
          stroke="#020617"
          strokeWidth="1.2"
          opacity="0.65"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
