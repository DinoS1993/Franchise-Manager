import React from 'react';
import { Award, CheckCircle2, GraduationCap, Sparkles, Trash2, Trophy, UserPlus, X } from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import { useGame } from '../../context/GameContext';
import { computeStarRating } from '../../engine/athlete';
import { ATHLETE_TRAIT_META } from '../../engine/clubDepthPhase2';
import type { SeasonRolloverReveal } from '../../types/game';
import { formatCurrency, formatStars } from '../../utils/format';
import { AthletePortrait } from './AthletePortrait';
import { resolveAthleteCardTheme } from './athleteCardThemes';

interface SeasonRolloverRevealModalProps {
  reveal: SeasonRolloverReveal;
  onPromote: (prospectId: string) => void;
  onRelease: (prospectId: string) => void;
  onClose: () => void;
}

export const SeasonRolloverRevealModal: React.FC<SeasonRolloverRevealModalProps> = ({
  reveal,
  onPromote,
  onRelease,
  onClose,
}) => {
  const { franchise } = useGame();
  if (!franchise) return null;

  const config = getSportConfig(reveal.sportId);
  const academyLvl = franchise.facilities.youth_academy?.level ?? 1;

  return (
    <div
      className="safe-pad-all fixed inset-0 z-[55] flex items-center justify-center bg-slate-950/90 p-2.5"
      role="dialog"
      aria-modal="true"
      aria-label="Season Honors and Annual Academy Intake"
    >
      <div className="surface-card flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-sky-400/45 shadow-2xl">
        {/* Compact Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-[#0d1930] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/20 text-amber-300"
            >
              <Trophy className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                {config.shortName} · Season {reveal.completedSeason} Wrap-Up
              </p>
              <h2 className="truncate font-display text-lg font-extrabold uppercase leading-tight text-white">
                Season Honors &amp; Annual Academy Intake
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-sky-400 hover:text-white"
          >
            <span>Skip</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 2-Column Landscape Body */}
        <div className="grid min-h-0 flex-1 grid-cols-[1fr_1.35fr] gap-3 overflow-hidden p-3">
          {/* LEFT: Season Honors Summary (Archived to Records & HoF) */}
          <div className="flex min-h-0 flex-col justify-between gap-2.5 overflow-hidden rounded-xl border border-amber-400/30 bg-[#0b152a] p-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold uppercase text-amber-300">
                  <Award className="h-4 w-4" />
                  Club Season Honors
                </span>
                <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-amber-200">
                  Finished #{reveal.userRank}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/12 p-2">
                  <p className="font-mono-num text-sm font-extrabold text-emerald-300">
                    +{formatCurrency(reveal.prizeMoney, true)}
                  </p>
                  <p className="text-[9.5px] font-semibold uppercase text-slate-300">Prize Purse</p>
                </div>
                <div className="rounded-lg border border-sky-400/30 bg-sky-500/12 p-2">
                  <p className="font-mono-num text-sm font-extrabold text-sky-300">
                    +{reveal.prestigeBonus}
                  </p>
                  <p className="text-[9.5px] font-semibold uppercase text-slate-300">Club Prestige</p>
                </div>
              </div>

              <div className="rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 to-slate-950/75 p-2.5">
                <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-amber-300">
                  Division Club MVP
                </p>
                <p className="mt-0.5 truncate text-sm font-extrabold text-white">
                  {reveal.honor.mvpName}
                </p>
                <p className="font-mono-num text-[10.5px] text-slate-300">
                  {reveal.honor.mvpStatLine}
                </p>
              </div>

              <div className="rounded-xl border border-emerald-400/35 bg-gradient-to-r from-emerald-500/12 to-slate-950/75 p-2.5">
                <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-emerald-300">
                  Top Performer
                </p>
                <p className="mt-0.5 truncate text-sm font-extrabold text-white">
                  {reveal.honor.topPerformerName}
                </p>
                <p className="font-mono-num text-[10.5px] text-slate-300">
                  {reveal.honor.topPerformerStatLine}
                </p>
              </div>

              {reveal.honor.youngStarName && (
                <div className="flex items-center justify-between rounded-lg border border-sky-400/25 bg-slate-950/70 px-2.5 py-1.5 text-[10.5px]">
                  <span className="font-bold uppercase text-sky-300">Young Star</span>
                  <span className="truncate font-bold text-white">{reveal.honor.youngStarName}</span>
                </div>
              )}
            </div>

            <p className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Honors archived permanently in Records &amp; HoF.</span>
            </p>
          </div>

          {/* RIGHT: Annual Academy Class Intake (Promote Free or Release) */}
          <div className="flex min-h-0 flex-col gap-2 overflow-hidden rounded-xl border border-sky-400/30 bg-[#0b152a] p-3">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="inline-flex items-center gap-1.5 font-display text-sm font-extrabold uppercase text-sky-300">
                  <GraduationCap className="h-4 w-4" />
                  Annual Academy Class
                </h3>
                <p className="text-[10px] text-slate-400">
                  Scaled to Youth Academy Lv.{academyLvl} · Homegrown graduates join free.
                </p>
              </div>
              <span className="shrink-0 rounded-md bg-sky-500/20 px-2 py-0.5 font-mono-num text-[10px] font-bold text-sky-200">
                {reveal.intakeProspects.length} Left
              </span>
            </div>

            {reveal.intakeProspects.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center">
                <Sparkles className="mb-1.5 h-5 w-5 text-emerald-400" />
                <p className="text-xs font-bold text-white">Academy Intake Complete!</p>
                <p className="mt-0.5 text-[10.5px] text-slate-400">
                  Your Season {reveal.nextSeason} squad is ready for kickoff.
                </p>
              </div>
            ) : (
              <div className="fm-scroll-pane min-h-0 flex-1 space-y-2 pr-1">
                {reveal.intakeProspects.map((prospect) => {
                  const ath = prospect.athlete;
                  const cardTheme = resolveAthleteCardTheme(ath);
                  return (
                    <div
                      key={prospect.id}
                      className={`relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border p-2.5 ${cardTheme.borderClass}`}
                      style={{ background: cardTheme.cardBg }}
                    >
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{ background: cardTheme.patternBg }}
                      />
                      {cardTheme.foilGradient && (
                        <div
                          className={cardTheme.fastFoil ? 'fm-card-sheen-fast' : 'fm-card-sheen'}
                          style={{ background: cardTheme.foilGradient }}
                        />
                      )}
                      <div className="relative z-10 flex min-w-0 items-center gap-2.5">
                        <AthletePortrait
                          athlete={ath}
                          clubPrimary={franchise.club.primaryColor}
                          clubSecondary={franchise.club.secondaryColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="truncate text-xs font-extrabold text-white">
                              {ath.name}
                            </span>
                            <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-200">
                              {ath.position}
                            </span>
                            <span
                              className={`rounded border px-1 py-0.5 text-[8px] font-extrabold uppercase ${cardTheme.tierBadgeClass}`}
                            >
                              {cardTheme.label}
                            </span>
                            {cardTheme.isProdigy && (
                              <span className="rounded border border-fuchsia-400/75 bg-fuchsia-500/25 px-1 py-0.5 text-[8px] font-black uppercase text-fuchsia-100">
                                ★ Prodigy
                              </span>
                            )}
                            <span className="text-[9.5px] text-slate-300">Age {ath.age}</span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className={`font-mono-num font-black ${cardTheme.ovrTextClass}`}>
                              {ath.overall} OVR
                            </span>
                            <span className="font-mono-num font-bold text-cyan-300">
                              · {ath.potential} POT
                            </span>
                            <span className="text-amber-400">
                              {formatStars(computeStarRating(ath.overall))}
                            </span>
                            {(ath.traits ?? []).map((trId) => {
                              const meta = ATHLETE_TRAIT_META[trId];
                              if (!meta) return null;
                              return (
                                <span
                                  key={trId}
                                  className={`rounded border px-1 py-0.5 text-[8.5px] font-bold ${meta.badgeClass}`}
                                >
                                  {meta.shortTag}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="relative z-10 flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPromote(prospect.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[10.5px] font-extrabold text-slate-950 hover:bg-emerald-400"
                        >
                          <UserPlus className="h-3 w-3" />
                          <span>Promote</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRelease(prospect.id)}
                          title="Release prospect"
                          className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 hover:border-rose-400/60 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full shrink-0 rounded-xl bg-sky-500 py-2 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-sky-400"
            >
              Continue to Season {reveal.nextSeason}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
