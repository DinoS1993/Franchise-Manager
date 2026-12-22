import React from 'react';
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
import { formatCurrency } from '../utils/format';

export const StoreView: React.FC = () => {
  const { franchise, purchaseStoreSku, claimPassTier, triggerRewardedAd } = useGame();
  if (!franchise) return null;

  const adsLeft = Math.max(0, franchise.daily.maxAdsPerDay - franchise.daily.adsWatchedToday);
  const pass = franchise.seasonPass ?? createInitialSeasonPass();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
            Account Boosters · President’s Road Season Pass · AdMob & Play Billing Ready
          </p>
          <h2 className="font-display text-2xl font-extrabold uppercase text-white">
            Club Store & Season Pass
          </h2>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-950/30 px-3 py-1.5 font-mono-num font-bold text-amber-300">
            <Coins className="h-4 w-4" />
            <span>{`${franchise.tokens} Club Tokens`}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 font-mono-num text-slate-300">
            <Tv className="h-3.5 w-3.5 text-sky-400" />
            <span>{`Ads Today: ${adsLeft}/${franchise.daily.maxAdsPerDay}`}</span>
          </span>
        </div>
      </div>

      {/* PRESIDENT'S ROAD — INTERACTIVE SEASON BATTLE PASS */}
      <section className="surface-card rounded-2xl border-amber-500/40 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-400">
              <Crown className="h-3.5 w-3.5" />
              <span>{`Season ${pass.seasonNumber} Battle Pass · ${pass.xp} XP Earned`}</span>
            </div>
            <h3 className="font-display text-xl font-extrabold uppercase text-white">
              President’s Road (Free + Premium Track)
            </h3>
          </div>

          {!pass.premiumUnlocked ? (
            <button
              type="button"
              onClick={() => purchaseStoreSku('season_pass_premium')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
            >
              <Crown className="h-3.5 w-3.5" />
              <span>Unlock Premium Pass (€7.99)</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Premium Pass Active</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {SEASON_PASS_TIERS.map((t) => {
            const unlocked = pass.xp >= t.xpRequired;
            const freeClaimed = pass.claimedFreeTiers.includes(t.tier);
            const premClaimed = pass.claimedPremiumTiers.includes(t.tier);
            return (
              <div
                key={t.tier}
                className={`flex flex-col justify-between rounded-xl border p-2.5 text-xs ${
                  unlocked ? 'border-sky-500/45 bg-slate-900/90' : 'border-slate-800 bg-slate-950/60 opacity-75'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-sm font-bold uppercase text-white">
                    {`Tier ${t.tier}`}
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-400">{t.xpRequired} XP</span>
                </div>

                {/* Free Track */}
                <div className="mb-2 rounded-lg border border-slate-800 bg-slate-950/80 p-2">
                  <p className="text-[9px] font-bold uppercase text-slate-400">Free</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-200">{t.freeLabel}</p>
                  <button
                    type="button"
                    disabled={!unlocked || freeClaimed}
                    onClick={() => claimPassTier(t.tier, 'free')}
                    className="mt-1.5 w-full rounded bg-emerald-500/25 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/35 disabled:opacity-35"
                  >
                    {freeClaimed ? 'Claimed' : unlocked ? 'Claim' : 'Locked'}
                  </button>
                </div>

                {/* Premium Track */}
                <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-2">
                  <p className="flex items-center gap-1 text-[9px] font-bold uppercase text-amber-300">
                    {!pass.premiumUnlocked && <Lock className="h-2.5 w-2.5" />}
                    Premium
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-amber-100">{t.premiumLabel}</p>
                  <button
                    type="button"
                    disabled={!unlocked || !pass.premiumUnlocked || premClaimed}
                    onClick={() => claimPassTier(t.tier, 'premium')}
                    className="mt-1.5 w-full rounded bg-amber-400 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    {premClaimed ? 'Claimed' : !pass.premiumUnlocked ? 'VIP Pass' : unlocked ? 'Claim' : 'Locked'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Free Opt-In Rewarded Broadcast Desk */}
      <section className="surface-card rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Free Opt-In Rewarded Broadcasts
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">Zero forced pop-ups · Player-initiated only</span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <button
            type="button"
            disabled={adsLeft === 0}
            onClick={() => triggerRewardedAd('rest_pack_bundle', 'Free Rest & Morale Supplies', '+3 Green & +2 Blue Packs')}
            className="flex flex-col items-start gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-emerald-400 disabled:opacity-40"
          >
            <HeartPulse className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-bold text-white">Condition Kits</span>
            <span className="text-[10px] text-emerald-300">Ad → +3 Green / +2 Blue</span>
          </button>

          <button
            type="button"
            disabled={adsLeft === 0}
            onClick={() => triggerRewardedAd('energy_refill', 'Recharge Match Energy', '+2 Match Energy')}
            className="flex flex-col items-start gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-sky-400 disabled:opacity-40"
          >
            <BatteryCharging className="h-4 w-4 text-sky-400" />
            <span className="text-xs font-bold text-white">Match Energy</span>
            <span className="text-[10px] text-emerald-300">Ad → +2 Energy</span>
          </button>

          <button
            type="button"
            disabled={adsLeft === 0}
            onClick={() => triggerRewardedAd('free_tokens', 'Free Club Tokens', '+8 Club Tokens')}
            className="flex flex-col items-start gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-amber-400 disabled:opacity-40"
          >
            <Coins className="h-4 w-4 text-amber-400" />
            <span className="text-xs font-bold text-white">Token Drop</span>
            <span className="text-[10px] text-emerald-300">Ad → +8 Tokens</span>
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
            className="flex flex-col items-start gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-emerald-400 disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-bold text-white">Sponsor Cash</span>
            <span className="text-[10px] text-emerald-300">
              Ad → +{formatCurrency(franchise.sponsor.payoutPerClaim, true)}
            </span>
          </button>

          <button
            type="button"
            disabled={adsLeft === 0}
            onClick={() => triggerRewardedAd('free_scout', 'Free Transfer Market Scout', 'Fresh Targets')}
            className="flex flex-col items-start gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-cyan-400 disabled:opacity-40"
          >
            <RefreshCw className="h-4 w-4 text-cyan-400" />
            <span className="text-xs font-bold text-white">Free Scout</span>
            <span className="text-[10px] text-emerald-300">Ad → Refresh Market</span>
          </button>
        </div>
      </section>

      {/* High-Impact Account Booster Microtransactions */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {STORE_PRODUCTS.map((item) => {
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
              className={`surface-card flex flex-col justify-between rounded-2xl p-4 ${
                item.category === 'vip' ? 'border-amber-500/45' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                        item.category === 'vip'
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          : 'border-slate-700 bg-slate-900 text-sky-400'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">{item.title}</h4>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400">
                        {item.category}
                      </span>
                    </div>
                  </div>
                  {item.badge && (
                    <span className="shrink-0 rounded-md bg-amber-400/20 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                      {item.badge}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{item.subtitle}</p>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-3">
                <span className="text-[10px] text-slate-500">
                  {item.priceLabel.includes('€') ? 'Play Billing Preview' : 'Token Exchange'}
                </span>
                <button
                  type="button"
                  disabled={isOwned}
                  onClick={() => purchaseStoreSku(item.sku)}
                  className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    isOwned
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : item.category === 'vip'
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                  }`}
                >
                  {isOwned ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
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
    </div>
  );
};
