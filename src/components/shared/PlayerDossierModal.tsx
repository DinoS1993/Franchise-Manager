import React, { useState } from 'react';
import {
  Award,
  Clock,
  Coins,
  DollarSign,
  Dumbbell,
  FileSignature,
  HeartPulse,
  MessageSquareHeart,
  Play,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import { useGame } from '../../context/GameContext';
import { computeStarRating, getCountryFlag, getTrainingCooldownRemainingMs, inferOriginForAthlete } from '../../engine/athlete';
import { canInductHallOfFame, createInitialSupplies } from '../../engine/clubOps';
import { getRolesForPosition } from '../../engine/fmSystems';
import {
  getAthleteRarity,
  getEffectiveCondition,
  SPECIAL_ABILITY_META,
} from '../../engine/tactics';
import type { Athlete, TrainingFocus } from '../../types/game';
import { formatCountdown, formatCurrency, formatStars } from '../../utils/format';
import { AthletePortrait } from './AthletePortrait';

interface PlayerDossierModalProps {
  athlete: Athlete;
  onClose: () => void;
}

export const PlayerDossierModal: React.FC<PlayerDossierModalProps> = ({ athlete, onClose }) => {
  const {
    franchise,
    now,
    trainPlayer,
    useSupply,
    unlockAbility,
    praiseAthlete,
    renewContract,
    setAthleteFmSettings,
    sellOrRelease,
    inductHallOfFame,
    triggerCinematic,
  } = useGame();
  const [rightTab, setRightTab] = useState<'training' | 'contract'>('training');

  if (!franchise) return null;

  const config = getSportConfig(athlete.sportId);
  const rarity = getAthleteRarity(athlete.overall);
  const cond = getEffectiveCondition(athlete);
  const supplies = franchise.supplies ?? createInitialSupplies();
  const cooldownMs = getTrainingCooldownRemainingMs(athlete, now);
  const roles = getRolesForPosition(athlete.position);
  const renewFee = Math.max(15_000, Math.round((athlete.wage * 6) / 1000) * 1000);
  const hofEligible = canInductHallOfFame(athlete);
  const origin = inferOriginForAthlete(athlete);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-2.5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`Player Dossier — ${athlete.name}`}
    >
      <div className="surface-card flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        {/* Compact Top Studio Banner */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-[#111A2E] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <AthletePortrait
              athlete={athlete}
              clubPrimary={franchise.club.primaryColor}
              clubSecondary={franchise.club.secondaryColor}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1">
                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-300">
                  #{athlete.jerseyNumber ?? 9} · {athlete.position}
                </span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                  {getCountryFlag(origin.nationality)} {origin.countryName}
                </span>
                <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${rarity.badgeClass}`}>
                  {rarity.label}
                </span>
                <span className="hidden rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300 sm:inline">
                  {athlete.personality ?? 'Model Professional'}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                <h2 className="truncate font-display text-xl font-extrabold uppercase leading-none text-white sm:text-2xl">
                  {athlete.name}
                </h2>
                <span className="text-[10px] text-slate-400">
                  {config.shortName} · Age {athlete.age} · {athlete.contractSeasons ?? 2}S ·{' '}
                  <span className="text-amber-400">{formatStars(computeStarRating(athlete.overall))}</span>
                </span>
              </div>
              {athlete.specialAbility && (
                <p className="truncate text-[10px] font-bold text-amber-300">
                  ★ {SPECIAL_ABILITY_META[athlete.specialAbility].label} —{' '}
                  <span className="font-normal text-slate-300">
                    {SPECIAL_ABILITY_META[athlete.specialAbility].desc}
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                triggerCinematic({
                  kind: 'signing',
                  athlete,
                  sourceLabel: 'OFFICIAL CLUB UNVEILING',
                  feeLabel: `Club Value: ${formatCurrency(athlete.value, true)}`,
                });
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 transition hover:bg-amber-400/25 hover:text-white"
              title="Play Star Signing Unveiling Video"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Unveil</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Always-Horizontal 2-Column Landscape Body */}
        <div className="grid min-h-0 flex-1 grid-cols-[0.95fr_1.15fr] gap-3 overflow-hidden p-3">
          {/* Left: Attributes & Condition */}
          <div className="flex flex-col justify-between gap-2">
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2">
                <p className="font-mono-num text-xl font-extrabold text-white">{athlete.overall}</p>
                <p className="text-[9px] uppercase text-slate-400">Overall</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2">
                <p className="font-mono-num text-xl font-extrabold text-emerald-400">
                  {athlete.potential}
                </p>
                <p className="text-[9px] uppercase text-slate-400">Potential</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2">
                <p className="font-mono-num text-sm font-bold text-amber-300">
                  {formatCurrency(athlete.marketValue, true)}
                </p>
                <p className="text-[9px] uppercase text-slate-400">Value</p>
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              {[
                { label: 'Attacking', val: athlete.attack, bar: 'bg-rose-400' },
                { label: 'Defending', val: athlete.defense, bar: 'bg-sky-400' },
                { label: 'Physical', val: athlete.physical, bar: 'bg-emerald-400' },
                { label: 'Tactical IQ', val: athlete.tacticalIQ, bar: 'bg-amber-400' },
              ].map((s) => (
                <div key={s.label}>
                  <div className="mb-0.5 flex justify-between text-[11px]">
                    <span className="text-slate-300">{s.label}</span>
                    <span className="font-mono-num font-bold text-white">{s.val}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div className={`h-full ${s.bar}`} style={{ width: `${s.val}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1.5">
                <span className="text-slate-400">Condition</span>
                <span className={`font-mono-num text-sm font-bold ${cond < 65 ? 'text-rose-400' : 'text-emerald-300'}`}>
                  {cond}%
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1.5">
                <span className="text-slate-400">Morale</span>
                <span className="font-mono-num text-sm font-bold text-sky-300">{athlete.morale}%</span>
              </div>
            </div>
          </div>

          {/* Right: 2-Tab Manager Console (Training & Role | Contract & Legacy) */}
          <div className="flex min-h-0 flex-col justify-between gap-2">
            <div className="grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950/80 p-1">
              <button
                type="button"
                onClick={() => setRightTab('training')}
                className={`rounded-lg py-1 text-[11px] font-extrabold transition ${
                  rightTab === 'training' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Role &amp; Training
              </button>
              <button
                type="button"
                onClick={() => setRightTab('contract')}
                className={`rounded-lg py-1 text-[11px] font-extrabold transition ${
                  rightTab === 'contract' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Contract &amp; Actions
              </button>
            </div>

            {rightTab === 'training' ? (
              <div className="flex min-h-0 flex-1 flex-col justify-between gap-2">
                <div>
                  <label className="mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    FM Tactical Player Role
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {roles.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setAthleteFmSettings(athlete.sportId, athlete.id, { playerRole: r })}
                        className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                          (athlete.playerRole ?? roles[0]) === r
                            ? 'bg-sky-500 text-slate-950'
                            : 'border border-slate-800 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    Individual Training Focus
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {(['attack', 'defense', 'physical', 'tacticalIQ'] as TrainingFocus[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setAthleteFmSettings(athlete.sportId, athlete.id, { trainingFocus: f })}
                        className={`rounded-lg py-1 text-[10px] font-bold uppercase ${
                          (athlete.trainingFocus ?? 'attack') === f
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        {f === 'tacticalIQ' ? 'IQ' : f.slice(0, 3)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Direct Manager Interactions */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={cooldownMs > 0}
                    onClick={() => trainPlayer(athlete.sportId, athlete.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    {cooldownMs > 0 ? <Clock className="h-3 w-3" /> : <Dumbbell className="h-3 w-3" />}
                    <span>{cooldownMs > 0 ? formatCountdown(cooldownMs) : 'Train Drill'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => praiseAthlete(athlete.sportId, athlete.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-500/40 bg-sky-500/15 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25"
                  >
                    <MessageSquareHeart className="h-3 w-3" />
                    <span>1-on-1 Praise</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => useSupply(athlete.sportId, athlete.id, 'restPacks')}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-950/30 py-1.5 text-[10px] font-bold text-emerald-300"
                  >
                    <HeartPulse className="h-3 w-3" />
                    <span>Green ({supplies.restPacks})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => useSupply(athlete.sportId, athlete.id, 'moralePacks')}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-500/35 bg-sky-950/30 py-1.5 text-[10px] font-bold text-sky-300"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Blue ({supplies.moralePacks})</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col justify-between gap-1.5">
                {!athlete.specialAbility && (
                  <button
                    type="button"
                    onClick={() => unlockAbility(athlete.sportId, athlete.id)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    <span>Master Special Ability (20 Tokens)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => renewContract(athlete.sportId, athlete.id)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 py-2 text-[11px] font-bold text-slate-200 hover:bg-slate-800"
                >
                  <FileSignature className="h-3.5 w-3.5 text-sky-400" />
                  <span>Renew Contract (+2S · {formatCurrency(renewFee, true)})</span>
                </button>

                <button
                  type="button"
                  disabled={!hofEligible}
                  onClick={() => {
                    inductHallOfFame(athlete.sportId, athlete.id);
                    onClose();
                  }}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-bold ${
                    hofEligible
                      ? 'border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-200 hover:from-amber-500/30 hover:to-orange-500/30'
                      : 'border-slate-800 bg-slate-950/60 text-slate-500'
                  }`}
                >
                  <Award className="h-3.5 w-3.5 text-amber-400" />
                  <span className="truncate">
                    {hofEligible
                      ? `Hall of Fame & Retire #${athlete.jerseyNumber ?? 10}`
                      : 'Hall of Fame (Age 30+ or 85+ OVR)'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      sellOrRelease(athlete.sportId, athlete.id, 'sell');
                      onClose();
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500/20 py-2 text-[11px] font-bold text-amber-300"
                  >
                    <DollarSign className="h-3.5 w-3.5" />
                    <span>Sell ({formatCurrency(Math.round((athlete.marketValue * 0.7) / 1000) * 1000, true)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sellOrRelease(athlete.sportId, athlete.id, 'release');
                      onClose();
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-500/15 py-2 text-[11px] font-bold text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Release</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
