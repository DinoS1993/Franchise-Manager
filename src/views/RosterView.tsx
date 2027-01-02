import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Bot,
  ChevronRight,
  Clock,
  Crown,
  Dumbbell,
  Flame,
  HeartPulse,
  Info,
  Play,
  Shield,
  Sparkles,
  Swords,
  Scale,
  Tag,
  Target,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import {
  computeStarRating,
  getCountryFlag,
  getLineupAverageRating,
  getTrainingCooldownRemainingMs,
} from '../engine/athlete';
import { createInitialPrep, createInitialSupplies, type TrainingDrillType } from '../engine/clubOps';
import { ATHLETE_TRAIT_META, computeDivisionUnitSync } from '../engine/clubDepthPhase2';
import { buildOppositionScoutReport } from '../engine/fmSystems';
import { resolveDivisionLeadership } from '../engine/league';
import { computeAthleteForm } from '../engine/playerDepth';
import {
  MAX_ACTIVE_LOANS_PER_DIVISION,
  MAX_MENTORSHIPS_PER_SEASON,
  MAX_SECRET_CAMPS_PER_SEASON,
  MENTORSHIP_CASH_COST,
  SECRET_CAMP_CASH_COST,
  SECRET_CAMP_TOKEN_COST,
} from '../engine/seasonLifecycle';
import {
  deriveSmartTeamTactics,
  getDefaultDetailedTactics,
  getEffectiveCondition,
  getFormationPreset,
  getSwapRecommendations,
  isAthleteNaturalForSlot,
  isAthleteUnavailable,
  SPECIAL_ABILITY_META,
  SPORT_FORMATIONS,
  SPORT_SUB_RULES,
} from '../engine/tactics';
import type {
  Athlete,
  FocusZone,
  PassingStyle,
  PressingStyle,
  TacticStyle,
  TempoStyle,
  TransitionStyle,
} from '../types/game';
import { SportPills } from '../components/shared/SportPills';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { resolveAthleteCardTheme } from '../components/shared/athleteCardThemes';
import { PlayerDossierModal } from '../components/shared/PlayerDossierModal';
import { PlayerSelectDropdown } from '../components/shared/PlayerSelectDropdown';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';

type SquadSubTab = 'tactics' | 'training' | 'camps' | 'starters' | 'bench';

export const RosterView: React.FC = () => {
  const {
    franchise,
    now,
    setActiveSport,
    swapPlayers,
    autoPickLineup,
    assignLeadership,
    updateDetailedTactics,
    toggleAutoManage,
    runTeamDrill,
    useSupply,
    trainPlayer,
    playScrimmage,
    triggerRewardedAd,
    bookSecretCamp,
    mentorProspect,
    loanOutAthlete,
    recallAthlete,
  } = useGame();

  const [subTab, setSubTab] = useState<SquadSubTab>('tactics');
  const [tacticsPaneTab, setTacticsPaneTab] = useState<'formation' | 'instructions' | 'roles'>('formation');
  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [dossierAthleteId, setDossierAthleteId] = useState<string | null>(null);
  const [ruleInfoOpen, setRuleInfoOpen] = useState<boolean>(false);
  const [mentorId, setMentorId] = useState<string>('');
  const [menteeId, setMenteeId] = useState<string>('');

  const activeDivision = franchise ? franchise.sports[franchise.activeSportId] : undefined;
  const rosterById = activeDivision
    ? new Map(activeDivision.roster.map((a) => [a.id, a]))
    : null;
  // Preserve exact formation slot order from division.starterIds (never OVR-reshuffle the pitch!)
  const startersList =
    activeDivision && rosterById
      ? activeDivision.starterIds
          .map((id) => rosterById.get(id))
          .filter((a): a is Athlete => Boolean(a))
      : [];
  const benchList = activeDivision
    ? activeDivision.roster
        .filter((a) => !activeDivision.starterIds.includes(a.id))
        .sort((a, b) => b.overall - a.overall)
    : [];

  if (!franchise) return null;

  const sportId = franchise.activeSportId;
  const config = getSportConfig(sportId);
  const division = franchise.sports[sportId]!;
  const detailed = division.detailedTactics ?? getDefaultDetailedTactics(sportId);
  const formations = SPORT_FORMATIONS[sportId];
  const activeFormation = getFormationPreset(sportId, detailed.formation);
  const subRules = SPORT_SUB_RULES[sportId];
  const prep = division.prep ?? createInitialPrep();
  const supplies = franchise.supplies ?? createInitialSupplies();
  const leadership = resolveDivisionLeadership(division);
  const nextScoutReport = buildOppositionScoutReport(franchise, sportId);
  const hasCoachForAuto =
    Math.max(franchise.staff?.head_coach?.level ?? 0, franchise.staff?.tactician?.level ?? 0) > 0;

  const starters = startersList;
  const bench = benchList;

  const avgStarterOvr = getLineupAverageRating(division.roster, division.starterIds);
  const unitSync = computeDivisionUnitSync(division);
  const avgCondition = Math.round(
    starters.reduce((s, a) => s + getEffectiveCondition(a), 0) / Math.max(1, starters.length)
  );
  const totalWage = division.roster.reduce((sum, a) => sum + a.wage, 0);
  const dossierAthlete = division.roster.find((a) => a.id === dossierAthleteId) ?? null;
  const activeSwapSourceId =
    swapSourceId && division.roster.some((a) => a.id === swapSourceId && !a.onLoan)
      ? swapSourceId
      : null;
  const selectedSwapAthlete = activeSwapSourceId
    ? division.roster.find((a) => a.id === activeSwapSourceId) ?? null
    : null;
  const swapRecs = getSwapRecommendations(
    sportId,
    division.roster,
    division.starterIds,
    activeSwapSourceId,
    detailed.formation
  );
  const naturalSlotSet = new Set(swapRecs.naturalSlotIndices);
  const naturalBenchSet = new Set(swapRecs.naturalBenchIds);

  const handleSwapClick = (athleteId: string) => {
    const clicked = division.roster.find((a) => a.id === athleteId);
    if (!clicked || clicked.onLoan) return;
    const clickedIsStarter = division.starterIds.includes(athleteId);
    if (!clickedIsStarter && isAthleteUnavailable(clicked)) return;
    if (!activeSwapSourceId) return setSwapSourceId(athleteId);
    if (activeSwapSourceId === athleteId) return setSwapSourceId(null);
    const aStart = division.starterIds.includes(activeSwapSourceId);
    const bStart = clickedIsStarter;
    // Bench <-> Bench switches selection; Starter <-> Bench or Starter <-> Starter performs an exact-slot swap
    if (!aStart && !bStart) return setSwapSourceId(athleteId);
    swapPlayers(sportId, activeSwapSourceId, athleteId);
    setSwapSourceId(null);
  };

  const boardBg =
    sportId === 'basketball'
      ? 'from-amber-900/75 via-amber-800/60 to-amber-900/75'
      : sportId === 'water_polo'
        ? 'from-sky-900/80 via-cyan-800/65 to-sky-900/80'
        : sportId === 'ice_hockey'
          ? 'from-slate-200/20 via-sky-200/15 to-slate-200/20'
          : sportId === 'tennis'
            ? 'from-orange-900/75 via-orange-800/60 to-orange-900/75'
            : 'from-emerald-950/90 via-emerald-900/75 to-emerald-950/90';

  const renderAthleteRow = (
    athlete: Athlete,
    isStarter: boolean,
    slotLabel?: string,
    slotIdx?: number
  ) => {
    const isSwapSource = activeSwapSourceId === athlete.id;
    const benchUnavailable = !isStarter && isAthleteUnavailable(athlete);
    const isEligibleTarget =
      !benchUnavailable &&
      activeSwapSourceId !== null &&
      activeSwapSourceId !== athlete.id &&
      (isStarter || division.starterIds.includes(activeSwapSourceId));
    const isRecommendedBest =
      isEligibleTarget &&
      (isStarter
        ? slotIdx !== undefined && swapRecs.bestSlotIndex === slotIdx
        : swapRecs.bestBenchId === athlete.id);
    const isRecommendedNatural =
      isEligibleTarget &&
      (isStarter
        ? slotIdx !== undefined && naturalSlotSet.has(slotIdx)
        : naturalBenchSet.has(athlete.id));
    const isNaturalFit = slotLabel
      ? isAthleteNaturalForSlot(sportId, athlete.position, slotLabel)
      : true;
    const cooldownMs = getTrainingCooldownRemainingMs(athlete, now);
    const cond = getEffectiveCondition(athlete);
    const cardTheme = resolveAthleteCardTheme(athlete);
    const hasSwapState =
      isSwapSource || isRecommendedBest || isRecommendedNatural || isEligibleTarget;
    const form = computeAthleteForm(athlete);
    const injuredMatches = athlete.injuredMatches ?? 0;
    const suspendedMatches = athlete.suspendedMatches ?? 0;

    return (
      <div
        key={athlete.id}
        className={`relative flex flex-col justify-between overflow-hidden rounded-xl border p-2 transition-all ${
          isSwapSource
            ? 'border-amber-400 bg-amber-950/25'
            : isRecommendedBest
              ? 'border-emerald-400 bg-emerald-950/30'
              : isRecommendedNatural
                ? 'border-emerald-400/60 bg-emerald-950/20'
                : isEligibleTarget
                  ? 'border-sky-400/60 bg-sky-950/20'
                  : cardTheme.borderClass
        }`}
        style={hasSwapState ? undefined : { background: cardTheme.cardBg }}
      >
        {!hasSwapState && (
          <>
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
              className="pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-b-full opacity-90"
              style={{
                background: `linear-gradient(90deg, transparent, ${cardTheme.accentHex}, transparent)`,
              }}
            />
            <div
              className="pointer-events-none absolute inset-y-1.5 left-0 w-[3px] rounded-r-full opacity-90"
              style={{ backgroundColor: cardTheme.accentHex }}
            />
          </>
        )}

        {/* Top Row: Full-Width Portrait + Compact 2-Line Identity & Badges (Zero Vertical Bloat) */}
        <button
          type="button"
          onClick={() => setDossierAthleteId(athlete.id)}
          className="relative z-10 flex w-full min-w-0 items-center gap-2 pl-0.5 text-left"
        >
          <AthletePortrait
            athlete={athlete}
            clubPrimary={franchise.club.primaryColor}
            clubSecondary={franchise.club.secondaryColor}
            size="sm"
          />

          <div className="min-w-0 flex-1 space-y-0.5">
            {/* Line 1: OVR + Pos + Name + Flag + Rarity */}
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="inline-flex shrink-0 items-baseline font-mono-num text-xs font-black">
                <span className={cardTheme.ovrTextClass}>{athlete.overall}</span>
                {form.modifier !== 0 && (
                  <span
                    className={`ml-0.5 text-[10px] ${
                      form.modifier > 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                    title={`Form: ${form.label}`}
                  >
                    {form.modifier > 0 ? `+${form.modifier}` : form.modifier}
                  </span>
                )}
              </span>
              <span className="shrink-0 rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold leading-none text-sky-300">
                {athlete.position}
              </span>
              {isStarter && slotLabel && (
                <span
                  title={
                    isNaturalFit
                      ? `Starting slot: ${slotLabel}`
                      : `Playing out of position at ${slotLabel} (natural ${athlete.position})`
                  }
                  className={`shrink-0 rounded px-1 py-0.5 font-mono-num text-[9px] font-bold leading-none ${
                    isNaturalFit
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/25 text-amber-300'
                  }`}
                >
                  {slotLabel}
                </span>
              )}
              <p className="min-w-0 flex-1 truncate text-xs font-bold text-white sm:text-sm">
                {athlete.name}
              </p>
              {athlete.nationality && (
                <span
                  className="shrink-0 rounded bg-slate-800/90 px-1 py-0.5 text-[9px] font-semibold leading-none text-slate-300"
                  title={athlete.countryName ?? athlete.nationality}
                >
                  {getCountryFlag(athlete.nationality)} {athlete.nationality}
                </span>
              )}
              <span
                className={`shrink-0 rounded border px-1 py-0.5 text-[8.5px] font-extrabold uppercase leading-none ${cardTheme.tierBadgeClass}`}
              >
                {cardTheme.label}
              </span>
              {cardTheme.isProdigy && (
                <span className="shrink-0 rounded border border-fuchsia-400/75 bg-fuchsia-500/25 px-1 py-0.5 text-[8px] font-black uppercase leading-none text-fuchsia-100">
                  ★ Prodigy
                </span>
              )}
            </div>

            {/* Line 2: POT + Condition + Compact Status / Trait Pills (Single Line, Zero Wrapping) */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto text-[10px] text-slate-300">
              <span className="shrink-0">
                POT <strong className="font-mono-num text-emerald-300">{athlete.potential}</strong>
              </span>
              <span
                className={`shrink-0 font-mono-num font-semibold ${
                  cond < 65 ? 'text-rose-400' : 'text-emerald-300'
                }`}
              >
                Cond {cond}%
              </span>
              {injuredMatches > 0 && (
                <span
                  title={`${athlete.injuryLabel ?? 'Injury'} — out ${injuredMatches} match${injuredMatches > 1 ? 'es' : ''}. Use a Med-Lab Pack to heal immediately.`}
                  className="shrink-0 rounded border border-rose-400/50 bg-rose-500/25 px-1 py-0.5 font-mono-num text-[8.5px] font-black leading-none text-rose-200"
                >
                  INJ {injuredMatches}M
                </span>
              )}
              {suspendedMatches > 0 && (
                <span
                  title={`Suspended for ${suspendedMatches} match${suspendedMatches > 1 ? 'es' : ''} (disciplinary ban)`}
                  className="shrink-0 rounded border border-amber-400/50 bg-amber-500/25 px-1 py-0.5 font-mono-num text-[8.5px] font-black leading-none text-amber-200"
                >
                  SUS {suspendedMatches}M
                </span>
              )}
              {athlete.onLoan && (
                <span className="shrink-0 rounded bg-indigo-500/25 px-1 py-0.5 text-[8.5px] font-bold uppercase leading-none text-indigo-200">
                  Loan · {athlete.loanClubName ?? 'Partner'}
                </span>
              )}
              {form.modifier !== 0 && (
                <span
                  className={`shrink-0 rounded border px-1 py-0.5 font-mono-num text-[8.5px] font-bold leading-none ${form.badgeClass}`}
                >
                  {form.arrow} {form.label}
                </span>
              )}
              {athlete.transferRequested && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-500/25 px-1 py-0.5 text-[8.5px] font-bold uppercase leading-none text-rose-200">
                  <AlertTriangle className="h-2.5 w-2.5" />
                  Unsettled
                </span>
              )}
              {athlete.transferListed && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-500/20 px-1 py-0.5 text-[8.5px] font-bold uppercase leading-none text-amber-200">
                  <Tag className="h-2.5 w-2.5" />
                  Listed
                </span>
              )}
              {(athlete.traits ?? []).map((trId) => {
                const meta = ATHLETE_TRAIT_META[trId];
                if (!meta) return null;
                return (
                  <span
                    key={trId}
                    title={meta.description}
                    className={`shrink-0 rounded border px-1 py-0.5 text-[8.5px] font-bold leading-none ${meta.badgeClass}`}
                  >
                    {meta.shortTag}
                  </span>
                );
              })}
              {((athlete.careerStats?.appearances ?? 0) >= 40 ||
                (athlete.careerStats?.trophies ?? 0) >= 2 ||
                (athlete.careerStats?.seasonsAtClub ?? 1) >= 3) && (
                <span className="shrink-0 rounded border border-amber-400/60 bg-amber-500/20 px-1 py-0.5 text-[8.5px] font-black uppercase leading-none text-amber-200">
                  ★ Legend
                </span>
              )}
            </div>
          </div>
        </button>

        {/* Bottom Row: Role / Stars / Ability + Action Buttons */}
        <div className="relative z-10 mt-1.5 flex items-center justify-between gap-2 border-t border-white/10 pl-0.5 pt-1.5">
          <div className="flex min-w-0 items-center gap-1.5 text-[10px] text-slate-400">
            <span className="truncate">{athlete.playerRole ?? 'Starter'}</span>
            <span className="shrink-0 text-amber-400">
              {formatStars(computeStarRating(athlete.overall))}
            </span>
            {athlete.specialAbility && (
              <span className="hidden truncate rounded bg-amber-500/15 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-300 sm:inline">
                ★ {SPECIAL_ABILITY_META[athlete.specialAbility].label}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {athlete.onLoan ? (
              <button
                type="button"
                onClick={() => recallAthlete(sportId, athlete.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/50 bg-indigo-500/20 px-2 py-1 text-[10.5px] font-bold text-indigo-200 hover:bg-indigo-500/30"
              >
                <span>Recall</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={cooldownMs > 0}
                  onClick={() => trainPlayer(sportId, athlete.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold ${
                    cooldownMs > 0
                      ? 'border border-slate-800 bg-slate-900 text-slate-500'
                      : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                  }`}
                >
                  {cooldownMs > 0 ? (
                    <>
                      <Clock className="h-3 w-3" />
                      <span className="font-mono-num">{formatCountdown(cooldownMs)}</span>
                    </>
                  ) : (
                    <>
                      <Dumbbell className="h-3 w-3" />
                      <span>Train</span>
                    </>
                  )}
                </button>

                {!isStarter && (
                  <button
                    type="button"
                    onClick={() => loanOutAthlete(sportId, athlete.id)}
                    title={`Loan out for Season ${division.season} (0 wages, +3–5 OVR return at S${division.season + 1})`}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2 py-1 text-[10.5px] font-bold text-indigo-200 hover:bg-indigo-500/25"
                  >
                    <span>Loan</span>
                  </button>
                )}

                {injuredMatches > 0 && (
                  <button
                    type="button"
                    disabled={supplies.medicalKits <= 0}
                    onClick={() => useSupply(sportId, athlete.id, 'medicalKits')}
                    title={
                      supplies.medicalKits > 0
                        ? `Use 1 Med-Lab Pack to heal ${athlete.injuryLabel ?? 'injury'} instantly`
                        : 'No Med-Lab Packs available'
                    }
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold ${
                      supplies.medicalKits > 0
                        ? 'border border-rose-400/60 bg-rose-500/25 text-rose-100 hover:bg-rose-500/35'
                        : 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                    }`}
                  >
                    <HeartPulse className="h-3 w-3" />
                    <span>Heal</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={benchUnavailable}
                  onClick={() => handleSwapClick(athlete.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-bold ${
                    benchUnavailable
                      ? 'cursor-not-allowed border border-slate-800 bg-slate-900 text-slate-500'
                      : isSwapSource
                        ? 'bg-amber-400 text-slate-950'
                        : isRecommendedBest
                          ? 'bg-emerald-400 text-slate-950'
                          : isRecommendedNatural
                            ? 'bg-emerald-500/80 text-slate-950'
                            : isEligibleTarget
                              ? 'bg-sky-500 text-slate-950'
                              : 'border border-slate-700 bg-slate-900 text-slate-300'
                  }`}
                >
                  <ArrowLeftRight className="h-3 w-3" />
                  <span>
                    {benchUnavailable
                      ? injuredMatches > 0
                        ? 'Injured'
                        : 'Banned'
                      : isRecommendedBest
                        ? 'Best'
                        : isRecommendedNatural
                          ? 'Fit'
                          : isEligibleTarget
                            ? 'Here'
                            : 'Swap'}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="shrink-0">
          <SportPills
            unlockedSports={franchise.unlockedSports}
            activeSportId={sportId}
            onSelect={(id) => {
              setActiveSport(id);
              setSwapSourceId(null);
              setDossierAthleteId(null);
              setRuleInfoOpen(false);
            }}
          />
        </div>

        {/* 5 Clean Zero-Scroll Squad Sub-Pages (horizontally scrollable so SportPills stay visible on every tab) */}
        <div className="no-scrollbar flex min-w-0 flex-1 items-center justify-end overflow-x-auto">
          <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-slate-800 bg-slate-900/90 p-0.5 text-[10.5px]">
            {([
              { id: 'tactics', label: 'Tactics', icon: Swords },
              { id: 'training', label: 'Training', icon: Dumbbell },
              { id: 'camps', label: 'Camps & Mentors', icon: Flame },
              { id: 'starters', label: `Starters (${starters.length})`, icon: Users },
              { id: 'bench', label: `Bench (${bench.length})`, icon: ArrowLeftRight },
            ] as const).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-sfx="tab"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 font-bold transition ${
                    subTab === tab.id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: INTERACTIVE VISUAL TACTICS BOARD (Always 2-Col Zero-Scroll!) */}
      {subTab === 'tactics' && (
        <div className="grid min-h-0 flex-1 grid-cols-[1.32fr_1fr] gap-2.5 overflow-hidden">
          <section className="surface-card flex min-h-0 flex-col overflow-hidden rounded-2xl">
            <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 px-3 py-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <h2 className="truncate font-display text-base font-extrabold uppercase text-white">
                  {`${config.shortName} · ${activeFormation.name}`}
                </h2>
                <button
                  type="button"
                  onClick={() => setRuleInfoOpen((v) => !v)}
                  title={subRules.ruleSummary}
                  aria-label="Substitution & match rules"
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                    ruleInfoOpen
                      ? 'border-sky-400 bg-sky-500 text-slate-950'
                      : 'border-sky-400/40 bg-sky-500/15 text-sky-300 hover:border-sky-300 hover:text-white'
                  }`}
                >
                  <Info className="h-3 w-3" />
                </button>
              </div>
              <div className="flex shrink-0 items-center gap-1 font-mono-num text-[10px]">
                <span className="rounded bg-slate-900 px-1.5 py-0.5 font-bold text-sky-300">{`OVR ${avgStarterOvr}`}</span>
                <span className="rounded bg-slate-900 px-1.5 py-0.5 font-bold text-emerald-300">{`Cond ${avgCondition}%`}</span>
                <span className="rounded bg-slate-900 px-1.5 py-0.5 font-bold text-amber-300">{`Coh ${division.cohesion ?? 68}%`}</span>
              </div>
              {ruleInfoOpen && (
                <div className="absolute left-3 top-full z-30 mt-1 max-w-xs rounded-xl border border-sky-400/50 bg-[#0a1222] px-3 py-2 text-[11px] leading-snug text-sky-100 shadow-2xl">
                  <div className="flex items-start justify-between gap-2">
                    <p>{subRules.ruleSummary}</p>
                    <button
                      type="button"
                      onClick={() => setRuleInfoOpen(false)}
                      className="shrink-0 text-slate-400 hover:text-white"
                      aria-label="Close rule info"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Two-Layer Control: 1-Tap Assistant Coach Presets (Manual Controls Stay 100% Intact) */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/80 bg-[#0b172d] px-2.5 py-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-sky-300">
                <Bot className="h-3 w-3" />
                Assistant Coach
              </span>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    autoPickLineup(sportId);
                    setSwapSourceId(null);
                  }}
                  className="rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                >
                  Auto-Pick Best XI
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const smart = deriveSmartTeamTactics(sportId, division.roster, division.starterIds);
                    updateDetailedTactics(sportId, smart.tactics);
                  }}
                  className="rounded-md border border-sky-400/50 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25"
                >
                  Recommended Tactic
                </button>
                <button
                  type="button"
                  onClick={() => {
                    runTeamDrill(sportId, 'attacking');
                    const trainable = starters.find(
                      (a) => !a.onLoan && getTrainingCooldownRemainingMs(a, now) <= 0
                    );
                    if (trainable) trainPlayer(sportId, trainable.id);
                  }}
                  className="rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  Quick Train
                </button>
              </div>
            </div>

            {/* Sport-Specific Unit Sync Pills (Compact Bar Above Pitch — Zero Overlap with Player Badges) */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/70 bg-[#081224] px-2.5 py-1 text-[9.5px]">
              <span className="font-bold uppercase tracking-wider text-slate-400">
                Unit Sync
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {unitSync.units.map((u) => {
                  const toneClass =
                    u.tier === 'elite'
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                      : u.tier === 'synced'
                        ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                        : 'border-amber-400/40 bg-amber-500/15 text-amber-200';
                  return (
                    <span
                      key={u.id}
                      title={`${u.label}: ${u.score}% familiarity (${u.matchesTogether} matches together)`}
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono-num font-bold ${toneClass}`}
                    >
                      <span className="font-sans font-semibold">{u.label}</span>
                      <span>{u.score}%</span>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Full-Height Dynamic Pitch/Court (Captain & Specialist moved into right-panel ROLES tab) */}
            <div className={`relative min-h-0 flex-1 w-full bg-gradient-to-br p-2.5 ${boardBg}`}>
              <div className="pointer-events-none absolute inset-2.5 rounded-lg border border-white/25">
                <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/20" />
                <div className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20" />
              </div>

              {activeFormation.slots.map((slot, idx) => {
                const athlete = starters[idx];
                if (!athlete) return null;
                const cond = getEffectiveCondition(athlete);
                const isSwap = activeSwapSourceId === athlete.id;
                const isSwapTarget = Boolean(activeSwapSourceId && activeSwapSourceId !== athlete.id);
                const isBestSwap = isSwapTarget && swapRecs.bestSlotIndex === idx;
                const isNaturalSwap = isSwapTarget && naturalSlotSet.has(idx);
                const ovrDelta = selectedSwapAthlete ? selectedSwapAthlete.overall - athlete.overall : 0;
                const isNaturalFit = isAthleteNaturalForSlot(sportId, athlete.position, slot.label);
                const isCaptain = leadership.captain?.id === athlete.id;
                const isSpecialist = leadership.specialist?.id === athlete.id;
                const nodeTheme = resolveAthleteCardTheme(athlete);
                const hasNodeSwapState = isSwap || isBestSwap || isNaturalSwap || isSwapTarget;
                // Keep outer slots comfortably inside pitch edges so back-four cards never clip or collide
                const clampedX = Math.max(9, Math.min(91, slot.x));
                const clampedY = Math.max(11, Math.min(89, slot.y));
                return (
                  <button
                    key={`${slot.label}-${idx}`}
                    type="button"
                    onClick={() => handleSwapClick(athlete.id)}
                    onDoubleClick={() => setDossierAthleteId(athlete.id)}
                    title={
                      isBestSwap && selectedSwapAthlete
                        ? `Best fit for ${selectedSwapAthlete.name} (${selectedSwapAthlete.position}) · ${slot.label}${ovrDelta > 0 ? ` (+${ovrDelta} OVR)` : ''}`
                        : isNaturalSwap && selectedSwapAthlete
                          ? `Natural fit for ${selectedSwapAthlete.name} (${selectedSwapAthlete.position}) · ${slot.label}`
                          : `${athlete.name} · ${slot.label}${isNaturalFit ? '' : ` (natural ${athlete.position})`} · Tap to swap, double-tap for dossier`
                    }
                    style={{ left: `${clampedX}%`, top: `${clampedY}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-110 ${
                      isSwap ? 'z-20 scale-110' : isBestSwap ? 'z-20 scale-105' : 'z-10'
                    }`}
                  >
                    <div
                      className={`relative flex flex-col items-center rounded-lg border px-1.5 py-0.5 shadow-lg ${
                        isSwap
                          ? 'border-amber-400 bg-amber-950/95 ring-2 ring-amber-400/60'
                          : isBestSwap
                            ? 'border-emerald-300 bg-emerald-950/95 ring-2 ring-emerald-400/80'
                            : isNaturalSwap
                              ? 'border-emerald-400/80 bg-emerald-950/80 ring-1 ring-emerald-400/45'
                              : isSwapTarget
                                ? 'border-slate-500/70 bg-[#0a162c]/85 opacity-80'
                                : nodeTheme.borderClass
                      }`}
                      style={hasNodeSwapState ? undefined : { background: nodeTheme.cardBg }}
                    >
                      {!hasNodeSwapState && (
                        <div
                          className="pointer-events-none absolute inset-x-1.5 top-0 h-[2px] rounded-b-full opacity-95"
                          style={{
                            background: `linear-gradient(90deg, transparent, ${nodeTheme.accentHex}, transparent)`,
                          }}
                        />
                      )}
                      {isBestSwap && (
                        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-emerald-400 px-1.5 py-[1px] font-mono-num text-[7.5px] font-black uppercase tracking-tight text-slate-950 shadow">
                          {ovrDelta > 0 ? `BEST +${ovrDelta}` : 'BEST'}
                        </span>
                      )}
                      {isCaptain && (
                        <span className="absolute -left-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 font-mono-num text-[8px] font-black text-slate-950">
                          C
                        </span>
                      )}
                      {isSpecialist && (
                        <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-400 font-mono-num text-[8px] font-black text-slate-950">
                          ★
                        </span>
                      )}
                      <div className="flex items-center gap-1">
                        <span className={`font-mono-num text-[10px] font-black ${nodeTheme.ovrTextClass}`}>
                          {athlete.overall}
                        </span>
                        <span
                          className={`rounded px-1 text-[8px] font-bold ${
                            isNaturalFit
                              ? 'bg-sky-500/30 text-sky-200'
                              : 'bg-amber-500/30 text-amber-200'
                          }`}
                        >
                          {isNaturalFit ? slot.label : `${slot.label}·${athlete.position}`}
                        </span>
                      </div>
                      <span className="max-w-[62px] truncate text-[8.5px] font-bold text-slate-100">
                        {athlete.name.split(' ').slice(-1)[0] ?? athlete.name}
                      </span>
                      <div className="mt-0.5 h-1 w-10 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full ${cond < 65 ? 'bg-rose-400' : 'bg-emerald-400'}`}
                          style={{ width: `${cond}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* High-Contrast Bench Quick-Swap Strip with right-edge scroll cue */}
            <div className="relative shrink-0 border-t border-sky-400/25 bg-[#0A1428] py-1.5 pl-2.5 pr-6">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pr-4">
                <span className="shrink-0 text-[10px] font-black uppercase tracking-wide text-sky-200">
                  Bench ({bench.length}):
                </span>
                {activeSwapSourceId && (
                  <button
                    type="button"
                    onClick={() => setSwapSourceId(null)}
                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-amber-400/50 bg-amber-500/25 px-2 py-0.5 text-[10px] font-black text-amber-200"
                  >
                    <X className="h-3 w-3" /> Cancel
                  </button>
                )}
                {bench.map((b) => {
                  const isUnavailable = isAthleteUnavailable(b);
                  const injM = b.injuredMatches ?? 0;
                  const susM = b.suspendedMatches ?? 0;
                  const isBenchSelected = activeSwapSourceId === b.id;
                  const canSwapIn = Boolean(
                    !isUnavailable && activeSwapSourceId && division.starterIds.includes(activeSwapSourceId)
                  );
                  const isBestBench = canSwapIn && swapRecs.bestBenchId === b.id;
                  const isNaturalBench = canSwapIn && naturalBenchSet.has(b.id);
                  const benchOvrDelta =
                    canSwapIn && selectedSwapAthlete ? b.overall - selectedSwapAthlete.overall : 0;
                  const bTheme = resolveAthleteCardTheme(b);
                  const isRestingBench =
                    !isUnavailable && !isBenchSelected && !isBestBench && !isNaturalBench && !canSwapIn;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={isUnavailable}
                      onClick={() => handleSwapClick(b.id)}
                      title={
                        b.onLoan
                          ? `${b.name} is currently out on loan (recall in Bench tab to use)`
                          : injM > 0
                            ? `${b.name} is injured (${b.injuryLabel ?? 'Injury'}, out ${injM} match${injM > 1 ? 'es' : ''}) — heal in Bench tab with a Med-Lab Pack`
                            : susM > 0
                              ? `${b.name} is suspended for ${susM} match${susM > 1 ? 'es' : ''}`
                              : isBestBench
                                ? `Best natural replacement (${b.position})${benchOvrDelta > 0 ? ` (+${benchOvrDelta} OVR)` : ''}`
                                : isNaturalBench
                                  ? `Natural position fit (${b.position}) for selected pitch slot`
                                  : `Tap to select ${b.name} (${b.position}) — natural pitch slots will highlight in green`
                      }
                      style={isRestingBench ? { background: bTheme.cardBg } : undefined}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-semibold transition ${
                        isUnavailable
                          ? injM > 0
                            ? 'cursor-not-allowed border-rose-500/45 bg-rose-950/35 text-rose-200/75 opacity-75'
                            : susM > 0
                              ? 'cursor-not-allowed border-amber-500/45 bg-amber-950/35 text-amber-200/75 opacity-75'
                              : 'cursor-not-allowed border-slate-700/60 bg-slate-900/60 text-slate-500 opacity-60'
                          : isBenchSelected
                            ? 'border-amber-300 bg-amber-500/30 text-white'
                            : isBestBench
                              ? 'border-emerald-300 bg-emerald-500/30 text-white ring-1 ring-emerald-400/70 shadow-sm'
                              : isNaturalBench
                                ? 'border-emerald-400/75 bg-emerald-500/20 text-white shadow-sm'
                                : canSwapIn
                                  ? 'border-slate-600/70 bg-[#101e3b] text-slate-300 opacity-80 hover:border-sky-300 hover:opacity-100'
                                  : `${bTheme.borderClass} text-slate-100 hover:brightness-110`
                      }`}
                    >
                      <span className={`font-mono-num font-black ${isUnavailable ? 'text-slate-300' : bTheme.ovrTextClass}`}>
                        {b.overall}
                      </span>
                      <span
                        className={`rounded px-1 text-[9px] font-extrabold ${
                          injM > 0
                            ? 'bg-rose-500/35 text-rose-100'
                            : susM > 0
                              ? 'bg-amber-500/35 text-amber-100'
                              : isBestBench || isNaturalBench
                                ? 'bg-emerald-400/30 text-emerald-100'
                                : 'bg-sky-400/25 text-sky-200'
                        }`}
                      >
                        {b.onLoan ? 'LOAN' : injM > 0 ? `INJ ${injM}M` : susM > 0 ? `SUS ${susM}M` : b.position}
                      </span>
                      <span className="font-bold text-white">
                        {b.name.split(' ').slice(-1)[0] ?? b.name}
                      </span>
                      {isBestBench && (
                        <span className="rounded bg-emerald-400 px-1 font-mono-num text-[8px] font-black uppercase text-slate-950">
                          {benchOvrDelta > 0 ? `BEST +${benchOvrDelta}` : 'BEST'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {bench.length > 3 && (
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center bg-gradient-to-l from-[#0A1428] via-[#0A1428]/90 to-transparent pl-5 pr-1">
                  <ChevronRight className="h-3.5 w-3.5 text-sky-300/90" />
                </div>
              )}
            </div>
          </section>

          {/* Right Panel: Clean 3-Tab Tactical Playbook (Formation | Instructions | Roles) */}
          <section className="surface-card flex min-h-0 flex-col gap-2 overflow-hidden rounded-xl p-2.5">
            {/* Control Mode Strip: Full Manual Mastery (+2.8% Edge) vs Head Coach Auto-Manage */}
            <div className="flex shrink-0 items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/90 px-2 py-1 text-[10px]">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 font-extrabold text-white">
                  <Bot className="h-3 w-3 text-sky-400" />
                  {detailed.autoManage ? 'Coach Auto-Pilot' : 'Manual Mastery'}
                </span>
                <p className="truncate text-[9px] text-slate-300">
                  {detailed.autoManage
                    ? 'Auto-rotates fatigued starters & sets tactics'
                    : 'Full control grants +2.8% tactical mastery edge'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleAutoManage(sportId, !detailed.autoManage)}
                className={`shrink-0 rounded-md px-2 py-1 text-[9.5px] font-black uppercase transition ${
                  detailed.autoManage
                    ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                    : hasCoachForAuto
                      ? 'border border-sky-400/50 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                      : 'border border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                {detailed.autoManage ? 'Take Control' : 'Auto-Manage'}
              </button>
            </div>

            {/* Clean 3-Tab Switcher: Formation | Instructions | Roles */}
            <div className="grid shrink-0 grid-cols-3 gap-1 rounded-lg border border-sky-400/25 bg-[#0a1428] p-1">
              <button
                type="button"
                onClick={() => setTacticsPaneTab('formation')}
                className={`rounded-md py-1 text-[10.5px] font-black uppercase tracking-wide transition ${
                  tacticsPaneTab === 'formation'
                    ? 'bg-gradient-to-b from-sky-400 to-blue-600 text-slate-950 shadow'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                Formation
              </button>
              <button
                type="button"
                onClick={() => setTacticsPaneTab('instructions')}
                className={`rounded-md py-1 text-[10.5px] font-black uppercase tracking-wide transition ${
                  tacticsPaneTab === 'instructions'
                    ? 'bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950 shadow'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                Instructions
              </button>
              <button
                type="button"
                onClick={() => setTacticsPaneTab('roles')}
                className={`rounded-md py-1 text-[10.5px] font-black uppercase tracking-wide transition ${
                  tacticsPaneTab === 'roles'
                    ? 'bg-gradient-to-b from-emerald-400 to-teal-500 text-slate-950 shadow'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                Roles
              </button>
            </div>

            <div className="fm-scroll-pane min-h-0 flex-1 space-y-2.5 pr-1">
              {tacticsPaneTab === 'formation' ? (
                <>
                  {/* Next Opponent Intel & 1-Tap Counter Blueprint */}
                  {nextScoutReport && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-950/20 p-2 text-[10px]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-bold uppercase text-amber-300">
                            Next: {nextScoutReport.opponentName} ({nextScoutReport.opponentRating} OVR)
                          </p>
                          <p className="truncate text-[9.5px] text-slate-200">
                            Setup: <strong>{nextScoutReport.opponentFormationName}</strong> ·{' '}
                            {nextScoutReport.opponentTactics.mentality} / {nextScoutReport.opponentTactics.pressing} press /{' '}
                            {nextScoutReport.opponentTactics.passing}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateDetailedTactics(sportId, {
                              ...nextScoutReport.recommendedCounterSetup,
                              autoManage: false,
                            })
                          }
                          className="shrink-0 rounded-lg bg-amber-400 px-2 py-1 text-[9.5px] font-black uppercase text-slate-950 hover:bg-amber-300"
                        >
                          Counter
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-black uppercase text-white">
                        {activeFormation.name}
                      </h3>
                      <span className="font-mono-num text-[10px] font-bold text-sky-300">
                        {`ATT ${activeFormation.attackMod >= 0 ? `+${activeFormation.attackMod}` : activeFormation.attackMod} · DEF ${activeFormation.defenseMod >= 0 ? `+${activeFormation.defenseMod}` : activeFormation.defenseMod}`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-200">{activeFormation.description}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {formations.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updateDetailedTactics(sportId, { formation: f.id, autoManage: false })}
                        className={`mlbb-tile px-2.5 py-1.5 text-left text-[11px] ${
                          detailed.formation === f.id
                            ? 'border-sky-300 bg-gradient-to-b from-sky-500/35 to-blue-700/35 font-black text-white'
                            : 'border-sky-400/20 bg-[#0d1930] font-bold text-slate-200 hover:border-sky-400/50'
                        }`}
                      >
                        <p className="truncate">{f.name}</p>
                        <p className="font-mono-num text-[9px] text-sky-200">
                          {`ATT ${f.attackMod >= 0 ? `+${f.attackMod}` : f.attackMod} · DEF ${f.defenseMod >= 0 ? `+${f.defenseMod}` : f.defenseMod}`}
                        </p>
                      </button>
                    ))}
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-sky-200">
                      Team Mentality
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        { id: 'attacking', label: 'Attacking', icon: Swords },
                        { id: 'balanced', label: 'Balanced', icon: Scale },
                        { id: 'defensive', label: 'Defensive', icon: Shield },
                      ] as const).map((m) => {
                        const Icon = m.icon;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              updateDetailedTactics(sportId, { mentality: m.id as TacticStyle, autoManage: false })
                            }
                            className={`mlbb-tile inline-flex items-center justify-center gap-1 py-2 text-[11px] font-black ${
                              detailed.mentality === m.id
                                ? 'border-amber-300 bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950'
                                : 'border-sky-400/20 bg-[#0d1930] text-slate-200 hover:text-white'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : tacticsPaneTab === 'instructions' ? (
                <>
                  <div>
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-sky-200">
                      Passing Style
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['short', 'mixed', 'direct'] as PassingStyle[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => updateDetailedTactics(sportId, { passing: p, autoManage: false })}
                          className={`mlbb-tile py-1.5 text-[11px] font-black capitalize ${
                            detailed.passing === p
                              ? 'border-sky-200 bg-gradient-to-b from-sky-400 to-blue-600 text-slate-950'
                              : 'border-sky-400/20 bg-[#0d1930] text-slate-200 hover:text-white'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-amber-200">
                      Pressing Intensity
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['low', 'medium', 'high'] as PressingStyle[]).map((pr) => (
                        <button
                          key={pr}
                          type="button"
                          onClick={() => updateDetailedTactics(sportId, { pressing: pr, autoManage: false })}
                          className={`mlbb-tile py-1.5 text-[11px] font-black capitalize ${
                            detailed.pressing === pr
                              ? 'border-amber-200 bg-gradient-to-b from-amber-400 to-orange-500 text-slate-950'
                              : 'border-sky-400/20 bg-[#0d1930] text-slate-200 hover:text-white'
                          }`}
                        >
                          {pr}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-emerald-200">
                      Attacking Focus
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['wings', 'balanced', 'center'] as FocusZone[]).map((z) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => updateDetailedTactics(sportId, { focusZone: z, autoManage: false })}
                          className={`mlbb-tile py-1.5 text-[11px] font-black capitalize ${
                            detailed.focusZone === z
                              ? 'border-emerald-200 bg-gradient-to-b from-emerald-400 to-green-600 text-slate-950'
                              : 'border-sky-400/20 bg-[#0d1930] text-slate-200 hover:text-white'
                          }`}
                        >
                          {z}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-violet-200">
                        Transition
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['possession', 'balanced', 'counter'] as TransitionStyle[]).map((tr) => (
                          <button
                            key={tr}
                            type="button"
                            onClick={() => updateDetailedTactics(sportId, { transition: tr, autoManage: false })}
                            className={`rounded-md py-1 text-[9.5px] font-black capitalize ${
                              (detailed.transition ?? 'balanced') === tr
                                ? 'bg-violet-400 text-slate-950'
                                : 'border border-slate-700 bg-[#0d1930] text-slate-300'
                            }`}
                          >
                            {tr === 'possession' ? 'Hold' : tr === 'balanced' ? 'Bal' : 'Cntr'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="mb-1 block text-[9.5px] font-black uppercase tracking-wider text-cyan-200">
                        Match Tempo
                      </span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['slow', 'balanced', 'fast'] as TempoStyle[]).map((tp) => (
                          <button
                            key={tp}
                            type="button"
                            onClick={() => updateDetailedTactics(sportId, { tempo: tp, autoManage: false })}
                            className={`rounded-md py-1 text-[9.5px] font-black capitalize ${
                              (detailed.tempo ?? 'balanced') === tp
                                ? 'bg-cyan-400 text-slate-950'
                                : 'border border-slate-700 bg-[#0d1930] text-slate-300'
                            }`}
                          >
                            {tp === 'balanced' ? 'Med' : tp}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border border-amber-400/35 bg-[#0d1a33] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
                        <Crown className="h-3.5 w-3.5" />
                        Team Captain
                      </span>
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                        Leadership Aura
                      </span>
                    </div>
                    <PlayerSelectDropdown
                      label="Captain"
                      icon={<Crown className="h-3 w-3" />}
                      accent="amber"
                      athletes={division.roster}
                      selectedId={leadership.captain?.id ?? ''}
                      starterIds={division.starterIds}
                      secondaryBadge={
                        leadership.specialist
                          ? { athleteId: leadership.specialist.id, label: 'SP' }
                          : undefined
                      }
                      ariaLabel="Select Team Captain"
                      onSelect={(athleteId) => assignLeadership(sportId, 'captain', athleteId)}
                    />
                    <p className="text-[10px] leading-snug text-slate-300">
                      Lifts squad composure under pressure and strengthens late-match tactical discipline.
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-400/35 bg-[#0d1a33] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-300">
                        <Target className="h-3.5 w-3.5" />
                        {leadership.specialistRoleLabel}
                      </span>
                      <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
                        Clutch Bonus
                      </span>
                    </div>
                    <PlayerSelectDropdown
                      label={leadership.specialistRoleLabel}
                      icon={<Target className="h-3 w-3" />}
                      accent="emerald"
                      athletes={division.roster}
                      selectedId={leadership.specialist?.id ?? ''}
                      starterIds={division.starterIds}
                      secondaryBadge={
                        leadership.captain
                          ? { athleteId: leadership.captain.id, label: 'C' }
                          : undefined
                      }
                      ariaLabel="Select Designated Specialist"
                      onSelect={(athleteId) => assignLeadership(sportId, 'specialist', athleteId)}
                    />
                    <p className="text-[10px] leading-snug text-slate-300">
                      Takes decisive penalties, free throws, and key dead-ball moments during matches.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => playScrimmage(sportId)}
              className="mlbb-tile flex w-full shrink-0 items-center justify-center gap-1.5 border-emerald-200 bg-gradient-to-r from-emerald-400 to-green-500 py-2 text-xs font-black uppercase text-slate-950 shadow-lg"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Test Tactics in Free 3D Scrimmage</span>
            </button>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: DAILY TRAINING DRILLS & MEDICAL SUPPLIES (Scroll-Safe 2-Column) */}
      {subTab === 'training' && (
        <div className="grid min-h-0 flex-1 grid-cols-[1.25fr_1fr] gap-2.5 overflow-hidden">
          <section className="surface-card fm-scroll-pane flex min-h-0 flex-col justify-between gap-2 rounded-2xl p-3">
            <div className="flex shrink-0 items-center justify-between">
              <h2 className="font-display text-lg font-extrabold uppercase text-white">
                Daily Training Ground
              </h2>
              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono-num text-[11px] font-bold text-sky-300">
                {`Avg Cond: ${avgCondition}%`}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[
                { label: 'Attack', val: prep.attackBonus, color: 'bg-rose-400' },
                { label: 'Defense', val: prep.defenseBonus, color: 'bg-sky-400' },
                { label: 'Possession', val: prep.controlBonus, color: 'bg-amber-400' },
                { label: 'Condition', val: prep.conditionBonus, color: 'bg-emerald-400' },
              ].map((b) => (
                <div key={b.label} className="rounded-lg border border-sky-400/20 bg-[#0d1930] p-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-slate-200">{b.label}</span>
                    <span className="font-mono-num font-bold text-white">+{b.val}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div className={`h-full rounded-full ${b.color}`} style={{ width: `${b.val * 10}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'attacking', title: 'Finishing & Set Plays', desc: 'Charges Attack Prep (+2–3%)' },
                { id: 'defensive', title: 'Compact Press & Blocks', desc: 'Charges Defense Prep (+2–3%)' },
                { id: 'tactical', title: 'Video Room & Passing', desc: 'Charges Possession Prep (+2–3%)' },
                { id: 'conditioning', title: 'HIIT Sprints & Stamina', desc: 'Charges Condition Prep (+2–3%)' },
              ] as { id: TrainingDrillType; title: string; desc: string }[]).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => runTeamDrill(sportId, d.id)}
                  className="mlbb-tile flex flex-col items-start border-sky-400/25 bg-[#0d1930] p-2.5 text-left transition hover:border-sky-300"
                >
                  <div className="flex items-center gap-1 text-xs font-bold text-white">
                    <Flame className="h-3.5 w-3.5 text-amber-400" />
                    <span className="truncate">{d.title}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-slate-200">{d.desc}</p>
                  <span className="mt-1 text-[9px] font-semibold text-emerald-300">+35 Season Pass XP</span>
                </button>
              ))}
            </div>
          </section>

          <section className="surface-card fm-scroll-pane flex min-h-0 flex-col justify-between gap-2 rounded-2xl p-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                Medical &amp; Conditioning Supplies
              </p>
              <h3 className="font-display text-lg font-bold uppercase text-white">Club Kit Room</h3>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-2">
                <HeartPulse className="mx-auto h-4 w-4 text-emerald-400" />
                <p className="mt-1 font-mono-num text-lg font-extrabold text-emerald-300">{supplies.restPacks}</p>
                <p className="text-[9px] font-bold text-slate-200">Recovery Kits</p>
              </div>
              <div className="rounded-xl border border-sky-500/35 bg-sky-950/30 p-2">
                <Sparkles className="mx-auto h-4 w-4 text-sky-400" />
                <p className="mt-1 font-mono-num text-lg font-extrabold text-sky-300">{supplies.moralePacks}</p>
                <p className="text-[9px] font-bold text-slate-200">Morale Boosts</p>
              </div>
              <div className="rounded-xl border border-rose-500/35 bg-rose-950/30 p-2">
                <Activity className="mx-auto h-4 w-4 text-rose-400" />
                <p className="mt-1 font-mono-num text-lg font-extrabold text-rose-300">{supplies.medicalKits}</p>
                <p className="text-[9px] font-bold text-slate-200">Med-Lab Packs</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                disabled={supplies.medicalKits <= 0}
                onClick={() => useSupply(sportId, 'all', 'medicalKits')}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-500 py-2 text-[11px] font-bold text-white hover:bg-rose-400 disabled:opacity-40"
              >
                <Activity className="h-3.5 w-3.5" />
                <span>{`Apply Med-Lab Pack to Full ${config.shortName} Squad (+14% Cond)`}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerRewardedAd(
                    'rest_pack_bundle',
                    'Free Recovery & Morale Supplies',
                    '+3 Recovery Kits & +2 Morale Boosts'
                  )
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <Tv className="h-3.5 w-3.5" />
                <span>Watch Ad → +3 Recovery Kits &amp; +2 Morale Boosts</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 3: SECRET TRAINING CAMP & VETERAN MENTORSHIP (Scroll-Safe 2-Column) */}
      {subTab === 'camps' && (() => {
        const campsUsed = division.secretCampsUsed ?? 0;
        const campActive = Boolean(division.secretCampActive);
        const canBookCamp =
          !campActive &&
          campsUsed < MAX_SECRET_CAMPS_PER_SEASON &&
          franchise.treasury >= SECRET_CAMP_CASH_COST &&
          franchise.tokens >= SECRET_CAMP_TOKEN_COST;

        const mentorshipsUsed = division.mentorshipsUsed ?? 0;
        const eligibleMentors = division.roster.filter(
          (a) => !a.onLoan && a.age >= 26 && a.overall >= 70 && Boolean(a.specialAbility)
        );
        const eligibleMentees = division.roster.filter((a) => !a.onLoan && a.age <= 23);
        const activeMentorId = eligibleMentors.some((m) => m.id === mentorId)
          ? mentorId
          : (eligibleMentors[0]?.id ?? '');
        const activeMenteeId = eligibleMentees.some((m) => m.id === menteeId && m.id !== activeMentorId)
          ? menteeId
          : (eligibleMentees.find((m) => m.id !== activeMentorId)?.id ?? '');
        const canMentor =
          mentorshipsUsed < MAX_MENTORSHIPS_PER_SEASON &&
          Boolean(activeMentorId) &&
          Boolean(activeMenteeId) &&
          franchise.treasury >= MENTORSHIP_CASH_COST;

        return (
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 overflow-hidden">
            <section className="surface-card fm-scroll-pane flex min-h-0 flex-col justify-between gap-2 rounded-2xl border border-amber-500/30 p-3.5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      Closed-Door Pre-Match Retreat
                    </p>
                    <h3 className="font-display text-xl font-extrabold uppercase text-white">
                      Secret Training Camp
                    </h3>
                  </div>
                  <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono-num text-[11px] font-bold text-amber-200">
                    {campsUsed}/{MAX_SECRET_CAMPS_PER_SEASON} Used
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  Take the {config.shortName} squad into a private camp before a decisive league clash or derby.
                  Arms <strong className="text-emerald-300">+5% ATT · +5% DEF · +4% CTRL</strong> for your next league fixture.
                </p>
              </div>

              {campActive ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
                  <span>Secret Camp ARMED (+5% ATT / +5% DEF / +4% CTRL)</span>
                  <Sparkles className="h-4 w-4 text-emerald-300" />
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!canBookCamp}
                  onClick={() => bookSecretCamp(sportId)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-xs font-extrabold uppercase text-slate-950 transition hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  <Flame className="h-4 w-4" />
                  <span>
                    {campsUsed >= MAX_SECRET_CAMPS_PER_SEASON
                      ? `Season Limit Reached`
                      : `Book Secret Camp · ${formatCurrency(SECRET_CAMP_CASH_COST, true)} + ${SECRET_CAMP_TOKEN_COST}T`}
                  </span>
                </button>
              )}
            </section>

            <section className="surface-card fm-scroll-pane flex min-h-0 flex-col justify-between gap-2 rounded-2xl border border-sky-500/30 p-3.5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                      Academy Trait Inheritance
                    </p>
                    <h3 className="font-display text-xl font-extrabold uppercase text-white">
                      Veteran Mentorship
                    </h3>
                  </div>
                  <span className="rounded-lg border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 font-mono-num text-[11px] font-bold text-sky-200">
                    {mentorshipsUsed}/{MAX_MENTORSHIPS_PER_SEASON} Season
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-snug text-slate-300">
                  Pair a senior icon (Age 26+, OVR 70+ with Special Trait) with a prospect (Age ≤23) for{' '}
                  <strong className="text-sky-300">+2 OVR / +3 POT</strong> &amp; trait inheritance.
                </p>

                {eligibleMentors.length === 0 || eligibleMentees.length === 0 ? (
                  <div className="mt-2 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-2.5 text-xs text-slate-400">
                    {eligibleMentors.length === 0
                      ? 'Need an Age 26+ / OVR 70+ veteran with a Special Trait.'
                      : 'Need an Age ≤23 prospect in this division.'}
                  </div>
                ) : (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <PlayerSelectDropdown
                      variant="field"
                      label="Veteran Mentor"
                      accent="amber"
                      athletes={eligibleMentors}
                      selectedId={activeMentorId}
                      starterIds={division.starterIds}
                      ariaLabel="Select Veteran Mentor"
                      onSelect={setMentorId}
                    />
                    <PlayerSelectDropdown
                      variant="field"
                      label="Youth Prospect"
                      accent="sky"
                      athletes={eligibleMentees.filter((m) => m.id !== activeMentorId)}
                      selectedId={activeMenteeId}
                      starterIds={division.starterIds}
                      ariaLabel="Select Youth Prospect"
                      onSelect={setMenteeId}
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={!canMentor}
                onClick={() => mentorProspect(sportId, activeMentorId, activeMenteeId)}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 text-xs font-extrabold uppercase text-slate-950 transition hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {mentorshipsUsed >= MAX_MENTORSHIPS_PER_SEASON
                    ? 'Mentorship Completed'
                    : `Run Mentorship · ${formatCurrency(MENTORSHIP_CASH_COST, true)}`}
                </span>
              </button>
            </section>
          </div>
        );
      })()}

      {/* SUB-TAB 4 & 5: STARTERS & BENCH ROSTER (Smooth Scroll Window) */}
      {(subTab === 'starters' || subTab === 'bench') && (() => {
        const isStarters = subTab === 'starters';
        const list = isStarters ? startersList : benchList;
        return (
          <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden">
            <div className="flex shrink-0 items-center justify-between gap-2 text-[11px] text-slate-200">
              <span>
                {config.shortName} Squad: <strong className="text-white">{division.roster.length}/{config.maxSquadSize}</strong> · Wages{' '}
                <strong className="font-mono-num text-amber-300">{formatCurrency(totalWage, true)}</strong> · Loans{' '}
                <strong className="font-mono-num text-sky-300">
                  {division.roster.filter((a) => a.onLoan).length}/{MAX_ACTIVE_LOANS_PER_DIVISION}
                </strong>
              </span>
              <span className="truncate text-sky-200">Tap player for Dossier/Unveil Video or Swap</span>
            </div>

            <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2 pr-1">
              {list.map((a, idx) =>
                renderAthleteRow(
                  a,
                  isStarters,
                  isStarters ? activeFormation.slots[idx]?.label : undefined,
                  isStarters ? idx : undefined
                )
              )}
            </div>
          </div>
        );
      })()}

      {dossierAthlete && (
        <PlayerDossierModal
          athlete={dossierAthlete}
          onClose={() => setDossierAthleteId(null)}
        />
      )}
    </div>
  );
};
