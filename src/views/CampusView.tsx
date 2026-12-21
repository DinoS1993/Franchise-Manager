import React, { useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Eye,
  GraduationCap,
  Hammer,
  Landmark,
  Layers,
  Lock,
  Sparkles,
  Store,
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
  getSubUpgradeCost,
} from '../engine/facilities';
import {
  FACILITY_MAP_ZONES,
  getCampusOverallEvolution,
  getFacilityStageMeta,
  getFacilityStageMetaByTier,
  getNextVisualTierMilestone,
  VISUAL_TIER_THRESHOLDS,
  type FacilityVisualTier,
} from '../engine/facilityVisuals';
import type { FacilityId } from '../types/game';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';
import { getFacilityBackdrop } from '../utils/venueArt';

const FACILITY_ICONS: Record<FacilityId, React.ComponentType<{ className?: string }>> = {
  stadium: Landmark,
  arena: Building2,
  aquatic_center: Waves,
  tennis_center: Trophy,
  youth_academy: GraduationCap,
  medical_lab: Activity,
  commercial_plaza: Store,
  analytics_hub: BarChart3,
};

export const CampusView: React.FC = () => {
  const {
    franchise,
    now,
    startUpgrade,
    upgradeSubWing,
    instantFinishUpgrade,
    scoutAcademy,
    promoteProspect,
    triggerRewardedAd,
  } = useGame();
  const [selectedId, setSelectedId] = useState<FacilityId>('youth_academy');
  const [previewTier, setPreviewTier] = useState<FacilityVisualTier | null>(null);

  if (!franchise) return null;

  const spec = FACILITY_SPECS[selectedId];
  const fac = franchise.facilities[selectedId] ?? {
    id: selectedId,
    level: spec.initialLevel,
    upgradeEndsAt: null,
    subLevels: {},
  };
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

  const campusEvo = getCampusOverallEvolution(franchise);
  const currentStage = getFacilityStageMeta(selectedId, fac.level);
  const shownStage =
    previewTier !== null
      ? getFacilityStageMetaByTier(selectedId, previewTier)
      : currentStage;
  const nextVisualMilestone = getNextVisualTierMilestone(selectedId, fac.level);
  const isViewingUnlockedStage = fac.level >= shownStage.minLevel;

  const handleSelectFacility = (fid: FacilityId) => {
    setSelectedId(fid);
    setPreviewTier(null);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.45fr_1fr]">
      {/* LEFT: High-Resolution Aerial Club Campus Map with Progressive Plot Masks & Lighting */}
      <section className="surface-card relative flex flex-col overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 px-4 py-2.5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
              {campusEvo.title} · {campusEvo.totalLevels}/{campusEvo.maxLevels} Campus Lvls ({campusEvo.completionPct}%)
            </p>
            <h2 className="font-display text-xl font-extrabold uppercase text-white">
              {franchise.club.name} Campus
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1 text-[10px] text-slate-300 sm:flex">
              <span className="font-bold text-emerald-300">{campusEvo.builtCount}/8</span>
              <span>Built</span>
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-amber-300 transition-all duration-300"
                  style={{ width: `${Math.max(4, campusEvo.completionPct)}%` }}
                />
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono-num text-xs font-bold text-amber-300">
              <Hammer className="h-3.5 w-3.5" />
              Builders {activeBuilders}/{maxBuilders}
            </span>
          </div>
        </div>

        <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0A101C]">
          {/* High-Resolution Photorealistic Aerial Campus (illumination scales with campus evolution) */}
          <img
            src="/assets/campus_aerial.jpg"
            alt="High-Resolution Multi-Sport Club Campus Aerial"
            style={{ filter: campusEvo.mapFilterCss }}
            className="h-full w-full select-none object-cover transition-[filter] duration-700"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B101B]/65 via-transparent to-[#0B101B]/25" />

          {/* Per-Building Atmospheric Zones: Unbuilt Blueprint Veils (Lv.0) & Floodlight Glows (Tier II-IV) */}
          {FACILITY_ORDER.map((fid) => {
            const fSpec = FACILITY_SPECS[fid];
            const fState = franchise.facilities[fid];
            const lvl = fState?.level ?? fSpec.initialLevel;
            const effectiveTier =
              previewTier !== null && selectedId === fid
                ? previewTier
                : getFacilityStageMeta(fid, lvl).tier;
            const zone = FACILITY_MAP_ZONES[fid];
            const busy = getFacilityRemainingMs(fState, now) > 0;

            if (effectiveTier === 0) {
              // Feathered darkened blueprint fog masking unbuilt land until constructed
              return (
                <div
                  key={`zone-${fid}`}
                  style={{
                    left: `${fSpec.mapPosition.xPct}%`,
                    top: `${fSpec.mapPosition.yPct}%`,
                    width: `${zone.wPct}%`,
                    height: `${zone.hPct}%`,
                    background:
                      'radial-gradient(ellipse at center, rgba(6,11,22,0.92) 32%, rgba(9,16,31,0.72) 62%, rgba(6,11,22,0) 82%)',
                  }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-500"
                >
                  <div
                    className="h-full w-full rounded-full opacity-35"
                    style={{
                      backgroundImage:
                        'radial-gradient(rgba(56,189,248,0.45) 1px, transparent 1px)',
                      backgroundSize: '8px 8px',
                      maskImage:
                        'radial-gradient(ellipse at center, black 35%, transparent 72%)',
                      WebkitMaskImage:
                        'radial-gradient(ellipse at center, black 35%, transparent 72%)',
                    }}
                  />
                </div>
              );
            }

            if (effectiveTier >= 2 || busy) {
              const glowColor = busy
                ? 'rgba(245,158,11,0.34)'
                : effectiveTier === 4
                  ? 'rgba(251,191,36,0.38)'
                  : effectiveTier === 3
                    ? `${franchise.club.primaryColor}55`
                    : 'rgba(56,189,248,0.22)';
              return (
                <div
                  key={`zone-${fid}`}
                  style={{
                    left: `${fSpec.mapPosition.xPct}%`,
                    top: `${fSpec.mapPosition.yPct}%`,
                    width: `${zone.wPct}%`,
                    height: `${zone.hPct}%`,
                    background: `radial-gradient(ellipse at center, ${glowColor} 0%, transparent 72%)`,
                  }}
                  className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 mix-blend-screen transition-all duration-500 ${
                    busy ? 'animate-pulse' : ''
                  }`}
                />
              );
            }
            return null;
          })}

          {/* Crisp Glassmorphic Architectural Map Pins */}
          {FACILITY_ORDER.map((fid) => {
            const fSpec = FACILITY_SPECS[fid];
            const fState = franchise.facilities[fid];
            const lvl = fState?.level ?? fSpec.initialLevel;
            const FIcon = FACILITY_ICONS[fid];
            const rem = getFacilityRemainingMs(fState, now);
            const busy = rem > 0;
            const isSel = selectedId === fid;
            const subTotal = Object.values(fState?.subLevels ?? {}).reduce((a, b) => a + b, 0);
            const stage =
              previewTier !== null && selectedId === fid
                ? getFacilityStageMetaByTier(fid, previewTier)
                : getFacilityStageMeta(fid, lvl);

            return (
              <button
                key={fid}
                id={`campus-pin-${fid}`}
                type="button"
                onClick={() => handleSelectFacility(fid)}
                style={{ left: `${fSpec.mapPosition.xPct}%`, top: `${fSpec.mapPosition.yPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform ${
                  isSel ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                }`}
                title={`${fSpec.name} — ${stage.stageName} (Lv.${lvl})`}
              >
                <div
                  className={`flex items-center gap-1.5 rounded-xl border px-2 py-1 shadow-xl backdrop-blur-md ${
                    busy
                      ? 'border-amber-400 bg-amber-950/90 text-amber-200'
                      : isSel
                        ? 'border-sky-400 bg-slate-950/94 text-white ring-2 ring-sky-400/50'
                        : stage.tier === 0
                          ? 'border-dashed border-sky-400/45 bg-slate-950/88 text-slate-300'
                          : stage.tier === 4
                            ? 'border-amber-300/80 bg-slate-950/92 text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.3)]'
                            : stage.tier === 3
                              ? 'border-violet-400/70 bg-slate-950/90 text-white'
                              : 'border-slate-700/90 bg-slate-950/88 text-white'
                  }`}
                >
                  <FIcon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      busy
                        ? 'animate-bounce text-amber-400'
                        : stage.tier === 4
                          ? 'text-amber-300'
                          : stage.tier === 0
                            ? 'text-slate-400'
                            : 'text-sky-400'
                    }`}
                  />
                  <div className="text-left leading-tight">
                    <div className="flex items-center gap-1">
                      <p className="whitespace-nowrap text-[10px] font-bold">{fSpec.shortName}</p>
                      {stage.tier > 0 && (
                        <span
                          className={`inline-flex items-center rounded px-1 font-mono-num text-[8px] font-black ${
                            stage.tier === 4
                              ? 'bg-amber-400/25 text-amber-300'
                              : stage.tier === 3
                                ? 'bg-violet-500/25 text-violet-200'
                                : stage.tier === 2
                                  ? 'bg-sky-500/25 text-sky-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {stage.tier === 4 ? <Crown className="h-2.5 w-2.5" /> : stage.roman}
                        </span>
                      )}
                    </div>
                    <p className="font-mono-num text-[9px] font-semibold text-slate-300">
                      {busy
                        ? formatCountdown(rem)
                        : lvl === 0
                          ? 'Build Plot'
                          : `Lv.${lvl}${subTotal > 0 ? ` +${subTotal}` : ''}`}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick 8-Facility Strip with Visual Tier Progress Bars */}
        <div className="grid grid-cols-4 gap-1.5 border-t border-slate-800/90 bg-[#0D1424] p-2.5 sm:grid-cols-8">
          {FACILITY_ORDER.map((fid) => {
            const fSpec = FACILITY_SPECS[fid];
            const fState = franchise.facilities[fid];
            const lvl = fState?.level ?? 0;
            const busy = getFacilityRemainingMs(fState, now) > 0;
            const active = selectedId === fid;
            const tier = getFacilityStageMeta(fid, lvl).tier;
            return (
              <button
                key={`pill-${fid}`}
                type="button"
                onClick={() => handleSelectFacility(fid)}
                className={`rounded-lg border px-1.5 py-1.5 text-center transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white'
                }`}
              >
                <p className="truncate text-[10px] font-bold">{fSpec.shortName}</p>
                <p className={`font-mono-num text-[9px] ${busy ? 'text-amber-300' : 'text-slate-400'}`}>
                  {busy ? 'Build' : lvl === 0 ? 'Plot' : `Lv.${lvl}`}
                </p>
                <div className="mt-1 flex justify-center gap-0.5">
                  {[1, 2, 3, 4].map((dot) => (
                    <span
                      key={dot}
                      className={`h-1 w-2 rounded-full ${
                        tier >= dot
                          ? dot === 4
                            ? 'bg-amber-300'
                            : dot === 3
                              ? 'bg-violet-400'
                              : dot === 2
                                ? 'bg-sky-400'
                                : 'bg-emerald-400'
                          : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* RIGHT: High-Res Facility Evolution Card + Sub-Department Wings + Academy */}
      <div className="flex flex-col gap-4">
        <section className="surface-card overflow-hidden rounded-2xl">
          {(() => {
            const hero = getFacilityBackdrop(
              selectedId,
              shownStage.tier,
              franchise.club.primaryColor
            );
            return (
              <div className="relative h-36 w-full overflow-hidden border-b border-slate-800">
                <img
                  src={hero.imageUrl}
                  alt={spec.name}
                  style={{ filter: hero.filterCss }}
                  className="h-full w-full object-cover transition-[filter] duration-500"
                />
                <div className="absolute inset-0 transition-all duration-500" style={{ background: hero.overlayGradient }} />

                {/* Subtle Architectural Blueprint Grid when viewing Tier 0 Unbuilt Plot */}
                {shownStage.tier === 0 && (
                  <div
                    className="pointer-events-none absolute inset-0 opacity-25"
                    style={{
                      backgroundImage:
                        'linear-gradient(to right, rgba(56,189,248,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.35) 1px, transparent 1px)',
                      backgroundSize: '18px 18px',
                    }}
                  />
                )}

                {/* Top Badges: Stage Tier + Capacity Scale */}
                <div className="absolute inset-x-3.5 top-3 flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase backdrop-blur-md ${shownStage.badgeClass}`}
                    >
                      {shownStage.tier === 4 && <Crown className="h-3 w-3" />}
                      {shownStage.tierLabel}
                    </span>
                    {previewTier !== null && previewTier !== currentStage.tier && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-200 ring-1 ring-amber-400/50 backdrop-blur-md">
                        <Eye className="h-2.5 w-2.5" />
                        Preview (Lv.{shownStage.minLevel}+)
                      </span>
                    )}
                  </div>
                  <span className="rounded-md border border-white/15 bg-slate-950/80 px-2 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300 backdrop-blur-md">
                    {shownStage.capacityLabel}
                  </span>
                </div>

                {/* Bottom Title Overlay */}
                <div className="absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-slate-950/80 text-sky-400 backdrop-blur-md">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[10px] font-bold uppercase tracking-wider text-sky-300">
                        {shownStage.stageName}
                      </p>
                      <h3 className="truncate font-display text-2xl font-extrabold uppercase leading-none text-white drop-shadow">
                        {spec.name}
                      </h3>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg border border-sky-400/40 bg-slate-950/85 px-2.5 py-1 font-mono-num text-xs font-bold text-sky-300 backdrop-blur-md">
                    {fac.level === 0 ? 'Not Built' : `Lv.${fac.level}/${spec.maxLevel}`}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* 5-Stage Architectural Evolution Timeline & Feature Unlocks */}
          <div className="space-y-2 border-b border-slate-800/80 bg-slate-950/70 px-4 py-2.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold uppercase tracking-wider text-slate-400">
                Facility Evolution
              </span>
              {nextVisualMilestone ? (
                <span className="text-sky-300">
                  Next tier at <strong className="font-mono-num">Lv.{nextVisualMilestone.requiredLevel}</strong> ({nextVisualMilestone.stageName})
                </span>
              ) : (
                <span className="font-bold text-amber-300">Max Iconic Landmark Unlocked!</span>
              )}
            </div>

            <div className="grid grid-cols-5 gap-1">
              {VISUAL_TIER_THRESHOLDS.map((t) => {
                const unlocked = fac.level >= t.minLevel;
                const isCurrent = currentStage.tier === t.tier;
                const isViewing = shownStage.tier === t.tier;
                return (
                  <button
                    key={t.tier}
                    type="button"
                    onClick={() => setPreviewTier(isCurrent ? null : t.tier)}
                    className={`rounded-lg border px-1.5 py-1 text-center text-[10px] font-bold transition ${
                      isViewing
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : unlocked
                          ? 'border-slate-700 bg-slate-900/80 text-slate-300 hover:border-slate-500'
                          : 'border-slate-800/80 bg-slate-950/60 text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <p className="font-mono-num text-[9px]">
                      {t.minLevel === 0 ? 'Plot' : `Lv.${t.minLevel}+`}
                    </p>
                    <p className="truncate text-[9px]">
                      {isCurrent ? 'Active' : t.tier === 0 ? 'Empty' : t.tier === 4 ? 'Iconic' : `Tier ${t.roman}`}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Concrete Architectural Features for Viewed Tier */}
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              {shownStage.architecturalFeatures.map((feat) => (
                <div
                  key={feat}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[9px] font-semibold leading-tight ${
                    isViewingUnlockedStage
                      ? 'border-emerald-500/25 bg-emerald-950/25 text-emerald-200'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  {isViewingUnlockedStage ? (
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                  ) : (
                    <Lock className="h-2.5 w-2.5 shrink-0 text-slate-500" />
                  )}
                  <span className="truncate">{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4">
            <p className="text-xs leading-relaxed text-slate-300">{spec.description}</p>
            <p className="mt-1 text-[11px] text-sky-300/90">{shownStage.architecturalNote}</p>

            <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-xs text-slate-200">
              <span className="font-semibold text-slate-400">Core Effect: </span>
              {getFacilityEffectLabel(selectedId, fac.level)}
            </div>

            {isUpgrading ? (
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                    <Clock className="h-3.5 w-3.5" />
                    Upgrading to Lv.{fac.level + 1}
                  </span>
                  <span className="font-mono-num text-sm font-bold text-white">
                    {formatCountdown(remainingMs)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-amber-400" style={{ width: `${progressPct}%` }} />
                </div>
                <div className="grid grid-cols-2 gap-2">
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
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2 text-xs font-bold text-amber-200"
                  >
                    <Tv className="h-3.5 w-3.5" />
                    <span>-30m (Ad)</span>
                  </button>
                  <button
                    type="button"
                    disabled={franchise.tokens < tokenFinishCost}
                    onClick={() => instantFinishUpgrade(selectedId)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-sky-500 py-2 text-xs font-bold text-slate-950 disabled:opacity-40"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    <span>Finish ({tokenFinishCost}T)</span>
                  </button>
                </div>
              </div>
            ) : (
              !isMax && (
                <button
                  id={`upgrade-${selectedId}-btn`}
                  type="button"
                  disabled={!canAfford}
                  onClick={() => startUpgrade(selectedId)}
                  className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                    canAfford
                      ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                      : 'border border-slate-800 bg-slate-900 text-slate-500'
                  }`}
                >
                  <ArrowUpCircle className="h-4 w-4" />
                  <span>
                    {fac.level === 0 ? 'Construct Building' : `Upgrade Main Building to Lv.${fac.level + 1}`} ·{' '}
                    <span className="font-mono-num">{formatCurrency(cost, true)}</span> ({formatCountdown(durationMs)})
                  </span>
                </button>
              )
            )}

            {/* NESTED SUB-DEPARTMENTS / WINGS INSIDE THIS FACILITY */}
            <div className="mt-4 border-t border-slate-800 pt-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  <Layers className="h-3.5 w-3.5" />
                  Inside {spec.shortName} — Specialized Wings
                </span>
                <span className="text-[10px] text-slate-400">Instant upgrade · +8 Prestige</span>
              </div>

              <div className="space-y-2">
                {spec.subUpgrades.map((sub) => {
                  const subLvl = fac.subLevels?.[sub.id] ?? 0;
                  const lockedParent = fac.level < sub.requiredParentLevel;
                  const subMax = subLvl >= sub.maxLevel;
                  const subCost = getSubUpgradeCost(sub, subLvl);
                  const subAffordable = franchise.treasury >= subCost;

                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white">{sub.name}</span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                            Lv.{subLvl}/{sub.maxLevel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-sky-300">{sub.effectShort}</p>
                      </div>

                      <button
                        type="button"
                        disabled={lockedParent || subMax || !subAffordable}
                        onClick={() => upgradeSubWing(selectedId, sub.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 disabled:border disabled:border-slate-800 disabled:bg-slate-900 disabled:text-slate-500"
                      >
                        {lockedParent ? (
                          <>
                            <Lock className="h-3 w-3" />
                            <span>Lv.{sub.requiredParentLevel}</span>
                          </>
                        ) : subMax ? (
                          <span>MAX</span>
                        ) : (
                          <span className="font-mono-num">{formatCurrency(subCost, true)}</span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Youth Academy Prospect Intake (with 3D Portraits!) */}
        <section className="surface-card rounded-2xl p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                <Sparkles className="h-3 w-3" />
                <span>Multi-Sport Youth Intake</span>
              </div>
              <h3 className="font-display text-lg font-bold uppercase text-white">
                Academy Prospects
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
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-slate-950/65 p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AthletePortrait
                        athlete={ath}
                        clubPrimary={franchise.club.primaryColor}
                        clubSecondary={franchise.club.secondaryColor}
                        size="sm"
                      />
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
                          {cfg.shortName} · <strong className="text-white">{ath.overall}</strong>/
                          <strong className="text-emerald-300">{ath.potential}</strong> POT{' '}
                          <span className="text-amber-400">
                            {formatStars(computeStarRating(ath.overall))}
                          </span>
                        </p>
                      </div>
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
