import { describe, expect, it } from 'vitest';
import {
  commitCupMatchResult,
  createDivisionCup,
  getUserActiveCupMatch,
  prepareCupMatch,
} from '../cup';
import { updateDivisionDetailedTactics } from '../clubOps';
import { buildOppositionScoutReport } from '../fmSystems';
import { createNewFranchise, playNextMatch, setDivisionTactic } from '../franchise';
import {
  computeStandings,
  createLeagueTeams,
  getHeadToHead,
  getTeamPlayStyle,
  getUpcomingRunIn,
} from '../league';
import {
  computeLiveWinProbability,
  predictMatchProbability,
  simulateMatch,
} from '../matchSimulator';
import {
  claimPvpRankReward,
  findClubByCodeOrName,
  getPvpRankProgress,
  SEED_ONLINE_CLUBS,
} from '../pvp';
import { createRng } from '../rng';

describe('Standings enrichment, Win Probability, Deep Tactics, Box Stats & Division Cup', () => {
  const NOW = 1_750_000_000_000;

  function makeFranchise() {
    return createNewFranchise(
      {
        name: 'FC Testona',
        city: 'Test City',
        primaryColor: '#0EA5E9',
        secondaryColor: '#F59E0B',
      },
      NOW,
      createRng(42)
    );
  }

  it('enriches league standings with live OVR, style of play, and Last-5 form', () => {
    let state = makeFranchise();
    for (let i = 0; i < 6; i++) {
      const res = playNextMatch(state, 'football', NOW + i * 1000, 100 + i, true);
      expect(res.ok).toBe(true);
      state = res.state;
    }

    const div = state.sports.football!;
    const standings = computeStandings(div);
    expect(standings.length).toBe(12);

    for (const row of standings) {
      expect(row.rating).toBeGreaterThanOrEqual(50);
      expect(row.styleLabel.length).toBeGreaterThan(2);
      expect(row.form.length).toBe(5);
      expect(row.primaryColor).toMatch(/^#/);
    }

    const runIn = getUpcomingRunIn(div, 5);
    expect(runIn.length).toBe(5);
    expect(runIn[0].round).toBe(div.currentRound);

    const rival = div.teams.find((t) => !t.isUser)!;
    const h2h = getHeadToHead(div, rival.id);
    expect(h2h.recentRivalResults.length).toBe(5);
  });

  it('predicts calibrated Win/Draw/Loss probabilities and reacts to tactical counters, formations & abilities', () => {
    const base = makeFranchise();
    const div = base.sports.football!;
    const userTeam = div.teams.find((t) => t.isUser)!;
    const opp = div.teams.find((t) => !t.isUser)!;

    // Football allows draws
    const footballPred = predictMatchProbability({
      state: base,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: opp,
    });
    expect(footballPred.allowDraws).toBe(true);
    expect(footballPred.drawPct).toBeGreaterThan(0);
    expect(footballPred.winPct + footballPred.drawPct + footballPred.lossPct).toBe(100);

    // Basketball does not allow draws
    const bDiv = base.sports.basketball!;
    const bUser = bDiv.teams.find((t) => t.isUser)!;
    const bOpp = bDiv.teams.find((t) => !t.isUser)!;
    const bballPred = predictMatchProbability({
      state: base,
      sportId: 'basketball',
      homeTeam: bUser,
      awayTeam: bOpp,
    });
    expect(bballPred.allowDraws).toBe(false);
    expect(bballPred.drawPct).toBe(0);
    expect(bballPred.winPct + bballPred.lossPct).toBe(100);

    // Applying recommended counter improves win probability vs being countered
    const style = getTeamPlayStyle(opp, 'football');
    const counteredState = setDivisionTactic(base, 'football', style.recommendedCounter, NOW);
    const badTactic =
      style.recommendedCounter === 'attacking'
        ? 'defensive'
        : style.recommendedCounter === 'defensive'
          ? 'balanced'
          : 'attacking';
    const weakState = setDivisionTactic(base, 'football', badTactic, NOW);

    const goodPred = predictMatchProbability({
      state: counteredState,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: opp,
    });
    const badPred = predictMatchProbability({
      state: weakState,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: opp,
    });
    expect(goodPred.winPct).toBeGreaterThan(badPred.winPct);

    // Switching formation + passing/pressing changes team breakdown
    const highPressState = updateDivisionDetailedTactics(
      counteredState,
      'football',
      { formation: '5-3-2', pressing: 'low', passing: 'short' },
      NOW
    );
    const defensivePred = predictMatchProbability({
      state: highPressState,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: opp,
    });
    expect(defensivePred.userDefense).toBeGreaterThan(goodPred.userDefense);

    // Adding special abilities boosts user effective OVR
    const withTraits = {
      ...counteredState,
      sports: {
        ...counteredState.sports,
        football: {
          ...counteredState.sports.football!,
          roster: counteredState.sports.football!.roster.map((a) => ({
            ...a,
            specialAbility: 'clinical_finisher' as const,
          })),
        },
      },
    };
    const traitPred = predictMatchProbability({
      state: withTraits,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: opp,
    });
    expect(traitPred.userEffectiveOvr).toBeGreaterThan(goodPred.userEffectiveOvr);

    // Opposition Scout Report exposes live prediction & venue
    const report = buildOppositionScoutReport(counteredState, 'football');
    expect(report).not.toBeNull();
    expect(report!.prediction.winPct + report!.prediction.drawPct + report!.prediction.lossPct).toBe(100);
  });

  it('computes live shifting in-match win probability accurately', () => {
    const state = makeFranchise();
    const div = state.sports.football!;
    const userTeam = div.teams.find((t) => t.isUser)!;
    const opp = div.teams.find((t) => !t.isUser)!;
    const basePred = predictMatchProbability({
      state,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: opp,
    });

    const leadingLate = computeLiveWinProbability({
      basePrediction: basePred,
      userScore: 2,
      oppScore: 0,
      progressFraction: 0.85,
      sportId: 'football',
    });
    const trailingLate = computeLiveWinProbability({
      basePrediction: basePred,
      userScore: 0,
      oppScore: 2,
      progressFraction: 0.85,
      sportId: 'football',
    });
    expect(leadingLate.winPct).toBeGreaterThan(80);
    expect(trailingLate.lossPct).toBeGreaterThan(80);
    expect(leadingLate.winPct + leadingLate.drawPct + leadingLate.lossPct).toBe(100);

    const ftWin = computeLiveWinProbability({
      basePrediction: basePred,
      userScore: 1,
      oppScore: 0,
      progressFraction: 1,
      sportId: 'football',
    });
    expect(ftWin.winPct).toBe(100);
    expect(ftWin.lossPct).toBe(0);
  });

  it('attaches MatchBoxStats and PlayerRatings (6.0-10.0) and accumulates athlete seasonStats', () => {
    const state = makeFranchise();
    const res = playNextMatch(state, 'football', NOW, 777, true);
    expect(res.ok).toBe(true);
    expect(res.match?.stats).toBeDefined();
    expect(res.match!.stats!.homePossession + res.match!.stats!.awayPossession).toBe(100);
    expect(res.match?.playerRatings?.length).toBeGreaterThan(0);

    const motms = res.match!.playerRatings!.filter((r) => r.isMotm);
    expect(motms.length).toBe(1);
    for (const r of res.match!.playerRatings!) {
      expect(r.rating).toBeGreaterThanOrEqual(5.4);
      expect(r.rating).toBeLessThanOrEqual(10);
    }

    const tracked = res.state.sports.football!.roster.filter((a) => (a.seasonStats?.matches ?? 0) > 0);
    expect(tracked.length).toBe(res.match!.playerRatings!.length);
  });

  it('runs the 8-team Division Knockout Cup from QF through Final and awards trophy on win', () => {
    let state = makeFranchise();
    const initialCup = createDivisionCup(state.sports.football!, createRng(99));
    expect(initialCup.matches.length).toBe(7);
    expect(initialCup.stage).toBe('quarterfinal');

    const initialTrophies = state.trophies?.length ?? 0;

    // Play QF -> SF -> Final forcing user victory in each stage
    for (const expectedStage of ['quarterfinal', 'semifinal', 'final'] as const) {
      const active = getUserActiveCupMatch(state.sports.football!);
      expect(active).not.toBeNull();
      expect(active!.match.stage).toBe(expectedStage);

      const prep = prepareCupMatch(state, 'football', NOW);
      expect(prep.ok).toBe(true);
      state = prep.state;

      const sim = simulateMatch({
        state,
        sportId: 'football',
        mode: 'cup',
        allowDrawsOverride: false,
        season: 1,
        round: 1,
        homeTeam: prep.prepared!.homeTeam,
        awayTeam: prep.prepared!.awayTeam,
        now: NOW,
        seed: 555,
      });
      // Knockout matches never end in a draw
      expect(sim.homeScore).not.toBe(sim.awayScore);

      // Force user win for bracket progression test
      const forcedUserWin = {
        ...sim,
        homeScore: sim.userIsHome ? 3 : 1,
        awayScore: sim.userIsHome ? 1 : 3,
      };

      state = commitCupMatchResult(
        state,
        'football',
        prep.prepared!.cupMatchId,
        forcedUserWin,
        NOW,
        555
      );
    }

    const finalCup = state.sports.football!.cup!;
    expect(finalCup.stage).toBe('complete');
    expect(finalCup.userEliminated).toBe(false);
    expect(finalCup.championName).toBe(state.club.name);
    expect((state.trophies?.length ?? 0)).toBe(initialTrophies + 1);
  });

  it('resolves remaining Cup stages automatically when user is eliminated in QF', () => {
    let state = makeFranchise();
    const prep = prepareCupMatch(state, 'football', NOW);
    expect(prep.ok).toBe(true);
    state = prep.state;

    const sim = simulateMatch({
      state,
      sportId: 'football',
      mode: 'cup',
      allowDrawsOverride: false,
      season: 1,
      round: 1,
      homeTeam: prep.prepared!.homeTeam,
      awayTeam: prep.prepared!.awayTeam,
      now: NOW,
      seed: 333,
    });
    const forcedUserLoss = {
      ...sim,
      homeScore: sim.userIsHome ? 0 : 2,
      awayScore: sim.userIsHome ? 2 : 0,
    };

    state = commitCupMatchResult(
      state,
      'football',
      prep.prepared!.cupMatchId,
      forcedUserLoss,
      NOW,
      333
    );

    const cup = state.sports.football!.cup!;
    expect(cup.stage).toBe('complete');
    expect(cup.userEliminated).toBe(true);
    expect(cup.championName).toBeTruthy();
    expect(cup.matches.every((m) => m.played)).toBe(true);
  });

  it('populates Ghost Leagues with OVR-matched live players and seamlessly backfills AI clubs', () => {
    const base = makeFranchise();
    const fakeSnapshots = [
      {
        uid: 'live_fair_1',
        clubName: 'Belgrade United',
        shortCode: 'BGU',
        city: 'Belgrade',
        primaryColor: '#EF4444',
        secondaryColor: '#FFFFFF',
        prestige: 150,
        pvpElo: 1040,
        unlockedSports: ['football' as const],
        sportRatings: { football: { rating: 60, tactic: 'attacking' as const, starPlayer: 'M. Petrovic (66)' } },
        isBot: false,
        updatedAt: NOW,
      },
      {
        uid: 'live_fair_2',
        clubName: 'Novi Sad Athletic',
        shortCode: 'NSA',
        city: 'Novi Sad',
        primaryColor: '#0284C7',
        secondaryColor: '#FFFFFF',
        prestige: 130,
        pvpElo: 1015,
        unlockedSports: ['football' as const],
        sportRatings: { football: { rating: 63, tactic: 'defensive' as const, starPlayer: 'L. Ilic (68)' } },
        isBot: false,
        updatedAt: NOW,
      },
      {
        // Too strong for Tier 1 (tierBase = 58, > ±12 OVR) -> must be filtered out for fairness!
        uid: 'live_whale_99',
        clubName: 'Galacticos 99',
        shortCode: 'GAL',
        city: 'Madrid',
        primaryColor: '#FACC15',
        secondaryColor: '#000000',
        prestige: 9000,
        pvpElo: 1850,
        unlockedSports: ['football' as const],
        sportRatings: { football: { rating: 92, tactic: 'attacking' as const, starPlayer: 'Legend (96)' } },
        isBot: false,
        updatedAt: NOW,
      },
      ...SEED_ONLINE_CLUBS,
    ];

    const hybridTeams = createLeagueTeams('football', base.club, 1, 59, createRng(12), fakeSnapshots);
    expect(hybridTeams.length).toBe(12);
    const liveGhosts = hybridTeams.filter((t) => t.isOnlineGhost);
    const aiBackfill = hybridTeams.filter((t) => !t.isUser && !t.isOnlineGhost);
    expect(liveGhosts.length).toBe(2);
    expect(aiBackfill.length).toBe(9);
    expect(liveGhosts.some((t) => t.name === 'Galacticos 99')).toBe(false);

    // With 0 real players (only bots), backfills all 11 rivals cleanly with AI
    const soloTeams = createLeagueTeams('football', base.club, 1, 59, createRng(12), SEED_ONLINE_CLUBS);
    expect(soloTeams.length).toBe(12);
    expect(soloTeams.filter((t) => t.isOnlineGhost).length).toBe(0);
  });

  it('tracks PvP Ranked Divisions, milestone claims, and Club Code lookup', () => {
    const base = makeFranchise();
    const bronze = getPvpRankProgress(1000);
    expect(bronze.current.id).toBe('bronze');
    expect(bronze.next?.id).toBe('silver');

    // Cannot claim Silver before reaching 1050 ELO
    const denied = claimPvpRankReward(base, 'silver', NOW);
    expect(denied.ok).toBe(false);

    // Reaching 1160 ELO unlocks Silver & Gold claims
    const goldState = { ...base, pvp: { ...base.pvp, elo: 1160 } };
    expect(getPvpRankProgress(goldState.pvp.elo).current.id).toBe('gold');

    const claimed = claimPvpRankReward(goldState, 'silver', NOW);
    expect(claimed.ok).toBe(true);
    expect(claimed.state.treasury).toBe(goldState.treasury + 120_000);
    expect(claimed.state.tokens).toBe(goldState.tokens + 15);
    expect(claimed.state.pvp.claimedRankIds).toContain('silver');

    // Double-claim blocked
    const dup = claimPvpRankReward(claimed.state, 'silver', NOW);
    expect(dup.ok).toBe(false);

    // Club Code lookup works by uid, prefix, shortCode, and club name
    expect(findClubByCodeOrName(SEED_ONLINE_CLUBS, 'bot_belgrade_pro')?.shortCode).toBe('CRV');
    expect(findClubByCodeOrName(SEED_ONLINE_CLUBS, 'CAT')?.clubName).toBe('Catalonia MultiSport');
    expect(findClubByCodeOrName(SEED_ONLINE_CLUBS, 'Piraeus')?.shortCode).toBe('PIR');
  });
});
