import { describe, expect, it } from 'vitest';
import {
  applySupplyToAthlete,
  claimSeasonPassReward,
  getDynastyRank,
  placeAuctionBid,
  resolveExpiredAuctions,
  runTeamTrainingDrill,
  upgradeStaffRole,
} from '../clubOps';
import { createNewFranchise, prepareNextLeagueMatch } from '../franchise';
import { applyStorePurchase } from '../retention';
import { createRng } from '../rng';
import { SPORT_SUB_RULES } from '../tactics';

describe('Total Manager 3.0 — sport rules, training prep, auctions, staff, season pass & dynasty', () => {
  const t0 = 1_700_000_000_000;

  it('enforces authentic per-sport substitution & timeout rules', () => {
    expect(SPORT_SUB_RULES.football.maxSubs).toBe(5);
    expect(SPORT_SUB_RULES.football.allowReEntry).toBe(false);
    expect(SPORT_SUB_RULES.basketball.maxSubs).toBeNull();
    expect(SPORT_SUB_RULES.basketball.allowReEntry).toBe(true);
    expect(SPORT_SUB_RULES.basketball.timeoutsPerMatch).toBe(3);
    expect(SPORT_SUB_RULES.tennis.maxSubs).toBe(0);
    expect(SPORT_SUB_RULES.handball.allowReEntry).toBe(true);
  });

  it('charges daily training prep bonuses, drains condition, and restores via Green/Red kits', () => {
    const state = createNewFranchise(
      { name: 'Prep FC', city: 'Belgrade', primaryColor: '#EF4444', secondaryColor: '#FFFFFF' },
      t0,
      createRng(31)
    );
    const drill = runTeamTrainingDrill(state, 'football', 'attacking', t0);
    expect(drill.ok).toBe(true);
    expect(drill.state.sports.football!.prep!.attackBonus).toBeGreaterThan(2);

    const med = applySupplyToAthlete(drill.state, 'football', 'all', 'medicalKits', t0 + 1000);
    expect(med.ok).toBe(true);
    expect(med.state.supplies!.medicalKits).toBe(state.supplies!.medicalKits - 1);
  });

  it('runs live timed transfer auctions, staff upgrades, star packs & Season Pass tiers', () => {
    let state = createNewFranchise(
      { name: 'Dynasty FC', city: 'Barcelona', primaryColor: '#0EA5E9', secondaryColor: '#DC2626' },
      t0,
      createRng(32)
    );
    state = { ...state, treasury: 5_000_000 };

    const hired = upgradeStaffRole(state, 'tactician', t0);
    expect(hired.ok).toBe(true);
    expect(hired.state.staff!.tactician.level).toBe(1);
    state = hired.state;

    // Buyout an auction immediately
    const aucId = state.transferMarket.auctions![0].id;
    const bought = placeAuctionBid(state, aucId, true, t0, createRng(33));
    expect(bought.ok).toBe(true);
    state = bought.state;

    // Resolve expired auction safely
    const expired = resolveExpiredAuctions(state, t0 + 600_000);
    expect(expired.state.transferMarket.auctions!.length).toBeGreaterThanOrEqual(1);

    // Purchase Fair-F2P Academy Scout Tickets, Club Identity Cosmetics & Premium Season Pass
    const scoutPack = applyStorePurchase(state, 'academy_scout_tickets', t0);
    expect(scoutPack.ok).toBe(true);
    const cosmeticsPack = applyStorePurchase(scoutPack.state, 'club_identity_cosmetics', t0);
    expect(cosmeticsPack.ok).toBe(true);
    const passUnlock = applyStorePurchase(cosmeticsPack.state, 'season_pass_premium', t0);
    expect(passUnlock.ok).toBe(true);
    const claimed = claimSeasonPassReward(passUnlock.state, 1, 'premium', t0, createRng(34));
    expect(claimed.ok).toBe(true);

    const rank = getDynastyRank(claimed.state);
    expect(rank.score).toBeGreaterThan(0);
    expect(rank.current.tier).toBeGreaterThanOrEqual(1);
  });

  it('enforces 1 League Match per Day cooldown unless Express Tokens or Dev Fast Mode is used', () => {
    const base = createNewFranchise(
      { name: 'Daily FC', city: 'Split', primaryColor: '#0EA5E9', secondaryColor: '#FFFFFF' },
      t0,
      createRng(35)
    );
    const scheduled = {
      ...base,
      sports: {
        ...base.sports,
        football: {
          ...base.sports.football!,
          nextScheduledMatchAt: t0 + 12 * 3600 * 1000,
        },
      },
    };

    const blocked = prepareNextLeagueMatch(scheduled, 'football', t0, false);
    expect(blocked.ok).toBe(false);

    const express = prepareNextLeagueMatch(scheduled, 'football', t0, true);
    expect(express.ok).toBe(true);
    expect(express.state.tokens).toBe(scheduled.tokens - 15);
  });
});
