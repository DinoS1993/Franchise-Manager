import { getSportConfig } from '../data/sports';
import type {
  Athlete,
  FranchiseState,
  IncomingTransferOffer,
  SportId,
  SquadRolePromise,
  TransferMarketState,
  TransferTarget,
} from '../types/game';
import { generateAthlete } from './athlete';
import { getDoctrineEffects } from './clubDepthPhase2';
import { pushInboxMessage } from './fmSystems';
import { computeAthleteForm } from './playerDepth';
import { clamp, createId, createRng, type Rng } from './rng';

export const MARKET_REFRESH_MS = 5 * 60_000; // 5 minutes
export const MANUAL_REFRESH_COST = 25_000;

const AI_CLUB_COLORS = [
  '#EF4444',
  '#F59E0B',
  '#10B981',
  '#3B82F6',
  '#EC4899',
  '#06B6D4',
  '#8B5CF6',
];

/**
 * Computes a realistic transfer fee strictly proportional to player quality (OVR),
 * age curve, potential headroom, recent form, contract length, and club listing reason.
 */
export function computeRealisticTransferFee(
  athlete: Athlete,
  listingReason: TransferTarget['listingReason'] = 'transfer_listed'
): number {
  const form = computeAthleteForm(athlete);
  const ageFactor =
    athlete.age <= 21 ? 1.18 : athlete.age <= 26 ? 1.08 : athlete.age <= 30 ? 0.96 : 0.78;
  const potFactor = 1 + Math.max(0, athlete.potential - athlete.overall) * 0.015;
  const formFactor = 1 + form.modifier * 0.03;
  const contractFactor =
    (athlete.contractSeasons ?? 2) <= 1 ? 0.82 : (athlete.contractSeasons ?? 2) >= 4 ? 1.12 : 1.0;

  const reasonFactor =
    listingReason === 'free_agent'
      ? 0.22
      : listingReason === 'unhappy'
        ? 0.84
        : listingReason === 'expiring'
          ? 0.78
          : listingReason === 'key_player'
            ? 1.24
            : 1.0;

  const raw =
    athlete.marketValue * ageFactor * potFactor * formFactor * contractFactor * reasonFactor;
  return Math.max(15_000, Math.round(raw / 5000) * 5000);
}

export function generateTransferPool(
  unlockedSports: SportId[],
  prestige: number,
  now: number,
  rng: Rng = createRng()
): TransferTarget[] {
  const targets: TransferTarget[] = [];
  const prestigeBonus = Math.min(18, Math.floor(prestige / 75));
  const perSport = unlockedSports.length <= 2 ? 5 : unlockedSports.length <= 4 ? 3 : 2;

  for (const sportId of unlockedSports) {
    const cfg = getSportConfig(sportId);
    for (let i = 0; i < perSport; i++) {
      const isFreeAgent = i === 0;
      const isMarquee = i === perSport - 1;
      const listingReason: TransferTarget['listingReason'] = isFreeAgent
        ? 'free_agent'
        : isMarquee
          ? 'key_player'
          : i === 1
            ? 'transfer_listed'
            : i === 2
              ? 'unhappy'
              : 'expiring';

      const baseOvr = isFreeAgent
        ? 56 + prestigeBonus + rng.int(-3, 4)
        : isMarquee
          ? 64 + prestigeBonus + rng.int(1, 6)
          : 59 + prestigeBonus + rng.int(-2, 5);

      const athlete = generateAthlete({
        sportId,
        targetOverall: clamp(baseOvr, 50, 89),
        age: isMarquee ? rng.int(20, 27) : rng.int(18, 31),
        rng,
      });
      athlete.contractSeasons =
        listingReason === 'expiring' ? 1 : listingReason === 'key_player' ? rng.int(3, 4) : rng.int(2, 3);

      const fairValue = computeRealisticTransferFee(athlete, 'transfer_listed');
      const price = computeRealisticTransferFee(athlete, listingReason);
      const sellingClubName = isFreeAgent ? 'Free Agent' : rng.pick(cfg.aiTeamNames);
      const sellingClubColor = isFreeAgent ? '#10B981' : rng.pick(AI_CLUB_COLORS);

      targets.push({
        id: createId('mkt', rng),
        athlete,
        price,
        fairValue,
        sellingClubName,
        sellingClubColor,
        listingReason,
        isFreeAgent,
        listedAt: now,
      });
    }
  }

  return targets;
}

export function createInitialTransferMarket(
  unlockedSports: SportId[],
  prestige: number,
  now: number,
  rng: Rng = createRng()
): TransferMarketState {
  return {
    targets: generateTransferPool(unlockedSports, prestige, now, rng),
    incomingOffers: [],
    nextRefreshAt: now + MARKET_REFRESH_MS,
  };
}

export function refreshTransferMarketIfDue(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng()
): FranchiseState {
  if (now < state.transferMarket.nextRefreshAt) {
    return state;
  }
  const refreshed: FranchiseState = {
    ...state,
    transferMarket: {
      ...state.transferMarket,
      targets: generateTransferPool(state.unlockedSports, state.prestige, now, rng),
      incomingOffers: (state.transferMarket.incomingOffers ?? []).filter((o) => o.expiresAt > now),
      nextRefreshAt: now + MARKET_REFRESH_MS,
    },
    updatedAt: now,
  };
  return generateIncomingOffersForListedPlayers(refreshed, now, rng);
}

export function forceRefreshTransferMarket(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState } {
  if (state.treasury < MANUAL_REFRESH_COST) {
    return {
      ok: false,
      reason: `Need €${MANUAL_REFRESH_COST.toLocaleString()} for an expedited scout refresh.`,
      state,
    };
  }
  const nextState = generateIncomingOffersForListedPlayers(
    {
      ...state,
      treasury: state.treasury - MANUAL_REFRESH_COST,
      transferMarket: {
        ...state.transferMarket,
        targets: generateTransferPool(state.unlockedSports, state.prestige, now, rng),
        nextRefreshAt: now + MARKET_REFRESH_MS,
      },
      updatedAt: now,
    },
    now,
    rng
  );
  return { ok: true, state: nextState };
}

export interface TransferActionResult {
  ok: boolean;
  reason?: string;
  state: FranchiseState;
}

/**
 * Atomic transfer purchase with full sport, budget, and squad-cap validation.
 */
export function buyTransferTarget(
  state: FranchiseState,
  targetId: string,
  now: number
): TransferActionResult {
  const target = state.transferMarket.targets.find((t) => t.id === targetId);
  if (!target) {
    return { ok: false, reason: 'Transfer target is no longer listed.', state };
  }

  const sportId = target.athlete.sportId;
  if (!state.unlockedSports.includes(sportId) || !state.sports[sportId]) {
    return { ok: false, reason: 'You must unlock this sport division before signing its athletes.', state };
  }

  const division = state.sports[sportId]!;
  const config = getSportConfig(sportId);

  if (division.roster.length >= config.maxSquadSize) {
    return {
      ok: false,
      reason: `${config.shortName} squad cap reached (${config.maxSquadSize}/${config.maxSquadSize}). Sell or release a player first.`,
      state,
    };
  }

  if (state.treasury < target.price) {
    return {
      ok: false,
      reason: `Insufficient treasury. Need €${target.price.toLocaleString()}.`,
      state,
    };
  }

  const nextDivision = {
    ...division,
    roster: [...division.roster, target.athlete],
  };

  return {
    ok: true,
    state: {
      ...state,
      treasury: state.treasury - target.price,
      sports: {
        ...state.sports,
        [sportId]: nextDivision,
      },
      transferMarket: {
        ...state.transferMarket,
        targets: state.transferMarket.targets.filter((t) => t.id !== targetId),
      },
      updatedAt: now,
    },
  };
}

export interface RealisticBidInput {
  offerFee: number;
  proposedWage: number;
  contractSeasons: number;
  rolePromise: SquadRolePromise;
  releaseClause: number;
}

export interface RealisticBidResult {
  ok: boolean;
  status: 'accepted' | 'countered' | 'rejected';
  counterPrice?: number;
  reason: string;
  signedAthlete?: Athlete;
  state: FranchiseState;
}

/**
 * Real-world style two-stage transfer simulation:
 * 1) Selling AI club evaluates offerFee against fair valuation & listing reason.
 * 2) Player & agent evaluate proposed wage, role promise, contract length & club prestige.
 */
export function submitRealisticTransferOffer(
  state: FranchiseState,
  targetId: string,
  bid: RealisticBidInput,
  now: number
): RealisticBidResult {
  const target = state.transferMarket.targets.find((t) => t.id === targetId);
  if (!target) {
    return { ok: false, status: 'rejected', reason: 'Transfer target is no longer available.', state };
  }

  const sportId = target.athlete.sportId;
  const division = state.sports[sportId];
  if (!division || !state.unlockedSports.includes(sportId)) {
    return { ok: false, status: 'rejected', reason: 'Unlock this sport division before bidding.', state };
  }
  const config = getSportConfig(sportId);
  if (division.roster.length >= config.maxSquadSize) {
    return {
      ok: false,
      status: 'rejected',
      reason: `${config.shortName} squad cap (${config.maxSquadSize}) reached. Sell or list a player first.`,
      state,
    };
  }

  const signingBonus = Math.max(5_000, Math.round((bid.proposedWage * 1.5) / 1000) * 1000);
  const totalUpfront = bid.offerFee + signingBonus;
  if (state.treasury < totalUpfront) {
    return {
      ok: false,
      status: 'rejected',
      reason: `Need €${totalUpfront.toLocaleString()} (€${bid.offerFee.toLocaleString()} fee + €${signingBonus.toLocaleString()} signing bonus).`,
      state,
    };
  }

  // Stage 1: AI Selling Club decision (proportional to fair quality value)
  const floorPct =
    target.listingReason === 'free_agent'
      ? 0.85
      : target.listingReason === 'unhappy' || target.listingReason === 'expiring'
        ? 0.82
        : target.listingReason === 'key_player'
          ? 0.94
          : 0.88;
  const clubFloor = Math.round((target.price * floorPct) / 5000) * 5000;

  if (bid.offerFee < clubFloor) {
    const counterPrice = Math.max(
      clubFloor,
      Math.round(((target.price + clubFloor) * 0.5) / 5000) * 5000
    );
    const updatedTargets = state.transferMarket.targets.map((t) =>
      t.id === targetId
        ? { ...t, originalPrice: t.originalPrice ?? t.price, price: counterPrice, negotiated: true }
        : t
    );
    return {
      ok: false,
      status: 'countered',
      counterPrice,
      reason: `${target.sellingClubName ?? 'Selling club'} rejected €${bid.offerFee.toLocaleString()} — countered at €${counterPrice.toLocaleString()}.`,
      state: {
        ...state,
        transferMarket: { ...state.transferMarket, targets: updatedTargets },
        updatedAt: now,
      },
    };
  }

  // Stage 2: Player personal terms evaluation (wage + squad role promise)
  const minWage = Math.round(target.athlete.wage * 0.92);
  if (bid.proposedWage < minWage) {
    return {
      ok: false,
      status: 'rejected',
      reason: `${target.athlete.name}'s agent rejected personal terms — wants at least €${minWage.toLocaleString()}/match.`,
      state,
    };
  }
  if (target.athlete.overall >= 74 && (bid.rolePromise === 'prospect' || bid.rolePromise === 'rotation')) {
    return {
      ok: false,
      status: 'rejected',
      reason: `${target.athlete.name} (${target.athlete.overall} OVR) won't sign as a ${bid.rolePromise} — offer Starter or Star Player.`,
      state,
    };
  }

  const signedAthlete: Athlete = {
    ...target.athlete,
    wage: bid.proposedWage,
    contractSeasons: clamp(bid.contractSeasons, 1, 5),
    morale: clamp(target.athlete.morale + 8, 65, 100),
    satisfaction: 84,
    transferRequested: false,
    transferListed: false,
    contract: {
      rolePromise: bid.rolePromise,
      releaseClause: Math.max(bid.offerFee, bid.releaseClause),
      signingBonus,
      goalBonus: Math.round((bid.proposedWage * 0.15) / 500) * 500,
    },
  };

  let nextState: FranchiseState = {
    ...state,
    treasury: state.treasury - totalUpfront,
    sports: {
      ...state.sports,
      [sportId]: {
        ...division,
        roster: [...division.roster, signedAthlete],
      },
    },
    transferMarket: {
      ...state.transferMarket,
      targets: state.transferMarket.targets.filter((t) => t.id !== targetId),
    },
    updatedAt: now,
  };

  nextState = pushInboxMessage(nextState, {
    category: 'transfer',
    sender: 'Director of Football',
    subject: `Deal Sealed: ${signedAthlete.name} (${signedAthlete.overall} OVR)`,
    body: `Signed from ${target.sellingClubName ?? 'Free Agency'} for €${bid.offerFee.toLocaleString()} on a ${signedAthlete.contractSeasons}S deal (€${signedAthlete.wage.toLocaleString()}/match, ${bid.rolePromise.toUpperCase()} role).`,
    timestamp: now,
  });

  return {
    ok: true,
    status: 'accepted',
    reason: `Deal agreed! ${signedAthlete.name} signed on a ${signedAthlete.contractSeasons}S contract.`,
    signedAthlete,
    state: nextState,
  };
}

/**
 * Places or removes one of your own athletes on the Transfer List with a custom asking price.
 */
export function togglePlayerTransferList(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  listed: boolean,
  askingPrice: number | undefined,
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason?: string; state: FranchiseState } {
  const div = state.sports[sportId];
  if (!div) return { ok: false, reason: 'Division not found.', state };
  const athlete = div.roster.find((a) => a.id === athleteId);
  if (!athlete) return { ok: false, reason: 'Athlete not found.', state };
  if (athlete.onLoan) {
    return { ok: false, reason: 'Recall this player from loan before listing them for transfer.', state };
  }

  const fairPrice = computeRealisticTransferFee(athlete, 'transfer_listed');
  const clampedPrice = Math.max(
    15_000,
    Math.round((askingPrice ?? fairPrice) / 5000) * 5000
  );

  let nextState: FranchiseState = {
    ...state,
    sports: {
      ...state.sports,
      [sportId]: {
        ...div,
        roster: div.roster.map((a) =>
          a.id === athleteId
            ? {
                ...a,
                transferListed: listed,
                askingPrice: listed ? clampedPrice : undefined,
              }
            : a
        ),
      },
    },
    transferMarket: {
      ...state.transferMarket,
      incomingOffers: listed
        ? state.transferMarket.incomingOffers ?? []
        : (state.transferMarket.incomingOffers ?? []).filter((o) => o.athleteId !== athleteId),
    },
    updatedAt: now,
  };

  if (listed) {
    nextState = generateIncomingOffersForListedPlayers(nextState, now, rng, athleteId);
  }

  return { ok: true, state: nextState };
}

/**
 * Simulates realistic AI club interest & incoming bids for any transfer-listed or unhappy players.
 */
export function generateIncomingOffersForListedPlayers(
  state: FranchiseState,
  now: number,
  rng: Rng = createRng(),
  priorityAthleteId?: string
): FranchiseState {
  const existing = (state.transferMarket.incomingOffers ?? []).filter((o) => o.expiresAt > now);
  const nextOffers: IncomingTransferOffer[] = [...existing];
  let workingState = state;

  for (const sportId of state.unlockedSports) {
    const div = state.sports[sportId];
    if (!div) continue;
    const cfg = getSportConfig(sportId);
    const listedPlayers = div.roster.filter(
      (a) => !a.onLoan && (a.transferListed || a.transferRequested)
    );

    for (const athlete of listedPlayers) {
      if (nextOffers.some((o) => o.athleteId === athlete.id)) continue;
      if (nextOffers.length >= 6) break;

      const fair = computeRealisticTransferFee(athlete, 'transfer_listed');
      const asked = athlete.askingPrice ?? fair;
      // Realistic AI clubs won't bid if your asking price is outrageously inflated (> 1.45× fair value)
      if (asked > fair * 1.48 && athlete.id !== priorityAthleteId) continue;

      const interestChance = athlete.id === priorityAthleteId ? 0.92 : asked <= fair * 1.1 ? 0.72 : 0.42;
      if (!rng.chance(interestChance)) continue;

      const bidRatio = asked <= fair ? rng.int(88, 104) / 100 : rng.int(82, 98) / 100;
      const fee = Math.max(
        15_000,
        Math.round((Math.min(asked, fair * 1.25) * bidRatio) / 5000) * 5000
      );
      const buyingClubName = rng.pick(cfg.aiTeamNames);
      const offer: IncomingTransferOffer = {
        id: createId('bid_in', rng),
        sportId,
        athleteId: athlete.id,
        athleteName: athlete.name,
        athleteOvr: athlete.overall,
        buyingClubName,
        buyingClubColor: rng.pick(AI_CLUB_COLORS),
        fee,
        sellOnPct: rng.pick([0, 5, 10]),
        createdAt: now,
        expiresAt: now + 30 * 60_000,
      };
      nextOffers.push(offer);

      workingState = pushInboxMessage(workingState, {
        category: 'transfer',
        sender: buyingClubName,
        subject: `Transfer Bid: €${fee.toLocaleString()} for ${athlete.name}`,
        body: `${buyingClubName} have tabled an official €${fee.toLocaleString()} offer (${offer.sellOnPct}% sell-on) for ${athlete.name} (${athlete.overall} OVR). Review it in Transfers → Transfer List.`,
        timestamp: now,
      });
    }
  }

  return {
    ...workingState,
    transferMarket: {
      ...workingState.transferMarket,
      incomingOffers: nextOffers,
    },
  };
}

export function respondToIncomingOffer(
  state: FranchiseState,
  offerId: string,
  action: 'accept' | 'counter' | 'reject',
  now: number,
  rng: Rng = createRng()
): { ok: boolean; reason: string; proceeds?: number; state: FranchiseState } {
  const offers = state.transferMarket.incomingOffers ?? [];
  const offer = offers.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, reason: 'Offer has expired or is no longer active.', state };
  }

  if (action === 'reject') {
    return {
      ok: true,
      reason: `Rejected ${offer.buyingClubName}'s €${offer.fee.toLocaleString()} bid for ${offer.athleteName}.`,
      state: {
        ...state,
        transferMarket: {
          ...state.transferMarket,
          incomingOffers: offers.filter((o) => o.id !== offerId),
        },
        updatedAt: now,
      },
    };
  }

  const div = state.sports[offer.sportId];
  const athlete = div?.roster.find((a) => a.id === offer.athleteId);
  if (!div || !athlete) {
    return {
      ok: false,
      reason: 'Player is no longer on this roster.',
      state: {
        ...state,
        transferMarket: {
          ...state.transferMarket,
          incomingOffers: offers.filter((o) => o.id !== offerId),
        },
      },
    };
  }

  if (action === 'counter') {
    const fair = computeRealisticTransferFee(athlete, 'transfer_listed');
    const counterFee = Math.round((offer.fee * 1.12) / 5000) * 5000;
    const acceptable = counterFee <= fair * 1.22 && rng.chance(0.72);
    if (!acceptable) {
      return {
        ok: true,
        reason: `${offer.buyingClubName} walked away from your €${counterFee.toLocaleString()} counter-offer.`,
        state: {
          ...state,
          transferMarket: {
            ...state.transferMarket,
            incomingOffers: offers.filter((o) => o.id !== offerId),
          },
          updatedAt: now,
        },
      };
    }
    return {
      ok: true,
      reason: `${offer.buyingClubName} raised their offer to €${counterFee.toLocaleString()}!`,
      state: {
        ...state,
        transferMarket: {
          ...state.transferMarket,
          incomingOffers: offers.map((o) => (o.id === offerId ? { ...o, fee: counterFee } : o)),
        },
        updatedAt: now,
      },
    };
  }

  // Accept bid: validate squad minimum & transfer player cleanly
  const config = getSportConfig(offer.sportId);
  if (div.roster.length <= config.starterCount) {
    return {
      ok: false,
      reason: `Cannot drop below ${config.starterCount} players needed to field a ${config.shortName} lineup.`,
      state,
    };
  }

  const remainingRoster = div.roster.filter((a) => a.id !== athlete.id);
  let nextStarterIds = div.starterIds;
  const removedSlotIdx = div.starterIds.indexOf(athlete.id);
  if (removedSlotIdx !== -1) {
    const replacement = remainingRoster
      .filter((a) => !div.starterIds.includes(a.id) && !a.onLoan)
      .sort((a, b) => (b.position === athlete.position ? 1 : 0) - (a.position === athlete.position ? 1 : 0) || b.overall - a.overall)[0];
    if (replacement) {
      nextStarterIds = div.starterIds.map((id) => (id === athlete.id ? replacement.id : id));
    } else {
      nextStarterIds = div.starterIds.filter((id) => id !== athlete.id);
    }
  }

  return {
    ok: true,
    proceeds: offer.fee,
    reason: `Sold ${athlete.name} to ${offer.buyingClubName} for €${offer.fee.toLocaleString()}!`,
    state: {
      ...state,
      treasury: state.treasury + offer.fee,
      sports: {
        ...state.sports,
        [offer.sportId]: {
          ...div,
          roster: remainingRoster,
          starterIds: nextStarterIds,
        },
      },
      transferMarket: {
        ...state.transferMarket,
        incomingOffers: offers.filter((o) => o.athleteId !== athlete.id),
      },
      updatedAt: now,
    },
  };
}

export function sellOrReleaseAthlete(
  state: FranchiseState,
  sportId: SportId,
  athleteId: string,
  mode: 'sell' | 'release',
  now: number
): { ok: boolean; reason?: string; proceeds?: number; state: FranchiseState } {
  const division = state.sports[sportId];
  if (!division) {
    return { ok: false, reason: 'Sport division not found.', state };
  }

  const config = getSportConfig(sportId);
  const athlete = division.roster.find((a) => a.id === athleteId);
  if (!athlete) {
    return { ok: false, reason: 'Athlete not found on this roster.', state };
  }

  if (division.roster.length <= config.starterCount) {
    return {
      ok: false,
      reason: `Cannot drop below ${config.starterCount} players needed to field a ${config.shortName} lineup.`,
      state,
    };
  }

  const remainingRoster = division.roster.filter((a) => a.id !== athleteId);
  let nextStarterIds = division.starterIds;
  const removedSlotIdx = division.starterIds.indexOf(athleteId);

  if (removedSlotIdx !== -1) {
    const benchCandidates = remainingRoster
      .filter((a) => !division.starterIds.includes(a.id) && !a.onLoan)
      .sort((a, b) => {
        const samePosA = a.position === athlete.position ? 1 : 0;
        const samePosB = b.position === athlete.position ? 1 : 0;
        if (samePosA !== samePosB) return samePosB - samePosA;
        return b.overall - a.overall;
      });
    const fallbackCandidates =
      benchCandidates.length > 0
        ? benchCandidates
        : remainingRoster
            .filter((a) => !division.starterIds.includes(a.id))
            .sort((a, b) => b.overall - a.overall);
    if (fallbackCandidates[0]) {
      nextStarterIds = division.starterIds.map((id) =>
        id === athleteId ? fallbackCandidates[0].id : id
      );
    } else {
      nextStarterIds = division.starterIds.filter((id) => id !== athleteId);
    }
  }

  const doctrineFx = getDoctrineEffects(state.doctrine);
  const proceeds =
    mode === 'sell'
      ? Math.round((athlete.marketValue * 0.7 * doctrineFx.transferSaleMul) / 1000) * 1000
      : 0;

  return {
    ok: true,
    proceeds,
    state: {
      ...state,
      treasury: state.treasury + proceeds,
      sports: {
        ...state.sports,
        [sportId]: {
          ...division,
          roster: remainingRoster,
          starterIds: nextStarterIds,
        },
      },
      transferMarket: {
        ...state.transferMarket,
        incomingOffers: (state.transferMarket.incomingOffers ?? []).filter(
          (o) => o.athleteId !== athleteId
        ),
      },
      updatedAt: now,
    },
  };
}
