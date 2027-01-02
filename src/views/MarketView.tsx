import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  Clock,
  Compass,
  FileSignature,
  Gavel,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Tag,
  Tv,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { getSportConfig } from '../data/sports';
import { useGame } from '../context/GameContext';
import { computeStarRating, getCountryFlag } from '../engine/athlete';
import { SCOUT_REGIONS } from '../engine/clubOps';
import { SPECIAL_ABILITY_META } from '../engine/tactics';
import {
  computeRealisticTransferFee,
  MANUAL_REFRESH_COST,
} from '../engine/transfers';
import type { SportId, SquadRolePromise, TransferTarget } from '../types/game';
import { AthletePortrait } from '../components/shared/AthletePortrait';
import { resolveAthleteCardTheme } from '../components/shared/athleteCardThemes';
import { SportPills } from '../components/shared/SportPills';
import { formatCountdown, formatCurrency, formatStars } from '../utils/format';

type MarketTab = 'auctions' | 'scout' | 'direct' | 'transfer_list';

const LISTING_REASON_META: Record<
  NonNullable<TransferTarget['listingReason']>,
  { label: string; cls: string }
> = {
  free_agent: { label: 'Free Agent', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  transfer_listed: { label: 'Transfer Listed', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/40' },
  unhappy: { label: 'Unhappy · Discount', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/40' },
  expiring: { label: 'Final Year Deal', cls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40' },
  key_player: { label: 'Club Star', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/40' },
};

const ROLE_OPTIONS: { id: SquadRolePromise; label: string }[] = [
  { id: 'star', label: 'Star' },
  { id: 'starter', label: 'Starter' },
  { id: 'rotation', label: 'Rotation' },
  { id: 'prospect', label: 'Prospect' },
];

export const MarketView: React.FC = () => {
  const {
    franchise,
    now,
    buyTarget,
    negotiateTarget,
    submitTransferOffer,
    setPlayerTransferListed,
    handleIncomingTransferOffer,
    forceRefreshMarket,
    bidOnAuction,
    startScoutMission,
    claimScoutReport,
    triggerRewardedAd,
  } = useGame();

  const [tab, setTab] = useState<MarketTab>('direct');
  const [filterSport, setFilterSport] = useState<SportId | 'all'>('all');
  const [scoutSport, setScoutSport] = useState<SportId>(franchise?.activeSportId ?? 'football');
  const [listSport, setListSport] = useState<SportId>(franchise?.activeSportId ?? 'football');

  // Realistic Transfer + Contract Bid Modal state
  const [bidTarget, setBidTarget] = useState<TransferTarget | null>(null);
  const [offerFee, setOfferFee] = useState<number>(0);
  const [offerWage, setOfferWage] = useState<number>(0);
  const [offerSeasons, setOfferSeasons] = useState<number>(3);
  const [offerRole, setOfferRole] = useState<SquadRolePromise>('starter');
  const [offerClause, setOfferClause] = useState<number>(0);

  const auctions = franchise?.transferMarket.auctions ?? [];
  const incomingOffers = franchise?.transferMarket.incomingOffers ?? [];
  const targets = (franchise?.transferMarket.targets ?? []).filter(
    (t) => filterSport === 'all' || t.athlete.sportId === filterSport
  );

  if (!franchise) return null;

  const refreshRemaining = Math.max(0, franchise.transferMarket.nextRefreshAt - now);
  const mission = franchise.transferMarket.scoutMission;

  const openBidModal = (target: TransferTarget) => {
    setBidTarget(target);
    setOfferFee(Math.max(15_000, Math.round((target.price * 0.92) / 5000) * 5000));
    setOfferWage(target.athlete.wage);
    setOfferSeasons(target.athlete.age <= 23 ? 4 : 3);
    setOfferRole(target.athlete.overall >= 76 ? 'star' : 'starter');
    setOfferClause(Math.max(60_000, Math.round((target.price * 1.6) / 5000) * 5000));
  };

  const listDivision = franchise.sports[listSport];
  const myRosterForListing = (listDivision?.roster ?? []).filter((a) => !a.onLoan);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      {/* Slim Header + 4 Market Sub-Tabs */}
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-1.5">
        <div className="no-scrollbar flex items-center gap-1 overflow-x-auto text-[11px]">
          {([
            { id: 'direct', label: `AI Club Market (${targets.length})`, icon: ShoppingBag },
            { id: 'transfer_list', label: `Transfer List${incomingOffers.length > 0 ? ` (${incomingOffers.length})` : ''}`, icon: Tag },
            { id: 'auctions', label: `Auctions (${auctions.length})`, icon: Gavel },
            { id: 'scout', label: 'Scouts', icon: Compass },
          ] as const).map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                data-sfx="tab"
                onClick={() => setTab(m.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 font-bold transition ${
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
          <div className="flex shrink-0 items-center gap-1.5 text-[10px]">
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
              <span>Ad</span>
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

      {/* TAB 1: REALISTIC AI CLUB TRANSFER MARKETPLACE */}
      {tab === 'direct' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
          <div className="shrink-0">
            <SportPills
              unlockedSports={franchise.unlockedSports}
              activeSportId={filterSport === 'all' ? franchise.activeSportId : filterSport}
              includeAllOption
              allSelected={filterSport === 'all'}
              onSelectAll={() => setFilterSport('all')}
              onSelect={(id) => setFilterSport(id)}
            />
          </div>

          <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1">
            {targets.map((target) => {
              const ath = target.athlete;
              const cfg = getSportConfig(ath.sportId);
              const div = franchise.sports[ath.sportId];
              const squadFull = (div?.roster.length ?? 0) >= cfg.maxSquadSize;
              const canAfford = franchise.treasury >= target.price;
              const disabled = squadFull || !canAfford;
              const reasonMeta = LISTING_REASON_META[target.listingReason ?? (target.isFreeAgent ? 'free_agent' : 'transfer_listed')];
              const fairVal = target.fairValue ?? computeRealisticTransferFee(ath, 'transfer_listed');
              const cardTheme = resolveAthleteCardTheme(ath);

              return (
                <div
                  key={target.id}
                  className={`relative flex flex-col justify-between gap-2 overflow-hidden rounded-2xl border p-3 ${cardTheme.borderClass}`}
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
                    className="pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-b-full opacity-90"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${cardTheme.accentHex}, transparent)`,
                    }}
                  />
                  <div className="relative z-10">
                    <div className="mb-1.5 flex items-center justify-between gap-1.5 text-[9.5px]">
                      <span className="inline-flex items-center gap-1 truncate font-bold text-slate-200">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: target.sellingClubColor ?? '#38BDF8' }}
                        />
                        <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
                        <span className="truncate">{target.sellingClubName ?? 'AI League Club'}</span>
                      </span>
                      <span className={`shrink-0 rounded border px-1.5 py-0.5 font-bold uppercase ${reasonMeta.cls}`}>
                        {reasonMeta.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <AthletePortrait
                          athlete={ath}
                          clubPrimary={target.sellingClubColor ?? cfg.accentColor}
                          clubSecondary="#F8FAFC"
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className={`font-mono-num text-xs font-extrabold ${cardTheme.ovrTextClass}`}>
                              {ath.overall}
                            </span>
                            <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                              {ath.position}
                            </span>
                            <h3 className="truncate text-xs font-bold text-white">{ath.name}</h3>
                            {ath.nationality && (
                              <span className="text-[10px]">{getCountryFlag(ath.nationality)}</span>
                            )}
                            <span className={`rounded border px-1 py-0.5 text-[8px] font-extrabold uppercase ${cardTheme.tierBadgeClass}`}>
                              {cardTheme.label}
                            </span>
                            {cardTheme.isProdigy && (
                              <span className="rounded border border-fuchsia-400/75 bg-fuchsia-500/25 px-1 py-0.5 text-[8px] font-black uppercase text-fuchsia-100">
                                ★ Prodigy
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[10px] text-slate-400">
                            {cfg.shortName} · Age {ath.age} · <strong className="text-emerald-300">POT {ath.potential}</strong> ·{' '}
                            <span>{ath.contractSeasons ?? 2}S left</span> ·{' '}
                            <span className="text-amber-400">{formatStars(computeStarRating(ath.overall))}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="relative z-10 flex items-center justify-between rounded-lg border border-white/10 bg-slate-950/75 px-2 py-1 text-[10px]">
                    <span className="text-slate-400">
                      Est. Fair Value:{' '}
                      <strong className="font-mono-num text-slate-200">{formatCurrency(fairVal, true)}</strong>
                    </span>
                    <span className="text-slate-400">
                      Asking:{' '}
                      <strong className="font-mono-num text-emerald-300">{formatCurrency(target.price, true)}</strong>
                    </span>
                  </div>

                  <div className="relative z-10 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={squadFull}
                      onClick={() => openBidModal(target)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-400/50 bg-sky-500/15 py-1.5 text-[10.5px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                    >
                      <FileSignature className="h-3 w-3" />
                      <span>Bid &amp; Contract</span>
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => buyTarget(target.id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-bold ${
                        disabled
                          ? 'border border-slate-800 bg-slate-900 text-slate-500'
                          : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      }`}
                    >
                      <UserCheck className="h-3 w-3" />
                      <span>{squadFull ? 'Squad Full' : `Buy ${formatCurrency(target.price, true)}`}</span>
                    </button>
                  </div>

                  {!target.isFreeAgent && target.price > 0 && !target.negotiated && (
                    <div className="relative z-10 flex items-center justify-between gap-1 border-t border-white/10 pt-1 text-[9.5px]">
                      <span className="text-slate-400">Quick Haggle:</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => negotiateTarget(target.id, 'cash_discount')}
                          className="rounded border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 font-bold text-sky-200"
                        >
                          -12%
                        </button>
                        <button
                          type="button"
                          disabled={franchise.tokens < 3}
                          onClick={() => negotiateTarget(target.id, 'cash_plus_tokens')}
                          className="rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 font-bold text-amber-200 disabled:opacity-40"
                        >
                          +3T (-20%)
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: CLUB TRANSFER LIST & INCOMING AI CLUB BIDS */}
      {tab === 'transfer_list' && (
        <div className="grid min-h-0 flex-1 grid-cols-[1.05fr_1fr] gap-2.5 overflow-hidden">
          {/* LEFT: Incoming AI Offers for Your Listed / Unsettled Players */}
          <section className="surface-card flex min-h-0 flex-col gap-2 overflow-hidden rounded-2xl p-3">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 pb-1.5">
              <div>
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-emerald-300">
                  Incoming AI Club Offers ({incomingOffers.length})
                </p>
                <p className="text-[10px] text-slate-400">
                  Bids arrive automatically when you list players or after matches
                </p>
              </div>
            </div>

            <div className="fm-scroll-pane min-h-0 flex-1 space-y-2 pr-1">
              {incomingOffers.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                  No active incoming bids yet. Place any surplus or unsettled player on your Transfer List on the right to attract realistic AI club offers!
                </div>
              ) : (
                incomingOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="rounded-xl border border-emerald-500/35 bg-slate-950/75 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: offer.buyingClubColor }}
                          />
                          <p className="truncate font-bold text-white">{offer.buyingClubName}</p>
                        </div>
                        <p className="mt-0.5 text-[10.5px] text-slate-300">
                          Bid for <strong>{offer.athleteName}</strong> ({offer.athleteOvr} OVR ·{' '}
                          {getSportConfig(offer.sportId).shortName})
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-mono-num text-sm font-extrabold text-emerald-300">
                          {formatCurrency(offer.fee, true)}
                        </p>
                        {offer.sellOnPct > 0 && (
                          <p className="text-[9px] text-amber-300">+{offer.sellOnPct}% sell-on</p>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleIncomingTransferOffer(offer.id, 'accept')}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500 py-1 text-[10.5px] font-extrabold text-slate-950 hover:bg-emerald-400"
                      >
                        <Check className="h-3 w-3" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleIncomingTransferOffer(offer.id, 'counter')}
                        className="rounded-lg border border-amber-400/50 bg-amber-500/15 py-1 text-[10.5px] font-bold text-amber-200 hover:bg-amber-500/25"
                      >
                        Counter +12%
                      </button>
                      <button
                        type="button"
                        onClick={() => handleIncomingTransferOffer(offer.id, 'reject')}
                        className="rounded-lg border border-rose-500/40 bg-rose-500/15 py-1 text-[10.5px] font-bold text-rose-300 hover:bg-rose-500/25"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* RIGHT: Manage Your Transfer List */}
          <section className="surface-card flex min-h-0 flex-col gap-2 overflow-hidden rounded-2xl p-3">
            <div className="shrink-0 space-y-1.5 border-b border-slate-800 pb-1.5">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
                Your Squad Transfer List
              </p>
              <SportPills
                unlockedSports={franchise.unlockedSports}
                activeSportId={listSport}
                onSelect={setListSport}
              />
            </div>

            <div className="fm-scroll-pane min-h-0 flex-1 space-y-1.5 pr-1">
              {myRosterForListing.map((ath) => {
                const fair = computeRealisticTransferFee(ath, 'transfer_listed');
                const isListed = Boolean(ath.transferListed);
                const listTheme = resolveAthleteCardTheme(ath);
                const hasListHighlight = Boolean(ath.transferRequested || isListed);
                return (
                  <div
                    key={ath.id}
                    className={`relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border px-2.5 py-2 text-xs ${
                      ath.transferRequested
                        ? 'border-rose-500/50 bg-rose-950/20'
                        : isListed
                          ? 'border-amber-400/50 bg-amber-950/20'
                          : listTheme.borderClass
                    }`}
                    style={hasListHighlight ? undefined : { background: listTheme.cardBg }}
                  >
                    <div
                      className="pointer-events-none absolute inset-y-1 left-0 w-[3px] rounded-r-full opacity-90"
                      style={{ backgroundColor: listTheme.accentHex }}
                    />
                    <div className="min-w-0 pl-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`font-mono-num font-black ${listTheme.ovrTextClass}`}>
                          {ath.overall}
                        </span>
                        <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                          {ath.position}
                        </span>
                        <span className="truncate font-bold text-white">{ath.name}</span>
                        <span className={`shrink-0 rounded border px-1 py-0.5 text-[7.5px] font-extrabold uppercase leading-none ${listTheme.tierBadgeClass}`}>
                          {listTheme.label}
                        </span>
                        {ath.transferRequested && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/25 px-1 py-0.5 text-[8.5px] font-bold uppercase text-rose-200">
                            <AlertTriangle className="h-2.5 w-2.5" /> Req
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono-num text-[10px] text-slate-400">
                        Fair Value: <strong className="text-slate-200">{formatCurrency(fair, true)}</strong>
                        {isListed && ath.askingPrice && (
                          <span className="ml-2 text-amber-300">
                            Listed: {formatCurrency(ath.askingPrice, true)}
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPlayerTransferListed(listSport, ath.id, !isListed, fair)
                      }
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-extrabold ${
                        isListed
                          ? 'border border-amber-400/50 bg-amber-500/20 text-amber-200'
                          : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                      }`}
                    >
                      {isListed ? 'Unlist' : 'List'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: LIVE TIMED TRANSFER AUCTIONS */}
      {tab === 'auctions' && (
        <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-2.5 pr-1">
          {auctions.map((auc) => {
            const ath = auc.athlete;
            const cfg = getSportConfig(ath.sportId);
            const cardTheme = resolveAthleteCardTheme(ath);
            const remMs = Math.max(0, auc.endsAt - now);
            const userLeads = auc.highestBidder === 'user';
            const nextBid = auc.currentBid + 25_000;

            return (
              <div
                key={auc.id}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border p-3 ${cardTheme.borderClass} ${
                  userLeads ? 'ring-2 ring-emerald-400/80' : ''
                }`}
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
                  className="pointer-events-none absolute inset-x-4 top-0 h-[2px] rounded-b-full opacity-90"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${cardTheme.accentHex}, transparent)`,
                  }}
                />
                <div className="relative z-10 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AthletePortrait
                      athlete={ath}
                      clubPrimary={cfg.accentColor}
                      clubSecondary="#F8FAFC"
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className={`font-mono-num text-xs font-extrabold ${cardTheme.ovrTextClass}`}>
                          {ath.overall}
                        </span>
                        <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                          {ath.position}
                        </span>
                        <h3 className="truncate text-xs font-bold text-white">{ath.name}</h3>
                        {ath.nationality && (
                          <span className="rounded bg-slate-800 px-1 py-0.5 text-[9px] text-slate-300">
                            {getCountryFlag(ath.nationality)}
                          </span>
                        )}
                        <span className={`rounded border px-1 py-0.5 text-[8px] font-extrabold uppercase ${cardTheme.tierBadgeClass}`}>
                          {cardTheme.label}
                        </span>
                        {cardTheme.isProdigy && (
                          <span className="rounded border border-fuchsia-400/75 bg-fuchsia-500/25 px-1 py-0.5 text-[8px] font-black uppercase text-fuchsia-100">
                            ★ Prodigy
                          </span>
                        )}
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
                    className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold ${
                      remMs < 60_000
                        ? 'animate-pulse border-[#FF6B6B]/65 bg-rose-500/25 text-[#FF6B6B]'
                        : 'border-amber-500/30 bg-slate-900 text-amber-300'
                    }`}
                  >
                    <Clock className="h-3 w-3" />
                    {formatCountdown(remMs)}
                  </span>
                </div>

                <div className="relative z-10 my-1.5 flex items-center justify-between rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1.5 text-[11px]">
                  <div>
                    <span className="text-[9px] uppercase text-slate-400">Bid: </span>
                    <strong className="font-mono-num text-white">{formatCurrency(auc.currentBid, true)}</strong>
                  </div>
                  <span className={`font-bold ${userLeads ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {userLeads ? 'YOU LEAD!' : auc.highestBidder === 'none' ? 'No Bids' : auc.highestBidder}
                  </span>
                </div>

                <div className="relative z-10 grid grid-cols-2 gap-1.5">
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
      )}

      {/* TAB 4: REGIONAL SCOUTING ASSIGNMENTS */}
      {tab === 'scout' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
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
            {SCOUT_REGIONS.map((reg) => (
              <div key={reg.id} className="surface-card flex flex-col justify-between rounded-2xl p-3">
                <div>
                  <div className="flex items-center gap-1.5">
                    <Compass className="h-4 w-4 text-sky-400" />
                    <h3 className="text-sm font-bold text-white">{reg.name}</h3>
                  </div>
                  <p className="mt-1 text-xs leading-snug text-slate-300">{reg.specialty}</p>
                  <p className="mt-1.5 font-mono-num text-[11px] text-emerald-300">
                    +{reg.ovrBonus} OVR Floor · +{reg.potBonus} Potential Ceiling
                  </p>
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-slate-800 pt-2">
                  <span className="font-mono-num text-[11px] text-slate-300">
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
        </div>
      )}

      {/* REALISTIC TRANSFER & CONTRACT NEGOTIATION MODAL */}
      {bidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-2"
          role="dialog"
          aria-modal="true"
          aria-label="Transfer and Contract Negotiation"
        >
          <div className="surface-card w-full max-w-lg rounded-2xl p-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Transfer &amp; Contract Talks · {bidTarget.sellingClubName ?? 'AI Club'}
                </p>
                <h3 className="font-display text-lg font-extrabold uppercase text-white">
                  {bidTarget.athlete.name} ({bidTarget.athlete.overall} OVR · {bidTarget.athlete.position})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBidTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
                <span className="text-slate-300">Transfer Fee Offer (Asking {formatCurrency(bidTarget.price, true)})</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOfferFee((f) => Math.max(15_000, f - 15_000))}
                    className="rounded bg-slate-800 px-2 py-0.5 font-bold text-slate-200"
                  >
                    −15k
                  </button>
                  <span className="font-mono-num text-sm font-extrabold text-emerald-300">
                    {formatCurrency(offerFee, true)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOfferFee((f) => f + 15_000)}
                    className="rounded bg-slate-800 px-2 py-0.5 font-bold text-slate-200"
                  >
                    +15k
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                  <span className="text-[10px] uppercase text-slate-400">Wage / Match</span>
                  <div className="mt-1 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setOfferWage((w) => Math.max(1000, w - 1000))}
                      className="rounded bg-slate-800 px-2 py-0.5 font-bold"
                    >
                      −
                    </button>
                    <span className="font-mono-num font-extrabold text-white">€{offerWage.toLocaleString()}</span>
                    <button
                      type="button"
                      onClick={() => setOfferWage((w) => w + 1000)}
                      className="rounded bg-slate-800 px-2 py-0.5 font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                  <span className="text-[10px] uppercase text-slate-400">Contract Length</span>
                  <div className="mt-1 grid grid-cols-4 gap-1">
                    {[2, 3, 4, 5].map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setOfferSeasons(yr)}
                        className={`rounded py-0.5 font-mono-num text-[10px] font-bold ${
                          offerSeasons === yr ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {yr}S
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-2.5">
                <span className="text-[10px] uppercase text-slate-400">Promised Squad Role</span>
                <div className="mt-1 grid grid-cols-4 gap-1">
                  {ROLE_OPTIONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setOfferRole(r.id)}
                      className={`rounded py-1 text-[10.5px] font-bold ${
                        offerRole === r.id ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-[11px]">
                <span className="text-slate-400">Release Clause</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOfferClause((c) => Math.max(50_000, c - 50_000))}
                    className="rounded bg-slate-800 px-2 py-0.5 font-bold"
                  >
                    −50k
                  </button>
                  <span className="font-mono-num font-bold text-amber-300">
                    {formatCurrency(offerClause, true)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOfferClause((c) => c + 50_000)}
                    className="rounded bg-slate-800 px-2 py-0.5 font-bold"
                  >
                    +50k
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const res = submitTransferOffer(bidTarget.id, {
                    offerFee,
                    proposedWage: offerWage,
                    contractSeasons: offerSeasons,
                    rolePromise: offerRole,
                    releaseClause: offerClause,
                  });
                  if (res.ok) {
                    setBidTarget(null);
                  } else if (res.counterPrice) {
                    setOfferFee(res.counterPrice);
                  }
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2 text-xs font-black uppercase text-slate-950 hover:bg-emerald-400"
              >
                <FileSignature className="h-4 w-4" />
                <span>Submit Transfer &amp; Contract Offer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
