import { describe, expect, it } from 'vitest';
import { CAREER_ACHIEVEMENTS } from '../achievements';
import { pickAthleteIdentity } from '../athlete';
import {
  claimSeasonPassBonusVault,
  claimSeasonPassReward,
  getSeasonPassBonusVaultInfo,
  SEASON_PASS_MAX_XP,
  SEASON_PASS_TIERS,
  STAFF_ROLE_SPECS,
} from '../clubOps';
import { startFacilityUpgrade } from '../facilities';
import { createNewFranchise, migrateFranchiseState } from '../franchise';
import { deriveClubShortCode } from '../shortCode';
import { applyPvpMatchResult, calculateEloDelta, SEED_ONLINE_CLUBS, snapshotToLeagueTeam } from '../pvp';
import {
  applyRewardedAdGrant,
  applyStorePurchase,
  claimDailyAdMilestone,
  claimDailyLoginReward,
  consumeMatchEnergy,
  ENERGY_REGEN_MS,
  getAdCardRemainingClaims,
  getCampusWarChestTreasury,
  getRemainingSeasonOfferClaims,
  isCosmeticEquipped,
  isCosmeticOwned,
  STORE_PRODUCTS,
  syncEnergy,
} from '../retention';
import { simulateMatch } from '../matchSimulator';
import { createRng } from '../rng';
import { TROPHY_MUSEUM_CATALOG } from '../trophies';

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

  it('supports 12-tier Season Pass with division-scaled High-POT contracts & repeatable Bonus Vault', () => {
    expect(SEASON_PASS_TIERS).toHaveLength(12);
    expect(SEASON_PASS_TIERS[0].xpRequired).toBe(100);
    expect(SEASON_PASS_TIERS[11].xpRequired).toBe(SEASON_PASS_MAX_XP);

    let state = createNewFranchise(
      { name: 'AC Valen', city: 'Valen', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(41)
    );
    state = {
      ...state,
      seasonPass: {
        ...state.seasonPass!,
        premiumUnlocked: true,
        xp: SEASON_PASS_MAX_XP + 1_100, // 2 overflow Bonus Vaults unlocked
      },
    };

    const t6 = claimSeasonPassReward(state, 6, 'premium', t0, createRng(42), 'football');
    expect(t6.ok).toBe(true);
    expect(t6.signedAthlete).toBeDefined();
    expect(t6.signedAthlete!.age).toBeLessThanOrEqual(19);
    expect(t6.signedAthlete!.potential).toBeGreaterThanOrEqual(84);
    expect(t6.signedAthlete!.potential).toBeLessThanOrEqual(88);

    const t12 = claimSeasonPassReward(t6.state, 12, 'premium', t0, createRng(43), 'football');
    expect(t12.ok).toBe(true);
    expect(t12.signedAthlete).toBeDefined();
    expect(t12.signedAthlete!.potential).toBeGreaterThanOrEqual(88);
    expect(t12.signedAthlete!.potential).toBeLessThanOrEqual(94);
    expect((t12.signedAthlete!.traits ?? []).length).toBeGreaterThanOrEqual(1);

    const vaultInfo = getSeasonPassBonusVaultInfo(t12.state.seasonPass!);
    expect(vaultInfo.availableCount).toBe(2);
    const v1 = claimSeasonPassBonusVault(t12.state, t0);
    expect(v1.ok).toBe(true);
    expect(v1.state.treasury).toBe(t12.state.treasury + 150_000);
    const v2 = claimSeasonPassBonusVault(v1.state, t0);
    expect(v2.ok).toBe(true);
    expect(v2.state.supplies!.restPacks).toBe(v1.state.supplies!.restPacks + 2);
    const v3Blocked = claimSeasonPassBonusVault(v2.state, t0);
    expect(v3Blocked.ok).toBe(false);
  });

  it('enforces season caps on High-POT offers, accurate Token bonus math, Dynasty War Chest & cosmetic toggles', () => {
    let state = createNewFranchise(
      { name: 'AC Valen', city: 'Valen', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(44)
    );

    // Accurate Token pack payouts (+15% -> 580, +35% -> 1775)
    const dir = applyStorePurchase(state, 'tokens_director', t0);
    expect(dir.ok).toBe(true);
    expect(dir.state.tokens).toBe(state.tokens + 580);
    const pres = applyStorePurchase(dir.state, 'tokens_president', t0);
    expect(pres.ok).toBe(true);
    expect(pres.state.tokens).toBe(dir.state.tokens + 1775);
    state = pres.state;

    // Dynasty-scaled War Chest + 24h Campus Rush
    const expectedCash = getCampusWarChestTreasury(state);
    const chest = applyStorePurchase(state, 'bundle_campus_starter', t0);
    expect(chest.ok).toBe(true);
    expect(chest.state.treasury).toBe(state.treasury + expectedCash);
    expect(chest.state.campusRushCharges).toBe(1);
    state = chest.state;

    // Prodigy Academy Contract (1/season cap)
    const prodigy1 = applyStorePurchase(state, 'prodigy_academy_contract', t0, 'football', createRng(45));
    expect(prodigy1.ok).toBe(true);
    expect(prodigy1.signedAthlete!.potential).toBeGreaterThanOrEqual(86);
    expect((prodigy1.signedAthlete!.traits ?? []).length).toBeGreaterThanOrEqual(1);
    expect(getRemainingSeasonOfferClaims(prodigy1.state, 'prodigy_academy_contract').remaining).toBe(0);
    const prodigy2 = applyStorePurchase(prodigy1.state, 'prodigy_academy_contract', t0, 'football', createRng(46));
    expect(prodigy2.ok).toBe(false);

    // Elite Youth Trialist (300 Tokens, 2/season F2P parity)
    const trial1 = applyStorePurchase(prodigy1.state, 'elite_youth_trialist', t0, 'football', createRng(47));
    expect(trial1.ok).toBe(true);
    expect(trial1.state.tokens).toBe(prodigy1.state.tokens - 300);
    const trial2 = applyStorePurchase(trial1.state, 'elite_youth_trialist', t0, 'football', createRng(48));
    expect(trial2.ok).toBe(true);
    const trial3 = applyStorePurchase(trial2.state, 'elite_youth_trialist', t0, 'football', createRng(49));
    expect(trial3.ok).toBe(false);

    // Token Boutique cosmetics: purchase once, then toggle freely without spending again
    const sunsetBuy = applyStorePurchase(trial2.state, 'theme_sunset_derby', t0);
    expect(sunsetBuy.ok).toBe(true);
    expect(sunsetBuy.state.tokens).toBe(trial2.state.tokens - 75);
    expect(isCosmeticOwned(sunsetBuy.state, 'theme_sunset_derby')).toBe(true);
    expect(isCosmeticEquipped(sunsetBuy.state, 'theme_sunset_derby')).toBe(true);

    const sunsetToggleOff = applyStorePurchase(sunsetBuy.state, 'theme_sunset_derby', t0);
    expect(sunsetToggleOff.ok).toBe(true);
    expect(sunsetToggleOff.state.tokens).toBe(sunsetBuy.state.tokens); // zero extra cost
    expect(isCosmeticEquipped(sunsetToggleOff.state, 'theme_sunset_derby')).toBe(false);

    const pedBuy = applyStorePurchase(sunsetToggleOff.state, 'cosmetic_obsidian_pedestal', t0);
    expect(pedBuy.ok).toBe(true);
    expect(pedBuy.state.vip.trophyPedestal).toBe('obsidian_gold');
  });

  it('enforces 2/day per-card ad caps, Daily Broadcast Milestones & backward-compatible save migration', () => {
    let state = createNewFranchise(
      { name: 'AC Valen', city: 'Valen', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(50)
    );

    const ad1 = applyRewardedAdGrant(state, 'free_tokens', t0);
    expect(ad1.ok).toBe(true);
    const ad2 = applyRewardedAdGrant(ad1.state, 'free_tokens', t0);
    expect(ad2.ok).toBe(true);
    expect(getAdCardRemainingClaims(ad2.state, 'free_tokens')).toBe(0);
    const ad3Blocked = applyRewardedAdGrant(ad2.state, 'free_tokens', t0);
    expect(ad3Blocked.ok).toBe(false);

    // 2/8 milestone unlocked & claimable (+2 Recovery Kits)
    const ms2 = claimDailyAdMilestone(ad2.state, 2, t0);
    expect(ms2.ok).toBe(true);
    expect(ms2.state.supplies!.restPacks).toBe(ad2.state.supplies!.restPacks + 2);
    const ms5Locked = claimDailyAdMilestone(ms2.state, 5, t0);
    expect(ms5Locked.ok).toBe(false);

    // Legacy save migration keeps existing Season Pass XP/claims & seeds ownedCosmetics
    const legacySave = {
      ...state,
      seasonPass: {
        seasonNumber: 1,
        xp: 1450,
        premiumUnlocked: true,
        claimedFreeTiers: [1, 2, 3],
        claimedPremiumTiers: [1, 2],
      },
      vip: {
        active: true,
        expiresAt: t0 + 10_000,
        bannerAdsRemoved: true,
        extraBuilderSlot: true,
        theme: 'champions_gold' as const,
      },
    };
    const migrated = migrateFranchiseState(legacySave, t0);
    expect(migrated.seasonPass!.xp).toBe(1450);
    expect(migrated.seasonPass!.claimedFreeTiers).toEqual([1, 2, 3]);
    expect(migrated.seasonPass!.bonusVaultsClaimed).toBe(0);
    expect(migrated.vip.ownedCosmetics).toContain('theme_champions_gold');
  });

  it('derives clean broadcast shortCodes without club prefixes and migrates legacy saves', () => {
    expect(deriveClubShortCode('AC Valen')).toBe('VAL');
    expect(deriveClubShortCode('FK Jadran')).toBe('JAD');
    expect(deriveClubShortCode('FC Nordstern')).toBe('NOR');
    expect(deriveClubShortCode('BC Vesuvio')).toBe('VES');
    expect(deriveClubShortCode('KK Jadranski')).toBe('JAD');
    expect(deriveClubShortCode('RK Balkan Pro')).toBe('BAL');
    expect(deriveClubShortCode('SK Dunav Crest')).toBe('DUN');
    expect(deriveClubShortCode('Femeni Estrella')).toBe('EST');

    // Deterministic collision resolution when primary code is already used
    const jadCollision = deriveClubShortCode('FK Jadran', new Set(['JAD']));
    expect(jadCollision).toBe('JDR');
    const valCollision = deriveClubShortCode('Sporting Valen', new Set(['VAL']));
    expect(valCollision).toBe('SPV');

    // Legacy save with old prefix codes auto-upgrades cleanly (without touching custom codes)
    const state = createNewFranchise(
      { name: 'AC Valen', city: 'Valen', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(61)
    );
    expect(state.club.shortCode).toBe('VAL');

    const footballDiv = state.sports.football!;
    const legacySave = {
      ...state,
      club: {
        ...state.club,
        shortCode: 'AVA',
        kits: { ...state.club.kits!, sponsorText: 'AVA AIR' },
      },
      sports: {
        ...state.sports,
        football: {
          ...footballDiv,
          teams: footballDiv.teams.map((t, idx) =>
            t.isUser
              ? { ...t, shortCode: 'AVA' }
              : idx === 1
                ? { ...t, name: 'FK Jadran', shortCode: 'FJA', isOnlineGhost: false }
                : t
          ),
        },
      },
      rivalryLedger: {
        fk_jadran: {
          key: 'fk_jadran',
          clubName: 'FK Jadran',
          shortCode: 'FJA',
          primaryColor: '#2563EB',
          wins: 1,
          draws: 0,
          losses: 0,
          currentStreak: 1,
          lastThree: [],
          lastPlayedAt: t0,
        },
      },
    };

    const migrated = migrateFranchiseState(legacySave, t0);
    expect(migrated.club.shortCode).toBe('VAL');
    expect(migrated.club.kits?.sponsorText).toBe('VAL AIR');
    expect(migrated.sports.football?.teams.find((t) => t.isUser)?.shortCode).toBe('VAL');
    expect(migrated.sports.football?.teams.find((t) => t.name === 'FK Jadran')?.shortCode).toBe('JAD');
    expect(migrated.rivalryLedger?.fk_jadran?.shortCode).toBe('JAD');
  });

  it('prevents duplicate first/last athlete names and enforces pre-launch copy, pricing & save migration', () => {
    const rng = createRng(99);
    for (let i = 0; i < 400; i++) {
      const id = pickAthleteIdentity(i % 2 === 0 ? 'men' : 'women', rng, i < 120 ? 'oceania' : undefined);
      const parts = id.name.split(' ');
      expect(parts[0].toLowerCase()).not.toBe(parts[parts.length - 1].toLowerCase());
    }

    const passSku = STORE_PRODUCTS.find((p) => p.sku === 'season_pass_premium');
    expect(passSku?.priceLabel).toBe('€4.99 / season');

    const cosmeticsSku = STORE_PRODUCTS.find((p) => p.sku === 'club_identity_cosmetics');
    expect(cosmeticsSku?.subtitle).not.toContain('separate from Token Boutique');

    expect(STAFF_ROLE_SPECS.tactician.effect).toContain('Unit Sync');
    expect(STAFF_ROLE_SPECS.tactician.effect).not.toContain('Formation Chemistry');

    const handballTrophy = TROPHY_MUSEUM_CATALOG.find((t) => t.id === 'league_handball');
    expect(handballTrophy?.officialName).toBe('Continental Laurel Salver');
    const basketballTrophy = TROPHY_MUSEUM_CATALOG.find((t) => t.id === 'league_basketball');
    expect(basketballTrophy?.craftsmanshipLore).toContain('braided');
    expect(basketballTrophy?.craftsmanshipLore).not.toContain('flame-pillars');

    const marqueeAch = CAREER_ACHIEVEMENTS.find((a) => a.id === 'elite_star_75');
    expect(marqueeAch?.title).toBe('Marquee Signing');

    // Existing saves with legacy trophy titles & Medical Kit inbox messages migrate cleanly
    const base = createNewFranchise(
      { name: 'AC Valen', city: 'Valen', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(77)
    );
    const legacy = {
      ...base,
      trophies: [
        {
          id: 'tr_legacy_hb',
          sportId: 'handball' as const,
          season: 1,
          title: 'Handball Continental Meisterschale',
          wonAt: t0,
        },
      ],
      inbox: [
        {
          id: 'msg_legacy_med',
          sender: 'Football Medical & Discipline',
          subject: 'Squad Injury Report',
          body: 'Medical Report: Striker suffered a knock — heal instantly with a Medical Kit.',
          timestamp: t0,
          read: false,
          category: 'board' as const,
        },
      ],
    };
    const migrated = migrateFranchiseState(legacy, t0);
    expect(migrated.trophies?.[0]?.title).toBe('Handball Continental Laurel Salver');
    expect(migrated.inbox?.[0]?.body).toContain('Med-Lab Pack');
    expect(migrated.inbox?.[0]?.body).not.toContain('Medical Kit');
  });
});
