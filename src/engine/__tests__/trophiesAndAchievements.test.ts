import { describe, expect, it } from 'vitest';
import {
  CAREER_ACHIEVEMENTS,
  claimAchievementReward,
  computeAchievementsWithRarity,
  getUnlockedAchievementIds,
} from '../achievements';
import { createNewFranchise } from '../franchise';
import { buildPublicClubSnapshot } from '../pvp';
import { createRng } from '../rng';
import {
  buildTrophyCabinetSlots,
  getTrophySpecForEntry,
  TROPHY_MUSEUM_CATALOG,
} from '../trophies';
import type { PublicClubSnapshot } from '../../types/game';

describe('Trophy Museum & Career Achievements with Global Rarity', () => {
  const t0 = 1_750_000_000_000;

  it('catalogs 17 museum trophies and matches both league and cup wins (including legacy entries)', () => {
    expect(TROPHY_MUSEUM_CATALOG).toHaveLength(17);
    for (const spec of TROPHY_MUSEUM_CATALOG) {
      expect(spec.imageUrl).toMatch(/^\/assets\/trophies\/trophy_.*\.jpg$/);
      expect(spec.materials.length).toBeGreaterThan(5);
      expect(spec.craftsmanshipLore.length).toBeGreaterThan(15);
    }

    const base = createNewFranchise(
      { name: 'Museum FC', city: 'Belgrade', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(42)
    );

    const enriched = {
      ...base,
      legendTrophies: 75,
      trophies: [
        {
          id: 'trp_1',
          title: 'Football Tier 2 Champion',
          sportId: 'football' as const,
          season: 2,
          wonAt: t0 + 1000,
        },
        {
          id: 'trp_2',
          title: 'Football Cup Winner',
          sportId: 'football' as const,
          kind: 'cup' as const,
          tier: 2,
          season: 2,
          wonAt: t0 + 2000,
        },
      ],
    };

    expect(getTrophySpecForEntry(enriched.trophies[0]).id).toBe('league_football');
    expect(getTrophySpecForEntry(enriched.trophies[1]).id).toBe('cup_football');

    const slots = buildTrophyCabinetSlots(enriched);
    const fbLeague = slots.find((s) => s.spec.id === 'league_football')!;
    const fbCup = slots.find((s) => s.spec.id === 'cup_football')!;
    const legendSlot = slots.find((s) => s.spec.id === 'pvp_legend')!;
    const bballLeague = slots.find((s) => s.spec.id === 'league_basketball')!;

    expect(fbLeague.unlocked).toBe(true);
    expect(fbLeague.wonCount).toBe(1);
    expect(fbLeague.highestTier).toBe(2);
    expect(fbCup.unlocked).toBe(true);
    expect(fbCup.wonCount).toBe(1);
    expect(legendSlot.unlocked).toBe(true);
    expect(legendSlot.wonCount).toBe(75);
    expect(bballLeague.unlocked).toBe(false);
  });

  it('evaluates career achievements, prevents double-claims, and syncs unlocked IDs into clubs_public', () => {
    const base = createNewFranchise(
      { name: 'Rarity United', city: 'Milan', primaryColor: '#10B981', secondaryColor: '#F8FAFC' },
      t0,
      createRng(7)
    );

    const progressed = {
      ...base,
      totalMatchesPlayed: 3,
      trophies: [
        {
          id: 'trp_cup',
          title: 'Football Cup Winner',
          sportId: 'football' as const,
          kind: 'cup' as const,
          season: 1,
          wonAt: t0 + 500,
        },
      ],
    };

    const unlocked = getUnlockedAchievementIds(progressed);
    expect(unlocked).toContain('first_kickoff');
    expect(unlocked).toContain('first_silverware');
    expect(unlocked).toContain('cup_specialist');

    // Syncs into lightweight clubs_public snapshot
    const pub = buildPublicClubSnapshot('uid_me', progressed);
    expect(pub.unlockedAchievementIds).toEqual(unlocked);
    expect(pub.trophiesCount).toBe(1);

    // Claiming grants cash, tokens, and prestige once
    const firstClaim = claimAchievementReward(progressed, 'first_kickoff', t0 + 1000);
    expect(firstClaim.ok).toBe(true);
    expect(firstClaim.state.treasury).toBe(progressed.treasury + firstClaim.spec!.rewardCash);
    expect(firstClaim.state.tokens).toBe(progressed.tokens + firstClaim.spec!.rewardTokens);
    expect(firstClaim.state.prestige).toBe(progressed.prestige + firstClaim.spec!.rewardPrestige);

    const duplicateClaim = claimAchievementReward(firstClaim.state, 'first_kickoff', t0 + 2000);
    expect(duplicateClaim.ok).toBe(false);

    // Unmet achievement cannot be claimed
    const lockedClaim = claimAchievementReward(firstClaim.state, 'grand_slam_8', t0 + 3000);
    expect(lockedClaim.ok).toBe(false);
  });

  it('switches from blended cohort rarity to pure live percentage when 10+ live Firestore clubs exist', () => {
    const base = createNewFranchise(
      { name: 'Live Sample FC', city: 'Paris', primaryColor: '#2563EB', secondaryColor: '#F59E0B' },
      t0,
      createRng(12)
    );
    const active = { ...base, totalMatchesPlayed: 1 };

    // Small sample (<10 live clubs) -> blended
    const blended = computeAchievementsWithRarity(active, [], 'uid_me');
    expect(blended.meta.totalCount).toBe(CAREER_ACHIEVEMENTS.length);
    expect(blended.meta.isBlended).toBe(true);
    expect(blended.meta.liveClubsCount).toBe(1);

    // 9 live peers + self = 10 live clubs -> pure live percentages (ignores bots!)
    const peers: PublicClubSnapshot[] = Array.from({ length: 9 }, (_, i) => ({
      uid: `peer_${i}`,
      clubName: `Peer Club ${i}`,
      shortCode: `P0${i}`,
      city: 'Berlin',
      primaryColor: '#10B981',
      secondaryColor: '#FFFFFF',
      prestige: 100,
      pvpElo: 1050,
      unlockedSports: ['football'],
      sportRatings: {},
      // 4 peers + self = 5/10 (50.0%) unlocked first_kickoff; 1 peer = 1/10 (10.0%) unlocked grand_slam_8
      unlockedAchievementIds:
        i < 4
          ? i === 0
            ? ['first_kickoff', 'grand_slam_8']
            : ['first_kickoff']
          : [],
      isBot: false,
      updatedAt: t0,
    }));

    // Add a bot that should be excluded from live rarity
    peers.push({
      uid: 'bot_ignored',
      clubName: 'Bot Club',
      shortCode: 'BOT',
      city: 'Botland',
      primaryColor: '#000000',
      secondaryColor: '#FFFFFF',
      prestige: 999,
      pvpElo: 1500,
      unlockedSports: ['football'],
      sportRatings: {},
      unlockedAchievementIds: ['grand_slam_8'],
      isBot: true,
      updatedAt: t0,
    });

    const live = computeAchievementsWithRarity(active, peers, 'uid_me');
    expect(live.meta.isBlended).toBe(false);
    expect(live.meta.liveClubsCount).toBe(10);

    const kickoff = live.items.find((a) => a.id === 'first_kickoff')!;
    const grandSlam = live.items.find((a) => a.id === 'grand_slam_8')!;
    expect(kickoff.globalPct).toBe(50);
    expect(kickoff.rarity).toBe('Common');
    expect(grandSlam.globalPct).toBe(10);
    expect(grandSlam.rarity).toBe('Rare');
  });
});
