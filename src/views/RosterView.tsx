import React, { useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Clock,
  Crown,
  Dumbbell,
  Flame,
  HeartPulse,
  Play,
  Shield,
  Sparkles,
  Swords,
  Scale,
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
import { resolveDivisionLeadership } from '../engine/league';
import {
  MAX_ACTIVE_LOANS_PER_DIVISION,
  MAX_MENTORSHIPS_PER_SEASON,
  MAX_SECRET_CAMPS_PER_SEASON,
  MENTORSHIP_CASH_COST,
  SECRET_CAMP_CASH_COST,
  SECRET_CAMP_TOKEN_COST,
} from '../engine/seasonLifecycle';
import {
  getAthleteRarity,
  getDefaultDetailedTactics,
  getEffectiveCondition,
  getFormationPreset,
  SPECIAL_ABILITY_META,
  SPORT_FORMATIONS,
  SPORT_SUB_RULES,
} from '../engine/tactics';
import type { Athlete, FocusZone, PassingStyle, PressingStyle, TacticStyle } from '../types/game';
import { SportPills } from '../components/shared/SportPills';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { PlayerDossierModal } from '../components/shared/PlayerDossierModal';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';

type SquadSubTab = 'tactics' | 'training' | 'roster';

export const RosterView: React.FC = () => {
  const {
    franchise,
    now,
    setActiveSport,
    swapPlayers,
    assignLeadership,
    updateDetailedTactics,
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
  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [dossierAthleteId, setDossierAthleteId] = useState<string | null>(null);
  const [mentorId, setMentorId] = useState<string>('');
  const [menteeId, setMenteeId] = useState<string>('');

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

  const starters = division.roster
    .filter((a) => division.starterIds.includes(a.id))
    .sort((a, b) => b.overall - a.overall);
  const bench = division.roster
    .filter((a) => !division.starterIds.includes(a.id))
    .sort((a, b) => b.overall - a.overall);

  const avgStarterOvr = getLineupAverageRating(division.roster, division.starterIds);
  const avgCondition = Math.round(
    starters.reduce((s, a) => s + getEffectiveCondition(a), 0) / Math.max(1, starters.length)
  );
  const totalWage = division.roster.reduce((sum, a) => sum + a.wage, 0);
  const dossierAthlete = division.roster.find((a) => a.id === dossierAthleteId) ?? null;

  const handleSwapClick = (athleteId: string) => {
    if (!swapSourceId) return setSwapSourceId(athleteId);
    if (swapSourceId === athleteId) return setSwapSourceId(null);
    const aStart = division.starterIds.includes(swapSourceId);
    const bStart = division.starterIds.includes(athleteId);
    if (aStart === bStart) return setSwapSourceId(athleteId);
    swapPlayers(sportId, swapSourceId, athleteId);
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

  const renderAthleteRow = (athlete: Athlete, isStarter: boolean) => {
    const isSwapSource = swapSourceId === athlete.id;
    const isEligibleTarget = swapSourceId !== null && division.starterIds.includes(swapSourceId) !== isStarter;
    const cooldownMs = getTrainingCooldownRemainingMs(athlete, now);
    const cond = getEffectiveCondition(athlete);
    const rarity = getAthleteRarity(athlete.overall);

    return (
      <div
        key={athlete.id}
        className={`rounded-xl border p-2.5 transition-all ${
          isSwapSource
            ? 'border-amber-400 bg-amber-950/25'
            : isEligibleTarget
              ? 'border-sky-400/70 bg-sky-950/25'
              : 'border-slate-800/90 bg-slate-950/60 hover:border-slate-700'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDossierAthleteId(athlete.id)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <AthletePortrait
              athlete={athlete}
              clubPrimary={franchise.club.primaryColor}
              clubSecondary={franchise.club.secondaryColor}
              size="sm"
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono-num text-xs font-extrabold text-white">
                  {athlete.overall}
                </span>
                <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                  {athlete.position}
                </span>
                <p className="truncate text-sm font-bold text-white">{athlete.name}</p>
                {athlete.nationality && (
                  <span
                    className="rounded bg-slate-800/90 px-1 py-0.5 text-[9px] font-semibold text-slate-300"
                    title={athlete.countryName ?? athlete.nationality}
                  >
                    {getCountryFlag(athlete.nationality)} {athlete.nationality}
                  </span>
                )}
                <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${rarity.badgeClass}`}>
                  {rarity.label}
                </span>
                {athlete.specialAbility && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                    ★ {SPECIAL_ABILITY_META[athlete.specialAbility].label}
                  </span>
                )}
                {athlete.onLoan && (
                  <span className="rounded bg-indigo-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-indigo-200">
                    On Loan · {athlete.loanClubName ?? 'Partner Club'}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                <span>{athlete.playerRole ?? 'Starter'}</span>
                <span>·</span>
                <span>
                  POT <strong className="font-mono-num text-emerald-300">{athlete.potential}</strong>
                </span>
                <span className={`font-mono-num font-semibold ${cond < 65 ? 'text-rose-400' : 'text-emerald-300'}`}>
                  Cond {cond}%
                </span>
                <span className="text-amber-400">{formatStars(computeStarRating(athlete.overall))}</span>
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {athlete.onLoan ? (
              <button
                type="button"
                onClick={() => recallAthlete(sportId, athlete.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/50 bg-indigo-500/20 px-2.5 py-1.5 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/30"
              >
                <span>Recall</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={cooldownMs > 0}
                  onClick={() => trainPlayer(sportId, athlete.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold ${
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
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2 py-1.5 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/25"
                  >
                    <span>Loan</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleSwapClick(athlete.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold ${
                    isSwapSource
                      ? 'bg-amber-400 text-slate-950'
                      : isEligibleTarget
                        ? 'bg-sky-500 text-slate-950'
                        : 'border border-slate-700 bg-slate-900 text-slate-300'
                  }`}
                >
                  <ArrowLeftRight className="h-3 w-3" />
                  <span>{isEligibleTarget ? 'Here' : 'Swap'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SportPills
          unlockedSports={franchise.unlockedSports}
          activeSportId={sportId}
          onSelect={(id) => {
            setActiveSport(id);
            setSwapSourceId(null);
            setDossierAthleteId(null);
          }}
        />

        {/* Deep Manager Sub-Navigation */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1 text-xs">
          {([
            { id: 'tactics', label: 'Tactics Board', icon: Swords },
            { id: 'training', label: 'Training Prep', icon: Dumbbell },
            { id: 'roster', label: `Squad (${division.roster.length})`, icon: Users },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
                  subTab === tab.id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: INTERACTIVE VISUAL TACTICS BOARD */}
      {subTab === 'tactics' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
          {/* Visual 2D Formation Pitch/Court */}
          <section className="surface-card flex flex-col overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
              <div>
                <h2 className="font-display text-xl font-extrabold uppercase text-white">
                  {`${config.shortName} · ${activeFormation.name}`}
                </h2>
                <p className="text-[11px] text-sky-300">{subRules.ruleSummary}</p>
              </div>
              <div className="flex items-center gap-1.5 font-mono-num text-xs">
                <span className="rounded-lg bg-slate-900 px-2 py-1 font-bold text-sky-300">
                  {`OVR ${avgStarterOvr}`}
                </span>
                <span className="rounded-lg bg-slate-900 px-2 py-1 font-bold text-emerald-300">
                  {`Cond ${avgCondition}%`}
                </span>
                <span className="rounded-lg bg-slate-900 px-2 py-1 font-bold text-amber-300">
                  {`Coh ${division.cohesion ?? 68}%`}
                </span>
              </div>
            </div>

            {/* Club Captain & Designated Specialist Bar */}
            <div className="grid grid-cols-1 gap-2 border-b border-slate-800/80 bg-slate-950/70 px-4 py-2 text-xs sm:grid-cols-2">
              <label className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/30 bg-amber-950/15 px-2.5 py-1.5">
                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-extrabold uppercase text-amber-300">
                  <Crown className="h-3.5 w-3.5" />
                  <span>Captain (+2% DEF)</span>
                </span>
                <select
                  value={leadership.captain?.id ?? ''}
                  onChange={(e) => assignLeadership(sportId, 'captain', e.target.value)}
                  className="min-w-0 max-w-[160px] rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-bold text-white outline-none"
                  aria-label="Select Team Captain"
                >
                  {division.roster.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.overall})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center justify-between gap-2 rounded-lg border border-emerald-400/30 bg-emerald-950/15 px-2.5 py-1.5">
                <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-extrabold uppercase text-emerald-300">
                  <Target className="h-3.5 w-3.5" />
                  <span>{leadership.specialistRoleLabel}</span>
                </span>
                <select
                  value={leadership.specialist?.id ?? ''}
                  onChange={(e) => assignLeadership(sportId, 'specialist', e.target.value)}
                  className="min-w-0 max-w-[160px] rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-bold text-white outline-none"
                  aria-label="Select Designated Specialist"
                >
                  {division.roster.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.overall})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className={`relative aspect-[16/10] w-full bg-gradient-to-br p-4 ${boardBg}`}>
              <div className="pointer-events-none absolute inset-4 rounded-lg border-2 border-white/25">
                <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/20" />
                <div className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/20" />
              </div>

              <span className="pointer-events-none absolute right-6 top-6 rounded bg-slate-950/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/75">
                Attack →
              </span>

              {activeFormation.slots.map((slot, idx) => {
                const athlete = starters[idx];
                if (!athlete) return null;
                const cond = getEffectiveCondition(athlete);
                const isSwap = swapSourceId === athlete.id;
                const isCaptain = leadership.captain?.id === athlete.id;
                const isSpecialist = leadership.specialist?.id === athlete.id;
                return (
                  <button
                    key={`${slot.label}-${idx}`}
                    type="button"
                    onClick={() => handleSwapClick(athlete.id)}
                    onDoubleClick={() => setDossierAthleteId(athlete.id)}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-110 ${
                      isSwap ? 'z-20 scale-110' : 'z-10'
                    }`}
                  >
                    <div
                      className={`relative flex flex-col items-center rounded-xl border px-1.5 py-1 shadow-xl backdrop-blur-md ${
                        isSwap
                          ? 'border-amber-400 bg-amber-950/90'
                          : isCaptain
                            ? 'border-amber-400/75 bg-slate-950/90'
                            : 'border-white/25 bg-slate-950/88'
                      }`}
                    >
                      {isCaptain && (
                        <span
                          className="absolute -left-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 font-mono-num text-[9px] font-black text-slate-950 shadow"
                          title="Team Captain (+2% DEF / +1.5% CTRL)"
                        >
                          C
                        </span>
                      )}
                      {isSpecialist && (
                        <span
                          className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-400 font-mono-num text-[9px] font-black text-slate-950 shadow"
                          title={`${leadership.specialistRoleLabel} (+2.5% ATT)`}
                        >
                          ★
                        </span>
                      )}
                      <AthletePortrait
                        athlete={athlete}
                        clubPrimary={franchise.club.primaryColor}
                        clubSecondary={franchise.club.secondaryColor}
                        size="xs"
                      />
                      <div className="mt-0.5 flex items-center gap-1">
                        <span className="font-mono-num text-[10px] font-extrabold text-white">
                          {athlete.overall}
                        </span>
                        <span className="rounded bg-sky-500/25 px-1 text-[8px] font-bold text-sky-300">
                          {slot.label}
                        </span>
                      </div>
                      <span className="max-w-[68px] truncate text-[9px] font-semibold text-slate-200">
                        {athlete.name.split(' ')[1] ?? athlete.name}
                      </span>
                      <div className="mt-0.5 h-1 w-11 overflow-hidden rounded-full bg-slate-800">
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

            {/* Bench Quick-Swap Strip */}
            <div className="border-t border-slate-800 bg-[#0D1424] px-3 py-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-bold uppercase tracking-wider text-slate-400">
                  {`Bench (${bench.length}) — Tap starter on pitch then tap bench player to swap`}
                </span>
                {swapSourceId && (
                  <button
                    type="button"
                    onClick={() => setSwapSourceId(null)}
                    className="inline-flex items-center gap-1 text-amber-300 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                    <span>Cancel Swap</span>
                  </button>
                )}
              </div>
              <div className="no-scrollbar flex gap-2 overflow-x-auto">
                {bench.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleSwapClick(b.id)}
                    className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                      swapSourceId && division.starterIds.includes(swapSourceId)
                        ? 'border-sky-400 bg-sky-950/40 text-white'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="font-mono-num font-bold text-white">{b.overall}</span>{' '}
                    <span className="text-[10px] text-sky-400">{b.position}</span>{' '}
                    <span>{b.name.split(' ')[1] ?? b.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Right Panel: Deep Tactical Instructions & Scrimmage */}
          <section className="surface-card flex flex-col justify-between space-y-4 rounded-2xl p-4">
            <div className="space-y-3.5">
              <div>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Tactical Playbook
                </h3>
                <p className="text-xs text-slate-400">{activeFormation.description}</p>
              </div>

              {/* Formation Selector */}
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Formation / System
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {formations.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updateDetailedTactics(sportId, { formation: f.id })}
                      className={`rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                        detailed.formation === f.id
                          ? 'border-sky-400 bg-sky-500/15 font-bold text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <p className="truncate">{f.name}</p>
                      <p className="mt-0.5 font-mono-num text-[10px] text-slate-400">
                        {`ATT ${f.attackMod >= 0 ? `+${f.attackMod}` : f.attackMod} · DEF ${f.defenseMod >= 0 ? `+${f.defenseMod}` : f.defenseMod}`}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Mentality */}
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Team Mentality
                </label>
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
                        onClick={() => updateDetailedTactics(sportId, { mentality: m.id as TacticStyle })}
                        className={`inline-flex items-center justify-center gap-1 rounded-xl border py-2 text-xs font-bold ${
                          detailed.mentality === m.id
                            ? 'border-sky-400 bg-sky-500/20 text-white'
                            : 'border-slate-800 bg-slate-950/60 text-slate-400'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Passing/Tempo & Pressing Sliders */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Passing / Tempo
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['short', 'mixed', 'direct'] as PassingStyle[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => updateDetailedTactics(sportId, { passing: p })}
                        className={`rounded-lg py-1.5 text-[11px] font-bold capitalize ${
                          detailed.passing === p
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Pressing Style
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['low', 'medium', 'high'] as PressingStyle[]).map((pr) => (
                      <button
                        key={pr}
                        type="button"
                        onClick={() => updateDetailedTactics(sportId, { pressing: pr })}
                        className={`rounded-lg py-1.5 text-[11px] font-bold capitalize ${
                          detailed.pressing === pr
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        {pr}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Focus Area */}
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Attacking Focus
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['wings', 'balanced', 'center'] as FocusZone[]).map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => updateDetailedTactics(sportId, { focusZone: z })}
                      className={`rounded-lg py-1.5 text-[11px] font-bold capitalize ${
                        detailed.focusZone === z
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      {z}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => playScrimmage(sportId)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Test Tactics in Free 3D Scrimmage (No Energy Cost)</span>
            </button>
          </section>
        </div>
      )}

      {/* SUB-TAB 2: DAILY TRAINING PREP STUDIO (TOP ELEVEN LOOP) */}
      {subTab === 'training' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
          <section className="surface-card space-y-4 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  Pre-Match Team Preparation (Max +10% Each)
                </p>
                <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                  Daily Training Ground
                </h2>
              </div>
              <span className="rounded-lg bg-slate-900 px-3 py-1 font-mono-num text-xs font-bold text-sky-300">
                {`Avg Cond: ${avgCondition}%`}
              </span>
            </div>

            {/* 4 Matchday Prep Bonus Bars */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Attack Prep', val: prep.attackBonus, color: 'bg-rose-400' },
                { label: 'Defense Prep', val: prep.defenseBonus, color: 'bg-sky-400' },
                { label: 'Possession / IQ', val: prep.controlBonus, color: 'bg-amber-400' },
                { label: 'Match Condition', val: prep.conditionBonus, color: 'bg-emerald-400' },
              ].map((b) => (
                <div key={b.label} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">{b.label}</span>
                    <span className="font-mono-num font-bold text-white">+{b.val}% / 10%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div className={`h-full rounded-full ${b.color}`} style={{ width: `${b.val * 10}%` }} />
                  </div>
                </div>
              ))}
            </div>

            {/* 4 Interactive Team Drills */}
            <div className="grid grid-cols-2 gap-2.5">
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
                  className="flex flex-col items-start gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 p-3 text-left transition hover:border-sky-400 hover:bg-slate-800"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Flame className="h-3.5 w-3.5 text-amber-400" />
                    <span>{d.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">{d.desc}</p>
                  <span className="mt-1 text-[10px] font-semibold text-emerald-300">+35 Season Pass XP</span>
                </button>
              ))}
            </div>
          </section>

          {/* Right Panel: Top Eleven Green / Blue / Red Supplies Vault */}
          <section className="surface-card flex flex-col justify-between space-y-4 rounded-2xl p-4">
            <div className="space-y-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                  Medical & Conditioning Supplies
                </p>
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  Club Kit Room
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-3">
                  <HeartPulse className="mx-auto mb-1 h-5 w-5 text-emerald-400" />
                  <p className="font-mono-num text-xl font-extrabold text-emerald-300">
                    {supplies.restPacks}
                  </p>
                  <p className="text-[10px] font-bold text-slate-300">Green Rest</p>
                </div>
                <div className="rounded-xl border border-sky-500/35 bg-sky-950/30 p-3">
                  <Sparkles className="mx-auto mb-1 h-5 w-5 text-sky-400" />
                  <p className="font-mono-num text-xl font-extrabold text-sky-300">
                    {supplies.moralePacks}
                  </p>
                  <p className="text-[10px] font-bold text-slate-300">Blue Morale</p>
                </div>
                <div className="rounded-xl border border-rose-500/35 bg-rose-950/30 p-3">
                  <Activity className="mx-auto mb-1 h-5 w-5 text-rose-400" />
                  <p className="font-mono-num text-xl font-extrabold text-rose-300">
                    {supplies.medicalKits}
                  </p>
                  <p className="text-[10px] font-bold text-slate-300">Red Team Kit</p>
                </div>
              </div>

              <button
                type="button"
                disabled={supplies.medicalKits <= 0}
                onClick={() => useSupply(sportId, 'all', 'medicalKits')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 py-2.5 text-xs font-bold text-white hover:bg-rose-400 disabled:opacity-40"
              >
                <Activity className="h-4 w-4" />
                <span>{`Apply Red Medical Kit to Full ${config.shortName} Squad (+14% Cond, +10% Morale)`}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                triggerRewardedAd(
                  'rest_pack_bundle',
                  'Free Medical & Rest Supplies',
                  '+3 Green Rest Packs & +2 Blue Morale Packs'
                )
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <Tv className="h-4 w-4" />
              <span>Watch Rewarded Ad → +3 Green Rest & +2 Blue Morale Packs</span>
            </button>
          </section>

          {/* Phase 3: Secret Training Camp (OSM-style) */}
          {(() => {
            const campsUsed = division.secretCampsUsed ?? 0;
            const campActive = Boolean(division.secretCampActive);
            const canBookCamp =
              !campActive &&
              campsUsed < MAX_SECRET_CAMPS_PER_SEASON &&
              franchise.treasury >= SECRET_CAMP_CASH_COST &&
              franchise.tokens >= SECRET_CAMP_TOKEN_COST;

            return (
              <section className="surface-card space-y-3 rounded-2xl border border-amber-500/30 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      Closed-Door Pre-Match Retreat
                    </p>
                    <h3 className="font-display text-xl font-extrabold uppercase text-white">
                      Secret Training Camp
                    </h3>
                  </div>
                  <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 font-mono-num text-[11px] font-bold text-amber-200">
                    {campsUsed}/{MAX_SECRET_CAMPS_PER_SEASON} Used
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-slate-300">
                  Take the {config.shortName} squad into a private camp before a decisive league clash or derby.
                  Arms <strong className="text-emerald-300">+5% ATT · +5% DEF · +4% CTRL</strong> for your next league fixture.
                </p>

                {campActive ? (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-bold text-emerald-200">
                    <span>Secret Camp ARMED for next match (+5% ATT / +5% DEF / +4% CTRL)</span>
                    <Sparkles className="h-4 w-4 text-emerald-300" />
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canBookCamp}
                    onClick={() => bookSecretCamp(sportId)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-950 transition hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <Flame className="h-4 w-4" />
                    <span>
                      {campsUsed >= MAX_SECRET_CAMPS_PER_SEASON
                        ? `Season Limit Reached (${MAX_SECRET_CAMPS_PER_SEASON}/${MAX_SECRET_CAMPS_PER_SEASON})`
                        : `Book Secret Camp · ${formatCurrency(SECRET_CAMP_CASH_COST, true)} + ${SECRET_CAMP_TOKEN_COST}T`}
                    </span>
                  </button>
                )}
              </section>
            );
          })()}

          {/* Phase 3: Veteran-to-Youth Mentorship */}
          {(() => {
            const mentorshipsUsed = division.mentorshipsUsed ?? 0;
            const eligibleMentors = division.roster.filter(
              (a) => !a.onLoan && a.age >= 26 && a.overall >= 70 && Boolean(a.specialAbility)
            );
            const eligibleMentees = division.roster.filter(
              (a) => !a.onLoan && a.age <= 23
            );
            const activeMentorId = eligibleMentors.some((m) => m.id === mentorId)
              ? mentorId
              : (eligibleMentors[0]?.id ?? '');
            const activeMenteeId = eligibleMentees.some(
              (m) => m.id === menteeId && m.id !== activeMentorId
            )
              ? menteeId
              : (eligibleMentees.find((m) => m.id !== activeMentorId)?.id ?? '');
            const canMentor =
              mentorshipsUsed < MAX_MENTORSHIPS_PER_SEASON &&
              Boolean(activeMentorId) &&
              Boolean(activeMenteeId) &&
              franchise.treasury >= MENTORSHIP_CASH_COST;

            return (
              <section className="surface-card space-y-3 rounded-2xl border border-sky-500/30 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                      Academy Trait Inheritance
                    </p>
                    <h3 className="font-display text-xl font-extrabold uppercase text-white">
                      Veteran Mentorship
                    </h3>
                  </div>
                  <span className="rounded-lg border border-sky-500/35 bg-sky-500/15 px-2.5 py-1 font-mono-num text-[11px] font-bold text-sky-200">
                    {mentorshipsUsed}/{MAX_MENTORSHIPS_PER_SEASON} Season
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-slate-300">
                  Pair a senior icon (Age 26+, OVR 70+ with Special Trait) with a prospect (Age ≤23) to pass on their
                  trait and grant <strong className="text-sky-300">+2 OVR / +3 POT</strong>.
                </p>

                {eligibleMentors.length === 0 || eligibleMentees.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-3 text-xs text-slate-400">
                    {eligibleMentors.length === 0
                      ? 'Need an Age 26+ / OVR 70+ veteran with a Special Trait to serve as Mentor.'
                      : 'Need an Age ≤23 prospect in this division to mentor.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="text-[11px] text-slate-400">
                      <span className="mb-1 block font-bold uppercase text-amber-300">Veteran Mentor</span>
                      <select
                        value={activeMentorId}
                        onChange={(e) => setMentorId(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs font-semibold text-white"
                      >
                        {eligibleMentors.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.overall} OVR · ★ {SPECIAL_ABILITY_META[m.specialAbility!].label})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11px] text-slate-400">
                      <span className="mb-1 block font-bold uppercase text-sky-300">Youth Prospect</span>
                      <select
                        value={activeMenteeId}
                        onChange={(e) => setMenteeId(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs font-semibold text-white"
                      >
                        {eligibleMentees
                          .filter((m) => m.id !== activeMentorId)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} (Age {m.age} · {m.overall}/{m.potential} POT)
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canMentor}
                  onClick={() => mentorProspect(sportId, activeMentorId, activeMenteeId)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-950 transition hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {mentorshipsUsed >= MAX_MENTORSHIPS_PER_SEASON
                      ? 'Mentorship Completed This Season'
                      : `Run Mentorship · ${formatCurrency(MENTORSHIP_CASH_COST, true)}`}
                  </span>
                </button>
              </section>
            );
          })()}
        </div>
      )}

      {/* SUB-TAB 3: FULL ROSTER & ABILITIES */}
      {subTab === 'roster' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              {config.shortName} Squad: <strong className="text-white">{division.roster.length}/{config.maxSquadSize}</strong> · Matchday Wages{' '}
              <strong className="font-mono-num text-slate-200">{formatCurrency(totalWage, true)}</strong> · Loans{' '}
              <strong className="font-mono-num text-indigo-300">
                {division.roster.filter((a) => a.onLoan).length}/{MAX_ACTIVE_LOANS_PER_DIVISION}
              </strong>
            </span>
            <span>Tap any player for Packs/Dossier, or Loan bench youth for +3–5 OVR growth</span>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Starters ({starters.length}/{config.starterCount})
              </h3>
              {starters.map((a) => renderAthleteRow(a, true))}
            </div>
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Bench & Reserves ({bench.length})
              </h3>
              {bench.map((a) => renderAthleteRow(a, false))}
            </div>
          </div>
        </div>
      )}

      {dossierAthlete && (
        <PlayerDossierModal
          athlete={dossierAthlete}
          onClose={() => setDossierAthleteId(null)}
        />
      )}
    </div>
  );
};
