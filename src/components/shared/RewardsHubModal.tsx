import React, { useState } from 'react';
import { Flame, Gift, Sparkles, Tv, X } from 'lucide-react';
import { canClaimSponsor, SPONSOR_TIERS } from '../../engine/economy';
import { canPlayFreeDrawFrenzy, type DrawFrenzyStash } from '../../engine/miniEvent';
import type { FranchiseState } from '../../types/game';
import { formatCountdown, formatCurrency } from '../../utils/format';
import { DrawFrenzyModal } from './DrawFrenzyModal';
import { SponsorLogo } from './SponsorLogo';

export type RewardsHubTab = 'daily' | 'quests' | 'draw';

interface RewardsHubModalProps {
  franchise: FranchiseState;
  now: number;
  initialTab?: RewardsHubTab;
  onClaimDailyLogin: () => void;
  onClaimQuest: (questId: string) => void;
  onClaimSponsor: () => void;
  onTriggerSponsorAd: () => void;
  onCollectDrawFrenzy: (
    stash: DrawFrenzyStash,
    opts?: { spentExtraTicketTokens?: number; spentRescueTokens?: number }
  ) => void;
  onClose: () => void;
}

export const RewardsHubModal: React.FC<RewardsHubModalProps> = ({
  franchise,
  now,
  initialTab,
  onClaimDailyLogin,
  onClaimQuest,
  onClaimSponsor,
  onTriggerSponsorAd,
  onCollectDrawFrenzy,
  onClose,
}) => {
  const questsList = franchise.daily?.quests ?? [];
  const claimableQuests = questsList.filter((q) => !q.claimed && q.progress >= q.target).length;
  const dailyReady = !franchise.daily.loginClaimed;
  const drawFree = canPlayFreeDrawFrenzy(franchise, now);

  const [tab, setTab] = useState<RewardsHubTab>(
    () => initialTab ?? (dailyReady ? 'daily' : claimableQuests > 0 ? 'quests' : drawFree ? 'draw' : 'daily')
  );

  const sponsorReady = canClaimSponsor(franchise.sponsor, now);
  const sponsorCountdown = Math.max(0, franchise.sponsor.nextClaimAt - now);
  const nextSponsorTier = SPONSOR_TIERS[franchise.sponsor.tierIndex + 1];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-2.5 sm:p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Club Rewards Hub"
    >
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-b from-[#132242] to-[#091326] shadow-2xl">
        {/* Modal Header + Clean 3-Tab Segmented Switcher */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
              <Gift className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-amber-400">
                Daily Club Rewards
              </p>
              <h2 className="font-display text-lg font-extrabold uppercase leading-none text-white sm:text-xl">
                Rewards Vault
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950 p-0.5">
            {(
              [
                {
                  id: 'daily' as const,
                  label: 'Daily Gift',
                  icon: Gift,
                  badge: dailyReady ? 1 : 0,
                },
                {
                  id: 'quests' as const,
                  label: 'Quests',
                  icon: Flame,
                  badge: claimableQuests,
                },
                {
                  id: 'draw' as const,
                  label: 'Draw Vault',
                  icon: Sparkles,
                  badge: drawFree ? 1 : 0,
                },
              ]
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-sfx="tab"
                  onClick={() => setTab(item.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                    active
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
            aria-label="Close Rewards Vault"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* TAB 1: DAILY GIFT + PRINCIPAL SPONSOR */}
        {tab === 'daily' && (
          <div className="fm-scroll-pane grid min-h-0 flex-1 grid-cols-1 gap-3 p-3.5 sm:grid-cols-2">
            <section className="flex flex-col justify-between gap-3 rounded-xl border border-amber-400/35 bg-[#0b1730] p-3.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                    <Gift className="h-4 w-4" />
                    Daily Login Streak
                  </span>
                  <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-mono-num text-[11px] font-black text-amber-200">
                    Day {franchise.daily.streak}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  Check in every day to grow your streak bonus — earning escalating Club Cash, Tokens, and Season Pass XP.
                </p>

                <div className="mt-3 grid grid-cols-7 gap-1">
                  {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                    const currentDay = ((franchise.daily.streak - 1) % 7) + 1;
                    const claimed = day < currentDay || (day === currentDay && franchise.daily.loginClaimed);
                    const isToday = day === currentDay && !franchise.daily.loginClaimed;
                    return (
                      <div
                        key={day}
                        className={`flex flex-col items-center justify-center rounded-lg border py-1.5 text-center ${
                          isToday
                            ? 'border-amber-300 bg-amber-400/25 text-white ring-1 ring-amber-300'
                            : claimed
                              ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                              : 'border-slate-800 bg-slate-950/75 text-slate-400'
                        }`}
                      >
                        <span className="text-[8.5px] font-bold uppercase">D{day}</span>
                        <span className="mt-0.5 font-mono-num text-[10px] font-black">
                          {claimed ? '✓' : day === 7 ? '★' : `+${day}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={franchise.daily.loginClaimed}
                onClick={onClaimDailyLogin}
                className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black uppercase transition ${
                  franchise.daily.loginClaimed
                    ? 'border border-slate-700 bg-slate-900 text-slate-400'
                    : 'bg-amber-400 text-slate-950 shadow-lg hover:bg-amber-300'
                }`}
              >
                <Gift className="h-4 w-4" />
                <span>
                  {franchise.daily.loginClaimed
                    ? `Day ${franchise.daily.streak} Claimed Today`
                    : `Claim Day ${franchise.daily.streak} Gift`}
                </span>
              </button>
            </section>

            <section className="flex flex-col justify-between gap-3 rounded-xl border border-sky-400/25 bg-[#0b1730] p-3.5">
              <div>
                <div className="flex items-center gap-2.5">
                  <SponsorLogo
                    brandId={franchise.sponsor.brandId}
                    name={franchise.sponsor.name}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-amber-400">
                      Principal Sponsor
                      {franchise.sponsor.matchesRemaining !== undefined && (
                        <span className="ml-1 text-sky-300">
                          · {franchise.sponsor.matchesRemaining}M Left
                        </span>
                      )}
                    </p>
                    <h3 className="truncate font-display text-base font-extrabold uppercase text-white">
                      {franchise.sponsor.name}
                    </h3>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  {franchise.sponsor.tagline ?? SPONSOR_TIERS[franchise.sponsor.tierIndex]?.tagline}
                </p>
                <div className="mt-2 rounded-lg border border-sky-400/20 bg-slate-950/75 p-2.5 text-xs">
                  <p className="font-mono-num text-base font-extrabold text-emerald-300">
                    +{formatCurrency(franchise.sponsor.payoutPerClaim, true)} / Claim
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-300">
                    {nextSponsorTier
                      ? `Next Tier: ${nextSponsorTier.name} (${nextSponsorTier.minPrestige}P)`
                      : 'Max Global Sponsor'}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!sponsorReady}
                  onClick={onClaimSponsor}
                  className={`flex-1 rounded-xl py-2 text-xs font-extrabold ${
                    sponsorReady
                      ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                      : 'border border-slate-700 bg-slate-900 text-slate-300'
                  }`}
                >
                  {sponsorReady ? 'Claim Payout' : `Ready in ${formatCountdown(sponsorCountdown)}`}
                </button>
                <button
                  type="button"
                  onClick={onTriggerSponsorAd}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
                >
                  <Tv className="h-3.5 w-3.5" />
                  <span>2× Ad</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: DAILY QUESTS */}
        {tab === 'quests' && (
          <div className="fm-scroll-pane min-h-0 flex-1 space-y-2 p-3.5">
            {questsList.map((q) => {
              const done = q.progress >= q.target;
              const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
              return (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-sky-400/20 bg-[#0d1930] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-white">{q.title}</p>
                    <p className="mt-0.5 font-mono-num text-[10.5px] text-slate-300">
                      {Math.min(q.progress, q.target)}/{q.target} · +{formatCurrency(q.rewardCash, true)} · +{q.rewardTokens}T · +80 XP
                    </p>
                    <div className="mt-1.5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-slate-900">
                      <div
                        className={`h-full rounded-full ${done ? 'bg-emerald-400' : 'bg-sky-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!done || q.claimed}
                    onClick={() => onClaimQuest(q.id)}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-extrabold ${
                      q.claimed
                        ? 'bg-slate-900 text-slate-400'
                        : done
                          ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                          : 'border border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {q.claimed ? 'Done' : done ? 'Claim' : 'In Progress'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: DRAW VAULT (Embedded 8-Round Draw Frenzy Ladder) */}
        {tab === 'draw' && (
          <DrawFrenzyModal
            franchise={franchise}
            now={now}
            onCollect={onCollectDrawFrenzy}
            onClose={onClose}
            embedded
          />
        )}
      </div>
    </div>
  );
};
