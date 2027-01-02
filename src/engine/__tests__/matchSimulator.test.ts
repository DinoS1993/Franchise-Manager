import { describe, expect, it } from 'vitest';
import { getLineupAverageRating } from '../athlete';
import { updateDivisionDetailedTactics } from '../clubOps';
import { createNewFranchise, unlockSportDivision } from '../franchise';
import { predictMatchProbability, simulateMatch } from '../matchSimulator';
import { buildPublicClubSnapshot, snapshotToLeagueTeam } from '../pvp';
import { createRng } from '../rng';
import { buildCounterTacticsForOpponent, deriveOpponentTacticsForTeam } from '../tactics';

function makeTestFranchise() {
  const base = createNewFranchise(
    {
      name: 'FC Test Omni',
      city: 'Barcelona',
      primaryColor: '#0EA5E9',
      secondaryColor: '#F59E0B',
    },
    1_700_000_000_000,
    createRng(42)
  );
  return {
    ...base,
    treasury: 10_000_000,
    prestige: 1000,
    facilities: {
      ...base.facilities,
      arena: { ...base.facilities.arena, level: 3 },
      aquatic_center: { ...base.facilities.aquatic_center, level: 1 },
      tennis_center: { ...base.facilities.tennis_center, level: 1 },
    },
  };
}

describe('matchSimulator', () => {
  it('simulates Men’s Football with 2 halves, commentary, and financials', () => {
    const state = makeTestFranchise();
    const div = state.sports.football!;
    const home = div.teams[0];
    const away = div.teams[1];

    const result = simulateMatch({
      state,
      sportId: 'football',
      season: 1,
      round: 1,
      homeTeam: home,
      awayTeam: away,
      now: 1_700_000_000_000,
      seed: 101,
    });

    expect(result.periodScores).toHaveLength(2);
    expect(result.homeScore).toBeGreaterThanOrEqual(0);
    expect(result.awayScore).toBeGreaterThanOrEqual(0);
    expect(result.homeScore).toBeLessThanOrEqual(12);
    expect(result.events[0].type).toBe('kickoff');
    expect(result.events[result.events.length - 1].type).toBe('full_time');
    expect(result.financials.ticketIncome).toBeGreaterThan(0);
    expect(result.financials.wageCost).toBeGreaterThan(0);
    expect(result.financials.prestigeDelta).toBeGreaterThan(0);
  });

  it('simulates Men’s Basketball with 4 quarters, realistic basketball scoring, and no ties', () => {
    const state = makeTestFranchise();
    const div = state.sports.basketball!;
    const result = simulateMatch({
      state,
      sportId: 'basketball',
      season: 1,
      round: 1,
      homeTeam: div.teams[0],
      awayTeam: div.teams[1],
      now: 1_700_000_000_000,
      seed: 202,
    });

    expect(result.periodScores.length).toBeGreaterThanOrEqual(4);
    expect(result.homeScore).not.toBe(result.awayScore);
    expect(result.homeScore + result.awayScore).toBeGreaterThan(55);
    expect(result.events.some((e) => e.type === 'score')).toBe(true);
  });

  it('simulates Best-of-5 Volleyball sets and 5-rubber Tennis Club Ties via JSON configs', () => {
    let state = makeTestFranchise();
    const vbUnlock = unlockSportDivision(state, 'volleyball', 1_700_000_000_000, createRng(11));
    expect(vbUnlock.ok).toBe(true);
    state = vbUnlock.state;

    const vbDiv = state.sports.volleyball!;
    const vbMatch = simulateMatch({
      state,
      sportId: 'volleyball',
      season: 1,
      round: 1,
      homeTeam: vbDiv.teams[0],
      awayTeam: vbDiv.teams[1],
      now: 1_700_000_000_000,
      seed: 303,
    });

    expect(Math.max(vbMatch.homeScore, vbMatch.awayScore)).toBe(3);
    expect(vbMatch.periodScores.length).toBeGreaterThanOrEqual(3);
    expect(vbMatch.periodScores.length).toBeLessThanOrEqual(5);

    const tennisUnlock = unlockSportDivision(state, 'tennis', 1_700_000_000_000, createRng(12));
    expect(tennisUnlock.ok).toBe(true);
    state = tennisUnlock.state;

    const tennisDiv = state.sports.tennis!;
    const tennisMatch = simulateMatch({
      state,
      sportId: 'tennis',
      season: 1,
      round: 1,
      homeTeam: tennisDiv.teams[0],
      awayTeam: tennisDiv.teams[1],
      now: 1_700_000_000_000,
      seed: 404,
    });

    expect(tennisMatch.homeScore + tennisMatch.awayScore).toBe(5);
    expect(tennisMatch.periodScores).toHaveLength(5);
    expect(tennisMatch.periodScores[0].detail).toContain('Singles #1');
  });

  it('produces deterministic results when given the same seed', () => {
    const state = makeTestFranchise();
    const div = state.sports.football!;

    const a = simulateMatch({
      state,
      sportId: 'football',
      season: 1,
      round: 1,
      homeTeam: div.teams[0],
      awayTeam: div.teams[2],
      now: 1_700_000_000_000,
      seed: 9999,
    });

    const b = simulateMatch({
      state,
      sportId: 'football',
      season: 1,
      round: 1,
      homeTeam: div.teams[0],
      awayTeam: div.teams[2],
      now: 1_700_000_000_000,
      seed: 9999,
    });

    expect(a.homeScore).toBe(b.homeScore);
    expect(a.awayScore).toBe(b.awayScore);
    expect(a.events.length).toBe(b.events.length);
  });

  it('awards strictly 1 goal per Handball scoring event (never 2 or 3)', () => {
    let state = makeTestFranchise();
    const hbUnlock = unlockSportDivision(state, 'handball', 1_700_000_000_000, createRng(19));
    expect(hbUnlock.ok).toBe(true);
    state = hbUnlock.state;

    const hbDiv = state.sports.handball!;
    const result = simulateMatch({
      state,
      sportId: 'handball',
      season: 1,
      round: 1,
      homeTeam: hbDiv.teams[0],
      awayTeam: hbDiv.teams[1],
      now: 1_700_000_000_000,
      seed: 515,
    });

    const scoreEvents = result.events.filter((ev) => ev.type === 'score');
    expect(scoreEvents.length).toBeGreaterThan(20);
    for (const ev of scoreEvents) {
      expect(ev.points).toBe(1);
    }
    expect(result.homeScore + result.awayScore).toBe(scoreEvents.length);
  });

  it('awards strictly legal 1, 2, or 3 points per Basketball score (never 4 or 5) and 1 goal per Ice Hockey / Water Polo score', () => {
    let state = makeTestFranchise();
    const bbDiv = state.sports.basketball!;
    const bbMatch = simulateMatch({
      state,
      sportId: 'basketball',
      season: 1,
      round: 2,
      homeTeam: bbDiv.teams[0],
      awayTeam: bbDiv.teams[2],
      now: 1_700_000_000_000,
      seed: 707,
    });
    const bbScores = bbMatch.events.filter((ev) => ev.type === 'score');
    expect(bbScores.length).toBeGreaterThan(25);
    for (const ev of bbScores) {
      expect([1, 2, 3]).toContain(ev.points);
    }
    expect(bbMatch.homeScore + bbMatch.awayScore).toBe(
      bbScores.reduce((sum, ev) => sum + (ev.points ?? 0), 0)
    );

    for (const sportId of ['water_polo', 'ice_hockey'] as const) {
      const unlocked = unlockSportDivision(state, sportId, 1_700_000_000_000, createRng(33));
      expect(unlocked.ok).toBe(true);
      state = unlocked.state;
      const div = state.sports[sportId]!;
      const res = simulateMatch({
        state,
        sportId,
        season: 1,
        round: 1,
        homeTeam: div.teams[0],
        awayTeam: div.teams[1],
        now: 1_700_000_000_000,
        seed: 808,
      });
      const goalEvents = res.events.filter((ev) => ev.type === 'score');
      for (const ev of goalEvents) {
        expect(ev.points).toBe(1);
      }
      expect(res.homeScore + res.awayScore).toBe(goalEvents.length);
    }
  });

  it('keeps Season 1 football league outcomes realistic while letting active coaching earn statement wins', () => {
    const now = 1_700_000_000_000;
    let passiveWins = 0;
    let passiveGd = 0;
    let passiveBlowouts4 = 0;
    let coachedWins = 0;
    let coachedGd = 0;
    let coachedBlowouts4 = 0;
    let totalMatches = 0;

    for (let s = 0; s < 5; s++) {
      const state = createNewFranchise(
        { name: 'AC Valen', city: 'Valen', primaryColor: '#0284C7', secondaryColor: '#DC2626' },
        now,
        createRng(3000 + s)
      );
      const fb = state.sports.football!;
      const userTeam = fb.teams.find((t) => t.isUser)!;
      const userFixtures = fb.fixtures.filter(
        (f) => f.homeTeamId === userTeam.id || f.awayTeamId === userTeam.id
      );

      for (let i = 0; i < userFixtures.length; i++) {
        const fix = userFixtures[i];
        const home = fb.teams.find((t) => t.id === fix.homeTeamId)!;
        const away = fb.teams.find((t) => t.id === fix.awayTeamId)!;
        const rival = home.isUser ? away : home;

        const passive = simulateMatch({
          state,
          sportId: 'football',
          season: 1,
          round: fix.round,
          homeTeam: home,
          awayTeam: away,
          now,
          seed: 60_000 + s * 100 + i,
        });
        const pUser = passive.userIsHome ? passive.homeScore : passive.awayScore;
        const pOpp = passive.userIsHome ? passive.awayScore : passive.homeScore;
        if (pUser > pOpp) passiveWins += 1;
        passiveGd += pUser - pOpp;
        if (pUser - pOpp >= 4) passiveBlowouts4 += 1;

        const oppTac = deriveOpponentTacticsForTeam('football', rival);
        const counter = buildCounterTacticsForOpponent('football', oppTac, fb.roster, fb.starterIds);
        const coachedState = updateDivisionDetailedTactics(state, 'football', counter, now);
        const coached = simulateMatch({
          state: coachedState,
          sportId: 'football',
          season: 1,
          round: fix.round,
          homeTeam: home,
          awayTeam: away,
          now,
          seed: 70_000 + s * 100 + i,
          liveBoost: { attackDelta: 9, defenseDelta: 6 },
        });
        const cUser = coached.userIsHome ? coached.homeScore : coached.awayScore;
        const cOpp = coached.userIsHome ? coached.awayScore : coached.homeScore;
        if (cUser > cOpp) coachedWins += 1;
        coachedGd += cUser - cOpp;
        if (cUser - cOpp >= 4) coachedBlowouts4 += 1;

        totalMatches += 1;
      }
    }

    const passiveWinRate = passiveWins / totalMatches;
    const passiveAvgGd = passiveGd / totalMatches;
    const passiveBlowoutRate = passiveBlowouts4 / totalMatches;
    const coachedWinRate = coachedWins / totalMatches;
    const coachedAvgGd = coachedGd / totalMatches;

    // Equal-OVR passive Season 1 should stay competitive rather than dominating every fixture
    expect(passiveWinRate).toBeGreaterThan(0.3);
    expect(passiveWinRate).toBeLessThan(0.7);
    expect(passiveAvgGd).toBeLessThan(1.5);
    expect(passiveBlowoutRate).toBeLessThan(0.12);

    // Active tactical counter + live match coaching clearly boosts win rate & can still earn 4+ goal wins
    expect(coachedWinRate).toBeGreaterThan(passiveWinRate + 0.08);
    expect(coachedAvgGd).toBeGreaterThan(passiveAvgGd + 0.35);
    expect(coachedBlowouts4).toBeGreaterThanOrEqual(1);
  });

  it('maintains ~50/50 equal-OVR mirror parity, caps Tier 1 veteran spillover to ~51/49, and preserves human PvP tactics/bonuses', () => {
    const now = 1_750_000_000_000;

    // 1. Equal-OVR mirror match averaged across 10 random football clubs should be ~50/50 (W ≈ L)
    let sumWinPct = 0;
    let sumLossPct = 0;
    for (let c = 0; c < 10; c++) {
      const st = createNewFranchise(
        { name: 'AC Valen', city: 'Valen', primaryColor: '#0284C7', secondaryColor: '#DC2626' },
        now,
        createRng(900 + c)
      );
      const fb = st.sports.football!;
      const ovr = getLineupAverageRating(fb.roster, fb.starterIds);
      const userTeam = fb.teams.find((t) => t.isUser)!;
      const mirrorAi = {
        id: 'ai_mirror',
        name: 'Mirror FC',
        shortCode: 'MIR',
        isUser: false,
        rating: ovr,
        tactic: 'balanced' as const,
        formation: fb.detailedTactics?.formation ?? '4-3-3',
        passing: 'mixed' as const,
        pressing: 'medium' as const,
        focusZone: 'balanced' as const,
        tempo: 'balanced' as const,
        transition: 'balanced' as const,
        primaryColor: '#EF4444',
      };
      const ph = predictMatchProbability({ state: st, sportId: 'football', homeTeam: userTeam, awayTeam: mirrorAi });
      const pa = predictMatchProbability({ state: st, sportId: 'football', homeTeam: mirrorAi, awayTeam: userTeam });
      sumWinPct += (ph.winPct + pa.winPct) / 2;
      sumLossPct += (ph.lossPct + pa.lossPct) / 2;
    }
    expect(Math.abs(sumWinPct / 10 - sumLossPct / 10)).toBeLessThanOrEqual(2.0);

    // 2. Maxed veteran club unlocking a brand-new Tier 1 Ice Hockey division stays ~50/50–51/49 vs equal-OVR peer
    let vet = createNewFranchise(
      { name: 'Veteran FC', city: 'Valen', primaryColor: '#0284C7', secondaryColor: '#DC2626' },
      now,
      createRng(77)
    );
    vet = {
      ...vet,
      treasury: 50_000_000,
      prestige: 9000,
      staff: {
        ...vet.staff!,
        tactician: { ...vet.staff!.tactician!, level: 5 },
        head_coach: { ...vet.staff!.head_coach!, level: 5 },
        analyst: { ...vet.staff!.analyst!, level: 5 },
      },
      facilities: {
        ...vet.facilities,
        arena: { ...vet.facilities.arena, level: 5 },
        analytics_hub: {
          ...vet.facilities.analytics_hub,
          level: 5,
          subLevels: { opp_scouting: 3, set_piece_lab: 3 },
        },
      },
      hallOfFame: Array.from({ length: 10 }, (_, i) => ({
        id: `hof_${i}`,
        sportId: 'football' as const,
        inductedAt: now,
        seasonsAtClub: 5,
        trophiesWon: 3,
        athlete: vet.sports.football!.roster[0],
      })),
    };
    const unlocked = unlockSportDivision(vet, 'ice_hockey', now, createRng(88));
    expect(unlocked.ok).toBe(true);
    vet = unlocked.state;
    const hk = vet.sports.ice_hockey!;
    const hkOvr = getLineupAverageRating(hk.roster, hk.starterIds);
    const rookieAi = {
      id: 'ai_rookie_hk',
      name: 'Rookie Ice',
      shortCode: 'ROK',
      isUser: false,
      rating: hkOvr,
      tactic: 'balanced' as const,
      formation: hk.detailedTactics?.formation ?? '1-2-2-forecheck',
      passing: 'mixed' as const,
      pressing: 'medium' as const,
      focusZone: 'balanced' as const,
      tempo: 'balanced' as const,
      transition: 'balanced' as const,
      primaryColor: '#EF4444',
    };
    const vh = predictMatchProbability({
      state: vet,
      sportId: 'ice_hockey',
      homeTeam: hk.teams.find((t) => t.isUser)!,
      awayTeam: rookieAi,
    });
    const va = predictMatchProbability({
      state: vet,
      sportId: 'ice_hockey',
      homeTeam: rookieAi,
      awayTeam: hk.teams.find((t) => t.isUser)!,
    });
    const vetAvgWin = (vh.winPct + va.winPct) / 2;
    expect(vetAvgWin).toBeLessThanOrEqual(52);

    // 3. Human PublicClubSnapshot preserves detailed tactics and compact bonus fields in PvP
    const customizedVet = updateDivisionDetailedTactics(
      vet,
      'ice_hockey',
      { formation: 'neutral-trap', mentality: 'defensive', pressing: 'low', passing: 'direct' },
      now
    );
    const snap = buildPublicClubSnapshot('uid_vet', customizedVet);
    const pvpTeam = snapshotToLeagueTeam(snap, 'ice_hockey');
    expect(pvpTeam.formation).toBe('neutral-trap');
    expect(pvpTeam.pressing).toBe('low');
    expect(pvpTeam.passing).toBe('direct');
    expect(typeof pvpTeam.clubBonusPct).toBe('number');
    expect(typeof pvpTeam.traitBonus).toBe('number');
  });
});
