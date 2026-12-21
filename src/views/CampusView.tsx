import React, { useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  Building2,
  Clock,
  Coins,
  GraduationCap,
  Hammer,
  Landmark,
  Sparkles,
  Trophy,
  Tv,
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
  getActiveUpgradeCount,
  getFacilityEffectLabel,
  getFacilityRemainingMs,
  getFacilityUpgradeCost,
  getFacilityUpgradeDurationMs,
  getInstantFinishTokenCost,
  getMaxSimultaneousBuilders,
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
  const {
    franchise,
    now,
    startUpgrade,
    instantFinishUpgrade,
    scoutAcademy,
    promoteProspect,
    triggerRewardedAd,
  } = useGame();
  const [selectedId, setSelectedId] = useState<FacilityId>('stadium');

  if (!franchise) return null;

  const spec = FACILITY_SPECS[selectedId];
  const fac = franchise.facilities[selectedId];
  const Icon = FACILITY_ICONS[selectedId];
  const remainingMs = getFacilityRemainingMs(fac, now);
  const isUpgrading = remainingMs > 0;
  const isMax = fac.level >= spec.maxLevel;
  const cost = getFacilityUpgradeCost(selectedId, fac.level);
  const durationMs = getFacilityUpgradeDurationMs(selectedId, fac.level, franchise.devFastMode);
  const canAfford = franchise.treasury >= cost;
  const tokenFinishCost = getInstantFinishTokenCost(remainingMs);
  const activeBuilders = getActiveUpgradeCount(franchise, now);
  const maxBuilders = getMaxSimultaneousBuilders(franchise);

  const progressPct = isUpgrading
    ? Math.min(100, Math.max(4, ((durationMs - remainingMs) / durationMs) * 100))
    : 0;

  const scoutReady = canScoutAcademy(franchise, now);
  const scoutCountdown = Math.max(0, franchise.academy.nextScoutingAt - now);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.55fr_1fr]">
      {/* LEFT: Interactive 3D Isometric Aerial Club Campus Map */}
      <section className="surface-card relative flex flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-800/90 px-4 py-2.5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
              Interactive 3D Club Grounds · Tap Any Building
            </p>
            <h2 className="font-display text-xl font-extrabold uppercase text-white">
              {franchise.club.name} Campus
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono-num font-bold text-amber-300">
              <Hammer className="h-3.5 w-3.5" />
              Builders {activeBuilders}/{maxBuilders}
            </span>
          </div>
        </div>

        {/* Full 16:9 3D Isometric Aerial Image with Interactive Building Pins */}
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0A101C]">
          <img
            src="/assets/campus_aerial.jpg"
            alt="3D Isometric Multi-Sport Club Campus Map"
            className="h-full w-full object-cover select-none"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B101B]/65 via-transparent to-[#0B101B]/25" />

          {FACILITY_ORDER.map((fid) => {
            const fSpec = FACILITY_SPECS[fid];
            const fState = franchise.facilities[fid];
            const FIcon = FACILITY_ICONS[fid];
            const rem = getFacilityRemainingMs(fState, now);
            const busy = rem > 0;
            const isSel = selectedId === fid;

            return (
              <button
                key={fid}
                id={`campus-pin-${fid}`}
                type="button"
                onClick={() => setSelectedId(fid)}
                style={{
                  left: `${fSpec.mapPosition.xPct}%`,
                  top: `${fSpec.mapPosition.yPct}%`,
                }}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 transition-transform ${
                  isSel ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                }`}
              >
                <div
                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 shadow-xl backdrop-blur-md ${
                    busy
                      ? 'border-amber-400 bg-amber-950/90 text-amber-200'
                      : isSel
                        ? 'border-sky-400 bg-slate-950/92 text-white ring-2 ring-sky-400/50'
                        : fState.level === 0
                          ? 'border-slate-600/80 bg-slate-950/85 text-slate-300'
                          : 'border-slate-700/90 bg-slate-950/85 text-white'
                  }`}
                >
                  <FIcon className={`h-3.5 w-3.5 ${busy ? 'animate-bounce text-amber-400' : 'text-sky-400'}`} />
                  <div className="text-left leading-tight">
                    <p className="text-[10px] font-bold whitespace-nowrap">{fSpec.shortName}</p>
                    <p className="font-mono-num text-[9px] font-semibold text-slate-300">
                      {busy
                        ? formatCountdown(rem)
                        : fState.level === 0
                          ? 'Build Plot'
                          : `Lv.${fState.level}`}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick Facility Strip below map for rapid tap switching */}
        <div className="grid grid-cols-3 gap-1.5 border-t border-slate-800/90 bg-[#0D1424] p-2.5 sm:grid-cols-6">
          {FACILITY_ORDER.map((fid) => {
            const fSpec = FACILITY_SPECS[fid];
            const fState = franchise.facilities[fid];
            const busy = getFacilityRemainingMs(fState, now) > 0;
            const active = selectedId === fid;
            return (
              <button
                key={`pill-${fid}`}
                type="button"
                onClick={() => setSelectedId(fid)}
                className={`rounded-lg border px-2 py-1.5 text-center transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white'
                }`}
              >
                <p className="truncate text-[10px] font-bold">{fSpec.shortName}</p>
                <p className={`font-mono-num text-[10px] ${busy ? 'text-amber-300' : 'text-slate-400'}`}>
                  {busy ? 'Building' : fState.level === 0 ? 'Locked' : `Lv.${fState.level}`}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* RIGHT: Selected Building Inspector & Youth Academy Desk */}
      <div className="flex flex-col gap-4">
        <section className="surface-card rounded-2xl p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-sky-400">
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h3 className="truncate font-display text-2xl font-bold uppercase leading-none text-white">
                  {spec.name}
                </h3>
                <span className="rounded-md bg-sky-500/20 px-2 py-0.5 font-mono-num text-xs font-bold text-sky-300">
                  {fac.level === 0 ? 'Not Built' : `Lv.${fac.level}`}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{spec.description}</p>
            </div>
          </div>

          <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
            <div>
              <span className="font-semibold text-slate-400">Current Output: </span>
              <span className="text-slate-100">{getFacilityEffectLabel(selectedId, fac.level)}</span>
            </div>
            {!isMax && (
              <div>
                <span className="font-semibold text-emerald-400">Next (Lv.{fac.level + 1}): </span>
                <span className="text-slate-200">
                  {getFacilityEffectLabel(selectedId, fac.level + 1)}
                </span>
              </div>
            )}
          </div>

          {isUpgrading ? (
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                  <Clock className="h-3.5 w-3.5" />
                  Upgrading to Lv.{fac.level + 1}
                </span>
                <span className="font-mono-num text-sm font-bold text-white">
                  {formatCountdown(remainingMs)}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Speed-Up Actions: Rewarded Ad (-30m) OR Club Tokens */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    triggerRewardedAd(
                      'facility_speedup',
                      `Speed Up ${spec.shortName}`,
                      '-30 min build timer',
                      selectedId
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <Tv className="h-3.5 w-3.5" />
                  <span>-30m (Ad)</span>
                </button>
                <button
                  type="button"
                  disabled={franchise.tokens < tokenFinishCost}
                  onClick={() => instantFinishUpgrade(selectedId)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                >
                  <Coins className="h-3.5 w-3.5" />
                  <span>Finish ({tokenFinishCost})</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              {!isMax ? (
                <>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>
                      Build Time: <strong className="font-mono-num text-slate-200">{formatCountdown(durationMs)}</strong>
                    </span>
                    <span className="text-amber-300">+15 Club Prestige</span>
                  </div>
                  <button
                    id={`upgrade-${selectedId}-btn`}
                    type="button"
                    disabled={!canAfford}
                    onClick={() => startUpgrade(selectedId)}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition ${
                      canAfford
                        ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                        : 'border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    <ArrowUpCircle className="h-4 w-4" />
                    <span>
                      {fac.level === 0 ? 'Construct' : `Upgrade to Lv.${fac.level + 1}`} ·{' '}
                      <span className="font-mono-num">{formatCurrency(cost, true)}</span>
                    </span>
                  </button>
                </>
              ) : (
                <p className="rounded-xl bg-emerald-950/40 py-2.5 text-center text-xs font-bold text-emerald-300">
                  Maximum Facility Level Reached
                </p>
              )}
            </div>
          )}
        </section>

        {/* Youth Academy Prospect Intake */}
        <section className="surface-card rounded-2xl p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                <Sparkles className="h-3 w-3" />
                <span>Youth Academy Intake</span>
              </div>
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Scouted Prospects
              </h3>
            </div>
            <button
              id="scout-academy-btn"
              type="button"
              disabled={!scoutReady}
              onClick={scoutAcademy}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold ${
                scoutReady
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'border border-slate-800 bg-slate-900 text-slate-400'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              {scoutReady ? (
                <span>Scout</span>
              ) : (
                <span className="font-mono-num">
                  {formatCountdown(scoutCountdown)} · {franchise.academy.matchesSinceScout}/
                  {ACADEMY_MATCHES_REQUIRED}m
                </span>
              )}
            </button>
          </div>

          {franchise.academy.prospects.length === 0 ? (
            <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center text-xs text-slate-400">
              All prospects promoted. Run a new scout intake when ready.
            </p>
          ) : (
            <div className="space-y-2">
              {franchise.academy.prospects.map((prospect) => {
                const ath = prospect.athlete;
                const cfg = getSportConfig(ath.sportId);
                const affordable = franchise.treasury >= prospect.signingFee;
                return (
                  <div
                    key={prospect.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/65 p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: cfg.accentColor }}
                        />
                        <span className="truncate text-xs font-bold text-white">{ath.name}</span>
                        <span className="rounded bg-slate-800 px-1 py-0.5 font-mono-num text-[9px] font-bold text-slate-200">
                          {ath.position}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {cfg.shortName} · {ath.overall}/{ath.potential} POT{' '}
                        <span className="text-amber-400">
                          {formatStars(computeStarRating(ath.overall))}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => promoteProspect(prospect.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                        affordable
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'bg-slate-900 text-slate-500'
                      }`}
                    >
                      <UserPlus className="h-3 w-3" />
                      <span className="font-mono-num">{formatCurrency(prospect.signingFee, true)}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
