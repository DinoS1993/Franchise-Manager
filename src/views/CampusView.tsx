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
  CAMPUS_EVOLUTION_STAGES,
  getCampusOverallEvolution,
  getCampusStageByNumber,
  getFacilityStageMeta,
  getFacilityStageMetaByTier,
  VISUAL_TIER_THRESHOLDS,
  type CampusStageNumber,
  type FacilityVisualTier,
} from '../engine/facilityVisuals';
import type { FacilityId } from '../types/game';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { PagerBar, useCompactLandscape, usePagination } from '../components/shared/PagerBar';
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

type CampusRightTab = 'overview' | 'wings' | 'academy';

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
  const compact = useCompactLandscape();
  const [selectedId, setSelectedId] = useState<FacilityId>('youth_academy');
  const [rightTab, setRightTab] = useState<CampusRightTab>('overview');
  const [previewTier, setPreviewTier] = useState<FacilityVisualTier | null>(null);
  const [previewCampusStage, setPreviewCampusStage] = useState<CampusStageNumber | null>(null);

  const spec = FACILITY_SPECS[selectedId];
  const prospects = franchise?.academy?.prospects ?? [];
  const wingsPager = usePagination(spec.subUpgrades, compact ? 2 : 4);
  const academyPager = usePagination(prospects, compact ? 2 : 3);

  if (!franchise) return null;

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
  const shownCampusStage =
    previewCampusStage !== null
      ? getCampusStageByNumber(previewCampusStage)
      : getCampusStageByNumber(campusEvo.stage);
  const isPreviewingCampus =
    previewCampusStage !== null && previewCampusStage !== campusEvo.stage;

  const currentStage = getFacilityStageMeta(selectedId, fac.level);
  const shownStage =
    previewTier !== null
      ? getFacilityStageMetaByTier(selectedId, previewTier)
      : currentStage;
  const isViewingUnlockedStage = fac.level >= shownStage.minLevel;

  const handleSelectFacility = (fid: FacilityId) => {
    setSelectedId(fid);
    setPreviewTier(null);
    wingsPager.reset();
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-[1.28fr_1fr] gap-2.5 overflow-hidden">
      {/* LEFT: 4-Stage Evolving Photorealistic Aerial Club Campus (Full Height, Zero Scroll) */}
      <section className="surface-card relative flex min-h-0 flex-col overflow-hidden rounded-2xl">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 px-3 py-1.5">
          <div className="min-w-0">
            <p className="truncate text-[9px] font-semibold uppercase tracking-wider text-sky-400">
              {`Stage ${shownCampusStage.roman}: ${shownCampusStage.title} · ${campusEvo.totalLevels}/${campusEvo.maxLevels} Lvls`}
            </p>
            <h2 className="truncate font-display text-base font-extrabold uppercase text-white">
              {`${franchise.club.name} Campus`}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-950/85 p-0.5 text-[9px] font-bold">
              {CAMPUS_EVOLUTION_STAGES.map((st) => {
                const unlocked = campusEvo.totalLevels >= st.minTotalLevels;
                const isCurrent = campusEvo.stage === st.stage;
                const isActiveView = shownCampusStage.stage === st.stage;
                return (
                  <button
                    key={st.stage}
                    type="button"
                    onClick={() => setPreviewCampusStage(isCurrent ? null : st.stage)}
                    title={`${st.title} (${st.minTotalLevels}+ total Campus levels)`}
                    className={`rounded px-1.5 py-0.5 transition ${
                      isActiveView
                        ? 'bg-sky-500 text-slate-950'
                        : unlocked
                          ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                          : 'text-slate-500 hover:bg-slate-900 hover:text-slate-300'
                    }`}
                  >
                    S{st.stage}
                  </button>
                );
              })}
            </div>

            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono-num text-[10px] font-bold text-amber-300">
              <Hammer className="h-3 w-3" />
              <span>{`${activeBuilders}/${maxBuilders}`}</span>
            </span>
          </div>
        </div>

        {/* Full-Height Interactive Photorealistic Aerial Map */}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#0A101C]">
          {CAMPUS_EVOLUTION_STAGES.map((st) => (
            <img
              key={st.stage}
              src={st.imageUrl}
              alt={`${st.title} — Photorealistic Aerial Club Campus`}
              className={`absolute inset-0 h-full w-full select-none object-cover transition-opacity duration-700 ${
                shownCampusStage.stage === st.stage ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            />
          ))}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B101B]/60 via-transparent to-[#0B101B]/20" />

          <div className="absolute left-2 top-2 z-20 flex items-center gap-1.5">
            {isPreviewingCampus ? (
              <button
                type="button"
                onClick={() => setPreviewCampusStage(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/70 bg-amber-950/90 px-2 py-0.5 text-[9px] font-bold text-amber-200 shadow-lg backdrop-blur-md"
              >
                <Eye className="h-3 w-3" />
                <span>{`Previewing S${shownCampusStage.stage} · Return`}</span>
              </button>
            ) : campusEvo.nextStage ? (
              <div className="rounded-lg border border-white/15 bg-slate-950/75 px-2 py-0.5 text-[9px] font-semibold text-sky-200 backdrop-blur-md">
                {`${Math.max(0, campusEvo.nextStage.minTotalLevels - campusEvo.totalLevels)} lvls to ${campusEvo.nextStage.title}`}
              </div>
            ) : (
              <div className="inline-flex items-center gap-1 rounded-lg border border-amber-300/60 bg-slate-950/80 px-2 py-0.5 text-[9px] font-bold text-amber-300 backdrop-blur-md">
                <Crown className="h-3 w-3" />
                <span>World-Class Sports City</span>
              </div>
            )}
          </div>

          {FACILITY_ORDER.map((fid) => {
            const fSpec = FACILITY_SPECS[fid];
            const fState = franchise.facilities[fid];
            const lvl = fState?.level ?? fSpec.initialLevel;
            const FIcon = FACILITY_ICONS[fid];
            const rem = getFacilityRemainingMs(fState, now);
            const busy = rem > 0;
            const isSel = selectedId === fid;
            const stage = getFacilityStageMeta(fid, lvl);

            return (
              <button
                key={fid}
                id={`campus-pin-${fid}`}
                type="button"
                onClick={() => handleSelectFacility(fid)}
                style={{ left: `${fSpec.mapPosition.xPct}%`, top: `${fSpec.mapPosition.yPct}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform ${
                  isSel ? 'z-20 scale-105' : 'z-10 hover:scale-105'
                }`}
                title={`${fSpec.name} — ${stage.stageName} (Lv.${lvl})`}
              >
                <div
                  className={`flex items-center gap-1 rounded-lg border px-1.5 py-0.5 shadow-lg backdrop-blur-md ${
                    busy
                      ? 'border-amber-400 bg-amber-950/90 text-amber-200'
                      : isSel
                        ? 'border-sky-400 bg-slate-950/95 text-white ring-2 ring-sky-400/50'
                        : 'border-slate-700/90 bg-slate-950/85 text-white'
                  }`}
                >
                  <FIcon className={`h-3 w-3 shrink-0 ${busy ? 'animate-bounce text-amber-400' : 'text-sky-400'}`} />
                  <div className="text-left leading-none">
                    <p className="whitespace-nowrap text-[9px] font-bold">{fSpec.shortName}</p>
                    <p className="font-mono-num text-[8px] text-slate-300">
                      {busy ? formatCountdown(rem) : lvl === 0 ? 'Plot' : `Lv.${lvl}`}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact 8-Facility Quick Selector Strip */}
        <div className="grid shrink-0 grid-cols-8 gap-1 border-t border-slate-800/90 bg-[#0D1424] p-1.5">
          {FACILITY_ORDER.map((fid) => {
            const fSpec = FACILITY_SPECS[fid];
            const fState = franchise.facilities[fid];
            const lvl = fState?.level ?? 0;
            const busy = getFacilityRemainingMs(fState, now) > 0;
            const active = selectedId === fid;
            return (
              <button
                key={`pill-${fid}`}
                type="button"
                onClick={() => handleSelectFacility(fid)}
                className={`rounded-md border px-1 py-1 text-center transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white'
                }`}
              >
                <p className="truncate text-[9px] font-bold">{fSpec.shortName}</p>
                <p className={`font-mono-num text-[8px] ${busy ? 'text-amber-300' : 'text-slate-400'}`}>
                  {busy ? 'Build' : lvl === 0 ? 'Plot' : `Lv.${lvl}`}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* RIGHT: 3-Tab Facility Inspector (Overview | Sub-Wings | Youth Academy) */}
      <section className="surface-card flex min-h-0 flex-col justify-between overflow-hidden rounded-2xl">
        {/* Right Panel Tab Strip */}
        <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-slate-800 bg-slate-950/90 p-1.5 text-[10px]">
          <button
            type="button"
            data-sfx="tab"
            onClick={() => setRightTab('overview')}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 font-bold transition ${
              rightTab === 'overview' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Building2 className="h-3 w-3" />
            <span>Overview</span>
          </button>
          <button
            type="button"
            data-sfx="tab"
            onClick={() => setRightTab('wings')}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 font-bold transition ${
              rightTab === 'wings' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Layers className="h-3 w-3" />
            <span>Wings ({spec.subUpgrades.length})</span>
          </button>
          <button
            type="button"
            data-sfx="tab"
            onClick={() => setRightTab('academy')}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 font-bold transition ${
              rightTab === 'academy' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <GraduationCap className="h-3 w-3" />
            <span>Academy ({prospects.length})</span>
          </button>
        </div>

        {/* TAB 1: FACILITY OVERVIEW & UPGRADE */}
        {rightTab === 'overview' && (() => {
          const hero = getFacilityBackdrop(selectedId, shownStage.tier, franchise.club.primaryColor);
          return (
            <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
              <div className="relative h-24 shrink-0 overflow-hidden border-b border-slate-800 sm:h-28">
                <img
                  src={hero.imageUrl}
                  alt={spec.name}
                  style={{ filter: hero.filterCss }}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0" style={{ background: hero.overlayGradient }} />
                <div className="absolute inset-x-3 top-2 flex items-center justify-between gap-1">
                  <span className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold uppercase backdrop-blur-md ${shownStage.badgeClass}`}>
                    {shownStage.tierLabel}
                  </span>
                  <span className="rounded bg-slate-950/80 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-emerald-300">
                    {shownStage.capacityLabel}
                  </span>
                </div>
                <div className="absolute inset-x-3 bottom-2 flex items-end justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-slate-950/80 text-sky-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[9px] font-bold uppercase text-sky-300">{shownStage.stageName}</p>
                      <h3 className="truncate font-display text-lg font-extrabold uppercase leading-none text-white">
                        {spec.name}
                      </h3>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-sky-400/40 bg-slate-950/85 px-2 py-0.5 font-mono-num text-[11px] font-bold text-sky-300">
                    {fac.level === 0 ? 'Plot' : `Lv.${fac.level}/${spec.maxLevel}`}
                  </span>
                </div>
              </div>

              <div className="flex min-h-0 flex-1 flex-col justify-between p-3">
                {/* 5-Stage Evolution Selector */}
                <div className="space-y-1.5">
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
                          className={`rounded-md border px-1 py-1 text-center text-[9px] font-bold transition ${
                            isViewing
                              ? 'border-sky-400 bg-sky-500/20 text-white'
                              : unlocked
                                ? 'border-slate-700 bg-slate-900/80 text-slate-300'
                                : 'border-slate-800/80 bg-slate-950/60 text-slate-500'
                          }`}
                        >
                          {t.minLevel === 0 ? 'Plot' : `Lv.${t.minLevel}`}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {shownStage.architecturalFeatures.map((feat) => (
                      <div
                        key={feat}
                        className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-semibold ${
                          isViewingUnlockedStage
                            ? 'border-emerald-500/25 bg-emerald-950/25 text-emerald-200'
                            : 'border-slate-800 bg-slate-900/60 text-slate-400'
                        }`}
                      >
                        {isViewingUnlockedStage ? (
                          <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
                        ) : (
                          <Lock className="h-2.5 w-2.5 shrink-0 text-slate-500" />
                        )}
                        <span className="truncate">{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-2.5 py-2 text-[11px] text-slate-200">
                  <p className="line-clamp-2 text-[10px] text-slate-400">{spec.description}</p>
                  <p className="mt-1 font-semibold text-sky-300">
                    Core Effect: {getFacilityEffectLabel(selectedId, fac.level)}
                  </p>
                </div>

                {isUpgrading ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{`Upgrading to Lv.${fac.level + 1}`}</span>
                      </span>
                      <span className="font-mono-num font-bold text-white">{formatCountdown(remainingMs)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full rounded-full bg-amber-400" style={{ width: `${progressPct}%` }} />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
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
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 py-1.5 text-[11px] font-bold text-amber-200"
                      >
                        <Tv className="h-3.5 w-3.5" />
                        <span>-30m (Ad)</span>
                      </button>
                      <button
                        type="button"
                        disabled={franchise.tokens < tokenFinishCost}
                        onClick={() => instantFinishUpgrade(selectedId)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-500 py-1.5 text-[11px] font-bold text-slate-950 disabled:opacity-40"
                      >
                        <Coins className="h-3.5 w-3.5" />
                        <span>{`Finish (${tokenFinishCost}T)`}</span>
                      </button>
                    </div>
                  </div>
                ) : !isMax ? (
                  <button
                    id={`upgrade-${selectedId}-btn`}
                    type="button"
                    disabled={!canAfford}
                    onClick={() => startUpgrade(selectedId)}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                      canAfford
                        ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                        : 'border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    <ArrowUpCircle className="h-4 w-4" />
                    <span>
                      {`${fac.level === 0 ? 'Construct' : `Upgrade to Lv.${fac.level + 1}`} · ${formatCurrency(cost, true)} (${formatCountdown(durationMs)})`}
                    </span>
                  </button>
                ) : (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 py-2 text-center text-xs font-bold text-amber-200">
                    Iconic Max Level Reached!
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB 2: SPECIALIZED SUB-WINGS (Paginated Zero-Scroll) */}
        {rightTab === 'wings' && (
          <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden p-3">
            <div className="flex shrink-0 items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-400">
                <Layers className="h-3.5 w-3.5" />
                <span>{`${spec.shortName} Specialized Wings`}</span>
              </span>
              <span className="text-[10px] text-slate-400">Instant · +8 Prestige</span>
            </div>

            <div className="fm-scroll-pane my-2 min-h-0 flex-1 space-y-2 pr-1">
              {wingsPager.pageItems.map((sub) => {
                const subLvl = fac.subLevels?.[sub.id] ?? 0;
                const lockedParent = fac.level < sub.requiredParentLevel;
                const subMax = subLvl >= sub.maxLevel;
                const subCost = getSubUpgradeCost(sub, subLvl);
                const subAffordable = franchise.treasury >= subCost;

                return (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-white">{sub.name}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-emerald-300">
                          {`Lv.${subLvl}/${sub.maxLevel}`}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[10px] text-sky-300">{sub.effectShort}</p>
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
                          <span>{`Lv.${sub.requiredParentLevel}`}</span>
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

            <PagerBar page={wingsPager.page} totalPages={wingsPager.totalPages} onChange={wingsPager.setPage} compact />
          </div>
        )}

        {/* TAB 3: YOUTH ACADEMY PROSPECTS (Paginated Zero-Scroll) */}
        {rightTab === 'academy' && (
          <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden p-3">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-base font-bold uppercase text-white">
                  Academy Prospects
                </h3>
              </div>
              <button
                id="scout-academy-btn"
                type="button"
                disabled={!scoutReady}
                onClick={scoutAcademy}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold ${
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
                    {`${formatCountdown(scoutCountdown)} · ${franchise.academy.matchesSinceScout}/${ACADEMY_MATCHES_REQUIRED}m`}
                  </span>
                )}
              </button>
            </div>

            {prospects.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center text-xs text-slate-400">
                All prospects promoted. Run a new scout intake when ready.
              </div>
            ) : (
              <div className="fm-scroll-pane my-2 min-h-0 flex-1 space-y-2 pr-1">
                {academyPager.pageItems.map((prospect) => {
                  const ath = prospect.athlete;
                  const cfg = getSportConfig(ath.sportId);
                  const affordable = franchise.treasury >= prospect.signingFee;
                  return (
                    <div
                      key={prospect.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/65 p-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <AthletePortrait
                          athlete={ath}
                          clubPrimary={franchise.club.primaryColor}
                          clubSecondary={franchise.club.secondaryColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: cfg.accentColor }} />
                            <span className="truncate text-xs font-bold text-white">{ath.name}</span>
                            <span className="rounded bg-slate-800 px-1 py-0.5 font-mono-num text-[9px] font-bold text-slate-200">
                              {ath.position}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400">
                            <span>{`${cfg.shortName} · ${ath.overall}/${ath.potential} POT`}</span>{' '}
                            <span className="text-amber-400">{formatStars(computeStarRating(ath.overall))}</span>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!affordable}
                        onClick={() => promoteProspect(prospect.id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold ${
                          affordable ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-slate-900 text-slate-500'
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

            <PagerBar page={academyPager.page} totalPages={academyPager.totalPages} onChange={academyPager.setPage} compact />
          </div>
        )}
      </section>
    </div>
  );
};
