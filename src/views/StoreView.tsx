import React, { useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  HeartPulse,
  Lock,
  Palette,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Tv,
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { createInitialSeasonPass, SEASON_PASS_TIERS } from '../engine/clubOps';
import { STORE_PRODUCTS } from '../engine/retention';
import { PagerBar, useCompactLandscape, usePagination } from '../components/shared/PagerBar';
import { formatCurrency } from '../utils/format';

type StoreSubTab = 'pass' | 'store' | 'broadcasts';

export const StoreView: React.FC = () => {
  const { franchise, purchaseStoreSku, claimPassTier, triggerRewardedAd } = useGame();
  const compact = useCompactLandscape();
  const [subTab, setSubTab] = useState<StoreSubTab>('pass');

  const passPager = usePagination(SEASON_PASS_TIERS, compact ? 3 : 6);
  const storePager = usePagination(STORE_PRODUCTS, compact ? 3 : 6);

  if (!franchise) return null;

  const adsLeft = Math.max(0, franchise.daily.maxAdsPerDay - franchise.daily.adsWatchedToday);
  const pass = franchise.seasonPass ?? createInitialSeasonPass();

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      {/* Compact Sub-Page Switcher & Balances */}
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-1.5">
        <div className="flex items-center gap-1.5 text-[11px]">
          {([
            { id: 'pass', label: `Season Pass (${pass.xp} XP)`, icon: Crown },
            { id: 'store', label: 'Club Store', icon: ShoppingBag },
            { id: 'broadcasts', label: `Free Ads (${adsLeft}/${franchise.daily.maxAdsPerDay})`, icon: Gift },
          ] as const).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                data-sfx="tab"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-bold transition ${
                  subTab === t.id
                    ? t.id === 'pass'
                      ? 'bg-amber-400 text-slate-950'
                      : t.id === 'broadcasts'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-950/30 px-2.5 py-1 font-mono-num font-bold text-amber-300">
            <Coins className="h-3.5 w-3.5" />
            <span>{`${franchise.tokens} Club Tokens`}</span>
          </span>
          <span className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono-num text-slate-300 sm:inline-flex">
            <Tv className="h-3.5 w-3.5 text-sky-400" />
            <span>{`Ads Today: ${adsLeft}/${franchise.daily.maxAdsPerDay}`}</span>
          </span>
        </div>
      </div>

      {/* SUB-PAGE 1: PRESIDENT'S ROAD SEASON BATTLE PASS */}
      {subTab === 'pass' && (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl border-amber-500/40 p-3.5">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                {`Season ${pass.seasonNumber} Battle Pass · ${pass.xp} XP Earned`}
              </p>
              <h2 className="font-display text-lg font-extrabold uppercase text-white sm:text-xl">
                President’s Road (Free + Premium Track)
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {!pass.premiumUnlocked ? (
                <button
                  type="button"
                  onClick={() => purchaseStoreSku('season_pass_premium')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>Unlock Premium Pass (€7.99)</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Premium Pass Active</span>
                </span>
              )}
            </div>
          </div>

          <div className={`fm-scroll-pane my-2 grid min-h-0 flex-1 auto-rows-max gap-2 pr-1 ${compact ? 'grid-cols-3' : 'grid-cols-6'}`}>
            {passPager.pageItems.map((t) => {
              const unlocked = pass.xp >= t.xpRequired;
              const freeClaimed = pass.claimedFreeTiers.includes(t.tier);
              const premClaimed = pass.claimedPremiumTiers.includes(t.tier);
              return (
                <div
                  key={t.tier}
                  className={`flex flex-col justify-between rounded-xl border p-2 text-xs ${
                    unlocked ? 'border-sky-500/45 bg-slate-900/90' : 'border-slate-800 bg-slate-950/60 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold uppercase text-white">
                      {`Tier ${t.tier}`}
                    </span>
                    <span className="font-mono-num text-[9px] text-slate-300">{t.xpRequired} XP</span>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-1.5">
                    <p className="text-[8px] font-bold uppercase text-slate-300">Free</p>
                    <p className="truncate text-[10px] font-semibold text-slate-100">{t.freeLabel}</p>
                    <button
                      type="button"
                      disabled={!unlocked || freeClaimed}
                      onClick={() => claimPassTier(t.tier, 'free')}
                      className="mt-1 w-full rounded bg-emerald-500/25 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/35 disabled:opacity-35"
                    >
                      {freeClaimed ? 'Claimed' : unlocked ? 'Claim' : 'Locked'}
                    </button>
                  </div>

                  <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-1.5">
                    <p className="flex items-center gap-1 text-[8px] font-bold uppercase text-amber-300">
                      {!pass.premiumUnlocked && <Lock className="h-2.5 w-2.5" />}
                      Premium
                    </p>
                    <p className="truncate text-[10px] font-semibold text-amber-100">{t.premiumLabel}</p>
                    <button
                      type="button"
                      disabled={!unlocked || !pass.premiumUnlocked || premClaimed}
                      onClick={() => claimPassTier(t.tier, 'premium')}
                      className="mt-1 w-full rounded bg-amber-400 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-400"
                    >
                      {premClaimed ? 'Claimed' : !pass.premiumUnlocked ? 'VIP Pass' : unlocked ? 'Claim' : 'Locked'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <PagerBar page={passPager.page} totalPages={passPager.totalPages} onChange={passPager.setPage} compact />
        </section>
      )}

      {/* SUB-PAGE 2: CLUB STORE CATALOG (Paginated Grid) */}
      {subTab === 'store' && (
        <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden">
          <div className="fm-scroll-pane grid min-h-0 flex-1 auto-rows-max grid-cols-3 gap-2.5 pr-1">
            {storePager.pageItems.map((item) => {
              const isOwned =
                (item.sku === 'vip_chairman_monthly' && franchise.vip.active) ||
                (item.sku === 'season_pass_premium' && pass.premiumUnlocked) ||
                (item.sku === 'theme_champions_gold' && franchise.vip.theme === 'champions_gold') ||
                (item.sku === 'theme_cyber_arena' && franchise.vip.theme === 'cyber_arena');
              const Icon =
                item.category === 'vip'
                  ? Crown
                  : item.category === 'tokens'
                    ? Coins
                    : item.category === 'cosmetics'
                      ? Palette
                      : ShoppingBag;

              return (
                <div
                  key={item.sku}
                  className={`surface-card flex flex-col justify-between rounded-2xl p-3 ${
                    item.category === 'vip' ? 'border-amber-500/45' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                            item.category === 'vip'
                              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                              : 'border-slate-700 bg-slate-900 text-sky-400'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="truncate text-xs font-bold text-white">{item.title}</h4>
                          <span className="text-[9px] uppercase tracking-wider text-slate-400">
                            {item.category}
                          </span>
                        </div>
                      </div>
                      {item.badge && (
                        <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 text-[8px] font-bold uppercase text-amber-300">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-slate-300">
                      {item.subtitle}
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-between border-t border-slate-800/80 pt-2">
                    <span className="text-[9px] text-slate-500">
                      {item.priceLabel.includes('€') ? 'Play Billing' : 'Tokens'}
                    </span>
                    <button
                      type="button"
                      disabled={isOwned}
                      onClick={() => purchaseStoreSku(item.sku)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-bold transition ${
                        isOwned
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : item.category === 'vip'
                            ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                            : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                      }`}
                    >
                      {isOwned ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Active</span>
                        </>
                      ) : (
                        <span>{item.priceLabel}</span>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <PagerBar page={storePager.page} totalPages={storePager.totalPages} onChange={storePager.setPage} compact />
        </div>
      )}

      {/* SUB-PAGE 3: FREE OPT-IN REWARDED BROADCASTS */}
      {subTab === 'broadcasts' && (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-2xl p-3.5">
          <div className="flex shrink-0 items-center justify-between">
            <div className="flex items-center gap-2">
              <Gift className="h-5 w-5 text-emerald-400" />
              <h3 className="font-display text-lg font-bold uppercase text-white sm:text-xl">
                Free Opt-In Rewarded Broadcasts
              </h3>
            </div>
            <span className="text-xs text-slate-400">Zero forced pop-ups · Player-initiated only</span>
          </div>

          <div className="fm-scroll-pane my-2 grid min-h-0 flex-1 auto-rows-max grid-cols-3 gap-2 pr-1 sm:grid-cols-5">
            <button
              type="button"
              disabled={adsLeft === 0}
              onClick={() => triggerRewardedAd('rest_pack_bundle', 'Free Rest & Morale Supplies', '+3 Green & +2 Blue Packs')}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-950/75 p-3 text-center transition hover:border-emerald-400 disabled:opacity-40"
            >
              <HeartPulse className="h-6 w-6 text-emerald-400" />
              <span className="text-xs font-bold text-white">Condition Kits</span>
              <span className="text-[10px] text-emerald-300">+3 Green / +2 Blue</span>
            </button>

            <button
              type="button"
              disabled={adsLeft === 0}
              onClick={() => triggerRewardedAd('energy_refill', 'Recharge Match Energy', '+2 Match Energy')}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-950/75 p-3 text-center transition hover:border-sky-400 disabled:opacity-40"
            >
              <BatteryCharging className="h-6 w-6 text-sky-400" />
              <span className="text-xs font-bold text-white">Match Energy</span>
              <span className="text-[10px] text-emerald-300">+2 Match Energy</span>
            </button>

            <button
              type="button"
              disabled={adsLeft === 0}
              onClick={() => triggerRewardedAd('free_tokens', 'Free Club Tokens', '+8 Club Tokens')}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-950/75 p-3 text-center transition hover:border-amber-400 disabled:opacity-40"
            >
              <Coins className="h-6 w-6 text-amber-400" />
              <span className="text-xs font-bold text-white">Token Drop</span>
              <span className="text-[10px] text-emerald-300">+8 Club Tokens</span>
            </button>

            <button
              type="button"
              disabled={adsLeft === 0}
              onClick={() =>
                triggerRewardedAd(
                  'sponsor_double',
                  'Sponsor Bonus Broadcast',
                  `+${formatCurrency(franchise.sponsor.payoutPerClaim, true)}`
                )
              }
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-950/75 p-3 text-center transition hover:border-emerald-400 disabled:opacity-40"
            >
              <Sparkles className="h-6 w-6 text-emerald-400" />
              <span className="text-xs font-bold text-white">Sponsor Cash</span>
              <span className="text-[10px] text-emerald-300">
                +{formatCurrency(franchise.sponsor.payoutPerClaim, true)}
              </span>
            </button>

            <button
              type="button"
              disabled={adsLeft === 0}
              onClick={() => triggerRewardedAd('free_scout', 'Free Transfer Market Scout', 'Fresh Targets')}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-950/75 p-3 text-center transition hover:border-cyan-400 disabled:opacity-40"
            >
              <RefreshCw className="h-6 w-6 text-cyan-400" />
              <span className="text-xs font-bold text-white">Free Scout</span>
              <span className="text-[10px] text-emerald-300">Refresh Market</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
