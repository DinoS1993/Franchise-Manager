import React, { useEffect, useState } from 'react';
import { CheckCircle2, Crown, PlayCircle, Sparkles, Tv, X } from 'lucide-react';
import { useGame } from '../../context/GameContext';

/**
 * Simulated Opt-In Rewarded Video Ad Player (maps 1:1 to Google AdMob RewardedAd in Capacitor Android).
 * Always player-initiated — never interrupts gameplay unexpectedly.
 */
export const RewardedAdModal: React.FC = () => {
  const { pendingAd, completeRewardedAd, cancelRewardedAd } = useGame();
  const [secondsLeft, setSecondsLeft] = useState(5);

  useEffect(() => {
    if (!pendingAd) return;
    setSecondsLeft(5);
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [pendingAd]);

  if (!pendingAd) return null;

  const readyToClaim = secondsLeft === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Rewarded Sponsor Video"
    >
      <div className="surface-card flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Tv className="h-4 w-4" />
            <span>Rewarded Partner Broadcast</span>
          </div>
          <button
            type="button"
            onClick={cancelRewardedAd}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close ad preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="fm-scroll-pane min-h-0 flex-1 p-4 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-sky-500/35 bg-sky-950/50 text-sky-300">
            {readyToClaim ? (
              <CheckCircle2 className="h-9 w-9 text-emerald-400" />
            ) : (
              <PlayCircle className="h-9 w-9 animate-pulse text-sky-400" />
            )}
          </div>

          <h3 className="font-display text-2xl font-bold uppercase text-white">
            {pendingAd.title}
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            AdMob Rewarded SDK Slot · Preview Mode (connects to Android AdMob unit ID on build)
          </p>

          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-2.5 text-sm font-bold text-emerald-300">
            Reward: {pendingAd.rewardLabel}
          </div>

          {/* Countdown Bar */}
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-sky-400 transition-all duration-1000"
              style={{ width: `${((5 - secondsLeft) / 5) * 100}%` }}
            />
          </div>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={cancelRewardedAd}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!readyToClaim}
              onClick={completeRewardedAd}
              className={`flex-1 rounded-xl py-2.5 text-xs font-bold transition ${
                readyToClaim
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              {readyToClaim ? 'Claim Reward' : `Reward in ${secondsLeft}s…`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface NonIntrusiveBannerSlotProps {
  onOpenStore: () => void;
}

/**
 * Slim, non-obstructing bottom partner banner slot (AdMob Adaptive Banner equivalent).
 * Automatically hidden when VIP Chairman Pass is active — never covers buttons or interrupts matches.
 */
export const NonIntrusiveBannerSlot: React.FC<NonIntrusiveBannerSlotProps> = ({
  onOpenStore,
}) => {
  const { franchise } = useGame();
  if (!franchise || franchise.vip.bannerAdsRemoved) return null;

  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-800/90 bg-[#0A0F1A] px-3.5 py-1.5 text-[11px] text-slate-400">
      <div className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[9px] font-bold uppercase text-slate-300">
          AD
        </span>
        <span className="truncate">
          <strong className="text-slate-200">EuroAirways Partner Hub</strong> — Non-intrusive sponsor placement (AdMob Adaptive Banner slot)
        </span>
      </div>
      <button
        type="button"
        onClick={onOpenStore}
        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-amber-500/20"
      >
        <Crown className="h-3 w-3" />
        <span>Remove Ads (VIP)</span>
      </button>
    </div>
  );
};

export const RewardAdButton: React.FC<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
}> = ({ label, onClick, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-40"
  >
    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
    <span>{label}</span>
  </button>
);
