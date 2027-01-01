import React, { useMemo } from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import { computeStarRating } from '../../engine/athlete';
import type { Athlete } from '../../types/game';
import { formatStars } from '../../utils/format';
import { AthletePortrait, resolveAthletePortraitMeta } from './AthletePortrait';
import { resolveAthleteCardTheme } from './athleteCardThemes';

interface AthleteCardProps {
  athlete: Athlete;
  clubPrimary?: string;
  clubSecondary?: string;
  /** Optional live form-adjusted OVR override (defaults to athlete.overall) */
  displayOverall?: number;
  /** Optional subtitle line (e.g. "Club Captain · Age 24" or "Retired #10") */
  subtitle?: string;
  /** Layout variant: tall collectible trading card ('hero') or sleek horizontal cover-star ('compact') */
  variant?: 'hero' | 'compact';
  className?: string;
}

/**
 * Original 6-Tier OVR Collectible Athlete Card (Bronze -> Silver -> Gold -> Elite -> World Class -> HOF Legend)
 * with iridescent U20 High-POT "Prodigy" shimmer overlay.
 * Built purely with GPU-composited gradients & transform sweeps (zero backdrop-filter over WebGL).
 */
export const AthleteCard: React.FC<AthleteCardProps> = ({
  athlete,
  clubPrimary = '#0EA5E9',
  clubSecondary = '#F59E0B',
  displayOverall,
  subtitle,
  variant = 'hero',
  className = '',
}) => {
  const effectiveOvr = displayOverall ?? athlete.overall;
  const theme = useMemo(
    () =>
      resolveAthleteCardTheme({
        overall: effectiveOvr,
        potential: athlete.potential,
        age: athlete.age,
      }),
    [effectiveOvr, athlete.potential, athlete.age]
  );
  const portraitMeta = useMemo(() => resolveAthletePortraitMeta(athlete), [athlete]);
  const sportCfg = getSportConfig(athlete.sportId);

  if (variant === 'compact') {
    return (
      <div
        className={`relative overflow-hidden rounded-xl border p-2 ${theme.borderClass} ${className}`}
        style={{ background: theme.cardBg }}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: theme.patternBg }}
        />
        {theme.foilGradient && (
          <div
            className={theme.fastFoil ? 'fm-card-sheen-fast' : 'fm-card-sheen'}
            style={{ background: theme.foilGradient }}
          />
        )}
        {/* Top metallic hairline trim */}
        <div
          className="pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-b-full opacity-85"
          style={{
            background: `linear-gradient(90deg, transparent, ${theme.accentHex}, transparent)`,
          }}
        />

        <div className="relative z-10 flex items-center gap-2.5">
          <AthletePortrait
            athlete={athlete}
            clubPrimary={clubPrimary}
            clubSecondary={clubSecondary}
            size="sm"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1">
              <span
                className={`font-mono-num text-xs font-black leading-none ${theme.ovrTextClass}`}
              >
                {effectiveOvr}
              </span>
              <span className="rounded bg-slate-950/75 px-1 py-0.5 font-mono-num text-[8.5px] font-bold uppercase leading-none text-slate-200 ring-1 ring-white/10">
                {athlete.position}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 rounded border px-1 py-0.5 text-[8px] font-extrabold uppercase leading-none ${theme.tierBadgeClass}`}
              >
                {theme.showCrown && <Crown className="h-2.5 w-2.5" />}
                <span>{theme.label}</span>
              </span>
              {theme.isProdigy && (
                <span className="inline-flex items-center gap-0.5 rounded border border-fuchsia-400/70 bg-fuchsia-500/20 px-1 py-0.5 text-[8px] font-black uppercase leading-none text-fuchsia-200">
                  <Sparkles className="h-2 w-2" />
                  <span>Prodigy</span>
                </span>
              )}
            </div>
            <p
              data-i18n-ignore="true"
              className="mt-0.5 truncate font-display text-xs font-black uppercase leading-tight text-white"
            >
              {athlete.jerseyNumber !== undefined ? `#${athlete.jerseyNumber} ` : ''}
              {athlete.name}
            </p>
            <p className="truncate text-[10px] text-slate-300">
              {subtitle ??
                `${sportCfg.shortName} · ${portraitMeta.flag} ${portraitMeta.nationality} · POT ${athlete.potential}`}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // HERO COLLECTIBLE TRADING CARD VARIANT (Chamfered stadium-crest geometric frame)
  return (
    <div
      className={`relative flex w-[148px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border p-2.5 sm:w-[164px] ${theme.borderClass} ${className}`}
      style={{ background: theme.cardBg }}
    >
      {/* Subtle geometric foil pattern */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: theme.patternBg }}
      />

      {/* Club primary ambient corner glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background: `radial-gradient(circle at 80% 18%, ${clubPrimary}66 0%, transparent 56%)`,
        }}
      />

      {/* Animated metallic/holographic foil sweep */}
      {theme.foilGradient && (
        <div
          className={theme.fastFoil ? 'fm-card-sheen-fast' : 'fm-card-sheen'}
          style={{ background: theme.foilGradient }}
        />
      )}

      {/* Top & bottom metallic hairline accents */}
      <div
        className="pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-b-full"
        style={{
          background: `linear-gradient(90deg, transparent, ${theme.accentHex}, transparent)`,
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-5 bottom-0 h-[2px] rounded-t-full opacity-75"
        style={{
          background: `linear-gradient(90deg, transparent, ${clubPrimary}, ${clubSecondary}, transparent)`,
        }}
      />

      {/* Subtle floating corner starlight sparkles for World Class / Legend / Prodigy */}
      {theme.showSparkles && (
        <>
          <span
            className="fm-card-sparkle pointer-events-none absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: theme.accentHex,
              boxShadow: `0 0 8px ${theme.accentHex}`,
            }}
          />
          <span
            className="fm-card-sparkle pointer-events-none absolute left-2.5 bottom-12 h-1 w-1 rounded-full"
            style={{
              backgroundColor: theme.secondaryHex,
              boxShadow: `0 0 6px ${theme.secondaryHex}`,
              animationDelay: '1.1s',
            }}
          />
        </>
      )}

      {/* TOP ROW: OVR + Position + Flag (Left) | Tier / Prodigy Tag (Right) */}
      <div className="relative z-10 flex items-start justify-between gap-1">
        <div className="flex flex-col items-start">
          <span
            className={`font-display text-2xl font-black leading-none tracking-tight sm:text-[26px] ${theme.ovrTextClass}`}
          >
            {effectiveOvr}
          </span>
          <div className="mt-0.5 flex items-center gap-1">
            <span className="rounded bg-slate-950/80 px-1 py-0.5 font-mono-num text-[9px] font-black uppercase leading-none text-white ring-1 ring-white/15">
              {athlete.position}
            </span>
            <span className="text-[11px] leading-none" title={portraitMeta.countryName}>
              {portraitMeta.flag}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-0.5">
          <span
            className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[8px] font-black uppercase leading-none tracking-wide ${theme.tierBadgeClass}`}
          >
            {theme.showCrown && <Crown className="h-2.5 w-2.5" />}
            <span>{theme.label}</span>
          </span>
          {theme.isProdigy && (
            <span className="inline-flex items-center gap-0.5 rounded-md border border-fuchsia-400/75 bg-fuchsia-500/25 px-1.5 py-0.5 text-[8px] font-black uppercase leading-none text-fuchsia-100">
              <Sparkles className="h-2.5 w-2.5" />
              <span>Prodigy</span>
            </span>
          )}
        </div>
      </div>

      {/* CENTER: Studio Athlete Portrait */}
      <div className="relative z-10 my-1.5 flex justify-center">
        <AthletePortrait
          athlete={athlete}
          clubPrimary={clubPrimary}
          clubSecondary={clubSecondary}
          size="lg"
        />
      </div>

      {/* BOTTOM: Nameplate + Star Rating + 4-Stat Plate */}
      <div className="relative z-10 space-y-1 text-center">
        <div>
          <p
            data-i18n-ignore="true"
            className="truncate font-display text-xs font-black uppercase leading-tight tracking-wide text-white"
          >
            {athlete.name}
          </p>
          <p className="mt-0.5 flex items-center justify-center gap-1 text-[9px] font-bold text-slate-300">
            <span className="text-amber-300">{formatStars(computeStarRating(effectiveOvr))}</span>
            <span>·</span>
            <span className="font-mono-num text-cyan-300">POT {athlete.potential}</span>
          </p>
        </div>

        <div className="grid grid-cols-4 gap-1 rounded-lg border border-white/10 bg-slate-950/75 px-1 py-1 font-mono-num">
          <div>
            <span className="block text-[7px] font-bold text-slate-400">ATT</span>
            <span className="text-[10px] font-black text-emerald-300">{athlete.attack}</span>
          </div>
          <div>
            <span className="block text-[7px] font-bold text-slate-400">DEF</span>
            <span className="text-[10px] font-black text-sky-300">{athlete.defense}</span>
          </div>
          <div>
            <span className="block text-[7px] font-bold text-slate-400">PHY</span>
            <span className="text-[10px] font-black text-amber-200">{athlete.physical}</span>
          </div>
          <div>
            <span className="block text-[7px] font-bold text-slate-400">IQ</span>
            <span className="text-[10px] font-black text-violet-300">{athlete.tacticalIQ}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
