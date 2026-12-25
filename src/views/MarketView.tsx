import React, { useState } from 'react';
import {
  Clock,
  Compass,
  Gavel,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Tv,
  UserCheck,
  Zap,
} from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import { computeStarRating, getCountryFlag } from '../engine/athlete';
import { SCOUT_REGIONS } from '../engine/clubOps';
import { getAthleteRarity, SPECIAL_ABILITY_META } from '../engine/tactics';
import { MANUAL_REFRESH_COST } from '../engine/transfers';
import type { SportId } from '../types/game';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { PagerBar, useCompactLandscape, usePagination } from '../components/shared/PagerBar';
import { SportPills } from '../components/shared/SportPills';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';

type MarketTab = 'auctions' | 'scout' | 'direct';

export const MarketView: React.FC = () => {
  const {
    franchise,
    now,
    buyTarget,
    negotiateTarget,
    forceRefreshMarket,
    bidOnAuction,
    startScoutMission,
    claimScoutReport,
    triggerRewardedAd,
  } = useGame();

  const compact = useCompactLandscape();
  const [tab, setTab] = useState<MarketTab>('auctions');
  const [filterSport, setFilterSport] = useState<SportId | 'all'>('all');
  const [scoutSport, setScoutSport] = useState<SportId>(franchise?.activeSportId ?? 'football');

  const auctions = franchise?.transferMarket.auctions ?? [];
  const targets = (franchise?.transferMarket.targets ?? []).filter(
    (t) => filterSport === 'all' || t.athlete.sportId === filterSport
  );

  const auctionsPager = usePagination(auctions, compact ? 2 : 4);
  const scoutPager = usePagination(SCOUT_REGIONS, compact ? 2 : 4);
  const directPager = usePagination(targets, compact ? 2 : 4);

  if (!franchise) return null;

  const refreshRemaining = Math.max(0, franchise.transferMarket.nextRefreshAt - now);
  const mission = franchise.transferMarket.scoutMission;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      {/* Slim Header + Market Sub-Tabs */}
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-1.5">
        <div className="flex items-center gap-1.5 text-[11px]">
          {([
            { id: 'auctions', label: `Live Auctions (${auctions.length})`, icon: Gavel },
            { id: 'scout', label: 'Regional Scouts', icon: Compass },
            { id: 'direct', label: `Direct Market (${targets.length})`, icon: ShoppingBag },
          ] as const).map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                data-sfx="tab"
                onClick={() => setTab(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-bold transition ${
                  tab === m.id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'direct' && (
          <div className="flex items-center gap-1.5 text-[10px]">
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 font-mono-num text-slate-300">
              <Clock className="h-3 w-3 text-sky-400" />
              {formatCountdown(refreshRemaining)}
            </span>
            <button
              type="button"
              onClick={() => triggerRewardedAd('free_scout', 'Free Scout Refresh', 'Instant Fresh Targets')}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-1 font-bold text-amber-200"
            >
              <Tv className="h-3 w-3" />
              <span>Free (Ad)</span>
            </button>
            <button
              id="refresh-market-btn"
              type="button"
              disabled={franchise.treasury < MANUAL_REFRESH_COST}
              onClick={forceRefreshMarket}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-bold text-slate-200 disabled:opacity-40"
            >
              <RefreshCw className="h-3 w-3" />
              <span className="font-mono-num">{formatCurrency(MANUAL_REFRESH_COST, true)}</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: LIVE TIMED TRANSFER AUCTIONS (Paginated Zero-Scroll) */}
      {tab === 'auctions' && (
        <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
          <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1">
            {auctionsPager.pageItems.map((auc) => {
              const ath = auc.athlete;
              const cfg = getSportConfig(ath.sportId);
              const rarity = getAthleteRarity(ath.overall);
              const remMs = Math.max(0, auc.endsAt - now);
              const userLeads = auc.highestBidder === 'user';
              const nextBid = auc.currentBid + 25_000;

              return (
                <div
                  key={auc.id}
                  className={`surface-card flex flex-col justify-between rounded-2xl p-3 ${
                    userLeads ? 'border-emerald-500/60' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AthletePortrait
                        athlete={ath}
                        clubPrimary={cfg.accentColor}
                        clubSecondary="#F8FAFC"
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-mono-num text-xs font-extrabold text-white">{ath.overall}</span>
                          <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                            {ath.position}
                          </span>
                          <h3 className="truncate text-xs font-bold text-white">{ath.name}</h3>
                          {ath.nationality && (
                            <span className="rounded bg-slate-800 px-1 py-0.5 text-[9px] text-slate-300">
                              {getCountryFlag(ath.nationality)}
                            </span>
                          )}
                          <span className={`rounded border px-1 py-0.5 text-[8px] font-bold uppercase ${rarity.badgeClass}`}>
                            {rarity.label}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-slate-400">
                          {cfg.shortName} · Age {ath.age} ·{' '}
                          <strong className="font-mono-num text-emerald-300">POT {ath.potential}</strong>
                          {ath.specialAbility && (
                            <span className="ml-1 text-amber-300">★ {SPECIAL_ABILITY_META[ath.specialAbility].label}</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${
                        remMs < 30_000 ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-900 text-amber-300'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {formatCountdown(remMs)}
                    </span>
                  </div>

                  <div className="my-1.5 flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-[11px]">
                    <div>
                      <span className="text-[9px] uppercase text-slate-400">Bid: </span>
                      <strong className="font-mono-num text-white">{formatCurrency(auc.currentBid, true)}</strong>
                    </div>
                    <span className={`font-bold ${userLeads ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {userLeads ? 'YOU LEAD!' : auc.highestBidder === 'none' ? 'No Bids' : auc.highestBidder}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={userLeads || franchise.treasury < nextBid}
                      onClick={() => bidOnAuction(auc.id, false)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                    >
                      <Gavel className="h-3 w-3" />
                      <span>
                        {userLeads ? 'Winning' : `Bid ${formatCurrency(nextBid, true)}${franchise.vip.active ? '' : ' +1T'}`}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={franchise.treasury < auc.buyoutPrice}
                      onClick={() => bidOnAuction(auc.id, true)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
                    >
                      <Zap className="h-3 w-3" />
                      <span>{`Buyout ${formatCurrency(auc.buyoutPrice, true)}`}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <PagerBar page={auctionsPager.page} totalPages={auctionsPager.totalPages} onChange={auctionsPager.setPage} compact />
        </div>
      )}

      {/* TAB 2: REGIONAL SCOUTING ASSIGNMENTS (Paginated Zero-Scroll) */}
      {tab === 'scout' && (
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-hidden">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <SportPills
              unlockedSports={franchise.unlockedSports}
              activeSportId={scoutSport}
              onSelect={setScoutSport}
            />
            {mission && (
              <div className="flex shrink-0 items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-1 text-xs">
                <span className="truncate font-bold text-emerald-200">
                  {mission.endsAt <= now
                    ? `Ready: ${mission.foundAthlete?.name} (${mission.foundAthlete?.overall})`
                    : `${mission.regionName} · ${formatCountdown(mission.endsAt - now)}`}
                </span>
                {mission.endsAt <= now && (
                  <button
                    type="button"
                    onClick={claimScoutReport}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-slate-950"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Sign Free</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1">
            {scoutPager.pageItems.map((reg) => (
              <div key={reg.id} className="surface-card flex flex-col justify-between rounded-2xl p-3">
                <div>
                  <div className="flex items-center gap-1.5">
                    <Compass className="h-4 w-4 text-sky-400" />
                    <h3 className="text-sm font-bold text-white">{reg.name}</h3>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{reg.specialty}</p>
                  <p className="mt-1.5 font-mono-num text-[10px] text-emerald-300">
                    +{reg.ovrBonus} OVR Floor · +{reg.potBonus} Potential Ceiling
                  </p>
                </div>

                <div className="mt-2 flex items-center justify-between border-t border-slate-800 pt-2">
                  <span className="font-mono-num text-[11px] text-slate-400">
                    {formatCountdown(franchise.devFastMode ? 12_000 : reg.durationMs)}
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(mission) || franchise.treasury < reg.cost}
                    onClick={() => startScoutMission(reg.id, scoutSport)}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                  >
                    Dispatch · {formatCurrency(reg.cost, true)}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <PagerBar page={scoutPager.page} totalPages={scoutPager.totalPages} onChange={scoutPager.setPage} compact />
        </div>
      )}

      {/* TAB 3: DIRECT FREE AGENTS & TRANSFERS (Paginated Zero-Scroll) */}
      {tab === 'direct' && (
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-hidden">
          <div className="shrink-0">
            <SportPills
              unlockedSports={franchise.unlockedSports}
              activeSportId={filterSport === 'all' ? franchise.activeSportId : filterSport}
              includeAllOption
              allSelected={filterSport === 'all'}
              onSelectAll={() => {
                setFilterSport('all');
                directPager.reset();
              }}
              onSelect={(id) => {
                setFilterSport(id);
                directPager.reset();
              }}
            />
          </div>

          <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1">
            {directPager.pageItems.map((target) => {
              const ath = target.athlete;
              const cfg = getSportConfig(ath.sportId);
              const div = franchise.sports[ath.sportId];
              const squadFull = (div?.roster.length ?? 0) >= cfg.maxSquadSize;
              const canAfford = franchise.treasury >= target.price;
              const disabled = squadFull || !canAfford;

              return (
                <div key={target.id} className="surface-card flex flex-col justify-between rounded-2xl p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <AthletePortrait
                        athlete={ath}
                        clubPrimary={cfg.accentColor}
                        clubSecondary="#F8FAFC"
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="font-mono-num text-xs font-extrabold text-white">{ath.overall}</span>
                          <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                            {ath.position}
                          </span>
                          <h3 className="truncate text-xs font-bold text-white">{ath.name}</h3>
                          {ath.nationality && (
                            <span className="text-[10px]">{getCountryFlag(ath.nationality)}</span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-slate-400">
                          {cfg.shortName} · Age {ath.age} · <strong className="text-emerald-300">POT {ath.potential}</strong>{' '}
                          <span className="text-amber-400">{formatStars(computeStarRating(ath.overall))}</span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => buyTarget(target.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                        disabled
                          ? 'border border-slate-800 bg-slate-900 text-slate-500'
                          : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      }`}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>{squadFull ? 'Full' : formatCurrency(target.price, true)}</span>
                    </button>
                  </div>

                  {!target.isFreeAgent && target.price > 0 && (
                    <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-slate-800/80 pt-1.5 text-[10px]">
                      {target.negotiated ? (
                        <span className="truncate text-emerald-300">
                          {target.originalPrice && target.originalPrice > target.price
                            ? `Negotiated from ${formatCurrency(target.originalPrice, true)}!`
                            : 'Asking price stands.'}
                        </span>
                      ) : (
                        <>
                          <span className="text-slate-400">Counter-offer:</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => negotiateTarget(target.id, 'cash_discount')}
                              className="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 font-bold text-sky-200"
                            >
                              -12%
                            </button>
                            <button
                              type="button"
                              disabled={franchise.tokens < 3}
                              onClick={() => negotiateTarget(target.id, 'cash_plus_tokens')}
                              className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-bold text-amber-200 disabled:opacity-40"
                            >
                              +3T (-20%)
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <PagerBar page={directPager.page} totalPages={directPager.totalPages} onChange={directPager.setPage} compact />
        </div>
      )}
    </div>
  );
};
