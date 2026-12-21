import React from 'react';
import type { FacilityId } from '../../types/game';
import { getFacilityVisualTier, type FacilityVisualTier } from '../../engine/facilityVisuals';

interface FacilityBuildingArtProps {
  facilityId: FacilityId;
  level: number;
  overrideTier?: FacilityVisualTier;
  primaryColor?: string;
  secondaryColor?: string;
  isUpgrading?: boolean;
  subWingCount?: number;
  className?: string;
}

/**
 * Custom 5-Stage Isometric Architectural SVG Renderer for all 8 Campus facilities.
 * Visibly evolves from Empty Plot (Tier 0) -> Local (Tier 1) -> Pro (Tier 2) -> Elite (Tier 3) -> Iconic (Tier 4),
 * tinted with the user's club colors + animated construction crane when upgrading.
 */
export const FacilityBuildingArt: React.FC<FacilityBuildingArtProps> = ({
  facilityId,
  level,
  overrideTier,
  primaryColor = '#0EA5E9',
  secondaryColor = '#F59E0B',
  isUpgrading = false,
  subWingCount = 0,
  className = 'h-20 w-28',
}) => {
  const tier: FacilityVisualTier = overrideTier ?? getFacilityVisualTier(level);
  const uid = `${facilityId}_${tier}`;
  const gold = '#FBBF24';
  const brightGold = '#FDE047';

  // Common isometric ground base diamond (160x110 viewBox)
  const renderGroundPad = () => (
    <g>
      {/* Ambient aura glow for Elite (3) & Iconic (4) tiers */}
      {tier >= 3 && (
        <ellipse
          cx="80"
          cy="74"
          rx={tier === 4 ? 68 : 60}
          ry={tier === 4 ? 30 : 25}
          fill={tier === 4 ? gold : primaryColor}
          opacity={tier === 4 ? 0.24 : 0.18}
        />
      )}
      {/* Isometric lawn / concrete plaza diamond */}
      <polygon
        points="80,44 146,74 80,104 14,74"
        fill={tier === 0 ? '#1E293B' : tier >= 3 ? '#0F172A' : '#142620'}
        stroke={
          isUpgrading
            ? gold
            : tier === 4
              ? brightGold
              : tier === 3
                ? primaryColor
                : '#334155'
        }
        strokeWidth={tier >= 3 || isUpgrading ? 1.8 : 1.1}
        strokeDasharray={tier === 0 ? '4 3' : undefined}
      />
      {/* Rim depth */}
      <polygon points="14,74 80,104 80,108 14,78" fill="#090D16" opacity="0.85" />
      <polygon points="146,74 80,104 80,108 146,78" fill="#0F172A" opacity="0.85" />

      {/* Sub-department glowing wing pips along front edge */}
      {subWingCount > 0 &&
        tier > 0 &&
        Array.from({ length: Math.min(6, subWingCount) }).map((_, i) => {
          const t = (i + 1) / (Math.min(6, subWingCount) + 1);
          const px = 28 + t * 104;
          const py = 86 + (1 - Math.abs(t - 0.5) * 2) * 14;
          return (
            <circle
              key={i}
              cx={px}
              cy={py}
              r={2.1}
              fill="#34D399"
              stroke="#064E3B"
              strokeWidth="0.6"
            />
          );
        })}
    </g>
  );

  // Stage 0: Empty Construction Plot (shared foundation with facility-specific ground hint)
  const renderEmptyPlot = () => (
    <g>
      <polygon points="80,54 124,74 80,94 36,74" fill="#292524" opacity="0.9" />
      {/* Survey grid lines */}
      <line x1="58" y1="64" x2="102" y2="84" stroke="#64748B" strokeWidth="0.7" strokeDasharray="3 2" />
      <line x1="102" y1="64" x2="58" y2="84" stroke="#64748B" strokeWidth="0.7" strokeDasharray="3 2" />
      {/* Corner safety pylons */}
      {[
        [80, 54],
        [124, 74],
        [80, 94],
        [36, 74],
      ].map(([x, y], idx) => (
        <g key={idx}>
          <rect x={x - 1.5} y={y - 6} width="3" height="6" fill="#F59E0B" rx="0.6" />
          <rect x={x - 1.5} y={y - 4} width="3" height="1.5" fill="#FFFBEB" />
        </g>
      ))}
      {/* Blueprint board */}
      <rect x="65" y="65" width="30" height="12" rx="2" fill="#0F172A" stroke="#38BDF8" strokeWidth="1" />
      <text
        x="80"
        y="73"
        textAnchor="middle"
        fill="#7DD3FC"
        fontSize="6.5"
        fontWeight="800"
        fontFamily="monospace"
      >
        PLOT
      </text>
    </g>
  );

  // 1. MAIN STADIUM (Tier 1 -> 4)
  const renderStadium = () => {
    const pitchRx = tier === 1 ? 26 : tier === 2 ? 28 : 30;
    const pitchRy = tier === 1 ? 12 : 13;
    return (
      <g>
        {/* Outer bowl shell grows taller & grander with tier */}
        {tier >= 2 && (
          <ellipse
            cx="80"
            cy="72"
            rx={tier === 4 ? 54 : tier === 3 ? 50 : 44}
            ry={tier === 4 ? 25 : tier === 3 ? 23 : 20}
            fill="#1E293B"
            stroke={tier === 4 ? gold : primaryColor}
            strokeWidth={tier === 4 ? 2 : 1.3}
          />
        )}
        {/* Upper stands body */}
        {tier === 1 && (
          <>
            {/* Simple twin uncovered bleachers */}
            <polygon points="48,66 76,53 84,57 56,70" fill="#475569" stroke="#94A3B8" strokeWidth="0.7" />
            <polygon points="76,87 104,74 112,78 84,91" fill="#334155" stroke="#64748B" strokeWidth="0.7" />
          </>
        )}
        {tier >= 2 && (
          <ellipse
            cx="80"
            cy={tier >= 3 ? 65 : 68}
            rx={tier === 4 ? 54 : tier === 3 ? 50 : 44}
            ry={tier === 4 ? 24 : tier === 3 ? 22 : 19}
            fill={tier === 4 ? '#1E293B' : '#334155'}
            stroke={tier === 4 ? brightGold : tier === 3 ? primaryColor : '#94A3B8'}
            strokeWidth={tier === 4 ? 2.2 : 1.4}
          />
        )}
        {/* Club-colored tiered roof canopy */}
        {tier >= 3 && (
          <path
            d={
              tier === 4
                ? 'M 26,65 A 54,24 0 1,1 134,65 A 54,24 0 1,1 26,65 M 44,65 A 36,15 0 1,0 116,65 A 36,15 0 1,0 44,65 Z'
                : 'M 30,65 A 50,22 0 1,1 130,65 A 50,22 0 1,1 30,65 M 46,65 A 34,14 0 1,0 114,65 A 34,14 0 1,0 46,65 Z'
            }
            fillRule="evenodd"
            fill={tier === 4 ? `url(#grad_${uid})` : '#E2E8F0'}
            opacity={tier === 4 ? 0.96 : 0.88}
          />
        )}
        {/* Club LED ribbon ring */}
        {tier >= 2 && (
          <ellipse
            cx="80"
            cy={tier >= 3 ? 65 : 68}
            rx={tier === 4 ? 41 : tier === 3 ? 38 : 35}
            ry={tier === 4 ? 17 : tier === 3 ? 16 : 15}
            fill="none"
            stroke={primaryColor}
            strokeWidth={tier >= 3 ? 2.4 : 1.6}
          />
        )}
        {/* Lush Green Pitch inside */}
        <ellipse
          cx="80"
          cy={tier >= 3 ? 67 : 70}
          rx={pitchRx}
          ry={pitchRy}
          fill="#15803D"
          stroke="#4ADE80"
          strokeWidth="0.9"
        />
        <line x1="80" y1={tier >= 3 ? 54 : 58} x2="80" y2={tier >= 3 ? 80 : 82} stroke="#DCFCE7" strokeWidth="0.7" opacity="0.85" />
        <ellipse cx="80" cy={tier >= 3 ? 67 : 70} rx="5" ry="2.4" fill="none" stroke="#DCFCE7" strokeWidth="0.7" opacity="0.85" />

        {/* Floodlight towers (2 at Tier 1, 4 at Tier 2+, glowing sky beams at Tier 4) */}
        {(tier === 1
          ? [
              [48, 56],
              [112, 56],
            ]
          : [
              [36, 56],
              [124, 56],
              [42, 82],
              [118, 82],
            ]
        ).map(([fx, fy], idx) => (
          <g key={idx}>
            {tier === 4 && (
              <polygon
                points={`${fx},${fy - 22} ${fx - 10},${fy - 44} ${fx + 10},${fy - 44}`}
                fill={brightGold}
                opacity="0.16"
              />
            )}
            <line
              x1={fx}
              y1={fy}
              x2={fx}
              y2={fy - (tier >= 3 ? 22 : 16)}
              stroke="#CBD5E1"
              strokeWidth={tier >= 3 ? 1.8 : 1.3}
            />
            <rect
              x={fx - 4}
              y={fy - (tier >= 3 ? 24 : 18)}
              width="8"
              height="3.5"
              rx="1"
              fill={tier === 4 ? brightGold : '#F8FAFC'}
            />
          </g>
        ))}

        {/* Tier 4 Iconic Golden Crown Arch */}
        {tier === 4 && (
          <path
            d="M 38,54 Q 80,18 122,54"
            fill="none"
            stroke={brightGold}
            strokeWidth="2.4"
            opacity="0.95"
          />
        )}
      </g>
    );
  };

  // 2. INDOOR MULTI-PURPOSE ARENA (Tier 1 -> 4)
  const renderArena = () => (
    <g>
      {tier === 1 ? (
        <>
          {/* Modest rectangular gym hall */}
          <polygon points="80,50 116,66 116,78 80,94 44,78 44,66" fill="#334155" stroke="#94A3B8" strokeWidth="1" />
          <polygon points="80,46 118,63 80,80 42,63" fill="#475569" stroke={primaryColor} strokeWidth="1.4" />
          <polygon points="80,46 118,63 80,68 42,63" fill="#64748B" opacity="0.5" />
        </>
      ) : (
        <>
          {/* Oval / Domed Indoor Arena growing taller & sleeker */}
          <path
            d={
              tier === 4
                ? 'M 30,72 L 30,58 A 50,24 0 0,1 130,58 L 130,72 A 50,22 0 0,1 30,72 Z'
                : tier === 3
                  ? 'M 34,73 L 34,60 A 46,21 0 0,1 126,60 L 126,73 A 46,20 0 0,1 34,73 Z'
                  : 'M 40,74 L 40,63 A 40,18 0 0,1 120,63 L 120,74 A 40,17 0 0,1 40,74 Z'
            }
            fill="#1E293B"
            stroke={tier === 4 ? gold : primaryColor}
            strokeWidth={tier === 4 ? 1.8 : 1.2}
          />
          {/* Dome shell */}
          <ellipse
            cx="80"
            cy={tier === 4 ? 54 : tier === 3 ? 57 : 61}
            rx={tier === 4 ? 50 : tier === 3 ? 46 : 40}
            ry={tier === 4 ? 22 : tier === 3 ? 19 : 16}
            fill={`url(#grad_${uid})`}
            stroke={tier === 4 ? brightGold : '#E2E8F0'}
            strokeWidth={tier === 4 ? 2 : 1.2}
          />
          {/* Architectural ribs on dome */}
          <path
            d={`M ${tier === 4 ? 36 : 44},${tier === 4 ? 54 : 58} Q 80,${tier === 4 ? 26 : 36} ${tier === 4 ? 124 : 116},${tier === 4 ? 54 : 58}`}
            fill="none"
            stroke={tier === 4 ? brightGold : '#F8FAFC'}
            strokeWidth="1.4"
            opacity="0.7"
          />
          {/* Glowing Club LED Ribbon */}
          <path
            d={`M ${tier === 4 ? 32 : 38},68 Q 80,${tier === 4 ? 86 : 82} ${tier === 4 ? 128 : 122},68`}
            fill="none"
            stroke={primaryColor}
            strokeWidth={tier >= 3 ? 2.8 : 2}
          />
          {/* Tier 3-4 Rooftop Halo Beacon */}
          {tier >= 3 && (
            <ellipse
              cx="80"
              cy={tier === 4 ? 44 : 49}
              rx={tier === 4 ? 18 : 13}
              ry={tier === 4 ? 7 : 5}
              fill={tier === 4 ? brightGold : '#38BDF8'}
              opacity="0.85"
            />
          )}
        </>
      )}
    </g>
  );

  // 3. AQUATIC CENTER (Tier 1 -> 4)
  const renderAquatics = () => (
    <g>
      {/* Turquoise Olympic Pool */}
      <polygon
        points="80,54 118,71 80,88 42,71"
        fill="#0284C7"
        stroke="#7DD3FC"
        strokeWidth="1.4"
      />
      {/* Lane lines */}
      <line x1="56" y1="65" x2="94" y2="82" stroke="#BAE6FD" strokeWidth="0.7" opacity="0.7" />
      <line x1="64" y1="61" x2="102" y2="78" stroke="#BAE6FD" strokeWidth="0.7" opacity="0.7" />
      <line x1="72" y1="58" x2="110" y2="75" stroke="#BAE6FD" strokeWidth="0.7" opacity="0.7" />

      {/* Diving Tower at Tier 2+ */}
      {tier >= 2 && (
        <g>
          <rect x="44" y="48" width="4" height="18" fill="#E2E8F0" />
          <rect x="44" y="48" width="11" height="2.5" fill={primaryColor} />
          <rect x="44" y="54" width="9" height="2" fill="#94A3B8" />
        </g>
      )}

      {/* Translucent Wave Canopy Roof at Tier 2-4 */}
      {tier >= 2 && (
        <path
          d={
            tier === 4
              ? 'M 28,68 Q 54,22 80,44 Q 106,20 132,68 Q 106,54 80,60 Q 54,54 28,68 Z'
              : tier === 3
                ? 'M 34,68 Q 64,28 96,46 Q 114,34 128,68 Q 98,56 80,62 Q 56,56 34,68 Z'
                : 'M 42,60 L 80,42 L 118,60 L 118,65 L 80,47 L 42,65 Z'
          }
          fill={tier === 4 ? '#E0F2FE' : '#38BDF8'}
          fillOpacity={tier === 4 ? 0.52 : 0.34}
          stroke={tier === 4 ? brightGold : '#7DD3FC'}
          strokeWidth={tier === 4 ? 2 : 1.3}
        />
      )}
      {tier === 4 && (
        <path
          d="M 32,64 Q 80,18 128,64"
          fill="none"
          stroke={brightGold}
          strokeWidth="1.8"
          opacity="0.9"
        />
      )}
    </g>
  );

  // 4. TENNIS & RACQUET CENTER (Tier 1 -> 4)
  const renderTennis = () => (
    <g>
      {/* Surrounding stadium bowl for Tier 3-4 */}
      {tier >= 3 && (
        <polygon
          points="80,42 132,66 132,76 80,99 28,76 28,66"
          fill="#1E293B"
          stroke={tier === 4 ? brightGold : primaryColor}
          strokeWidth={tier === 4 ? 2 : 1.4}
        />
      )}
      {/* Terracotta Clay Show Court */}
      <polygon
        points="80,55 114,71 80,87 46,71"
        fill="#C2410C"
        stroke="#FDBA74"
        strokeWidth="1.2"
      />
      {/* White court lines & net */}
      <polygon points="80,59 106,71 80,83 54,71" fill="none" stroke="#FFF7ED" strokeWidth="0.8" />
      <line x1="63" y1="63" x2="97" y2="79" stroke="#FFFFFF" strokeWidth="1.4" />

      {/* Side Grandstand at Tier 2 */}
      {tier === 2 && (
        <polygon points="44,64 78,48 86,52 52,68" fill="#334155" stroke={primaryColor} strokeWidth="1.2" />
      )}

      {/* Retractable Show-Court Roof Canopy at Tier 3-4 */}
      {tier >= 3 && (
        <>
          <path
            d="M 30,62 L 80,38 L 130,62 L 116,68 L 80,50 L 44,68 Z"
            fill={tier === 4 ? '#F8FAFC' : '#CBD5E1'}
            opacity="0.85"
            stroke={tier === 4 ? brightGold : primaryColor}
            strokeWidth="1.4"
          />
          {tier === 4 && (
            <>
              <line x1="80" y1="38" x2="80" y2="20" stroke={brightGold} strokeWidth="2.2" />
              <circle cx="80" cy="19" r="3.2" fill={brightGold} />
            </>
          )}
        </>
      )}
    </g>
  );

  // 5. YOUTH ACADEMY (Tier 1 -> 4)
  const renderAcademy = () => (
    <g>
      {/* Mini training pitches */}
      <polygon points="94,62 126,76 106,86 74,72" fill="#16A34A" stroke="#86EFAC" strokeWidth="0.9" />
      {tier >= 2 && (
        <polygon points="68,74 96,86 80,94 52,82" fill="#15803D" stroke="#86EFAC" strokeWidth="0.8" />
      )}

      {/* Main Academy Residence Hall (grows stories with tier) */}
      {(() => {
        const h = tier === 1 ? 12 : tier === 2 ? 20 : tier === 3 ? 28 : 34;
        return (
          <g>
            {/* Left wall */}
            <polygon
              points={`38,${70 - h} 64,${82 - h} 64,82 38,70`}
              fill="#1E293B"
              stroke={primaryColor}
              strokeWidth="1"
            />
            {/* Right glass facade */}
            <polygon
              points={`64,${82 - h} 90,${70 - h} 90,70 64,82`}
              fill="#0F172A"
              stroke={tier === 4 ? brightGold : '#38BDF8'}
              strokeWidth="1.1"
            />
            {/* Roof */}
            <polygon
              points={`64,${58 - h} 90,${70 - h} 64,${82 - h} 38,${70 - h}`}
              fill={tier === 4 ? gold : primaryColor}
              opacity="0.9"
            />
            {/* Glowing window rows */}
            {Array.from({ length: tier }).map((_, row) => (
              <line
                key={row}
                x1="67"
                y1={77 - row * 7}
                x2="86"
                y2={68 - row * 7}
                stroke={tier === 4 ? brightGold : '#38BDF8'}
                strokeWidth="2"
                strokeDasharray="3 2"
              />
            ))}
          </g>
        );
      })()}

      {/* Tier 4 Indoor Training Dome + Golden Star */}
      {tier === 4 && (
        <g>
          <ellipse cx="108" cy="64" rx="18" ry="10" fill="#E2E8F0" stroke={brightGold} strokeWidth="1.6" />
          <circle cx="64" cy="24" r="4" fill={brightGold} />
        </g>
      )}
    </g>
  );

  // 6. MEDICAL & PERFORMANCE LAB (Tier 1 -> 4)
  const renderMedical = () => {
    const h = tier === 1 ? 14 : tier === 2 ? 22 : tier === 3 ? 28 : 34;
    return (
      <g>
        {/* Clean white/slate biomedical tower */}
        <polygon
          points={`46,${70 - h} 80,${86 - h} 80,86 46,70`}
          fill="#E2E8F0"
          stroke="#94A3B8"
          strokeWidth="1"
        />
        <polygon
          points={`80,${86 - h} 114,${70 - h} 114,70 80,86`}
          fill="#CBD5E1"
          stroke={tier >= 3 ? '#22D3EE' : '#94A3B8'}
          strokeWidth="1.2"
        />
        <polygon
          points={`80,${54 - h} 114,${70 - h} 80,${86 - h} 46,${70 - h}`}
          fill="#F8FAFC"
          stroke={tier === 4 ? brightGold : '#38BDF8'}
          strokeWidth="1.3"
        />

        {/* Medical Cross on Roof */}
        <rect x="78" y={63 - h} width="4" height="12" rx="0.8" fill="#F43F5E" />
        <rect x="74" y={67 - h} width="12" height="4" rx="0.8" fill="#F43F5E" />

        {/* Cryo-Tech Side Pod at Tier 3-4 */}
        {tier >= 3 && (
          <g>
            <ellipse cx="116" cy="70" rx="13" ry="8" fill="#0891B2" stroke="#67E8F9" strokeWidth="1.4" />
            <ellipse cx="116" cy="67" rx="8" ry="4.5" fill="#A5F3FC" opacity="0.65" />
          </g>
        )}
        {/* Tier 4 Bio-Energy Spire */}
        {tier === 4 && (
          <g>
            <ellipse cx="80" cy={70 - h} rx="18" ry="8" fill="none" stroke={brightGold} strokeWidth="1.5" />
            <circle cx="80" cy={50 - h} r="4.5" fill="#22D3EE" stroke={brightGold} strokeWidth="1.4" />
          </g>
        )}
      </g>
    );
  };

  // 7. COMMERCIAL & FAN PLAZA (Tier 1 -> 4)
  const renderCommercial = () => {
    const h = tier === 1 ? 13 : tier === 2 ? 21 : tier === 3 ? 28 : 34;
    return (
      <g>
        {/* Flagship Megastore Glass Mall */}
        <polygon
          points={`44,${72 - h} 80,${88 - h} 80,88 44,72`}
          fill="#1E293B"
          stroke={secondaryColor}
          strokeWidth="1.1"
        />
        <polygon
          points={`80,${88 - h} 116,${72 - h} 116,72 80,88`}
          fill="#0F172A"
          stroke={tier === 4 ? brightGold : primaryColor}
          strokeWidth="1.3"
        />
        <polygon
          points={`80,${56 - h} 116,${72 - h} 80,${88 - h} 44,${72 - h}`}
          fill={tier === 4 ? gold : primaryColor}
          opacity="0.92"
        />

        {/* Illuminated Jumbotron / Storefront Screen at Tier 2+ */}
        {tier >= 2 && (
          <polygon
            points={`85,${82 - h * 0.65} 110,${70 - h * 0.65} 110,${80 - h * 0.65} 85,${92 - h * 0.65}`}
            fill="#38BDF8"
            stroke="#F8FAFC"
            strokeWidth="1"
          />
        )}

        {/* Broadcast Tower at Tier 3-4 */}
        {tier >= 3 && (
          <g>
            <line x1="54" y1={66 - h} x2="54" y2={38 - h * 0.5} stroke="#E2E8F0" strokeWidth="2" />
            <circle cx="54" cy={36 - h * 0.5} r="3" fill={tier === 4 ? brightGold : '#F43F5E'} />
          </g>
        )}

        {/* Tier 4 Golden Trophy Dome */}
        {tier === 4 && (
          <ellipse cx="80" cy={66 - h} rx="15" ry="8" fill={brightGold} stroke="#FFFBEB" strokeWidth="1.2" />
        )}
      </g>
    );
  };

  // 8. TACTICAL ANALYTICS HUB (Tier 1 -> 4)
  const renderAnalytics = () => {
    const h = tier === 1 ? 14 : tier === 2 ? 22 : tier === 3 ? 30 : 38;
    return (
      <g>
        {/* Sleek Hex / Command Tower */}
        <polygon
          points={`52,${70 - h} 80,${84 - h} 80,84 52,70`}
          fill="#0F172A"
          stroke="#38BDF8"
          strokeWidth="1.1"
        />
        <polygon
          points={`80,${84 - h} 108,${70 - h} 108,70 80,84`}
          fill="#1E293B"
          stroke={tier === 4 ? brightGold : '#0EA5E9'}
          strokeWidth="1.2"
        />
        <polygon
          points={`80,${56 - h} 108,${70 - h} 80,${84 - h} 52,${70 - h}`}
          fill="#0284C7"
          stroke="#7DD3FC"
          strokeWidth="1.1"
        />

        {/* Holographic Data Rings at Tier 3-4 */}
        {tier >= 3 && (
          <ellipse
            cx="80"
            cy={72 - h * 0.5}
            rx="34"
            ry="13"
            fill="none"
            stroke={tier === 4 ? brightGold : '#38BDF8'}
            strokeWidth="1.5"
            strokeDasharray="6 3"
          />
        )}

        {/* Satellite Dish / Orbital Spire */}
        <line x1="80" y1={66 - h} x2="80" y2={48 - h * 0.8} stroke="#E2E8F0" strokeWidth="1.8" />
        <path
          d={`M 72,${52 - h * 0.8} Q 80,${58 - h * 0.8} 88,${52 - h * 0.8}`}
          fill="none"
          stroke={tier === 4 ? brightGold : '#7DD3FC'}
          strokeWidth="2.2"
        />
        <circle cx="80" cy={46 - h * 0.8} r={tier === 4 ? 3.5 : 2.3} fill={tier === 4 ? brightGold : '#38BDF8'} />
      </g>
    );
  };

  // Active Construction Crane Overlay
  const renderConstructionCrane = () => (
    <g>
      {/* Tower Crane Mast */}
      <line x1="126" y1="74" x2="126" y2="18" stroke="#F59E0B" strokeWidth="2.6" />
      {/* Crane Boom Arm */}
      <line x1="82" y1="22" x2="138" y2="22" stroke="#FBBF24" strokeWidth="2.4" />
      <line x1="126" y1="14" x2="86" y2="22" stroke="#FDE68A" strokeWidth="1" />
      {/* Hanging hook & cable */}
      <line x1="94" y1="22" x2="94" y2="42" stroke="#F8FAFC" strokeWidth="1.1" strokeDasharray="2 1" />
      <rect x="90" y="42" width="8" height="4" rx="1" fill="#F59E0B" />
    </g>
  );

  const renderFacilityBody = () => {
    if (tier === 0) return renderEmptyPlot();
    switch (facilityId) {
      case 'stadium':
        return renderStadium();
      case 'arena':
        return renderArena();
      case 'aquatic_center':
        return renderAquatics();
      case 'tennis_center':
        return renderTennis();
      case 'youth_academy':
        return renderAcademy();
      case 'medical_lab':
        return renderMedical();
      case 'commercial_plaza':
        return renderCommercial();
      case 'analytics_hub':
        return renderAnalytics();
    }
  };

  return (
    <svg
      viewBox="0 0 160 112"
      className={className}
      role="img"
      aria-label={`${facilityId} Tier ${tier} building`}
    >
      <defs>
        <linearGradient id={`grad_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={tier === 4 ? '#FEF3C7' : '#F8FAFC'} />
          <stop offset="55%" stopColor={primaryColor} />
          <stop offset="100%" stopColor={tier === 4 ? gold : secondaryColor} />
        </linearGradient>
      </defs>
      {renderGroundPad()}
      {renderFacilityBody()}
      {isUpgrading && renderConstructionCrane()}
    </svg>
  );
};
