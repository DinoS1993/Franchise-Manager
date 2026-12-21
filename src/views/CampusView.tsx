import React from 'react';
import {
  Activity,
  ArrowUpCircle,
  Building2,
  Clock,
  GraduationCap,
  Landmark,
  Sparkles,
  Trophy,
  UserPlus,
  Waves,
} from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import { computeStarRating } from '../engine/athlete';
import { ACADEMY_MATCHES_REQUIRED, canScoutAcademy } from '../engine/economy';
import {
  FACILITY_ORDER,
  FACILITY_SPECS,
  getFacilityEffectLabel,
  getFacilityRemainingMs,
  getFacilityUpgradeCost,
  getFacilityUpgradeDurationMs,
} from '../engine/facilities';
import type { FacilityId } from '../types/game';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';

const FACILITY_ICONS: Record<FacilityId, React.ComponentType<{ className?: string }>> = {
  stadium: Landmark,
  arena: Building2,
  aquatic_center: Waves,
  tennis_center: Trophy,
  youth_academy: GraduationCap,
  medical_lab: Activity,
};

export const CampusView: React.FC = () => {
  const { franchise, now, startUpgrade, scoutAcademy, promoteProspect } = useGame();
  if (!franchise) return null;

  const scoutReady = canScoutAcademy(franchise, now);
  const scoutCountdown = Math.max(0, franchise.academy.nextScoutingAt - now);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Shared Club Infrastructure
          </p>
          <h2 className="font-display text-2xl font-extrabold uppercase text-white">
            Club Campus
          </h2>
        </div>
        <span className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-300">
          Timestamp Upgrades
        </span>
      </div>

      {/* Shared Facilities Grid */}
      <div className="space-y-3">
        {FACILITY_ORDER.map((facilityId) => {
          const spec = FACILITY_SPECS[facilityId];
          const fac = franchise.facilities[facilityId];
          const Icon = FACILITY_ICONS[facilityId];
          const remainingMs = getFacilityRemainingMs(fac, now);
          const isUpgrading = remainingMs > 0;
          const isMax = fac.level >= spec.maxLevel;
          const cost = getFacilityUpgradeCost(facilityId, fac.level);
          const durationMs = getFacilityUpgradeDurationMs(facilityId, fac.level);
          const canAfford = franchise.treasury >= cost;

          const progressPct = isUpgrading
            ? Math.min(100, Math.max(4, ((durationMs - remainingMs) / durationMs) * 100))
            : 0;

          return (
            <div key={facilityId} className="surface-card rounded-2xl p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900 text-sky-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-white">{spec.name}</h3>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 font-mono-num text-[11px] font-bold ${
                          fac.level === 0
                            ? 'bg-slate-800 text-slate-400'
                            : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {fac.level === 0 ? 'Not Built' : `Lv.${fac.level}`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-snug text-slate-400">{spec.description}</p>
                  </div>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
                <span className="font-semibold text-slate-400">Current: </span>
                <span>{getFacilityEffectLabel(facilityId, fac.level)}</span>
              </div>

              {isUpgrading ? (
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                      <Clock className="h-3.5 w-3.5" />
                      Upgrading to Lv.{fac.level + 1}…
                    </span>
                    <span className="font-mono-num font-bold text-white">
                      {formatCountdown(remainingMs)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-400">
                    {isMax ? (
                      <span className="font-semibold text-emerald-400">Maximum Level Reached</span>
                    ) : (
                      <span>
                        Next: <strong className="text-slate-200">Lv.{fac.level + 1}</strong> ·{' '}
                        <span className="font-mono-num">{formatCountdown(durationMs)}</span> build
                        · +15 Prestige
                      </span>
                    )}
                  </div>

                  {!isMax && (
                    <button
                      id={`upgrade-${facilityId}-btn`}
                      type="button"
                      disabled={!canAfford}
                      onClick={() => startUpgrade(facilityId)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        canAfford
                          ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                          : 'border border-slate-800 bg-slate-900 text-slate-500'
                      }`}
                    >
                      <ArrowUpCircle className="h-3.5 w-3.5" />
                      <span>
                        {fac.level === 0 ? 'Build' : 'Upgrade'} ·{' '}
                        <span className="font-mono-num">{formatCurrency(cost, true)}</span>
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Youth Academy Prospect Intake */}
      <section className="surface-card rounded-2xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Multi-Sport Youth Intake</span>
            </div>
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Academy Prospects
            </h3>
          </div>

          <button
            id="scout-academy-btn"
            type="button"
            disabled={!scoutReady}
            onClick={scoutAcademy}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
              scoutReady
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'border border-slate-800 bg-slate-900 text-slate-400'
            }`}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            {scoutReady ? (
              <span>Scout Fresh Intake</span>
            ) : (
              <span className="font-mono-num">
                {formatCountdown(scoutCountdown)} · {franchise.academy.matchesSinceScout}/
                {ACADEMY_MATCHES_REQUIRED}m
              </span>
            )}
          </button>
        </div>

        {franchise.academy.prospects.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
            All scouted prospects have been promoted. Run a fresh scout intake once ready!
          </p>
        ) : (
          <div className="space-y-2.5">
            {franchise.academy.prospects.map((prospect) => {
              const ath = prospect.athlete;
              const cfg = getSportConfig(ath.sportId);
              const canAfford = franchise.treasury >= prospect.signingFee;
              return (
                <div
                  key={prospect.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/65 p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: cfg.accentColor }}
                      />
                      <span className="truncate text-sm font-bold text-white">{ath.name}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-200">
                        {ath.position}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {cfg.shortName} · Age {ath.age} ·{' '}
                      <strong className="font-mono-num text-white">{ath.overall}</strong> OVR /{' '}
                      <strong className="font-mono-num text-emerald-400">{ath.potential}</strong>{' '}
                      POT{' '}
                      <span className="ml-1 text-amber-400">
                        {formatStars(computeStarRating(ath.overall))}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => promoteProspect(prospect.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold transition ${
                      canAfford
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span className="font-mono-num">{formatCurrency(prospect.signingFee, true)}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
