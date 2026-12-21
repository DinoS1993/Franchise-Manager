import { describe, expect, it } from 'vitest';
import { calculateMatchFinancials } from '../economy';
import { getFacilityUpgradeCost } from '../facilities';
import { createNewFranchise, playNextMatch, swapLineupPlayers } from '../franchise';
import { getResolvedClubKits, updateClubKits } from '../kitDesigner';
import { buildSeasonSummary, startNextSeason } from '../league';
import { computeMatchTeamStrengths } from '../matchSimulator';
import {
  addRewardToStash,
  canPlayFreeDrawFrenzy,
  commitDrawFrenzyResult,
  generateDrawFrenzyCards,
  type DrawFrenzyStash,
} from '../miniEvent';
import { createRng } from '../rng';
import {
  activateSecretTrainingCamp,
  computeSeasonAwards,
  MAX_SECRET_CAMPS_PER_SEASON,
  MENTORSHIP_CASH_COST,
  negotiateTransferTarget,
  recallLoanedAthlete,
  runVeteranMentorship,
  SECRET_CAMP_CASH_COST,
  SECRET_CAMP_TOKEN_COST,
  sendAthleteOnSeasonLoan,
  updateClubRecordsFromMatch,
} from '../seasonLifecycle';

describe('Phase 3 & Phase 4 — Squad Lifecycle, Ceremonies, Draw Frenzy, Kit Studio & Economy', () => {
  const t0 = 1_750_000_000_000;

  const makeClub = (seed = 42) =>
    createNewFranchise(
      { name: 'Dynasty United', city: 'Belgrade', primaryColor: '#0284C7', secondaryColor: '#F59E0B' },
      t0,
      createRng(seed)
    );

  it('computes End-of-Season Awards Gala and tracks All-Time Club Records Book', () => {
    const base = makeClub(101);
    const div = base.sports.football!;
    const enrichedRoster = div.roster.map((a, idx) =>
      idx === 0
        ? { ...a, seasonStats: { matches: 10, goalsOrPoints: 18, stops: 2, ratingSum: 86, motm: 4 } }
        : idx === 1
          ? { ...a, age: 19, seasonStats: { matches: 10, goalsOrPoints: 7, stops: 4, ratingSum: 79, motm: 1 } }
          : idx === 2
            ? { ...a, defense: 88, seasonStats: { matches: 10, goalsOrPoints: 1, stops: 34, ratingSum: 77, motm: 1 } }
            : a
    );
    const enrichedDiv = { ...div, roster: enrichedRoster };

    const awards = computeSeasonAwards(enrichedDiv);
    expect(awards.mvp.name).toBe(enrichedRoster[0].name);
    expect(awards.topScorer.name).toBe(enrichedRoster[0].name);
    expect(awards.youngStar.name).toBe(enrichedRoster[1].name);
    expect(awards.defensiveWall.name).toBe(enrichedRoster[2].name);

    const summary = buildSeasonSummary(enrichedDiv, t0);
    expect(summary.awards).toBeDefined();
    expect(summary.awards?.mvp.name).toBe(enrichedRoster[0].name);

    const played = playNextMatch(base, 'football', t0 + 1000, 77);
    expect(played.ok).toBe(true);
    expect(played.match).toBeDefined();
    const match = played.match!;
    const userScore = match.userIsHome ? match.homeScore : match.awayScore;
    const oppScore = match.userIsHome ? match.awayScore : match.homeScore;

    const records = updateClubRecordsFromMatch(base, match);
    expect(records.totalGoalsOrPoints).toBe(userScore);
    if (userScore > oppScore) {
      expect(records.totalWins).toBe(1);
      expect(records.currentWinStreak).toBe(1);
      expect(records.longestWinStreak).toBe(1);
      expect(records.biggestWinMargin).toBe(userScore - oppScore);
    }
  });

  it('activates Secret Training Camp (+5% matchday surge), enforces 3/season cap, and consumes after league match', () => {
    const base = { ...makeClub(102), treasury: 500_000, tokens: 30 };
    const div = base.sports.football!;
    const userTeam = div.teams.find((t) => t.isUser)!;
    const oppTeam = div.teams.find((t) => !t.isUser)!;

    const beforeStr = computeMatchTeamStrengths({
      state: base,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: oppTeam,
    });

    const booked = activateSecretTrainingCamp(base, 'football', t0);
    expect(booked.ok).toBe(true);
    expect(booked.state.treasury).toBe(500_000 - SECRET_CAMP_CASH_COST);
    expect(booked.state.tokens).toBe(30 - SECRET_CAMP_TOKEN_COST);
    expect(booked.state.sports.football!.secretCampActive).toBe(true);
    expect(booked.state.sports.football!.secretCampsUsed).toBe(1);

    const boostedStr = computeMatchTeamStrengths({
      state: booked.state,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: oppTeam,
    });
    expect(boostedStr.userStrength.attack).toBeGreaterThan(beforeStr.userStrength.attack);
    expect(boostedStr.userStrength.defense).toBeGreaterThan(beforeStr.userStrength.defense);
    expect(boostedStr.userStrength.control).toBeGreaterThan(beforeStr.userStrength.control);

    // Reject double booking while active
    const dup = activateSecretTrainingCamp(booked.state, 'football', t0 + 1000);
    expect(dup.ok).toBe(false);

    // Playing a league match consumes secretCampActive and updates clubRecords
    const played = playNextMatch(booked.state, 'football', t0 + 5000, 15);
    expect(played.ok).toBe(true);
    expect(played.state.sports.football!.secretCampActive).toBe(false);
    expect(played.state.clubRecords).toBeDefined();

    // Enforce MAX_SECRET_CAMPS_PER_SEASON cap
    const maxedState = {
      ...played.state,
      sports: {
        ...played.state.sports,
        football: {
          ...played.state.sports.football!,
          secretCampsUsed: MAX_SECRET_CAMPS_PER_SEASON,
          secretCampActive: false,
        },
      },
    };
    expect(activateSecretTrainingCamp(maxedState, 'football', t0 + 6000).ok).toBe(false);
  });

  it('runs Veteran-to-Youth Mentorship passing trait and OVR/POT growth', () => {
    const base = { ...makeClub(103), treasury: 300_000 };
    const div = base.sports.football!;
    const roster = div.roster.map((a, idx) =>
      idx === 0
        ? { ...a, age: 29, overall: 78, specialAbility: 'playmaker' as const }
        : idx === 1
          ? { ...a, age: 19, overall: 64, potential: 78, specialAbility: undefined }
          : a
    );
    const ready = {
      ...base,
      sports: { ...base.sports, football: { ...div, roster } },
    };

    const res = runVeteranMentorship(ready, 'football', roster[0].id, roster[1].id, t0);
    expect(res.ok).toBe(true);
    expect(res.state.treasury).toBe(300_000 - MENTORSHIP_CASH_COST);
    const updatedMentee = res.state.sports.football!.roster.find((a) => a.id === roster[1].id)!;
    expect(updatedMentee.specialAbility).toBe('playmaker');
    expect(updatedMentee.overall).toBeGreaterThan(64);
    expect(updatedMentee.potential).toBeGreaterThanOrEqual(81);

    // 1 per season per division limit
    const second = runVeteranMentorship(res.state, 'football', roster[0].id, roster[1].id, t0 + 1000);
    expect(second.ok).toBe(false);
  });

  it('handles Season Development Loans: waives wages, blocks lineup swaps, recalls, and grows +3..+5 OVR on return', () => {
    const base = makeClub(104);
    const div = base.sports.football!;
    const benchAthlete = div.roster.find((a) => !div.starterIds.includes(a.id))!;
    const starterAthlete = div.roster.find((a) => div.starterIds.includes(a.id))!;

    const wagesBefore = calculateMatchFinancials(base, 'football', true, 'win', 65).wageCost;
    const loaned = sendAthleteOnSeasonLoan(base, 'football', benchAthlete.id, t0, createRng(5));
    expect(loaned.ok).toBe(true);
    expect(loaned.loanClub).toBeTruthy();

    // Wage bill drops while away
    const wagesWhileAway = calculateMatchFinancials(loaned.state, 'football', true, 'win', 65).wageCost;
    expect(wagesWhileAway).toBe(wagesBefore - benchAthlete.wage);

    // Cannot swap a loaned player into starters
    const swapTry = swapLineupPlayers(loaned.state, 'football', starterAthlete.id, benchAthlete.id);
    expect(swapTry.sports.football!.starterIds).not.toContain(benchAthlete.id);

    // Season N+1 returns loaned player with +3..+5 OVR growth and resets camp/mentorship counters
    const readyRollover = {
      ...loaned.state,
      sports: {
        ...loaned.state.sports,
        football: {
          ...loaned.state.sports.football!,
          secretCampsUsed: 2,
          secretCampActive: true,
          mentorshipsUsed: 1,
          pendingSeasonSummary: buildSeasonSummary(loaned.state.sports.football!, t0),
        },
      },
    };
    const rolled = startNextSeason(readyRollover, 'football', t0 + 10_000, createRng(9));
    expect(rolled.ok).toBe(true);
    const nextDiv = rolled.state.sports.football!;
    const returned = nextDiv.roster.find((a) => a.id === benchAthlete.id)!;
    expect(returned.onLoan).toBe(false);
    expect(returned.overall).toBeGreaterThanOrEqual(benchAthlete.overall + 3);
    expect(nextDiv.secretCampsUsed).toBe(0);
    expect(nextDiv.secretCampActive).toBe(false);
    expect(nextDiv.mentorshipsUsed).toBe(0);

    // Mid-season recall also works cleanly
    const recalled = recallLoanedAthlete(loaned.state, 'football', benchAthlete.id, t0 + 2000);
    expect(recalled.ok).toBe(true);
    expect(recalled.state.sports.football!.roster.find((a) => a.id === benchAthlete.id)!.onLoan).toBe(false);
  });

  it('negotiates Direct Market transfer targets with counter-offers and blocks repeat attempts', () => {
    const base = { ...makeClub(105), tokens: 20, prestige: 1200 };
    const paidTarget = base.transferMarket.targets.find((t) => !t.isFreeAgent && t.price > 0)!;
    expect(paidTarget).toBeDefined();

    const neg = negotiateTransferTarget(base, paidTarget.id, 'cash_plus_tokens', t0, createRng(1));
    expect(neg.ok).toBe(true);
    expect(neg.state.tokens).toBe(17);
    const updatedTarget = neg.state.transferMarket.targets.find((t) => t.id === paidTarget.id)!;
    expect(updatedTarget.negotiated).toBe(true);
    expect(updatedTarget.originalPrice).toBe(paidTarget.price);
    if (neg.accepted) {
      expect(updatedTarget.price).toBeLessThan(paidTarget.price);
    }

    // Cannot negotiate the same target twice
    const repeat = negotiateTransferTarget(neg.state, paidTarget.id, 'cash_discount', t0 + 1000);
    expect(repeat.ok).toBe(false);
  });

  it('runs Daily Draw Frenzy safely on Round 1, includes 1 Red Card on Rounds 2+, and commits stash', () => {
    const base = { ...makeClub(106), tokens: 20 };
    expect(canPlayFreeDrawFrenzy(base, t0)).toBe(true);

    const r1Cards = generateDrawFrenzyCards(1, createRng(11));
    expect(r1Cards).toHaveLength(4);
    expect(r1Cards.some((c) => c.kind === 'bust')).toBe(false);

    const r3Cards = generateDrawFrenzyCards(3, createRng(12));
    expect(r3Cards).toHaveLength(4);
    expect(r3Cards.filter((c) => c.kind === 'bust')).toHaveLength(1);

    let stash: DrawFrenzyStash = { cash: 0, tokens: 0, restPacks: 0, moralePacks: 0, passXp: 0 };
    stash = addRewardToStash(stash, { kind: 'cash', amount: 45_000, label: '+€45k' });
    stash = addRewardToStash(stash, { kind: 'tokens', amount: 3, label: '+3T' });
    stash = addRewardToStash(stash, { kind: 'rest', amount: 2, label: '+2 Rest' });
    stash = addRewardToStash(stash, { kind: 'xp', amount: 60, label: '+60 XP' });

    const commit = commitDrawFrenzyResult(base, stash, {}, t0);
    expect(commit.ok).toBe(true);
    expect(commit.state.treasury).toBe(base.treasury + 45_000);
    expect(commit.state.tokens).toBe(23);
    expect(canPlayFreeDrawFrenzy(commit.state, t0)).toBe(false);
  });

  it('persists Home & Away Club Kits and syncs club primary colors across divisions', () => {
    const base = makeClub(107);
    const defaults = getResolvedClubKits(base.club);
    expect(defaults.home.primary).toBe('#0284C7');

    const updated = updateClubKits(
      base,
      {
        home: { primary: '#DC2626', secondary: '#F8FAFC', accent: '#F59E0B', pattern: 'hoops' },
        away: { primary: '#0F172A', secondary: '#06B6D4', accent: '#F8FAFC', pattern: 'chevron' },
        sponsorText: 'APEX GLOBAL',
      },
      t0 + 500
    );

    expect(updated.club.kits?.home.pattern).toBe('hoops');
    expect(updated.club.kits?.away.pattern).toBe('chevron');
    expect(updated.club.primaryColor).toBe('#DC2626');
    const userTeam = updated.sports.football!.teams.find((t) => t.isUser)!;
    expect(userTeam.primaryColor).toBe('#DC2626');
  });

  it('keeps Facility Lv.0-6 costs intact while tapering Lv.7-15 into an achievable 8-12 month F2P economy', () => {
    // Lv.0-6 unchanged: stadium baseCost 220_000, mult 1.65
    expect(getFacilityUpgradeCost('stadium', 1)).toBe(365_000);
    expect(getFacilityUpgradeCost('stadium', 6)).toBe(4_440_000);

    // Lv.14 (to Lv.15) tapered cleanly under €15M instead of the old €260M+ cliff
    const lv14Cost = getFacilityUpgradeCost('stadium', 14);
    expect(lv14Cost).toBe(14_555_000);
    expect(lv14Cost).toBeLessThan(15_000_000);
  });
});
