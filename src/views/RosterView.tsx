import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Clock,
  DollarSign,
  Dumbbell,
  Shield,
  Swords,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import {
  computeStarRating,
  getLineupAverageRating,
  getTrainingCooldownRemainingMs,
} from '../engine/athlete';
import type { Athlete, TacticStyle } from '../types/game';
import { SportPills } from '../components/shared/SportPills';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';

const TACTICS: {
  id: TacticStyle;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'attacking', label: 'Attacking', desc: '+Attack & pace, riskier defense', icon: Swords },
  { id: 'balanced', label: 'Balanced', desc: 'Steady control across phases', icon: Scale },
  { id: 'defensive', label: 'Defensive', desc: '+Defense & counter discipline', icon: Shield },
];

export const RosterView: React.FC = () => {
  const {
    franchise,
    now,
    setActiveSport,
    swapPlayers,
    setTactic,
    trainPlayer,
    sellOrRelease,
  } = useGame();

  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string | null>(null);

  if (!franchise) return null;

  const sportId = franchise.activeSportId;
  const config = getSportConfig(sportId);
  const division = franchise.sports[sportId]!;

  const starters = division.roster
    .filter((a) => division.starterIds.includes(a.id))
    .sort((a, b) => b.overall - a.overall);
  const bench = division.roster
    .filter((a) => !division.starterIds.includes(a.id))
    .sort((a, b) => b.overall - a.overall);

  const avgStarterOvr = getLineupAverageRating(division.roster, division.starterIds);
  const totalWage = division.roster.reduce((sum, a) => sum + a.wage, 0);
  const selectedAthlete = division.roster.find((a) => a.id === selectedAthleteId) ?? null;

  const handleSwapClick = (athleteId: string) => {
    if (!swapSourceId) {
      setSwapSourceId(athleteId);
      return;
    }
    if (swapSourceId === athleteId) {
      setSwapSourceId(null);
      return;
    }
    const sourceIsStarter = division.starterIds.includes(swapSourceId);
    const targetIsStarter = division.starterIds.includes(athleteId);
    if (sourceIsStarter === targetIsStarter) {
      setSwapSourceId(athleteId);
      return;
    }
    swapPlayers(sportId, swapSourceId, athleteId);
    setSwapSourceId(null);
  };

  const renderAthleteRow = (athlete: Athlete, isStarter: boolean) => {
    const isSwapSource = swapSourceId === athlete.id;
    const isEligibleSwapTarget =
      swapSourceId !== null && division.starterIds.includes(swapSourceId) !== isStarter;
    const cooldownMs = getTrainingCooldownRemainingMs(athlete, now);
    const isSelected = selectedAthleteId === athlete.id;

    return (
      <div
        key={athlete.id}
        className={`rounded-xl border p-3 transition-all ${
          isSwapSource
            ? 'border-amber-400 bg-amber-950/25'
            : isEligibleSwapTarget
              ? 'border-sky-400/70 bg-sky-950/25'
              : isSelected
                ? 'border-slate-600 bg-slate-800/80'
                : 'border-slate-800/90 bg-slate-950/60 hover:border-slate-700'
        }`}
      >
        <div className="flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedAthleteId(isSelected ? null : athlete.id)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900">
              <span className="font-mono-num text-sm font-bold leading-none text-white">
                {athlete.overall}
              </span>
              <span className="mt-0.5 text-[9px] font-bold uppercase text-sky-400">
                {athlete.position}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-bold text-white">{athlete.name}</p>
                {athlete.age <= 20 && athlete.potential >= 78 && (
                  <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                    Gem
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                <span>Age {athlete.age}</span>
                <span>
                  POT <strong className="font-mono-num text-emerald-300">{athlete.potential}</strong>
                </span>
                <span className="text-amber-400">
                  {formatStars(computeStarRating(athlete.overall))}
                </span>
                <span className="font-mono-num text-slate-500">
                  {formatCurrency(athlete.wage)}/m
                </span>
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={cooldownMs > 0}
              onClick={() => trainPlayer(sportId, athlete.id)}
              title="Train athlete"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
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

            <button
              type="button"
              onClick={() => handleSwapClick(athlete.id)}
              title={isEligibleSwapTarget ? 'Confirm swap' : 'Swap starter/bench'}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                isSwapSource
                  ? 'bg-amber-400 text-slate-950'
                  : isEligibleSwapTarget
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              <ArrowLeftRight className="h-3 w-3" />
              <span>{isEligibleSwapTarget ? 'Here' : 'Swap'}</span>
            </button>
          </div>
        </div>

        {/* Expanded Attribute & Contract Drawer */}
        {isSelected && (
          <div className="mt-3 border-t border-slate-800 pt-3">
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'ATT', val: athlete.attack },
                { label: 'DEF', val: athlete.defense },
                { label: 'PHY', val: athlete.physical },
                { label: 'IQ', val: athlete.tacticalIQ },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-slate-800 bg-slate-900/90 py-1.5"
                >
                  <p className="font-mono-num text-sm font-bold text-white">{stat.val}</p>
                  <p className="text-[10px] font-semibold text-slate-400">{stat.label}</p>
                </div>
              ))}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                Morale:{' '}
                <strong className="font-mono-num text-sky-300">{athlete.morale}%</strong> · Value:{' '}
                <strong className="font-mono-num text-slate-200">
                  {formatCurrency(athlete.marketValue, true)}
                </strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sellOrRelease(sportId, athlete.id, 'sell');
                    setSelectedAthleteId(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30"
                >
                  <DollarSign className="h-3 w-3" />
                  <span>Sell ({formatCurrency(Math.round((athlete.marketValue * 0.7) / 1000) * 1000, true)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sellOrRelease(sportId, athlete.id, 'release');
                    setSelectedAthleteId(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Release</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <SportPills
        unlockedSports={franchise.unlockedSports}
        activeSportId={sportId}
        onSelect={(id) => {
          setActiveSport(id);
          setSwapSourceId(null);
          setSelectedAthleteId(null);
        }}
      />

      {/* Squad Summary & Tactic Selector */}
      <section className="surface-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-extrabold uppercase text-white">
              {config.shortName} Squad & Tactics
            </h2>
            <p className="text-xs text-slate-400">
              Roster {division.roster.length}/{config.maxSquadSize} · Matchday Wages{' '}
              <span className="font-mono-num text-slate-200">{formatCurrency(totalWage, true)}</span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-center">
            <p className="font-mono-num text-lg font-bold text-sky-400">{avgStarterOvr}</p>
            <p className="text-[10px] uppercase text-slate-400">Lineup OVR</p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {TACTICS.map((t) => {
            const Icon = t.icon;
            const active = division.tactic === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTactic(sportId, t.id)}
                className={`rounded-xl border p-2.5 text-left transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-sky-400' : ''}`} />
                  <span className="text-xs font-bold">{t.label}</span>
                </div>
                <p className="mt-1 text-[10px] leading-snug text-slate-400">{t.desc}</p>
              </button>
            );
          })}
        </div>

        {swapSourceId && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            <span>
              Swap mode active — tap <strong>Here</strong> on a{' '}
              {division.starterIds.includes(swapSourceId) ? 'Bench' : 'Starter'} player.
            </span>
            <button
              type="button"
              onClick={() => setSwapSourceId(null)}
              className="rounded p-0.5 text-amber-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Starting Lineup */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Starting Lineup ({starters.length}/{config.starterCount})
          </h3>
          <span className="text-[11px] text-slate-500">Tap player for stats & contract</span>
        </div>
        <div className="space-y-2">{starters.map((a) => renderAthleteRow(a, true))}</div>
      </section>

      {/* Bench / Reserves */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Bench & Reserves ({bench.length})
          </h3>
          {selectedAthlete && (
            <span className="text-[11px] text-sky-400">Inspecting {selectedAthlete.name}</span>
          )}
        </div>
        {bench.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
            No bench players. Sign targets on the Transfer Market or promote from the Youth Academy.
          </p>
        ) : (
          <div className="space-y-2">{bench.map((a) => renderAthleteRow(a, false))}</div>
        )}
      </section>
    </div>
  );
};
