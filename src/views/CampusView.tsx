import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpCircle,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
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
import { HQ_DIRECTIVE_ORDER, HQ_DIRECTIVE_SPECS } from '../engine/clubCulture';
import { getDoctrineEffects } from '../engine/clubDepthPhase2';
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
  getVenueBaseCapacity,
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
import type { CampusDirectiveId, FacilityId, SportId } from '../types/game';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { resolveAthleteCardTheme } from '../components/shared/athleteCardThemes';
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

type CampusRightTab = 'overview' | 'wings' | 'academy' | 'directive';

export const CampusView: React.FC = () => {
  const {
    franchise,
    now,
    startUpgrade,
    upgradeSubWing,
    instantFinishUpgrade,
    setCampusDirective,
    scoutAcademy,
    promoteProspect,
    triggerRewardedAd,
  } = useGame();
  const [selectedId, setSelectedId] = useState<FacilityId>('youth_academy');
  const [rightTab, setRightTab] = useState<CampusRightTab>('overview');
  const [previewTier, setPreviewTier] = useState<FacilityVisualTier | null>(null);
  const [previewCampusStage, setPreviewCampusStage] = useState<CampusStageNumber | null>(null);
  const [draftDirectiveId, setDraftDirectiveId] = useState<CampusDirectiveId>(
    () => franchise?.hqDirective?.directiveId ?? 'recovery_priority'
  );
  const [draftDirectiveSport, setDraftDirectiveSport] = useState<SportId>(
    () => franchise?.hqDirective?.targetSportId ?? franchise?.activeSportId ?? 'football'
  );

  const spec = FACILITY_SPECS[selectedId];
  const prospects = franchise?.academy?.prospects ?? [];
  const selectedLevel = franchise?.facilities[selectedId]?.level ?? spec.initialLevel;

  // Reset stage preview whenever switching facilities or when a facility finishes upgrading
  useEffect(() => {
    setPreviewTier(null);
  }, [selectedId, selectedLevel]);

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
  const doctrineFx = getDoctrineEffects(franchise.doctrine);
  const cost = getFacilityUpgradeCost(selectedId, fac.level, doctrineFx.campusCostMul);
  const durationMs = getFacilityUpgradeDurationMs(
    selectedId,
    fac.level,
    franchise.devFastMode,
    doctrineFx.campusTimerMul
  );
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
  const rawShownStage =
    previewTier !== null
      ? getFacilityStageMetaByTier(selectedId, previewTier)
      : currentStage;
  // Built facilities (level >= 1) must NEVER show stale tier-0 "EMPTY PLOT / 0 Seats" badges
  const shownStage =
    fac.level >= 1 && rawShownStage.tier === 0 ? currentStage : rawShownStage;
  const isViewingUnlockedStage = fac.level >= shownStage.minLevel;
  const isVenueFacility =
    selectedId === 'stadium' ||
    selectedId === 'arena' ||
    selectedId === 'aquatic_center' ||
    selectedId === 'tennis_center';
  const liveHeaderCapacityLabel =
    isVenueFacility && shownStage.tier === currentStage.tier && fac.level >= 1
      ? `${getVenueBaseCapacity(selectedId, fac.level).toLocaleString()} Seats`
      : shownStage.capacityLabel;

  const activeDirective = franchise.hqDirective ?? null;
  const activeDirectiveSpec = activeDirective ? HQ_DIRECTIVE_SPECS[activeDirective.directiveId] : null;
  const activeDirectiveSportName = activeDirective
    ? getSportConfig(activeDirective.targetSportId).shortName
    : null;
  const directiveCooldownMs =
    activeDirective && !franchise.devFastMode
      ? Math.max(0, activeDirective.nextChangeAt - now)
      : 0;

  const handleSelectFacility = (fid: FacilityId) => {
    setSelectedId(fid);
    setPreviewTier(null);
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-[1.28fr_1fr] gap-2.5 overflow-hidden">
      {/* LEFT: 6-Stage Evolving Photorealistic Aerial Club Campus (Full Height, Zero Scroll) */}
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

          <div className="absolute left-2 right-2 top-2 z-20 flex items-center justify-between gap-1.5">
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

            <button
              type="button"
              onClick={() => setRightTab('directive')}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[9px] font-extrabold shadow-lg backdrop-blur-md transition ${
                activeDirectiveSpec
                  ? 'border-cyan-400/60 bg-slate-950/85 text-cyan-200 hover:border-cyan-300'
                  : 'border-amber-400/50 bg-slate-950/80 text-amber-200 hover:border-amber-300'
              }`}
              title="Assign Weekly Campus HQ Directive"
            >
              <Compass className="h-3 w-3 shrink-0" />
              <span className="max-w-[140px] truncate">
                {activeDirectiveSpec
                  ? `${activeDirectiveSpec.shortTag} → ${activeDirectiveSportName}`
                  : 'Set HQ Directive'}
              </span>
            </button>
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
            const hasActiveDirective = activeDirectiveSpec?.facilityId === fid;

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
                title={`${fSpec.name} — ${stage.stageName} (Lv.${lvl})${hasActiveDirective ? ` · Active Directive: ${activeDirectiveSportName}` : ''}`}
              >
                <div
                  className={`relative flex items-center gap-1 rounded-lg border px-1.5 py-0.5 shadow-lg ${
                    busy
                      ? 'border-amber-400 bg-amber-950/92 text-amber-200'
                      : isSel
                        ? 'border-sky-400 bg-slate-950/95 text-white ring-2 ring-sky-400/50'
                        : hasActiveDirective
                          ? 'border-cyan-400/80 bg-slate-950/92 text-white ring-1 ring-cyan-400/40'
                          : 'border-slate-700/90 bg-slate-950/88 text-white'
                  }`}
                >
                  {hasActiveDirective && (
                    <span
                      className="absolute -right-1 -top-1.5 rounded bg-cyan-400 px-1 py-[1px] text-[7px] font-black uppercase leading-none text-slate-950 shadow"
                      title={`Weekly HQ Directive active on ${activeDirectiveSportName}`}
                    >
                      HQ
                    </span>
                  )}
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
      </section>

      {/* RIGHT: 4-Tab Facility Inspector (Overview | Wings | Academy | Directive) */}
      <section className="surface-card flex min-h-0 flex-col justify-between overflow-hidden rounded-2xl">
        {/* Right Panel Tab Strip */}
        <div className="grid shrink-0 grid-cols-4 gap-1 border-b border-slate-800 bg-slate-950/90 p-1 text-[9.5px]">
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
            <span>Academy</span>
          </button>
          <button
            type="button"
            data-sfx="tab"
            onClick={() => setRightTab('directive')}
            className={`relative inline-flex items-center justify-center gap-1 rounded-lg py-1 font-bold transition ${
              rightTab === 'directive' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Compass className="h-3 w-3" />
            <span>Directive</span>
            {!activeDirective && rightTab !== 'directive' && (
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            )}
          </button>
        </div>

        {/* TAB 1: FACILITY OVERVIEW & UPGRADE (Pinned Upgrade CTA — always 100% visible on mobile landscape) */}
        {rightTab === 'overview' && (() => {
          const hero = getFacilityBackdrop(selectedId, shownStage.tier, franchise.club.primaryColor);
          return (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="relative h-16 shrink-0 overflow-hidden border-b border-slate-800 lg:h-24">
                <img
                  src={hero.imageUrl}
                  alt={spec.name}
                  style={{ filter: hero.filterCss }}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0" style={{ background: hero.overlayGradient }} />
                <div className="absolute inset-x-2.5 top-1.5 flex items-center justify-between gap-1">
                  <span className={`rounded border px-1.5 py-[1px] text-[8.5px] font-extrabold uppercase ${shownStage.badgeClass}`}>
                    {shownStage.tierLabel}
                  </span>
                  <span className="rounded bg-slate-950/85 px-1.5 py-[1px] font-mono-num text-[8.5px] font-bold text-emerald-300">
                    {liveHeaderCapacityLabel}
                  </span>
                </div>
                <div className="absolute inset-x-2.5 bottom-1.5 flex items-end justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-slate-950/85 text-sky-400">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[8.5px] font-bold uppercase text-sky-300">{shownStage.stageName}</p>
                      <h3 className="truncate font-display text-base font-extrabold uppercase leading-none text-white">
                        {spec.name}
                      </h3>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-sky-400/40 bg-slate-950/90 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-300">
                    {fac.level === 0 ? 'Plot' : `Lv.${fac.level}/${spec.maxLevel}`}
                  </span>
                </div>
              </div>

              {/* Scrollable Middle Details so Upgrade CTA below never clips */}
              <div className="fm-scroll-pane min-h-0 flex-1 space-y-1.5 px-2.5 py-2">
                {(() => {
                  const visibleTiers =
                    fac.level >= 1
                      ? VISUAL_TIER_THRESHOLDS.filter((t) => t.tier > 0)
                      : VISUAL_TIER_THRESHOLDS;
                  return (
                    <div className={`grid gap-1 ${visibleTiers.length === 4 ? 'grid-cols-4' : 'grid-cols-5'}`}>
                      {visibleTiers.map((t) => {
                        const unlocked = fac.level >= t.minLevel;
                        const isCurrent = currentStage.tier === t.tier;
                        const isViewing = shownStage.tier === t.tier;
                        return (
                          <button
                            key={t.tier}
                            type="button"
                            onClick={() => setPreviewTier(isCurrent ? null : t.tier)}
                            className={`rounded-md border px-1 py-0.5 text-center text-[9px] font-bold transition ${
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
                  );
                })()}

                {/* Full-Text Wrapping Architectural Perks (Zero Ellipsis Truncation) */}
                <div className="flex flex-wrap gap-1">
                  {shownStage.architecturalFeatures.map((feat) => (
                    <div
                      key={feat}
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold leading-tight ${
                        isViewingUnlockedStage
                          ? 'border-emerald-500/35 bg-emerald-950/35 text-emerald-100'
                          : 'border-slate-700/80 bg-slate-900/75 text-slate-300'
                      }`}
                    >
                      {isViewingUnlockedStage ? (
                        <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Lock className="h-2.5 w-2.5 shrink-0 text-slate-500" />
                      )}
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-2.5 py-1.5 text-[10.5px] text-slate-200">
                  <p className="line-clamp-2 text-[9.5px] leading-snug text-slate-400">{spec.description}</p>
                  <p className="mt-0.5 font-semibold text-sky-300">
                    Core Effect: {getFacilityEffectLabel(selectedId, fac.level)}
                  </p>
                </div>
              </div>

              {/* Pinned Bottom Upgrade / Construction Footer (Always 100% Visible) */}
              <div className="shrink-0 border-t border-slate-800/80 bg-slate-950/85 px-2.5 py-2">
                {isUpgrading ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                        <Clock className="h-3 w-3" />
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
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 py-1 text-[10.5px] font-bold text-amber-200"
                      >
                        <Tv className="h-3 w-3" />
                        <span>-30m (Ad)</span>
                      </button>
                      <button
                        type="button"
                        disabled={franchise.tokens < tokenFinishCost}
                        onClick={() => instantFinishUpgrade(selectedId)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-500 py-1 text-[10.5px] font-bold text-slate-950 disabled:opacity-40"
                      >
                        <Coins className="h-3 w-3" />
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
                    <ArrowUpCircle className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {`${fac.level === 0 ? 'Construct' : `Upgrade to Lv.${fac.level + 1}`} · ${formatCurrency(cost, true)} (${formatCountdown(durationMs)})`}
                    </span>
                  </button>
                ) : (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 py-1.5 text-center text-xs font-bold text-amber-200">
                    Iconic Max Level Reached!
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* TAB 2: SPECIALIZED SUB-WINGS */}
        {rightTab === 'wings' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-3">
            <div className="flex shrink-0 items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-400">
                <Layers className="h-3.5 w-3.5" />
                <span>{`${spec.shortName} Specialized Wings`}</span>
              </span>
              <span className="text-[10px] text-slate-300">Instant · +8 Prestige</span>
            </div>

            <div className="fm-scroll-pane min-h-0 flex-1 space-y-2 pr-1">
              {spec.subUpgrades.map((sub) => {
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
                      <p className="mt-0.5 text-[11px] text-sky-300">{sub.effectShort}</p>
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
          </div>
        )}

        {/* TAB 3: YOUTH ACADEMY PROSPECTS */}
        {rightTab === 'academy' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-3">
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
              <div className="flex flex-1 items-center justify-center rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center text-xs text-slate-300">
                All prospects promoted. Run a new scout intake when ready.
              </div>
            ) : (
              <div className="fm-scroll-pane min-h-0 flex-1 space-y-2 pr-1">
                {prospects.map((prospect) => {
                  const ath = prospect.athlete;
                  const cfg = getSportConfig(ath.sportId);
                  const affordable = franchise.treasury >= prospect.signingFee;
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
                      <div
                        className="pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-b-full opacity-90"
                        style={{
                          background: `linear-gradient(90deg, transparent, ${cardTheme.accentHex}, transparent)`,
                        }}
                      />
                      <div
                        className="pointer-events-none absolute inset-y-1.5 left-0 w-[3px] rounded-r-full opacity-90"
                        style={{ backgroundColor: cardTheme.accentHex }}
                      />
                      <div className="relative z-10 flex min-w-0 items-center gap-2 pl-1">
                        <AthletePortrait
                          athlete={ath}
                          clubPrimary={franchise.club.primaryColor}
                          clubSecondary={franchise.club.secondaryColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className={`font-mono-num text-xs font-black ${cardTheme.ovrTextClass}`}>
                              {ath.overall}
                            </span>
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: cfg.accentColor }} />
                            <span className="truncate text-xs font-bold text-white">{ath.name}</span>
                            <span className="rounded bg-slate-800/90 px-1 py-0.5 font-mono-num text-[9px] font-bold text-slate-200">
                              {ath.position}
                            </span>
                            <span className={`rounded border px-1 py-0.5 text-[8px] font-extrabold uppercase leading-none ${cardTheme.tierBadgeClass}`}>
                              {cardTheme.label}
                            </span>
                            {cardTheme.isProdigy && (
                              <span className="rounded border border-fuchsia-400/75 bg-fuchsia-500/25 px-1 py-0.5 text-[8px] font-black uppercase leading-none text-fuchsia-100">
                                ★ Prodigy
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[10px] text-slate-300">
                            <span>
                              {cfg.shortName} · Age {ath.age} ·{' '}
                              <strong className="font-mono-num text-emerald-300">POT {ath.potential}</strong>
                            </span>{' '}
                            <span className="text-amber-400">{formatStars(computeStarRating(ath.overall))}</span>
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!affordable}
                        onClick={() => promoteProspect(prospect.id)}
                        className={`relative z-10 inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${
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
          </div>
        )}

        {/* TAB 4: WEEKLY CAMPUS HQ DIRECTIVE (Cross-Sport Resource Focus) */}
        {rightTab === 'directive' && (() => {
          const effectiveTargetSport = franchise.unlockedSports.includes(draftDirectiveSport)
            ? draftDirectiveSport
            : franchise.activeSportId;
          const selectedDirectiveSpec = HQ_DIRECTIVE_SPECS[draftDirectiveId];
          const isSameAsActive =
            activeDirective?.directiveId === draftDirectiveId &&
            activeDirective?.targetSportId === effectiveTargetSport;
          const canAssign = directiveCooldownMs === 0 && !isSameAsActive;

          return (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-3">
              <div className="flex shrink-0 items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate font-display text-sm font-extrabold uppercase text-white">
                    Weekly HQ Directive
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Focus one Campus department onto a single sport division each week.
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-lg border px-2 py-0.5 font-mono-num text-[10px] font-bold ${
                    directiveCooldownMs > 0
                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  }`}
                >
                  {directiveCooldownMs > 0 ? `Lock ${formatCountdown(directiveCooldownMs)}` : 'Ready'}
                </span>
              </div>

              {/* Current Active Assignment Banner */}
              <div className="shrink-0 rounded-xl border border-slate-800 bg-slate-950/75 px-2.5 py-1.5 text-[10.5px]">
                {activeDirectiveSpec ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-slate-300">
                      Active:{' '}
                      <strong className="text-cyan-300">{activeDirectiveSpec.title}</strong>
                      {' → '}
                      <strong className="text-white">{activeDirectiveSportName}</strong>
                    </span>
                    <span className="shrink-0 font-mono-num text-[9.5px] font-bold text-slate-400">
                      {activeDirectiveSpec.facilityLabel} Lv.
                      {franchise.facilities[activeDirectiveSpec.facilityId]?.level ?? 1}
                    </span>
                  </div>
                ) : (
                  <span className="text-slate-400">
                    No HQ Directive active yet. Pick a department and target division below.
                  </span>
                )}
              </div>

              {/* Scrollable Directive Cards + Division Selector */}
              <div className="fm-scroll-pane min-h-0 flex-1 space-y-2 pr-1">
                <div className="space-y-1.5">
                  {HQ_DIRECTIVE_ORDER.map((dirId) => {
                    const dSpec = HQ_DIRECTIVE_SPECS[dirId];
                    const facLvl = franchise.facilities[dSpec.facilityId]?.level ?? 1;
                    const DIcon = FACILITY_ICONS[dSpec.facilityId];
                    const picked = draftDirectiveId === dirId;
                    const isLive = activeDirective?.directiveId === dirId;
                    return (
                      <button
                        key={dirId}
                        type="button"
                        onClick={() => {
                          setDraftDirectiveId(dirId);
                          setSelectedId(dSpec.facilityId);
                        }}
                        className={`w-full rounded-xl border p-2 text-left transition ${
                          picked
                            ? 'border-cyan-400 bg-cyan-500/12 ring-1 ring-cyan-400/40'
                            : 'border-slate-800 bg-slate-950/65 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <DIcon className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                            <span className="truncate text-xs font-extrabold text-white">
                              {dSpec.title}
                            </span>
                            {isLive && (
                              <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 text-[8.5px] font-black uppercase text-cyan-200">
                                Live
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 font-mono-num text-[9.5px] font-bold text-slate-300">
                            {dSpec.facilityLabel} Lv.{facLvl}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] leading-snug text-slate-300">
                          {dSpec.summary}
                        </p>
                        <p className="mt-1 text-[10px] font-bold text-emerald-300">
                          {dSpec.getBonusLabel(facLvl)}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Target Sport Division Picker */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2">
                  <p className="mb-1.5 text-[9.5px] font-extrabold uppercase tracking-wider text-slate-400">
                    Target Sport Division
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {franchise.unlockedSports.map((sId) => {
                      const cfg = getSportConfig(sId);
                      const isTarget = effectiveTargetSport === sId;
                      const isCurrentActiveSport = activeDirective?.targetSportId === sId;
                      return (
                        <button
                          key={sId}
                          type="button"
                          onClick={() => setDraftDirectiveSport(sId)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                            isTarget
                              ? 'border-cyan-400 bg-cyan-500/20 text-white'
                              : 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: cfg.accentColor }}
                          />
                          <span>{cfg.shortName}</span>
                          {isCurrentActiveSport && (
                            <CheckCircle2 className="h-3 w-3 text-cyan-300" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={!canAssign}
                onClick={() => setCampusDirective(draftDirectiveId, effectiveTargetSport)}
                className={`w-full shrink-0 rounded-xl py-2 text-xs font-extrabold transition ${
                  canAssign
                    ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                    : 'border border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                {isSameAsActive
                  ? `${selectedDirectiveSpec.title} Active on ${getSportConfig(effectiveTargetSport).shortName}`
                  : directiveCooldownMs > 0
                    ? `Directive Locked · ${formatCountdown(directiveCooldownMs)}`
                    : `Assign ${selectedDirectiveSpec.title} → ${getSportConfig(effectiveTargetSport).shortName}`}
              </button>
            </div>
          );
        })()}
      </section>
    </div>
  );
};
