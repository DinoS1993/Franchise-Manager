import React from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  Palette,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Tv,
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { STORE_PRODUCTS } from '../engine/retention';
import { formatCurrency } from '../utils/format';

export const StoreView: React.FC = () => {
  const { franchise, purchaseStoreSku, triggerRewardedAd } = useGame();
  if (!franchise) return null;

  const adsLeft = Math.max(0, franchise.daily.maxAdsPerDay - franchise.daily.adsWatchedToday);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
            Fair Free-to-Play Economy · Google Play Billing & AdMob Ready
          </p>
          <h2 className="font-display text-2xl font-extrabold uppercase text-white">
            Club Store & Partner Rewards
          </h2>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-950/30 px-3 py-1.5 font-mono-num font-bold text-amber-300">
            <Coins className="h-4 w-4" />
            {franchise.tokens} Club Tokens
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 font-mono-num text-slate-300">
            <Tv className="h-3.5 w-3.5 text-sky-400" />
            Ads Today: {adsLeft}/{franchise.daily.maxAdsPerDay}
          </span>
        </div>
      </div>

      {/* Free Opt-In Rewarded Broadcast Desk */}
      <section className="surface-card rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-xl font-bold uppercase text-white">
              Free Opt-In Rewarded Broadcasts
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">Player-initiated only · Never interrupts matches</span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            disabled={adsLeft === 0}
            onClick={() =>
              triggerRewardedAd('energy_refill', 'Recharge Match Energy', '+2 Match Energy')
            }
            className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-sky-500/60 disabled:opacity-40"
          >
            <BatteryCharging className="h-5 w-5 text-sky-400" />
            <span className="text-xs font-bold text-white">Match Energy Boost</span>
            <span className="text-[11px] text-emerald-300">Watch Ad → +2 Energy</span>
          </button>

          <button
            type="button"
            disabled={adsLeft === 0}
            onClick={() =>
              triggerRewardedAd('free_tokens', 'Free Club Tokens', '+8 Club Tokens')
            }
            className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-amber-500/60 disabled:opacity-40"
          >
            <Coins className="h-5 w-5 text-amber-400" />
            <span className="text-xs font-bold text-white">Daily Token Drop</span>
            <span className="text-[11px] text-emerald-300">Watch Ad → +8 Tokens</span>
          </button>

          <button
            type="button"
            disabled={adsLeft === 0}
            onClick={() =>
              triggerRewardedAd(
                'sponsor_double',
                'Sponsor Bonus Broadcast',
                `+${formatCurrency(franchise.sponsor.payoutPerClaim, true)} Treasury`
              )
            }
            className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-emerald-500/60 disabled:opacity-40"
          >
            <Sparkles className="h-5 w-5 text-emerald-400" />
            <span className="text-xs font-bold text-white">Sponsor Cash Bonus</span>
            <span className="text-[11px] text-emerald-300">
              Watch Ad → +{formatCurrency(franchise.sponsor.payoutPerClaim, true)}
            </span>
          </button>

          <button
            type="button"
            disabled={adsLeft === 0}
            onClick={() =>
              triggerRewardedAd('free_scout', 'Free Transfer Market Scout', 'Instant Market Refresh')
            }
            className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-left transition hover:border-cyan-500/60 disabled:opacity-40"
          >
            <RefreshCw className="h-5 w-5 text-cyan-400" />
            <span className="text-xs font-bold text-white">Free Scout Refresh</span>
            <span className="text-[11px] text-emerald-300">Watch Ad → Fresh Targets</span>
          </button>
        </div>
      </section>

      {/* VIP Pass + Token Packs + Bundles + 3D Stadium Themes */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {STORE_PRODUCTS.map((item) => {
          const isVipActive = item.sku === 'vip_chairman_monthly' && franchise.vip.active;
          const isThemeEquipped =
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
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                        item.category === 'vip'
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          : 'border-slate-700 bg-slate-900 text-sky-400'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">{item.title}</h4>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400">
                        {item.category}
                      </span>
                    </div>
                  </div>

                  {item.badge && (
                    <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                      {item.badge}
                    </span>
                  )}
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-300">{item.subtitle}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3">
                <span className="text-[10px] text-slate-500">
                  {item.priceLabel.includes('€') ? 'Play Billing Sandbox Preview' : 'In-Game Token Exchange'}
                </span>

                <button
                  type="button"
                  disabled={isVipActive || isThemeEquipped}
                  onClick={() => purchaseStoreSku(item.sku)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    isVipActive || isThemeEquipped
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : item.category === 'vip'
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                  }`}
                >
                  {isVipActive || isThemeEquipped ? (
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
