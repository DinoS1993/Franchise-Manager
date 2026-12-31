import type { FranchiseState } from '../types/game';
import { addSeasonPassXp, createInitialSupplies } from './clubOps';
import { getDayKey } from './retention';
import { createRng, type Rng } from './rng';

export const DRAW_FRENZY_MAX_ROUNDS = 8;
export const DRAW_FRENZY_EXTRA_TICKET_TOKENS = 10;
export const DRAW_FRENZY_RESCUE_TOKENS = 8;

export interface DrawFrenzyReward {
  kind: 'cash' | 'tokens' | 'rest' | 'morale' | 'xp' | 'bust';
  amount: number;
  label: string;
}

export interface DrawFrenzyStash {
  cash: number;
  tokens: number;
  restPacks: number;
  moralePacks: number;
  passXp: number;
}

export function canPlayFreeDrawFrenzy(state: FranchiseState, now: number): boolean {
  if (state.devFastMode) return true;
  const today = getDayKey(now);
  return state.daily.drawFrenzyPlayedDayKey !== today;
}

/**
 * Generates 4 cards for the given Draw Frenzy round (1..8).
 * Round 1 is always safe (4 rewards, 0 Red Cards); Rounds 2..8 have 3 escalating rewards + 1 Red Card bust.
 */
export function generateDrawFrenzyCards(
  round: number,
  rng: Rng = createRng()
): DrawFrenzyReward[] {
  const safeRound = Math.max(1, Math.min(DRAW_FRENZY_MAX_ROUNDS, round));
  const cashVal = Math.round((15_000 + safeRound * 12_000) / 5000) * 5000;
  const tokenVal = safeRound >= 6 ? 5 : safeRound >= 4 ? 3 : 2;
  const packVal = safeRound >= 5 ? 2 : 1;
  const xpVal = 25 + safeRound * 15;

  const rewardPool: DrawFrenzyReward[] = [
    { kind: 'cash', amount: cashVal, label: `+€${Math.round(cashVal / 1000)}k Cash` },
    { kind: 'tokens', amount: tokenVal, label: `+${tokenVal} Club Tokens` },
    { kind: 'rest', amount: packVal, label: `+${packVal} Recovery Kit${packVal > 1 ? 's' : ''}` },
    { kind: 'morale', amount: packVal, label: `+${packVal} Morale Boost${packVal > 1 ? 's' : ''}` },
    { kind: 'xp', amount: xpVal, label: `+${xpVal} Pass XP` },
  ];

  // Shuffle reward pool deterministically
  const shuffled = [...rewardPool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const cards: DrawFrenzyReward[] =
    safeRound === 1
      ? shuffled.slice(0, 4)
      : [...shuffled.slice(0, 3), { kind: 'bust', amount: 0, label: 'RED CARD · BUST!' }];

  for (let i = cards.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = cards[i];
    cards[i] = cards[j];
    cards[j] = tmp;
  }

  return cards;
}

export function addRewardToStash(
  stash: DrawFrenzyStash,
  reward: DrawFrenzyReward
): DrawFrenzyStash {
  if (reward.kind === 'cash') return { ...stash, cash: stash.cash + reward.amount };
  if (reward.kind === 'tokens') return { ...stash, tokens: stash.tokens + reward.amount };
  if (reward.kind === 'rest') return { ...stash, restPacks: stash.restPacks + reward.amount };
  if (reward.kind === 'morale') return { ...stash, moralePacks: stash.moralePacks + reward.amount };
  if (reward.kind === 'xp') return { ...stash, passXp: stash.passXp + reward.amount };
  return stash;
}

export function commitDrawFrenzyResult(
  state: FranchiseState,
  stash: DrawFrenzyStash,
  opts: { spentExtraTicketTokens?: number; spentRescueTokens?: number },
  now: number
): { ok: boolean; reason?: string; state: FranchiseState } {
  const tokenSpend = (opts.spentExtraTicketTokens ?? 0) + (opts.spentRescueTokens ?? 0);
  if (tokenSpend > (state.tokens ?? 0)) {
    return { ok: false, reason: 'Not enough Club Tokens.', state };
  }

  const supplies = state.supplies ?? createInitialSupplies();
  const today = getDayKey(now);

  let nextState: FranchiseState = {
    ...state,
    treasury: state.treasury + stash.cash,
    tokens: Math.max(0, (state.tokens ?? 0) - tokenSpend + stash.tokens),
    supplies: {
      ...supplies,
      restPacks: supplies.restPacks + stash.restPacks,
      moralePacks: supplies.moralePacks + stash.moralePacks,
    },
    daily: {
      ...state.daily,
      drawFrenzyPlayedDayKey: today,
    },
    updatedAt: now,
  };

  if (stash.passXp > 0) {
    nextState = addSeasonPassXp(nextState, stash.passXp);
  }

  return { ok: true, state: nextState };
}
