import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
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
  Tag,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { getSportConfig } from '../../data/sports';
import { useGame } from '../../context/GameContext';
import {
  computeStarRating,
  getCountryFlag,
  getTrainingCooldownRemainingMs,
  inferOriginForAthlete,
} from '../../engine/athlete';
import { canInductHallOfFame, createInitialSupplies } from '../../engine/clubOps';
import { ATHLETE_TRAIT_META } from '../../engine/clubDepthPhase2';
import { getRolesForPosition } from '../../engine/fmSystems';
import {
  computeSatisfactionBreakdown,
  getDefaultContractTerms,
  getEffectiveAthleteStats,
  getRolePromiseLabel,
  SIX_STAT_ORDER,
  SPORT_STAT_LABELS,
} from '../../engine/playerDepth';
import {
  getAthleteRarity,
  getEffectiveCondition,
  SPECIAL_ABILITY_META,
} from '../../engine/tactics';
import { computeRealisticTransferFee } from '../../engine/transfers';
import type { Athlete, SquadRolePromise, TrainingFocus } from '../../types/game';
import { formatCountdown, formatCurrency, formatStars } from '../../utils/format';
import { AthleteCard } from './AthleteCard';
import { AthletePortrait } from './AthletePortrait';

interface PlayerDossierModalProps {
  athlete: Athlete;
  onClose: () => void;
}

const ROLE_PROMISE_OPTIONS: { id: SquadRolePromise; label: string }[] = [
  { id: 'star', label: 'Star Player' },
  { id: 'starter', label: 'Starter' },
  { id: 'rotation', label: 'Rotation' },
  { id: 'prospect', label: 'Prospect' },
];

/**
 * 6-Axis SVG Spider / Radar Chart comparing base ratings vs. live Form-boosted ratings.
 */
const SixStatRadarChart: React.FC<{
  sportId: Athlete['sportId'];
  base: Record<TrainingFocus, number>;
  effective: Record<TrainingFocus, number>;
  formModifier: number;
}> = ({ sportId, base, effective, formModifier }) => {
  const labels = SPORT_STAT_LABELS[sportId];
  const cx = 110;
  const cy = 96;
  const maxR = 66;

  const pointFor = (idx: number, value: number) => {
    const angle = (-Math.PI / 2) + (idx * Math.PI * 2) / 6;
    const r = (Math.max(20, Math.min(100, value)) / 100) * maxR;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  const toPoly = (vals: Record<TrainingFocus, number>) =>
    SIX_STAT_ORDER.map((key, idx) => {
      const p = pointFor(idx, vals[key]);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  const rings = [35, 60, 80, 100];

  return (
    <svg viewBox="0 0 220 192" className="mx-auto h-40 w-full max-w-[235px] select-none">
      {/* Concentric Hex Rings */}
      {rings.map((ring) => {
        const pts = SIX_STAT_ORDER.map((_, idx) => {
          const p = pointFor(idx, ring);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        }).join(' ');
        return (
          <polygon
            key={ring}
            points={pts}
            fill="none"
            stroke="rgba(148,163,184,0.2)"
            strokeWidth={ring === 100 ? '1.2' : '0.8'}
          />
        );
      })}

      {/* Axes */}
      {SIX_STAT_ORDER.map((key, idx) => {
        const outer = pointFor(idx, 100);
        const lbl = pointFor(idx, 121);
        return (
          <g key={key}>
            <line
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="rgba(148,163,184,0.22)"
              strokeWidth="0.9"
            />
            <text
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={labels[key].color}
              fontSize="9"
              fontWeight="800"
            >
              {labels[key].short}
            </text>
          </g>
        );
      })}

      {/* Base Polygon */}
      <polygon
        points={toPoly(base)}
        fill="rgba(56,189,248,0.22)"
        stroke="#38BDF8"
        strokeWidth="1.8"
      />

      {/* Form-Adjusted Polygon Overlay when Form is active */}
      {formModifier !== 0 && (
        <polygon
          points={toPoly(effective)}
          fill={formModifier > 0 ? 'rgba(52,211,153,0.22)' : 'rgba(251,113,133,0.18)'}
          stroke={formModifier > 0 ? '#34D399' : '#FB7185'}
          strokeWidth="1.8"
          strokeDasharray="3.5 2"
        />
      )}

      {/* Vertex Dots */}
      {SIX_STAT_ORDER.map((key, idx) => {
        const p = pointFor(idx, effective[key]);
        return (
          <circle
            key={key}
            cx={p.x}
            cy={p.y}
            r="2.8"
            fill={labels[key].color}
            stroke="#020617"
            strokeWidth="1"
          />
        );
      })}
    </svg>
  );
};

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
    setPlayerTransferListed,
    sellOrRelease,
    inductHallOfFame,
    triggerCinematic,
  } = useGame();

  const [rightTab, setRightTab] = useState<'overview' | 'training' | 'contract'>('overview');

  const existingContract = useMemo(() => getDefaultContractTerms(athlete), [athlete]);
  const fairTransferFee = useMemo(
    () => computeRealisticTransferFee(athlete, 'transfer_listed'),
    [athlete]
  );

  const [propSeasons, setPropSeasons] = useState<number>(2);
  const [propWage, setPropWage] = useState<number>(
    Math.round((athlete.wage * (athlete.transferRequested ? 1.15 : 1.0)) / 500) * 500
  );
  const [propRole, setPropRole] = useState<SquadRolePromise>(existingContract.rolePromise);
  const [propClause, setPropClause] = useState<number>(existingContract.releaseClause);
  const [listPrice, setListPrice] = useState<number>(athlete.askingPrice ?? fairTransferFee);

  if (!franchise) return null;

  const config = getSportConfig(athlete.sportId);
  const division = franchise.sports[athlete.sportId];
  const coachLvl = Math.max(
    franchise.staff?.head_coach?.level ?? 0,
    franchise.staff?.tactician?.level ?? 0
  );
  const rarity = getAthleteRarity(athlete.overall);
  const cond = getEffectiveCondition(athlete);
  const supplies = franchise.supplies ?? createInitialSupplies();
  const cooldownMs = getTrainingCooldownRemainingMs(athlete, now);
  const roles = getRolesForPosition(athlete.position);
  const hofEligible = canInductHallOfFame(athlete);
  const origin = inferOriginForAthlete(athlete);

  const statsBundle = getEffectiveAthleteStats(athlete);
  const { base, effective, form, effectiveOverall } = statsBundle;
  const statLabels = SPORT_STAT_LABELS[athlete.sportId];
  const satisfaction = computeSatisfactionBreakdown(athlete, division, coachLvl);
  const renewFee = Math.max(15_000, Math.round((propWage * (propSeasons * 3)) / 1000) * 1000);
  const seasonStats = athlete.seasonStats;
  const seasonAvg =
    seasonStats && seasonStats.matches > 0
      ? (seasonStats.ratingSum / seasonStats.matches).toFixed(2)
      : '—';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2"
      role="dialog"
      aria-modal="true"
      aria-label={`Player Dossier — ${athlete.name}`}
    >
      <div className="surface-card flex max-h-[95dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        {/* Compact Top Studio Banner */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-[#111A2E] px-4 py-2">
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
                <span className={`rounded border px-1.5 py-0.5 font-mono-num text-[9px] font-extrabold ${form.badgeClass}`}>
                  Form: {form.label} {form.arrow} {form.modifier !== 0 ? `(${form.modifier > 0 ? '+' : ''}${form.modifier})` : ''}
                </span>
                {satisfaction.transferRequested && (
                  <span className="inline-flex items-center gap-0.5 rounded border border-rose-400/60 bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-rose-200">
                    <AlertTriangle className="h-2.5 w-2.5" />
                    Wants Transfer
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                <h2 className="truncate font-display text-lg font-extrabold uppercase leading-none text-white sm:text-xl">
                  {athlete.name}
                </h2>
                <span className="text-[10px] text-slate-400">
                  {config.shortName} · Age {athlete.age} · {athlete.contractSeasons ?? 2}S ·{' '}
                  {getRolePromiseLabel(existingContract.rolePromise)} ·{' '}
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
                  feeLabel: `Club Value: ${formatCurrency(athlete.marketValue, true)}`,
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
        <div className="grid min-h-0 flex-1 grid-cols-[1.05fr_1.1fr] gap-3 overflow-hidden p-3">
          {/* LEFT: 6-Axis Radar Chart, Sport-Contextual Stat Bars & Form History */}
          <div className="fm-scroll-pane flex min-h-0 flex-col gap-2 pr-1">
            <div className="grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-1.5">
                <p className="font-mono-num text-lg font-extrabold text-white">
                  {effectiveOverall}
                  {form.modifier !== 0 && (
                    <span className={`ml-0.5 text-[10px] ${form.modifier > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      ({form.modifier > 0 ? `+${form.modifier}` : form.modifier})
                    </span>
                  )}
                </p>
                <p className="text-[8.5px] uppercase text-slate-400">Eff. OVR</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-1.5">
                <p className="font-mono-num text-lg font-extrabold text-emerald-400">
                  {athlete.potential}
                </p>
                <p className="text-[8.5px] uppercase text-slate-400">Potential</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-1.5">
                <p className="font-mono-num text-xs font-bold leading-6 text-amber-300">
                  {formatCurrency(athlete.marketValue, true)}
                </p>
                <p className="text-[8.5px] uppercase text-slate-400">Value</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-1.5">
                <p className={`font-mono-num text-lg font-extrabold ${cond < 65 ? 'text-rose-400' : 'text-sky-300'}`}>
                  {cond}%
                </p>
                <p className="text-[8.5px] uppercase text-slate-400">Condition</p>
              </div>
            </div>

            {/* Collectible OVR Hero Card + 6-Axis Radar Chart */}
            <div className="flex items-stretch gap-2">
              <AthleteCard
                athlete={athlete}
                displayOverall={effectiveOverall}
                clubPrimary={franchise.club.primaryColor}
                clubSecondary={franchise.club.secondaryColor}
                variant="hero"
              />
              <div className="flex min-w-0 flex-1 flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-2">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[9.5px]">
                  <span className="font-bold uppercase tracking-wider text-slate-300">
                    {config.shortName} Skill Profile
                  </span>
                  <span className="flex items-center gap-2 text-[9px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-1.5 w-2.5 rounded-sm bg-sky-400" /> Base
                    </span>
                    {form.modifier !== 0 && (
                      <span className="inline-flex items-center gap-1">
                        <span className={`h-1.5 w-2.5 rounded-sm ${form.modifier > 0 ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                        Form {form.modifier > 0 ? `+${form.modifier}` : form.modifier}
                      </span>
                    )}
                  </span>
                </div>
                <SixStatRadarChart
                  sportId={athlete.sportId}
                  base={base}
                  effective={effective}
                  formModifier={form.modifier}
                />
              </div>
            </div>

            {/* 6 Detailed Sport-Contextual Stat Bars */}
            <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              {SIX_STAT_ORDER.map((key) => {
                const meta = statLabels[key];
                const bVal = base[key];
                const eVal = effective[key];
                const diff = eVal - bVal;
                return (
                  <div key={key} title={meta.detail}>
                    <div className="mb-0.5 flex items-baseline justify-between gap-2 text-[10.5px]">
                      <div className="min-w-0 truncate">
                        <span className="font-bold text-slate-200">{meta.full}</span>
                        <span className="ml-1.5 hidden text-[9px] text-slate-500 sm:inline">
                          {meta.detail}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono-num font-extrabold text-white">
                        {eVal}
                        {diff !== 0 && (
                          <span className={`ml-1 text-[9.5px] ${diff > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            ({diff > 0 ? `+${diff}` : diff})
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div className={`h-full ${meta.barClass}`} style={{ width: `${eVal}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Original Sport-Relevant Athlete Traits */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/65 p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-sky-300">
                  Athlete Traits
                </span>
                <span className="font-mono-num text-[9px] font-bold text-slate-400">
                  {(athlete.traits ?? []).length}/2 Active
                </span>
              </div>
              {(athlete.traits ?? []).length === 0 ? (
                <p className="text-[10px] text-slate-400">
                  No specialized traits developed — balanced all-around profile.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {(athlete.traits ?? []).map((trId) => {
                    const meta = ATHLETE_TRAIT_META[trId];
                    if (!meta) return null;
                    return (
                      <div
                        key={trId}
                        className="rounded-lg border border-slate-800/90 bg-slate-900/75 px-2 py-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`rounded border px-1.5 py-0.5 text-[9.5px] font-extrabold ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="text-[9px] font-bold uppercase text-slate-400">
                            {meta.shortTag}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] leading-snug text-slate-300">
                          {meta.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Recent Form Ratings + Season Output */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2 text-[10px]">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-slate-400">
                  Last 5 Match Ratings
                </span>
                <span className={`font-mono-num font-bold ${form.toneClass}`}>
                  {form.avgRating ? `Avg ${form.avgRating.toFixed(1)} · ${form.label}` : 'No recent matches'}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  {form.recentRatings.length > 0 ? (
                    form.recentRatings.map((r, i) => (
                      <span
                        key={i}
                        className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold ${
                          r >= 7.5
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : r <= 6.0
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-slate-800 text-slate-200'
                        }`}
                      >
                        {r.toFixed(1)}
                      </span>
                    ))
                  ) : (
                    <span className="text-[10px] text-slate-500">Play league matches to build Form streaks</span>
                  )}
                </div>
                <span className="font-mono-num text-[10px] text-slate-300">
                  S{division?.season ?? 1}: {seasonStats?.matches ?? 0}M · {seasonStats?.goalsOrPoints ?? 0}G/P · Avg {seasonAvg}
                </span>
              </div>
              {(() => {
                const cs = athlete.careerStats;
                const apps = cs?.appearances ?? seasonStats?.matches ?? 0;
                const gp = cs?.goalsOrPoints ?? seasonStats?.goalsOrPoints ?? 0;
                const ast = cs?.assists ?? 0;
                const trophies = cs?.trophies ?? 0;
                const seasons = cs?.seasonsAtClub ?? 1;
                const isLegend = apps >= 40 || trophies >= 2 || seasons >= 3;
                return (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 border-t border-slate-800/80 pt-1.5 text-[10px]">
                    <span className="font-mono-num text-slate-300">
                      Career: <strong className="text-white">{apps}</strong> Apps ·{' '}
                      <strong className="text-emerald-300">{gp}</strong> G/P ·{' '}
                      <strong className="text-sky-300">{ast}</strong> Ast ·{' '}
                      <strong className="text-amber-300">{trophies}</strong> 🏆 ({seasons}S)
                    </span>
                    {isLegend && (
                      <span className="rounded border border-amber-400/70 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-200">
                        ★ Club Legend
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* RIGHT: 3-Tab Manager Console (Mood & Form | Role & Training | Contract & List) */}
          <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
            <div className="grid shrink-0 grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-950/80 p-1">
              <button
                type="button"
                onClick={() => setRightTab('overview')}
                className={`rounded-lg py-1 text-[10.5px] font-extrabold transition ${
                  rightTab === 'overview' ? 'bg-emerald-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Mood &amp; Status
              </button>
              <button
                type="button"
                onClick={() => setRightTab('training')}
                className={`rounded-lg py-1 text-[10.5px] font-extrabold transition ${
                  rightTab === 'training' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Role &amp; Training
              </button>
              <button
                type="button"
                onClick={() => setRightTab('contract')}
                className={`rounded-lg py-1 text-[10.5px] font-extrabold transition ${
                  rightTab === 'contract' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Contract &amp; List
              </button>
            </div>

            {rightTab === 'overview' && (
              <div className="fm-scroll-pane flex min-h-0 flex-1 flex-col justify-between gap-2 pr-1">
                <div className="space-y-2">
                  {/* Happiness & Transfer Request Box */}
                  <div
                    className={`rounded-xl border p-2.5 ${
                      satisfaction.transferRequested
                        ? 'border-rose-500/60 bg-rose-950/30'
                        : 'border-slate-800 bg-slate-950/70'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-200">Manager &amp; Club Satisfaction</span>
                      <span className={`font-mono-num font-extrabold ${satisfaction.toneClass}`}>
                        {satisfaction.score}% · {satisfaction.status}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all ${
                          satisfaction.score >= 66
                            ? 'bg-emerald-400'
                            : satisfaction.score >= 45
                              ? 'bg-sky-400'
                              : 'bg-rose-500'
                        }`}
                        style={{ width: `${satisfaction.score}%` }}
                      />
                    </div>
                    {satisfaction.transferRequested && (
                      <p className="mt-1.5 flex items-center gap-1 text-[10.5px] font-bold text-rose-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Transfer Request Active! Give playing time, praise, or offer a new contract — or sell via Transfer List.
                        </span>
                      </p>
                    )}

                    <div className="mt-2 space-y-1">
                      {satisfaction.factors.map((f) => (
                        <div
                          key={f.label}
                          className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/80 px-2 py-1 text-[10px]"
                        >
                          <span className="shrink-0 font-bold text-slate-300">{f.label}</span>
                          <span
                            className={`truncate text-right ${
                              f.tone === 'positive'
                                ? 'text-emerald-300'
                                : f.tone === 'negative'
                                  ? 'text-rose-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            {f.detail}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Form Impact Explainer */}
                  <div className="rounded-xl border border-slate-800 bg-slate-950/65 p-2.5 text-[10.5px]">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-200">
                        {form.modifier >= 0 ? (
                          <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
                        )}
                        Live Form Modifier
                      </span>
                      <span className={`font-mono-num font-extrabold ${form.toneClass}`}>
                        {form.modifier > 0 ? `+${form.modifier} All Stats` : form.modifier < 0 ? `${form.modifier} All Stats` : 'Neutral (0)'}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-400">
                      Strong match ratings boost attributes up to +4 temporarily; cold streaks dip effective OVR down to -4. Morale: <strong className="text-sky-300">{athlete.morale}%</strong>.
                    </p>
                  </div>
                </div>

                {/* Quick Dressing Room Actions */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => praiseAthlete(athlete.sportId, athlete.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-500/40 bg-sky-500/15 py-2 text-[10.5px] font-bold text-sky-200 hover:bg-sky-500/25"
                  >
                    <MessageSquareHeart className="h-3.5 w-3.5" />
                    <span>1-on-1 Praise</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => useSupply(athlete.sportId, athlete.id, 'restPacks')}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-950/30 py-2 text-[10.5px] font-bold text-emerald-300"
                  >
                    <HeartPulse className="h-3.5 w-3.5" />
                    <span>Rest ({supplies.restPacks})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => useSupply(athlete.sportId, athlete.id, 'moralePacks')}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-500/35 bg-sky-950/30 py-2 text-[10.5px] font-bold text-sky-300"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Morale ({supplies.moralePacks})</span>
                  </button>
                </div>
              </div>
            )}

            {rightTab === 'training' && (
              <div className="fm-scroll-pane flex min-h-0 flex-1 flex-col justify-between gap-2 pr-1">
                <div className="space-y-2.5">
                  <div>
                    <label className="mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Tactical Player Role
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
                      Individual Training Focus (6 Attributes)
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {SIX_STAT_ORDER.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setAthleteFmSettings(athlete.sportId, athlete.id, { trainingFocus: f })}
                          className={`rounded-lg px-2 py-1.5 text-[10px] font-bold ${
                            (athlete.trainingFocus ?? 'attack') === f
                              ? 'bg-emerald-500 text-slate-950'
                              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                          }`}
                        >
                          {statLabels[f].short} · {statLabels[f].full.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Direct Training & Recovery Controls */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={cooldownMs > 0}
                    onClick={() => trainPlayer(athlete.sportId, athlete.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-500 py-2 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    {cooldownMs > 0 ? <Clock className="h-3.5 w-3.5" /> : <Dumbbell className="h-3.5 w-3.5" />}
                    <span>{cooldownMs > 0 ? formatCountdown(cooldownMs) : 'Run Focus Drill'}</span>
                  </button>

                  {!athlete.specialAbility ? (
                    <button
                      type="button"
                      onClick={() => unlockAbility(athlete.sportId, athlete.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      <span>Unlock Trait (20T)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => praiseAthlete(athlete.sportId, athlete.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-500/40 bg-sky-500/15 py-2 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25"
                    >
                      <MessageSquareHeart className="h-3.5 w-3.5" />
                      <span>1-on-1 Praise</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {rightTab === 'contract' && (
              <div className="fm-scroll-pane flex min-h-0 flex-1 flex-col gap-2 pr-1">
                {/* Realistic Contract Negotiation Panel */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-[10.5px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase tracking-wider text-sky-300">
                      Negotiate Contract Extension
                    </span>
                    <span className="font-mono-num text-[10px] text-slate-400">
                      Now: €{athlete.wage.toLocaleString()}/M · {athlete.contractSeasons ?? 2}S
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[9px] uppercase text-slate-400">Add Seasons</span>
                      <div className="mt-1 grid grid-cols-3 gap-1">
                        {[1, 2, 3].map((yr) => (
                          <button
                            key={yr}
                            type="button"
                            onClick={() => setPropSeasons(yr)}
                            className={`rounded py-1 font-mono-num text-[10px] font-bold ${
                              propSeasons === yr ? 'bg-sky-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                            }`}
                          >
                            +{yr}S
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="text-[9px] uppercase text-slate-400">Wage / Match</span>
                      <div className="mt-1 flex items-center justify-between rounded bg-slate-900 px-1.5 py-0.5">
                        <button
                          type="button"
                          onClick={() => setPropWage((w) => Math.max(1000, w - 1000))}
                          className="px-1 font-bold text-slate-300 hover:text-white"
                        >
                          −
                        </button>
                        <span className="font-mono-num text-[10px] font-bold text-white">
                          €{propWage.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPropWage((w) => w + 1000)}
                          className="px-1 font-bold text-slate-300 hover:text-white"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2">
                    <span className="text-[9px] uppercase text-slate-400">Squad Role Promise</span>
                    <div className="mt-1 grid grid-cols-4 gap-1">
                      {ROLE_PROMISE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPropRole(opt.id)}
                          className={`rounded py-1 text-[9.5px] font-bold ${
                            propRole === opt.id ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-slate-400">Release Clause:</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPropClause((c) => Math.max(50_000, c - 50_000))}
                        className="rounded bg-slate-900 px-1.5 py-0.5 font-bold text-slate-300"
                      >
                        −50k
                      </button>
                      <span className="font-mono-num font-bold text-amber-300">
                        {formatCurrency(propClause, true)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPropClause((c) => c + 50_000)}
                        className="rounded bg-slate-900 px-1.5 py-0.5 font-bold text-slate-300"
                      >
                        +50k
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      renewContract(athlete.sportId, athlete.id, {
                        addSeasons: propSeasons,
                        proposedWage: propWage,
                        rolePromise: propRole,
                        releaseClause: propClause,
                      })
                    }
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-sky-400"
                  >
                    <FileSignature className="h-3.5 w-3.5" />
                    <span>Sign Deal (+{propSeasons}S · Bonus {formatCurrency(renewFee, true)})</span>
                  </button>
                </div>

                {/* Transfer List Controls (Receive AI Club Bids!) */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-[10.5px]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-amber-300">
                      <Tag className="h-3 w-3" />
                      Transfer List (AI Bids)
                    </span>
                    <span className="font-mono-num text-[10px] text-slate-400">
                      Fair Value: {formatCurrency(fairTransferFee, true)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setListPrice((p) => Math.max(15_000, p - 25_000))}
                        className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-slate-300"
                      >
                        −25k
                      </button>
                      <span className="font-mono-num text-xs font-extrabold text-white">
                        {formatCurrency(listPrice, true)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setListPrice((p) => p + 25_000)}
                        className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-slate-300"
                      >
                        +25k
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPlayerTransferListed(
                          athlete.sportId,
                          athlete.id,
                          !athlete.transferListed,
                          listPrice
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-[10.5px] font-extrabold ${
                        athlete.transferListed
                          ? 'border border-amber-400/50 bg-amber-500/20 text-amber-200'
                          : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                      }`}
                    >
                      {athlete.transferListed ? 'Remove from List' : 'Place on Transfer List'}
                    </button>
                  </div>
                </div>

                {/* Legacy & Quick Sale */}
                <button
                  type="button"
                  disabled={!hofEligible}
                  onClick={() => {
                    inductHallOfFame(athlete.sportId, athlete.id);
                    onClose();
                  }}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-1.5 text-[10.5px] font-bold ${
                    hofEligible
                      ? 'border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-200'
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
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500/20 py-1.5 text-[10.5px] font-bold text-amber-300"
                  >
                    <DollarSign className="h-3.5 w-3.5" />
                    <span>Quick Sell ({formatCurrency(Math.round((athlete.marketValue * 0.7) / 1000) * 1000, true)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sellOrRelease(athlete.sportId, athlete.id, 'release');
                      onClose();
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-rose-500/15 py-1.5 text-[10.5px] font-bold text-rose-300"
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
