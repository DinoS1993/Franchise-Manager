import { describe, expect, it } from 'vitest';
import {
  buildAssociationGroupLadder,
  claimAssociationWeeklyChest,
  createClubAssociation,
  joinClubAssociation,
  leaveClubAssociation,
  MAX_ASSOCIATION_MEMBERS,
  playAssociationTournamentMatch,
  recruitPartnerClubIntoAssociation,
  syncAssociationWeek,
} from '../associations';
import { createNewFranchise } from '../franchise';
import {
  clearFinishedOmniShowdown,
  getOmniShowdownCooldownMs,
  playFullOmniShowdown,
  startOmniShowdown,
} from '../omniShowdown';
import { SEED_ONLINE_CLUBS } from '../pvp';
import { createRng } from '../rng';

describe('Phase 2: Omni-Sport Club Showdowns & Club Associations', () => {
  const t0 = 1_760_000_000_000;

  it('runs a Best-of-3 Omni-Sport Showdown to completion, awards payouts, and applies 12h cooldown', () => {
    const base = createNewFranchise(
      { name: 'Belgrade Omni FC', city: 'Belgrade', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(17)
    );
    const rival = SEED_ONLINE_CLUBS[0];

    const started = startOmniShowdown(base, rival, t0, createRng(19));
    expect(started.ok).toBe(true);
    expect(started.state.activeOmniShowdown?.bestOf).toBe(3);
    expect(started.state.activeOmniShowdown?.legs).toHaveLength(3);

    const completed = playFullOmniShowdown(started.state, rival, t0 + 1000, 42);
    expect(completed.ok).toBe(true);
    const finished = completed.state.activeOmniShowdown!;
    expect(['won', 'lost']).toContain(finished.status);
    expect(Math.max(finished.userWins, finished.oppWins)).toBe(2);
    expect(completed.state.treasury).toBeGreaterThan(base.treasury);
    expect(getOmniShowdownCooldownMs(completed.state, t0 + 5000)).toBeGreaterThan(0);

    // Cleans up completed series cleanly
    const cleared = clearFinishedOmniShowdown(completed.state);
    expect(cleared.activeOmniShowdown).toBeNull();
  });

  it('manages 4-6 member Club Associations, partner recruitment, weekly tournament matches, chests, and week promotion', () => {
    const founder = createNewFranchise(
      { name: 'Danube Titans', city: 'Belgrade', primaryColor: '#10B981', secondaryColor: '#F8FAFC' },
      t0,
      createRng(23)
    );
    const friend = createNewFranchise(
      { name: 'Sava Athletic', city: 'Novi Sad', primaryColor: '#F59E0B', secondaryColor: '#0F172A' },
      t0,
      createRng(29)
    );

    let assoc = createClubAssociation(founder, 'uid_founder', 'Balkan Union', 'BLK', '#10B981', t0, createRng(31));
    expect(assoc.members).toHaveLength(1);
    expect(assoc.code).toMatch(/^BLK-\d{3}$/);

    // Recruit partner clubs up to MAX_ASSOCIATION_MEMBERS (6)
    for (let i = 0; i < MAX_ASSOCIATION_MEMBERS - 1; i++) {
      const rec = recruitPartnerClubIntoAssociation(assoc, SEED_ONLINE_CLUBS, t0 + 100 + i);
      expect(rec.ok).toBe(true);
      assoc = rec.association;
    }
    expect(assoc.members).toHaveLength(MAX_ASSOCIATION_MEMBERS);

    // Real friend can still join a full association by replacing a bot partner slot
    const joined = joinClubAssociation(assoc, friend, 'uid_friend', t0 + 500);
    expect(joined.ok).toBe(true);
    assoc = joined.association;
    expect(assoc.members.some((m) => m.uid === 'uid_friend')).toBe(true);
    expect(assoc.members).toHaveLength(MAX_ASSOCIATION_MEMBERS);

    // Play 3 weekly tournament ties (partners contribute co-op points too!)
    let state = founder;
    for (let m = 0; m < 3; m++) {
      const res = playAssociationTournamentMatch(state, assoc, 'uid_founder', 'football', t0 + 1000 + m * 100, 100 + m);
      expect(res.ok).toBe(true);
      state = res.state;
      assoc = res.association;
    }
    expect(assoc.weeklyPoints).toBeGreaterThanOrEqual(50);

    // 4th match in same week blocked when devFastMode is false
    const fourth = playAssociationTournamentMatch(state, assoc, 'uid_founder', 'football', t0 + 2000, 999);
    expect(fourth.ok).toBe(false);

    // Group ladder always returns 4 associations sorted descending
    const ladder = buildAssociationGroupLadder(assoc);
    expect(ladder).toHaveLength(4);
    expect(ladder[0].points).toBeGreaterThanOrEqual(ladder[1].points);

    // Claim Bronze Weekly Chest once (and block duplicate claim)
    const chestRes = claimAssociationWeeklyChest(state, assoc, 1, t0 + 3000);
    expect(chestRes.ok).toBe(true);
    expect(chestRes.state.tokens).toBe(state.tokens + chestRes.chest!.rewardTokens);
    const dupChest = claimAssociationWeeklyChest(chestRes.state, assoc, 1, t0 + 3100);
    expect(dupChest.ok).toBe(false);

    // Next week rollover promotes Bronze -> Silver when weeklyPoints >= 180
    const highPtsAssoc = { ...assoc, weeklyPoints: 210 };
    const nextWeek = syncAssociationWeek(highPtsAssoc, t0 + 10 * 24 * 60 * 60 * 1000);
    expect(nextWeek.division).toBe('Silver');
    expect(nextWeek.weeklyPoints).toBe(0);

    // Leaving transfers founder role to remaining human member
    const left = leaveClubAssociation(assoc, 'uid_founder', t0 + 4000);
    expect(left.association?.founderUid).toBe('uid_friend');
  });
});
