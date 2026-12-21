import React, { useState } from 'react';
import { Clock, RefreshCw, ShoppingBag, Tv, UserCheck } from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import { computeStarRating } from '../engine/athlete';
import { MANUAL_REFRESH_COST } from '../engine/transfers';
import type { SportId } from '../types/game';
import { SportPills } from '../components/shared/SportPills';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';

export const MarketView: React.FC = () => {
  const { franchise, now, buyTarget, forceRefreshMarket, triggerRewardedAd } = useGame();
  const [filterSport, setFilterSport] = useState<SportId | 'all'>('all');

  if (!franchise) return null;

  const refreshRemaining = Math.max(0, franchise.transferMarket.nextRefreshAt - now);
  const targets = franchise.transferMarket.targets.filter(
    (t) => filterSport === 'all' || t.athlete.sportId === filterSport
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Async Scouting Pool
          </p>
          <h2 className="font-display text-2xl font-extrabold uppercase text-white">
            Transfer Market
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs text-slate-300">
            <Clock className="h-3.5 w-3.5 text-sky-400" />
            <span className="font-mono-num">{formatCountdown(refreshRemaining)}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              triggerRewardedAd('free_scout', 'Free Scout Refresh', 'Instant Fresh Targets')
            }
            className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <Tv className="h-3.5 w-3.5" />
            <span>Free (Ad)</span>
          </button>
          <button
            id="refresh-market-btn"
            type="button"
            disabled={franchise.treasury < MANUAL_REFRESH_COST}
            onClick={forceRefreshMarket}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="font-mono-num">{formatCurrency(MANUAL_REFRESH_COST, true)}</span>
          </button>
        </div>
      </div>

      <SportPills
        unlockedSports={franchise.unlockedSports}
        activeSportId={filterSport === 'all' ? franchise.activeSportId : filterSport}
        includeAllOption
        allSelected={filterSport === 'all'}
        onSelectAll={() => setFilterSport('all')}
        onSelect={(id) => setFilterSport(id)}
      />

      {targets.length === 0 ? (
        <div className="surface-card rounded-2xl p-6 text-center">
          <ShoppingBag className="mx-auto mb-2 h-6 w-6 text-slate-500" />
          <p className="text-sm font-semibold text-slate-200">No targets available for this filter</p>
          <p className="mt-1 text-xs text-slate-400">
            Wait for the refresh timer or trigger an expedited scout refresh.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {targets.map((target) => {
            const ath = target.athlete;
            const cfg = getSportConfig(ath.sportId);
            const div = franchise.sports[ath.sportId];
            const squadFull = (div?.roster.length ?? 0) >= cfg.maxSquadSize;
            const canAfford = franchise.treasury >= target.price;
            const disabled = squadFull || !canAfford;

            return (
              <div key={target.id} className="surface-card rounded-2xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-900">
                      <span className="font-mono-num text-base font-bold leading-none text-white">
                        {ath.overall}
                      </span>
                      <span className="mt-0.5 text-[10px] font-bold uppercase text-sky-400">
                        {ath.position}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: cfg.accentColor }}
                        />
                        <h3 className="truncate text-sm font-bold text-white">{ath.name}</h3>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            target.isFreeAgent
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {target.isFreeAgent ? 'Free Agent' : 'Transfer'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {cfg.shortName} · Age {ath.age} · POT{' '}
                        <strong className="font-mono-num text-emerald-300">{ath.potential}</strong>{' '}
                        <span className="ml-1 text-amber-400">
                          {formatStars(computeStarRating(ath.overall))}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Mini 4-attribute strip */}
                <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                  {[
                    { k: 'ATT', v: ath.attack },
                    { k: 'DEF', v: ath.defense },
                    { k: 'PHY', v: ath.physical },
                    { k: 'IQ', v: ath.tacticalIQ },
                  ].map((s) => (
                    <div
                      key={s.k}
                      className="rounded-lg border border-slate-800/80 bg-slate-950/60 py-1 text-[11px]"
                    >
                      <span className="text-slate-500">{s.k} </span>
                      <strong className="font-mono-num text-slate-200">{s.v}</strong>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                  <div className="text-xs text-slate-400">
                    Wage{' '}
                    <strong className="font-mono-num text-slate-200">
                      {formatCurrency(ath.wage)}/m
                    </strong>{' '}
                    · Squad{' '}
                    <span className="font-mono-num">
                      {div?.roster.length ?? 0}/{cfg.maxSquadSize}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => buyTarget(target.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      disabled
                        ? 'border border-slate-800 bg-slate-900 text-slate-500'
                        : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>
                      {squadFull
                        ? 'Squad Full'
                        : !canAfford
                          ? `Need ${formatCurrency(target.price, true)}`
                          : `Sign · ${formatCurrency(target.price, true)}`}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
