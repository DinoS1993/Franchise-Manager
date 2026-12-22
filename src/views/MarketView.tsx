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
import { SportPills } from '../components/shared/SportPills';
import { AthletePortrait } from '../components/shared/AthletePortrait';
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

  const [tab, setTab] = useState<MarketTab>('auctions');
  const [filterSport, setFilterSport] = useState<SportId | 'all'>('all');
  const [scoutSport, setScoutSport] = useState<SportId>(franchise?.activeSportId ?? 'football');

  if (!franchise) return null;

  const refreshRemaining = Math.max(0, franchise.transferMarket.nextRefreshAt - now);
  const auctions = franchise.transferMarket.auctions ?? [];
  const mission = franchise.transferMarket.scoutMission;
  const targets = franchise.transferMarket.targets.filter(
    (t) => filterSport === 'all' || t.athlete.sportId === filterSport
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
            Live Transfer Auctions · Global Scouting · Free Agents
          </p>
          <h2 className="font-display text-2xl font-extrabold uppercase text-white">
            Transfer Market & Scouting HQ
          </h2>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1 text-xs">
          {([
            { id: 'auctions', label: `Live Auctions (${auctions.length})`, icon: Gavel },
            { id: 'scout', label: 'Regional Scouts', icon: Compass },
            { id: 'direct', label: 'Direct Market', icon: ShoppingBag },
          ] as const).map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setTab(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition ${
                  tab === m.id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: LIVE TIMED TRANSFER AUCTIONS (TOP ELEVEN STYLE) */}
      {tab === 'auctions' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {auctions.map((auc) => {
            const ath = auc.athlete;
            const cfg = getSportConfig(ath.sportId);
            const rarity = getAthleteRarity(ath.overall);
            const remMs = Math.max(0, auc.endsAt - now);
            const userLeads = auc.highestBidder === 'user';
            const nextBid = auc.currentBid + 25_000;

            return (
              <div
                key={auc.id}
                className={`surface-card rounded-2xl p-4 ${
                  userLeads ? 'border-emerald-500/60' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <AthletePortrait
                      athlete={ath}
                      clubPrimary={cfg.accentColor}
                      clubSecondary="#F8FAFC"
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-num text-sm font-extrabold text-white">
                          {ath.overall}
                        </span>
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-300">
                          {ath.position}
                        </span>
                        <h3 className="truncate text-sm font-bold text-white">{ath.name}</h3>
                        {ath.nationality && (
                          <span
                            className="rounded bg-slate-800/90 px-1 py-0.5 text-[9px] font-semibold text-slate-300"
                            title={ath.countryName ?? ath.nationality}
                          >
                            {getCountryFlag(ath.nationality)} {ath.nationality}
                          </span>
                        )}
                        <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${rarity.badgeClass}`}>
                          {rarity.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        <span>{`${cfg.shortName} · Age ${ath.age}`}</span> ·{' '}
                        <strong className="font-mono-num text-emerald-300">{`POT ${ath.potential}`}</strong>{' '}
                        {ath.specialAbility && (
                          <span className="ml-1 text-amber-300">
                            {`★ ${SPECIAL_ABILITY_META[ath.specialAbility].label}`}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono-num text-xs font-bold ${
                        remMs < 30_000 ? 'bg-rose-500/20 text-rose-300' : 'bg-slate-900 text-amber-300'
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {formatCountdown(remMs)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Current Bid</p>
                    <p className="font-mono-num text-sm font-bold text-white">
                      {formatCurrency(auc.currentBid, true)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-slate-400">Leading Club</p>
                    <p
                      className={`font-bold ${
                        userLeads ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {userLeads ? 'YOU LEAD!' : auc.highestBidder === 'none' ? 'No Bids Yet' : auc.highestBidder}
                    </p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={userLeads || franchise.treasury < nextBid}
                    onClick={() => bidOnAuction(auc.id, false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                  >
                    <Gavel className="h-3.5 w-3.5" />
                    <span>
                      {userLeads
                        ? 'Winning'
                        : `Bid ${formatCurrency(nextBid, true)}${franchise.vip.active ? '' : ' +1T'}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={franchise.treasury < auc.buyoutPrice}
                    onClick={() => bidOnAuction(auc.id, true)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>{`Buyout ${formatCurrency(auc.buyoutPrice, true)}`}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: REGIONAL SCOUTING ASSIGNMENTS */}
      {tab === 'scout' && (
        <div className="space-y-4">
          <SportPills
            unlockedSports={franchise.unlockedSports}
            activeSportId={scoutSport}
            onSelect={setScoutSport}
          />

          {mission && (
            <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border-emerald-500/40 p-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  {`Active Scouting Mission · ${mission.regionName}`}
                </p>
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  {mission.endsAt <= now
                    ? `Report Ready: ${mission.foundAthlete?.name} (${mission.foundAthlete?.overall} OVR / ${mission.foundAthlete?.potential} POT)!`
                    : `Scouting ${getSportConfig(mission.sportId).shortName} talent…`}
                </h3>
              </div>

              {mission.endsAt <= now ? (
                <button
                  type="button"
                  onClick={claimScoutReport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Sign Scouted Prospect Free</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 font-mono-num text-xs font-bold text-amber-300">
                  <Clock className="h-4 w-4" />
                  {formatCountdown(mission.endsAt - now)}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {SCOUT_REGIONS.map((reg) => (
              <div key={reg.id} className="surface-card flex flex-col justify-between rounded-2xl p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Compass className="h-4 w-4 text-sky-400" />
                    <h3 className="text-sm font-bold text-white">{reg.name}</h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{reg.specialty}</p>
                  <p className="mt-2 font-mono-num text-[11px] text-emerald-300">
                    +{reg.ovrBonus} OVR Floor · +{reg.potBonus} Potential Ceiling
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">
                  <span className="font-mono-num text-xs text-slate-400">
                    {formatCountdown(franchise.devFastMode ? 12_000 : reg.durationMs)} mission
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(mission) || franchise.treasury < reg.cost}
                    onClick={() => startScoutMission(reg.id, scoutSport)}
                    className="rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                  >
                    Dispatch · {formatCurrency(reg.cost, true)}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: DIRECT FREE AGENTS & TRANSFERS */}
      {tab === 'direct' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SportPills
              unlockedSports={franchise.unlockedSports}
              activeSportId={filterSport === 'all' ? franchise.activeSportId : filterSport}
              includeAllOption
              allSelected={filterSport === 'all'}
              onSelectAll={() => setFilterSport('all')}
              onSelect={(id) => setFilterSport(id)}
            />

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-300">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                <span className="font-mono-num">{formatCountdown(refreshRemaining)}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerRewardedAd('free_scout', 'Free Scout Refresh', 'Instant Fresh Targets')
                }
                className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200"
              >
                <Tv className="h-3.5 w-3.5" />
                <span>Free (Ad)</span>
              </button>
              <button
                id="refresh-market-btn"
                type="button"
                disabled={franchise.treasury < MANUAL_REFRESH_COST}
                onClick={forceRefreshMarket}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 disabled:opacity-40"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="font-mono-num">{formatCurrency(MANUAL_REFRESH_COST, true)}</span>
              </button>
            </div>
          </div>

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
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <AthletePortrait
                        athlete={ath}
                        clubPrimary={cfg.accentColor}
                        clubSecondary="#F8FAFC"
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num text-xs font-extrabold text-white">
                            {ath.overall}
                          </span>
                          <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                            {ath.position}
                          </span>
                          <h3 className="truncate text-sm font-bold text-white">{ath.name}</h3>
                          {ath.nationality && (
                            <span
                              className="rounded bg-slate-800/90 px-1 py-0.5 text-[9px] font-semibold text-slate-300"
                              title={ath.countryName ?? ath.nationality}
                            >
                              {getCountryFlag(ath.nationality)} {ath.nationality}
                            </span>
                          )}
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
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

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => buyTarget(target.id)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                          disabled
                            ? 'border border-slate-800 bg-slate-900 text-slate-500'
                            : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>
                          {squadFull
                            ? 'Full'
                            : !canAfford
                              ? formatCurrency(target.price, true)
                              : `Sign · ${formatCurrency(target.price, true)}`}
                        </span>
                      </button>
                      {target.originalPrice && target.originalPrice > target.price && (
                        <span className="font-mono-num text-[10px] text-emerald-300">
                          <s className="text-slate-500">{formatCurrency(target.originalPrice, true)}</s> Deal Agreed!
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Transfer Counter-Offer Negotiations */}
                  {!target.isFreeAgent && target.price > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
                      {target.negotiated ? (
                        <span className="text-slate-400">
                          {target.originalPrice && target.originalPrice > target.price
                            ? 'Transfer fee negotiated down — ready to sign!'
                            : 'Selling club rejected counter-offer — asking price stands.'}
                        </span>
                      ) : (
                        <>
                          <span className="text-slate-400">Counter-offer selling club:</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => negotiateTarget(target.id, 'cash_discount')}
                              className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25"
                            >
                              Negotiate (-12%)
                            </button>
                            <button
                              type="button"
                              disabled={franchise.tokens < 3}
                              onClick={() => negotiateTarget(target.id, 'cash_plus_tokens')}
                              className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
                            >
                              Offer +3T (-20%)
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
        </div>
      )}
    </div>
  );
};
