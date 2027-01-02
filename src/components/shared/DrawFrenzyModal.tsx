import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Flame,
  Gift,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  addRewardToStash,
  canPlayFreeDrawFrenzy,
  DRAW_FRENZY_EXTRA_TICKET_TOKENS,
  DRAW_FRENZY_MAX_ROUNDS,
  DRAW_FRENZY_RESCUE_TOKENS,
  generateDrawFrenzyCards,
  type DrawFrenzyReward,
  type DrawFrenzyStash,
} from '../../engine/miniEvent';
import { soundEngine } from '../../services/soundEngine';
import type { FranchiseState } from '../../types/game';
import { formatCurrency } from '../../utils/format';

interface DrawFrenzyModalProps {
  franchise: FranchiseState;
  now: number;
  onCollect: (
    stash: DrawFrenzyStash,
    opts?: { spentExtraTicketTokens?: number; spentRescueTokens?: number }
  ) => void;
  onClose: () => void;
  embedded?: boolean;
}

const EMPTY_STASH: DrawFrenzyStash = {
  cash: 0,
  tokens: 0,
  restPacks: 0,
  moralePacks: 0,
  passXp: 0,
};

export const DrawFrenzyModal: React.FC<DrawFrenzyModalProps> = ({
  franchise,
  now,
  onCollect,
  onClose,
  embedded = false,
}) => {
  const freeAvailable = useMemo(
    () => canPlayFreeDrawFrenzy(franchise, now),
    [franchise, now]
  );

  const [started, setStarted] = useState(freeAvailable);
  const [spentTicketTokens, setSpentTicketTokens] = useState(0);
  const [spentRescueTokens, setSpentRescueTokens] = useState(0);
  const [round, setRound] = useState(1);
  const [cards, setCards] = useState<DrawFrenzyReward[]>(() => generateDrawFrenzyCards(1));
  const [pickedIdx, setPickedIdx] = useState<number | null>(null);
  const [stash, setStash] = useState<DrawFrenzyStash>(EMPTY_STASH);
  const [busted, setBusted] = useState(false);
  const [rescuedOnce, setRescuedOnce] = useState(false);

  const availableTokens = Math.max(
    0,
    (franchise.tokens ?? 0) - spentTicketTokens - spentRescueTokens
  );

  const handleStartExtraTicket = () => {
    if (availableTokens < DRAW_FRENZY_EXTRA_TICKET_TOKENS) return;
    setSpentTicketTokens(DRAW_FRENZY_EXTRA_TICKET_TOKENS);
    setStarted(true);
    setRound(1);
    setCards(generateDrawFrenzyCards(1));
    setPickedIdx(null);
    setStash(EMPTY_STASH);
    setBusted(false);
    setRescuedOnce(false);
  };

  const handlePickCard = (idx: number) => {
    if (pickedIdx !== null || busted) return;
    setPickedIdx(idx);
    const chosen = cards[idx];
    if (chosen.kind === 'bust') {
      soundEngine.play('red_card');
      setBusted(true);
    } else {
      soundEngine.play('ui_reward');
      setStash((prev) => addRewardToStash(prev, chosen));
    }
  };

  const handleNextRound = () => {
    const next = round + 1;
    setRound(next);
    setCards(generateDrawFrenzyCards(next));
    setPickedIdx(null);
  };

  const handleRescue = () => {
    if (rescuedOnce || availableTokens < DRAW_FRENZY_RESCUE_TOKENS) return;
    soundEngine.play('ui_confirm');
    setSpentRescueTokens((t) => t + DRAW_FRENZY_RESCUE_TOKENS);
    setRescuedOnce(true);
    setBusted(false);
    if (round < DRAW_FRENZY_MAX_ROUNDS) {
      handleNextRound();
    } else {
      onCollect(stash, {
        spentExtraTicketTokens: spentTicketTokens,
        spentRescueTokens: spentRescueTokens + DRAW_FRENZY_RESCUE_TOKENS,
      });
      if (embedded) {
        setStarted(false);
        setStash(EMPTY_STASH);
      } else {
        onClose();
      }
    }
  };

  const handleCashOut = () => {
    soundEngine.play('ui_reward');
    onCollect(stash, {
      spentExtraTicketTokens: spentTicketTokens,
      spentRescueTokens: spentRescueTokens,
    });
    if (embedded) {
      setStarted(false);
      setStash(EMPTY_STASH);
      setPickedIdx(null);
      setRound(1);
    } else {
      onClose();
    }
  };

  const handleAcceptBust = () => {
    soundEngine.play('ui_cancel');
    onCollect(EMPTY_STASH, {
      spentExtraTicketTokens: spentTicketTokens,
      spentRescueTokens: spentRescueTokens,
    });
    if (embedded) {
      setStarted(false);
      setStash(EMPTY_STASH);
      setBusted(false);
      setPickedIdx(null);
      setRound(1);
    } else {
      onClose();
    }
  };

  const hasLoot =
    stash.cash > 0 ||
    stash.tokens > 0 ||
    stash.restPacks > 0 ||
    stash.moralePacks > 0 ||
    stash.passXp > 0;

  const body = (
    <div className="fm-scroll-pane min-h-0 flex-1 space-y-3 p-4">
      {!started ? (
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/75 p-5 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-amber-400" />
          <div>
            <p className="text-base font-extrabold text-white">
              Today&apos;s Free Draw Vault Already Played!
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Come back tomorrow for your free daily run, or unlock an extra run right now for{' '}
              <strong className="text-amber-300">{DRAW_FRENZY_EXTRA_TICKET_TOKENS} Club Tokens</strong>.
            </p>
          </div>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              disabled={availableTokens < DRAW_FRENZY_EXTRA_TICKET_TOKENS}
              onClick={handleStartExtraTicket}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
            >
              <Coins className="h-4 w-4" />
              <span>Play Extra Run ({DRAW_FRENZY_EXTRA_TICKET_TOKENS}T)</span>
            </button>
            {!embedded && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-300 hover:text-white"
              >
                Close
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
              {/* Round Progress + Accumulated Stash */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/80 px-4 py-3 text-xs">
                <div>
                  <span className="font-mono-num text-sm font-black text-amber-300">
                    Round {round}/{DRAW_FRENZY_MAX_ROUNDS}
                  </span>
                  <p className="text-[10px] text-slate-400">
                    {round === 1
                      ? 'Round 1 is SAFE (0 Red Cards!)'
                      : '3 Rewards · 1 Red Card Bust — Cash out anytime!'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[11px] font-bold">
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                    {formatCurrency(stash.cash, true)}
                  </span>
                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-amber-300">
                    +{stash.tokens}T
                  </span>
                  <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-300">
                    +{stash.restPacks + stash.moralePacks} Packs
                  </span>
                  <span className="rounded bg-violet-500/15 px-2 py-0.5 text-violet-300">
                    +{stash.passXp} XP
                  </span>
                </div>
              </div>

              {/* 4 Stadium Locker Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {cards.map((card, idx) => {
                  const revealed = pickedIdx !== null;
                  const isPicked = pickedIdx === idx;
                  const isBust = card.kind === 'bust';
                  return (
                    <button
                      key={`${round}-${idx}`}
                      type="button"
                      data-sfx="none"
                      disabled={revealed}
                      onClick={() => handlePickCard(idx)}
                      className={`flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-center transition ${
                        !revealed
                          ? 'border-amber-400/45 bg-gradient-to-b from-slate-900 to-slate-950 hover:-translate-y-1 hover:border-amber-300 hover:shadow-[0_0_24px_rgba(251,191,36,0.2)]'
                          : isPicked
                            ? isBust
                              ? 'border-rose-500 bg-rose-950/60 ring-2 ring-rose-400'
                              : 'border-emerald-400 bg-emerald-950/50 ring-2 ring-emerald-400'
                            : 'border-slate-800 bg-slate-950/60 opacity-55'
                      }`}
                    >
                      {!revealed ? (
                        <>
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                            <Flame className="h-5 w-5" />
                          </div>
                          <span className="font-display text-sm font-extrabold uppercase text-white">
                            Locker #{idx + 1}
                          </span>
                          <span className="text-[10px] text-slate-400">Tap to Reveal</span>
                        </>
                      ) : isBust ? (
                        <>
                          <AlertTriangle className="h-7 w-7 text-rose-400" />
                          <span className="text-xs font-black uppercase text-rose-300">
                            RED CARD!
                          </span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                          <span className="text-xs font-extrabold text-white">{card.label}</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Action Footer */}
              {busted ? (
                <div className="space-y-3 rounded-2xl border border-rose-500/45 bg-rose-950/30 p-4 text-center">
                  <p className="text-sm font-extrabold text-rose-200">
                    RED CARD! Your unbanked stash is at risk!
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {!rescuedOnce && (
                      <button
                        type="button"
                        data-sfx="none"
                        disabled={availableTokens < DRAW_FRENZY_RESCUE_TOKENS}
                        onClick={handleRescue}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>Referee Rescue ({DRAW_FRENZY_RESCUE_TOKENS}T) — Keep Loot!</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-sfx="none"
                      onClick={handleAcceptBust}
                      className="rounded-xl border border-rose-500/40 bg-slate-950 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-950/50"
                    >
                      Accept Red Card &amp; Exit
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    data-sfx="none"
                    disabled={!hasLoot}
                    onClick={handleCashOut}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Cash Out Safely</span>
                  </button>

                  {pickedIdx !== null && round < DRAW_FRENZY_MAX_ROUNDS && (
                    <button
                      type="button"
                      onClick={handleNextRound}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                    >
                      <Flame className="h-4 w-4" />
                      <span>Push Luck → Round {round + 1}</span>
                    </button>
                  )}
                </div>
              )}
            </>
          )}
    </div>
  );

  if (embedded) return body;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Draw Frenzy Mini-Event"
    >
      <div className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-b from-[#132242] to-[#091326] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
              <Gift className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                Daily Risk-Reward Ladder · 8 Rounds
              </p>
              <h2 className="font-display text-xl font-extrabold uppercase text-white">
                Draw Frenzy
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={started && hasLoot && !busted ? handleCashOut : onClose}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white"
            aria-label="Close Draw Frenzy"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {body}
      </div>
    </div>
  );
};
