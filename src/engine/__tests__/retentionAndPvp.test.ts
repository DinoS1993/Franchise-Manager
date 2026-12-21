import { describe, expect, it } from 'vitest';
import { startFacilityUpgrade } from '../facilities';
import { createNewFranchise } from '../franchise';
import { applyPvpMatchResult, calculateEloDelta, SEED_ONLINE_CLUBS, snapshotToLeagueTeam } from '../pvp';
import {
  applyRewardedAdGrant,
  applyStorePurchase,
  claimDailyLoginReward,
  consumeMatchEnergy,
  ENERGY_REGEN_MS,
  syncEnergy,
} from '../retention';
import { simulateMatch } from '../matchSimulator';
import { createRng } from '../rng';

describe('retention economy, rewarded ads, VIP store & Online PvP', () => {
  const t0 = 1_700_000_000_000;

  it('consumes and regenerates Match Energy over 15-minute intervals', () => {
    const state = createNewFranchise(
      { name: 'Energy FC', city: 'Belgrade', primaryColor: '#EF4444', secondaryColor: '#FFFFFF' },
      t0,
      createRng(21)
    );

    const c1 = consumeMatchEnergy(state, 1, t0);
    expect(c1.ok).toBe(true);
    expect(c1.state.energy.current).toBe(4);

    // 15 minutes later -> regenerates back to 5
    const regened = syncEnergy(c1.state, t0 + ENERGY_REGEN_MS);
    expect(regened.energy.current).toBe(5);
  });

  it('grants daily login rewards, rewarded ad facility speedup, and VIP 2nd builder slot', () => {
    let state = createNewFranchise(
      { name: 'Vip Club', city: 'Barcelona', primaryColor: '#0EA5E9', secondaryColor: '#DC2626' },
      t0,
      createRng(22)
    );

    const login = claimDailyLoginReward(state, t0);
    expect(login.ok).toBe(true);
    expect(login.state.tokens).toBeGreaterThan(state.tokens);
    state = login.state;

    // Free club can only run 1 builder at a time
    const upg1 = startFacilityUpgrade(state, 'stadium', t0);
    expect(upg1.ok).toBe(true);
    const blocked2 = startFacilityUpgrade(upg1.state, 'arena', t0);
    expect(blocked2.ok).toBe(false);

    // VIP Chairman Pass unlocks Builder #2 and removes banner ads
    const vip = applyStorePurchase(upg1.state, 'vip_chairman_monthly', t0);
    expect(vip.ok).toBe(true);
    expect(vip.state.vip.bannerAdsRemoved).toBe(true);
    expect(vip.state.vip.extraBuilderSlot).toBe(true);

    const upg2 = startFacilityUpgrade(vip.state, 'arena', t0);
    expect(upg2.ok).toBe(true);

    // Rewarded Ad cuts 30 min off Stadium (finishes 5 min build immediately)
    const adSpeed = applyRewardedAdGrant(upg2.state, 'facility_speedup', t0, 'stadium');
    expect(adSpeed.ok).toBe(true);
    expect(adSpeed.state.facilities.stadium.level).toBe(2);
    expect(adSpeed.state.daily.adsWatchedToday).toBe(1);
  });

  it('runs async Online PvP match and updates ELO & match history', () => {
    const state = createNewFranchise(
      { name: 'PvP Club', city: 'Zagreb', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(23)
    );
    const opponent = SEED_ONLINE_CLUBS[0];
    const oppTeam = snapshotToLeagueTeam(opponent, 'football');
    const userTeam = state.sports.football!.teams.find((t) => t.isUser)!;

    const match = simulateMatch({
      state,
      sportId: 'football',
      mode: 'pvp',
      season: 1,
      round: 0,
      homeTeam: userTeam,
      awayTeam: oppTeam,
      now: t0,
      seed: 808,
    });

    const updated = applyPvpMatchResult(state, opponent, match, t0);
    expect(updated.pvp.history).toHaveLength(1);
    expect(updated.pvp.wins + updated.pvp.draws + updated.pvp.losses).toBe(1);
    expect(calculateEloDelta(1000, 1185, 'win')).toBeGreaterThan(15);
  });
});
