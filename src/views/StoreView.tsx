import React, { useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  Gift,
  HeartPulse,
  Lock,
  Palette,
  Play,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Target,
  Tv,
  UserPlus,
  Vault,
  X,
  Zap,
} from 'lucide-react';
import { useGame } from '../context/GameContext';
import { getSportConfig } from '../data/sports';
import {
  createInitialSeasonPass,
  getDynastyRank,
  getSeasonPassBonusVaultInfo,
  SEASON_PASS_MAX_XP,
  SEASON_PASS_TIERS,
} from '../engine/clubOps';
import {
  DAILY_AD_MILESTONES,
  getAdCardRemainingClaims,
  getCampusWarChestTreasury,
  getRemainingSeasonOfferClaims,
  isCosmeticEquipped,
  isCosmeticOwned,
  MAX_AD_CLAIMS_PER_CARD,
  STORE_PRODUCTS,
  type StoreProduct,
} from '../engine/retention';
import type { RewardedAdType, SportId, StoreSkuId } from '../types/game';
import { formatCurrency } from '../utils/format';

type StoreSubTab = 'pass' | 'store' | 'broadcasts';
type StoreSectionFilter = 'all' | 'club_store' | 'token_boutique';

type PendingContractChoice =
  | {
      kind: 'pass';
      tier: number;
      title: string;
      potRangeLabel: string;
      guaranteeTrait: boolean;
      priceNote: string;
    }
  | {
      kind: 'sku';
      sku: StoreSkuId;
      title: string;
      potRangeLabel: string;
      guaranteeTrait: boolean;
      priceNote: string;
    };

export const StoreView: React.FC = () => {
  const {
    franchise,
    purchaseStoreSku,
    claimPassTier,
    claimPassBonusVault,
    triggerRewardedAd,
    claimAdMilestone,
  } = useGame();
  const [subTab, setSubTab] = useState<StoreSubTab>('pass');
  const [storeFilter, setStoreFilter] = useState<StoreSectionFilter>('all');
  const [pendingContract, setPendingContract] = useState<PendingContractChoice | null>(null);
  const [selectedDivision, setSelectedDivision] = useState<SportId>('football');
  const passTrackRef = useRef<HTMLDivElement | null>(null);
  const tierRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const clubStoreItems = useMemo(
    () => STORE_PRODUCTS.filter((p) => p.currency === 'eur'),
    []
  );
  const tokenBoutiqueItems = useMemo(
    () => STORE_PRODUCTS.filter((p) => p.currency === 'tokens'),
    []
  );

  if (!franchise) return null;

  const adsClaimed = franchise.daily.adsWatchedToday;
  const maxAds = franchise.daily.maxAdsPerDay;
  const adsLeft = Math.max(0, maxAds - adsClaimed);
  const pass = franchise.seasonPass ?? createInitialSeasonPass();
  const bonusVault = getSeasonPassBonusVaultInfo(pass);
  const dynastyTier = Math.max(1, getDynastyRank(franchise).current.tier);
  const warChestCash = getCampusWarChestTreasury(franchise);

  // Current active tier for "Jump to Current Tier"
  const currentTierNumber = (() => {
    for (const t of SEASON_PASS_TIERS) {
      const unlocked = pass.xp >= t.xpRequired;
      const freePending = unlocked && !pass.claimedFreeTiers.includes(t.tier);
      const premPending = unlocked && pass.premiumUnlocked && !pass.claimedPremiumTiers.includes(t.tier);
      if (freePending || premPending) return t.tier;
    }
    const nextLocked = SEASON_PASS_TIERS.find((t) => pass.xp < t.xpRequired);
    return nextLocked ? nextLocked.tier : SEASON_PASS_TIERS[SEASON_PASS_TIERS.length - 1].tier;
  })();

  const jumpToCurrentTier = () => {
    const node = tierRefs.current[currentTierNumber];
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  };

  const scrollPassTrack = (direction: -1 | 1) => {
    const el = passTrackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 380, behavior: 'smooth' });
  };

  const openDivisionPicker = (choice: PendingContractChoice) => {
    setSelectedDivision(franchise.activeSportId);
    setPendingContract(choice);
  };

  const confirmDivisionChoice = () => {
    if (!pendingContract) return;
    const sportId = selectedDivision;
    const choice = pendingContract;
    setPendingContract(null);
    if (choice.kind === 'pass') {
      claimPassTier(choice.tier, 'premium', sportId);
    } else {
      purchaseStoreSku(choice.sku, sportId);
    }
  };

  const renderStoreCard = (item: StoreProduct) => {
    const isTokenItem = item.currency === 'tokens';
    const isSeasonCapped =
      item.sku === 'prodigy_academy_contract' || item.sku === 'elite_youth_trialist';
    const capInfo = isSeasonCapped
      ? getRemainingSeasonOfferClaims(
          franchise,
          item.sku as 'prodigy_academy_contract' | 'elite_youth_trialist'
        )
      : null;
    const capExhausted = Boolean(capInfo && capInfo.remaining <= 0);

    const isCosmetic = Boolean(item.isCosmeticToggle);
    const cosmeticOwned = isCosmetic && isCosmeticOwned(franchise, item.sku);
    const cosmeticEquipped = isCosmetic && isCosmeticEquipped(franchise, item.sku);

    const isOneTimeOwned =
      (item.sku === 'vip_chairman_monthly' && franchise.vip.active) ||
      (item.sku === 'season_pass_premium' && pass.premiumUnlocked) ||
      (item.sku === 'club_identity_cosmetics' && Boolean(franchise.vip.cosmeticsUnlocked));

    const cannotAffordTokens =
      isTokenItem && !cosmeticOwned && typeof item.tokenCost === 'number' && franchise.tokens < item.tokenCost;

    const disabled = isOneTimeOwned || capExhausted || cannotAffordTokens;

    const Icon =
      item.category === 'vip'
        ? Crown
        : item.category === 'prospects'
          ? UserPlus
          : item.category === 'tokens'
            ? Coins
            : item.category === 'cosmetics'
              ? Palette
              : ShoppingBag;

    const subtitleText =
      item.sku === 'bundle_campus_starter'
        ? `+${formatCurrency(warChestCash, true)} Treasury (Dynasty Tier ${dynastyTier}) + 200 Club Tokens + 1× 24h Campus Rush + Full Match Energy`
        : item.subtitle;

    const handleCardClick = () => {
      if (disabled) return;
      if (item.requiresSportChoice) {
        openDivisionPicker({
          kind: 'sku',
          sku: item.sku,
          title: item.title,
          potRangeLabel: '86–92 POT',
          guaranteeTrait: true,
          priceNote: item.priceLabel,
        });
        return;
      }
      purchaseStoreSku(item.sku);
    };

    return (
      <div
        key={item.sku}
        className={`surface-card flex flex-col justify-between rounded-2xl p-3 transition ${
          capExhausted
            ? 'border-slate-800/70 opacity-60'
            : isTokenItem
              ? 'border-amber-500/35 bg-gradient-to-b from-slate-900/95 to-amber-950/15'
              : item.category === 'vip' || item.category === 'prospects'
                ? 'border-sky-400/45 bg-gradient-to-b from-slate-900/95 to-sky-950/20'
                : ''
        }`}
      >
        <div>
          <div className="flex items-start justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                  isTokenItem
                    ? 'border-amber-500/45 bg-amber-500/15 text-amber-300'
                    : item.category === 'vip'
                      ? 'border-amber-400/45 bg-amber-500/15 text-amber-300'
                      : 'border-sky-500/35 bg-sky-950/50 text-sky-300'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h4 className="truncate text-xs font-bold text-white">{item.title}</h4>
                <div className="flex items-center gap-1.5 text-[9px] uppercase tracking-wider text-slate-400">
                  <span>{item.category}</span>
                  {capInfo && (
                    <span
                      className={`font-mono-num font-bold ${
                        capExhausted ? 'text-slate-500' : 'text-emerald-300'
                      }`}
                    >
                      · {capInfo.remaining}/{capInfo.limit} Left
                    </span>
                  )}
                </div>
              </div>
            </div>
            {item.badge && (
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[8px] font-bold uppercase ${
                  isTokenItem
                    ? 'bg-amber-400/20 text-amber-200'
                    : 'bg-sky-400/20 text-sky-200'
                }`}
              >
                {item.badge}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-slate-200">{subtitleText}</p>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
              isTokenItem ? 'text-amber-300/90' : 'text-sky-300/90'
            }`}
          >
            {isTokenItem ? (
              <>
                <Coins className="h-3 w-3" />
                <span>Club Tokens</span>
              </>
            ) : (
              <span>Play Billing</span>
            )}
          </span>

          <button
            type="button"
            disabled={disabled}
            onClick={handleCardClick}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
              isOneTimeOwned
                ? 'bg-emerald-500/20 text-emerald-300'
                : capExhausted
                  ? 'bg-slate-800 text-slate-400'
                  : cosmeticEquipped
                    ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                    : cosmeticOwned
                      ? 'border border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      : isTokenItem
                        ? 'border border-amber-400/60 bg-slate-950 text-amber-300 hover:bg-amber-400 hover:text-slate-950 disabled:opacity-40'
                        : item.category === 'vip'
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
            }`}
          >
            {isOneTimeOwned ? (
              <>
                <CheckCircle2 className="h-3 w-3" />
                <span>Active</span>
              </>
            ) : capExhausted ? (
              <span>Claimed This Season</span>
            ) : cosmeticEquipped ? (
              <>
                <CheckCircle2 className="h-3 w-3" />
                <span>Equipped</span>
              </>
            ) : cosmeticOwned ? (
              <span>Owned · Equip</span>
            ) : isTokenItem ? (
              <>
                <Coins className="h-3 w-3" />
                <span>{item.priceLabel}</span>
              </>
            ) : (
              <span>{item.priceLabel}</span>
            )}
          </button>
        </div>
      </div>
    );
  };

  const broadcastCards: {
    type: RewardedAdType;
    title: string;
    rewardTitle: string;
    rewardDetail: string;
    icon: React.FC<{ className?: string }>;
    accentClass: string;
    borderHoverClass: string;
  }[] = [
    {
      type: 'rest_pack_bundle',
      title: 'Condition Kits',
      rewardTitle: 'Free Recovery & Morale Supplies',
      rewardDetail: '+3 Recovery / +2 Morale',
      icon: HeartPulse,
      accentClass: 'text-emerald-400',
      borderHoverClass: 'hover:border-emerald-400',
    },
    {
      type: 'energy_refill',
      title: 'Match Energy',
      rewardTitle: 'Recharge Match Energy',
      rewardDetail: '+2 Match Energy',
      icon: BatteryCharging,
      accentClass: 'text-sky-400',
      borderHoverClass: 'hover:border-sky-400',
    },
    {
      type: 'free_tokens',
      title: 'Token Drop',
      rewardTitle: 'Free Club Tokens',
      rewardDetail: '+8 Club Tokens',
      icon: Coins,
      accentClass: 'text-amber-400',
      borderHoverClass: 'hover:border-amber-400',
    },
    {
      type: 'sponsor_double',
      title: 'Sponsor Cash',
      rewardTitle: 'Sponsor Bonus Broadcast',
      rewardDetail: `+${formatCurrency(franchise.sponsor.payoutPerClaim, true)}`,
      icon: Sparkles,
      accentClass: 'text-emerald-400',
      borderHoverClass: 'hover:border-emerald-400',
    },
    {
      type: 'free_scout',
      title: 'Free Scout',
      rewardTitle: 'Free Transfer Market Scout',
      rewardDetail: 'Refresh Market',
      icon: RefreshCw,
      accentClass: 'text-cyan-400',
      borderHoverClass: 'hover:border-cyan-400',
    },
  ];

  const claimedMilestones = franchise.daily.claimedAdMilestones ?? [];

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden">
      {/* Compact Sub-Page Switcher & Balances */}
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-1.5">
        <div className="flex items-center gap-1.5 text-[11px]">
          {([
            { id: 'pass', label: `Season Pass (${pass.xp} XP)`, icon: Crown },
            { id: 'store', label: 'Club Store', icon: ShoppingBag },
            { id: 'broadcasts', label: `Free Ads (${adsLeft} Left)`, icon: Gift },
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
          <span className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono-num text-slate-200 sm:inline-flex">
            <Tv className="h-3.5 w-3.5 text-sky-400" />
            <span>{`${adsLeft} Left Today`}</span>
          </span>
        </div>
      </div>

      {/* SUB-PAGE 1: PRESIDENT'S ROAD — 12-TIER SEASON PASS + BONUS VAULT */}
      {subTab === 'pass' && (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between gap-1.5 overflow-hidden rounded-2xl border-amber-500/40 p-2.5">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5">
            <div>
              <p className="text-[9.5px] font-bold uppercase leading-none tracking-wider text-amber-400">
                {`Season ${pass.seasonNumber} · ${pass.xp.toLocaleString()} / ${SEASON_PASS_MAX_XP.toLocaleString()} XP · 12 Tiers`}
              </p>
              <h2 className="mt-0.5 font-display text-sm font-extrabold uppercase leading-tight text-white sm:text-base">
                President’s Road (Free + Premium Track)
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="inline-flex items-center overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/90">
                <button
                  type="button"
                  onClick={() => scrollPassTrack(-1)}
                  className="p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                  aria-label="Scroll Season Pass left"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={jumpToCurrentTier}
                  className="inline-flex items-center gap-1 border-x border-slate-700/80 bg-sky-950/50 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-900/60"
                >
                  <Target className="h-3 w-3" />
                  <span>{`Tier ${currentTierNumber}`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollPassTrack(1)}
                  className="p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                  aria-label="Scroll Season Pass right"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {!pass.premiumUnlocked ? (
                <button
                  type="button"
                  onClick={() => purchaseStoreSku('season_pass_premium')}
                  className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-2.5 py-1 text-[10.5px] font-bold text-slate-950 hover:bg-amber-300"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>Unlock Premium Pass (€7.99)</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 px-2.5 py-1 text-[10.5px] font-bold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Premium Pass Active</span>
                </span>
              )}
            </div>
          </div>

          {/* Horizontal Scrollable 12-Tier Track (Uniform Fixed-Height Cards — Zero Bottom Clipping) */}
          <div
            ref={passTrackRef}
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && passTrackRef.current) {
                passTrackRef.current.scrollLeft += e.deltaY;
              }
            }}
            className="fm-scroll-x flex min-h-0 flex-1 items-stretch gap-2 pb-1"
          >
            {SEASON_PASS_TIERS.map((t) => {
              const unlocked = pass.xp >= t.xpRequired;
              const freeClaimed = pass.claimedFreeTiers.includes(t.tier);
              const premClaimed = pass.claimedPremiumTiers.includes(t.tier);
              const isCurrent = t.tier === currentTierNumber;
              const isHeadline = Boolean(t.premiumProspectContract || t.premiumCrestFrame);

              return (
                <div
                  key={t.tier}
                  ref={(el) => {
                    tierRefs.current[t.tier] = el;
                  }}
                  className={`flex h-full min-h-0 w-[196px] shrink-0 flex-col justify-between gap-1.5 overflow-hidden rounded-xl border p-2 text-xs transition sm:w-[208px] ${
                    isCurrent
                      ? 'border-amber-400/80 bg-slate-900 shadow-lg shadow-amber-500/10'
                      : unlocked
                        ? 'border-sky-500/45 bg-slate-900/90'
                        : 'border-slate-800 bg-slate-950/65 opacity-80'
                  }`}
                >
                  <div className="flex shrink-0 items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-xs font-bold uppercase leading-none text-white sm:text-sm">
                        {`Tier ${t.tier}`}
                      </span>
                      {isCurrent && (
                        <span className="rounded bg-amber-400/20 px-1 py-0.5 text-[8px] font-extrabold uppercase leading-none text-amber-300">
                          Now
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-[9.5px] leading-none text-slate-300">
                      {t.xpRequired.toLocaleString()} XP
                    </span>
                  </div>

                  {/* Free Track Cell */}
                  <div className="flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-lg border border-slate-800 bg-slate-950/85 px-2 py-1.5">
                    <div className="min-w-0">
                      <p className="text-[8.5px] font-bold uppercase leading-none text-slate-400">Free</p>
                      <p
                        title={t.freeLabel}
                        className="mt-1 truncate text-[10.5px] font-semibold leading-tight text-slate-100"
                      >
                        {t.freeLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!unlocked || freeClaimed}
                      onClick={() => claimPassTier(t.tier, 'free')}
                      className="mt-1 w-full shrink-0 rounded bg-emerald-500/25 py-1 text-[9.5px] font-bold leading-none text-emerald-300 hover:bg-emerald-500/35 disabled:opacity-35"
                    >
                      {freeClaimed ? 'Claimed' : unlocked ? 'Claim' : 'Locked'}
                    </button>
                  </div>

                  {/* Premium Track Cell */}
                  <div
                    className={`flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-lg border px-2 py-1.5 ${
                      isHeadline
                        ? 'border-amber-400/60 bg-gradient-to-b from-amber-950/45 to-slate-950/80'
                        : 'border-amber-500/30 bg-amber-950/20'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[8.5px] font-bold uppercase leading-none text-amber-300">
                        {!pass.premiumUnlocked && <Lock className="h-2.5 w-2.5 shrink-0" />}
                        <span className="truncate">
                          {t.premiumProspectContract ? 'Premium · High-POT' : 'Premium'}
                        </span>
                      </p>
                      <p
                        title={t.premiumLabel}
                        className="mt-1 truncate text-[10.5px] font-semibold leading-tight text-amber-100"
                      >
                        {t.premiumLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!unlocked || !pass.premiumUnlocked || premClaimed}
                      onClick={() => {
                        if (t.premiumProspectContract) {
                          openDivisionPicker({
                            kind: 'pass',
                            tier: t.tier,
                            title: t.premiumProspectContract.label,
                            potRangeLabel: `${t.premiumProspectContract.potMin}–${t.premiumProspectContract.potMax} POT`,
                            guaranteeTrait: t.premiumProspectContract.guaranteeTrait,
                            priceNote: `Tier ${t.tier} Premium`,
                          });
                        } else {
                          claimPassTier(t.tier, 'premium');
                        }
                      }}
                      className="mt-1 w-full shrink-0 rounded bg-amber-400 py-1 text-[9.5px] font-bold leading-none text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-400"
                    >
                      {premClaimed
                        ? 'Claimed'
                        : !pass.premiumUnlocked
                          ? 'Premium Pass'
                          : unlocked
                            ? t.premiumProspectContract
                              ? 'Choose Sport'
                              : 'Claim'
                            : 'Locked'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Compact Overflow Bonus Vault Bar */}
          <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-slate-950/85 px-2.5 py-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300">
                <Vault className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="truncate font-bold text-white">
                    Bonus Vault{' '}
                    <span className="font-normal text-slate-400">
                      (+500 XP past 4,500 · ×{bonusVault.claimedCount})
                    </span>
                  </span>
                  <span className="shrink-0 font-mono-num text-[10px] font-bold text-amber-300">
                    Next: {bonusVault.nextRewardLabel}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all"
                      style={{
                        width: `${Math.min(100, Math.round((bonusVault.progressInStep / bonusVault.stepXp) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="shrink-0 font-mono-num text-[9.5px] text-slate-400">
                    {pass.xp < SEASON_PASS_MAX_XP
                      ? `${pass.xp.toLocaleString()}/${SEASON_PASS_MAX_XP.toLocaleString()} XP`
                      : `${bonusVault.progressInStep}/${bonusVault.stepXp} XP`}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={bonusVault.availableCount <= 0}
              onClick={claimPassBonusVault}
              className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[10.5px] font-bold transition ${
                bonusVault.availableCount > 0
                  ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {bonusVault.availableCount > 0
                ? `Claim Vault (${bonusVault.availableCount})`
                : `Unlocks at ${bonusVault.nextVaultXp.toLocaleString()} XP`}
            </button>
          </div>
        </section>
      )}

      {/* SUB-PAGE 2: CLUB STORE (Play Billing) & TOKEN BOUTIQUE (Club Tokens) */}
      {subTab === 'store' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
          {/* Clean Section Filter Pills + Subtle Fair-Play Footer/Header Note */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-1.5">
            <div className="flex items-center gap-1.5 text-[11px]">
              {([
                { id: 'all', label: 'All Sections' },
                { id: 'club_store', label: 'Club Store (Play Billing €)' },
                { id: 'token_boutique', label: 'Token Boutique (Club Tokens)' },
              ] as const).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  data-sfx="tab"
                  onClick={() => setStoreFilter(pill.id)}
                  className={`rounded-lg px-2.5 py-1 font-bold transition ${
                    storeFilter === pill.id
                      ? pill.id === 'token_boutique'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300/90">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Fair Play · All Potential Tiers Earnable Free</span>
            </span>
          </div>

          <div className="fm-scroll-pane min-h-0 flex-1 space-y-3 pr-1">
            {(storeFilter === 'all' || storeFilter === 'club_store') && (
              <section className="space-y-2">
                <div className="flex items-center justify-between rounded-xl border border-sky-500/30 bg-sky-950/30 px-3 py-1.5">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="h-4 w-4 text-sky-400" />
                    <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-white">
                      CLUB STORE
                    </h3>
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-200">
                      Play Billing · EUR
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-300">
                    Passes, bundles, cosmetics &amp; Token packs
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                  {clubStoreItems.map(renderStoreCard)}
                </div>
              </section>
            )}

            {(storeFilter === 'all' || storeFilter === 'token_boutique') && (
              <section className="space-y-2">
                <div className="flex items-center justify-between rounded-xl border border-amber-500/35 bg-amber-950/25 px-3 py-1.5">
                  <div className="flex items-center gap-2">
                    <Coins className="h-4 w-4 text-amber-400" />
                    <h3 className="font-display text-sm font-extrabold uppercase tracking-wide text-amber-200">
                      TOKEN BOUTIQUE
                    </h3>
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-200">
                      Club Tokens · Free Currency
                    </span>
                  </div>
                  <span className="text-[10px] text-amber-100/80">
                    Youth Trialists, Matchday Kits &amp; 3D Cosmetics
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                  {tokenBoutiqueItems.map(renderStoreCard)}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* SUB-PAGE 3: FREE OPT-IN REWARDED BROADCASTS + DAILY MILESTONES */}
      {subTab === 'broadcasts' && (
        <section className="surface-card flex min-h-0 flex-1 flex-col justify-between gap-2 overflow-hidden rounded-2xl p-2.5">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-emerald-400" />
              <h3 className="font-display text-sm font-bold uppercase text-white sm:text-base">
                Free Opt-In Rewarded Broadcasts
              </h3>
              {franchise.vip.active && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  <Zap className="h-3 w-3" />
                  <span>VIP Instant Claim Active</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-lg border border-emerald-500/35 bg-emerald-950/35 px-2 py-0.5 font-mono-num text-[11px] font-bold text-emerald-300">
                {`${adsLeft} Left Today`}
              </span>
              <span className="hidden text-[11px] text-slate-400 md:inline">
                Zero forced pop-ups · Max 2/day per reward
              </span>
            </div>
          </div>

          {/* 5 Uniform Fixed-Height Reward Cards (Zero Scrolling) */}
          <div className="grid min-h-0 flex-1 grid-cols-5 gap-2 overflow-hidden">
            {broadcastCards.map((card) => {
              const Icon = card.icon;
              const cardLeft = getAdCardRemainingClaims(franchise, card.type);
              const isExhausted = cardLeft <= 0 || adsLeft <= 0;
              return (
                <div
                  key={card.type}
                  className={`flex min-h-0 min-w-0 flex-col items-center justify-between gap-1 overflow-hidden rounded-xl border p-2 text-center transition ${
                    isExhausted
                      ? 'border-slate-800/80 bg-slate-950/50 opacity-60'
                      : `border-slate-800 bg-slate-950/80 ${card.borderHoverClass}`
                  }`}
                >
                  <div className="flex w-full shrink-0 items-center justify-between gap-1">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-slate-300">
                      {`${cardLeft}/${MAX_AD_CLAIMS_PER_CARD} Left`}
                    </span>
                    {franchise.vip.active && !isExhausted && (
                      <Crown className="h-3 w-3 shrink-0 text-amber-400" />
                    )}
                  </div>

                  <div className="flex w-full min-w-0 flex-col items-center gap-0.5">
                    <Icon className={`h-5 w-5 shrink-0 ${card.accentClass}`} />
                    <span className="w-full truncate text-[11px] font-bold leading-tight text-white">
                      {card.title}
                    </span>
                    <span
                      title={card.rewardDetail}
                      className="w-full truncate text-[9.5px] font-semibold leading-tight text-emerald-300"
                    >
                      {card.rewardDetail}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isExhausted}
                    onClick={() =>
                      triggerRewardedAd(card.type, card.rewardTitle, card.rewardDetail)
                    }
                    className={`inline-flex w-full shrink-0 items-center justify-center gap-1 rounded-lg py-1 text-[10px] font-bold transition ${
                      isExhausted
                        ? 'bg-slate-800 text-slate-400'
                        : franchise.vip.active
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    }`}
                  >
                    {isExhausted ? (
                      <span className="truncate">Limit Reached</span>
                    ) : franchise.vip.active ? (
                      <>
                        <Zap className="h-3 w-3 shrink-0" />
                        <span className="truncate">Instant Claim (VIP)</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 shrink-0 fill-current" />
                        <span className="truncate">Watch Ad</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Daily Broadcast Milestones Panel */}
          <div className="shrink-0 rounded-xl border border-slate-800 bg-slate-950/90 p-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-display text-xs font-extrabold uppercase tracking-wide text-white sm:text-sm">
                Daily Broadcast Milestones
              </span>
              <span className="font-mono-num text-[11px] font-bold text-emerald-300">
                {`${adsClaimed} / ${maxAds} Claimed Today`}
              </span>
            </div>

            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-400 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.round((adsClaimed / maxAds) * 100))}%` }}
              />
            </div>

            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {DAILY_AD_MILESTONES.map((m) => {
                const unlocked = adsClaimed >= m.threshold;
                const claimed = claimedMilestones.includes(m.threshold);
                return (
                  <div
                    key={m.threshold}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${
                      claimed
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : unlocked
                          ? 'border-amber-400/60 bg-amber-950/25'
                          : 'border-slate-800 bg-slate-900/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-mono-num text-[9px] font-bold uppercase text-slate-400">
                        {`${m.threshold} Claimed`}
                      </p>
                      <p className="truncate font-bold text-white">{m.label}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!unlocked || claimed}
                      onClick={() => claimAdMilestone(m.threshold)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${
                        claimed
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : unlocked
                            ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                            : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {claimed ? 'Claimed' : unlocked ? 'Claim' : 'Locked'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* SELECT DIVISION MODAL (High-POT Prospect Contracts — Zero Native <select>) */}
      {pendingContract && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Select Division for U19 Prospect Contract"
        >
          <div className="surface-card flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border-amber-400/45 shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/95 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-amber-400" />
                <div>
                  <h3 className="font-display text-sm font-extrabold uppercase text-white">
                    Select Division · {pendingContract.title}
                  </h3>
                  <p className="text-[10px] text-amber-300">
                    U19 at division OVR · Guaranteed {pendingContract.potRangeLabel}
                    {pendingContract.guaranteeTrait ? ' + 1 Athlete Trait' : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingContract(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close division selector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="fm-scroll-pane grid min-h-0 flex-1 grid-cols-2 gap-2 p-3">
              {franchise.unlockedSports.map((sportId) => {
                const cfg = getSportConfig(sportId);
                const div = franchise.sports[sportId];
                const squadCount = div?.roster.length ?? 0;
                const avgOvr =
                  div && div.roster.length > 0
                    ? Math.round(
                        div.roster.reduce((sum, a) => sum + a.overall, 0) / div.roster.length
                      )
                    : 58;
                const isFull = squadCount >= cfg.maxSquadSize;
                const isSelected = selectedDivision === sportId;

                return (
                  <button
                    key={sportId}
                    type="button"
                    disabled={isFull}
                    onClick={() => setSelectedDivision(sportId)}
                    className={`flex items-center justify-between rounded-xl border p-2.5 text-left transition ${
                      isFull
                        ? 'border-slate-800 bg-slate-950/40 opacity-50'
                        : isSelected
                          ? 'border-amber-400 bg-amber-950/35'
                          : 'border-slate-800 bg-slate-900/80 hover:border-sky-400/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: cfg.accentColor }}
                        />
                        <span className="truncate text-xs font-bold text-white">
                          {cfg.shortName}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono-num text-[10px] text-slate-300">
                        {`Squad ${squadCount}/${cfg.maxSquadSize} · Avg ${avgOvr} OVR`}
                      </p>
                    </div>
                    {isFull ? (
                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">
                        Full
                      </span>
                    ) : isSelected ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-400" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/90 px-4 py-2.5">
              <span className="text-[11px] font-semibold text-slate-300">
                {pendingContract.priceNote} · Launches 3D Signing Reveal
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingContract(null)}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    (franchise.sports[selectedDivision]?.roster.length ?? 0) >=
                    getSportConfig(selectedDivision).maxSquadSize
                  }
                  onClick={confirmDivisionChoice}
                  className="rounded-xl bg-amber-400 px-4 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-40"
                >
                  Sign U19 Prospect
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
