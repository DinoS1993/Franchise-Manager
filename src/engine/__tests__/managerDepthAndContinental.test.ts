import { describe, expect, it } from 'vitest';
import { applySupplyToAthlete } from '../clubOps';
import {
  commitContinentalCupMatchResult,
  commitCupMatchResult,
  createContinentalCup,
  ensureContinentalCup,
  getUserActiveContinentalMatch,
  isContinentalQualified,
  prepareContinentalCupMatch,
} from '../cup';
import { getPeriodBreakTalkOptions } from '../fmSystems';
import { createNewFranchise, swapLineupPlayers } from '../franchise';
import { buildSeasonSummary, startNextSeason } from '../league';
import { simulateMatch } from '../matchSimulator';
import { createRng } from '../rng';
import { applyPostMatchAvailability, isAthleteUnavailable } from '../tactics';
import type { MatchResult } from '../../types/game';

describe('Half-Time Team Talks, Multi-Match Injuries/Suspensions & Continental Champions Cup', () => {
  const t0 = 1_760_000_000_000;

  const makeClub = (seed = 91) =>
    createNewFranchise(
      { name: 'AC Valen', city: 'Valen', primaryColor: '#0284C7', secondaryColor: '#F59E0B' },
      t0,
      createRng(seed)
    );

  it('returns score-contextual Half-Time / Period-Break team talks', () => {
    const trailing = getPeriodBreakTalkOptions(-2);
    expect(trailing).toHaveLength(3);
    expect(trailing.find((o) => o.recommended)?.id).toBe('fire_up');

    const leading = getPeriodBreakTalkOptions(2);
    expect(leading).toHaveLength(3);
    expect(leading.find((o) => o.recommended)?.id).toBe('protect_lead');

    const level = getPeriodBreakTalkOptions(0);
    expect(level).toHaveLength(3);
    expect(level.find((o) => o.recommended)?.id).toBe('push_winner');
  });

  it('handles multi-match injuries, red-card & 3-yellow suspensions, auto-rotation, and Medical Kit healing', () => {
    const base = makeClub(14);
    const fb = base.sports.football!;
    const knockedStarter = fb.roster.find((a) => a.id === fb.starterIds[2])!;
    const redCardStarter = fb.roster.find((a) => a.id === fb.starterIds[5])!;
    const twoYellowStarter = fb.roster.find((a) => a.id === fb.starterIds[8])!;

    const preRoster = fb.roster.map((a) =>
      a.id === twoYellowStarter.id ? { ...a, seasonYellowCards: 2 } : a
    );

    const syntheticMatch: MatchResult = {
      id: 'm_test',
      sportId: 'football',
      mode: 'league',
      season: 1,
      round: 1,
      homeTeamId: fb.teams[0].id,
      homeTeamName: fb.teams[0].name,
      awayTeamId: fb.teams[1].id,
      awayTeamName: fb.teams[1].name,
      userIsHome: true,
      homeScore: 2,
      awayScore: 1,
      periodScores: [],
      events: [
        {
          id: 'ev1',
          clock: "68'",
          period: 2,
          team: 'home',
          type: 'drama',
          dramaKind: 'knock',
          actorName: knockedStarter.name,
          injuredAthleteId: knockedStarter.id,
          homeScore: 1,
          awayScore: 1,
          text: 'Knock',
        },
        {
          id: 'ev2',
          clock: "75'",
          period: 2,
          team: 'home',
          type: 'drama',
          dramaKind: 'red_card',
          actorName: redCardStarter.name,
          homeScore: 1,
          awayScore: 1,
          text: 'Red card',
        },
        {
          id: 'ev3',
          clock: "81'",
          period: 2,
          team: 'home',
          type: 'drama',
          dramaKind: 'card',
          actorName: twoYellowStarter.name,
          homeScore: 2,
          awayScore: 1,
          text: 'Yellow card',
        },
      ],
      topPerformers: [],
      financials: {
        attendance: 12000,
        ticketIncome: 120000,
        wageCost: 50000,
        netProfit: 70000,
        prestigeDelta: 10,
      },
      playedAt: t0,
    };

    const alwaysTriggerRng = {
      chance: () => true,
      int: () => 2,
      pick: <T,>(arr: readonly T[]) => arr[0],
    };

    const avail = applyPostMatchAvailability(
      preRoster,
      fb.starterIds,
      syntheticMatch,
      1,
      0,
      alwaysTriggerRng
    );

    const injuredAth = avail.roster.find((a) => a.id === knockedStarter.id)!;
    const redAth = avail.roster.find((a) => a.id === redCardStarter.id)!;
    const yellowBanAth = avail.roster.find((a) => a.id === twoYellowStarter.id)!;

    expect(injuredAth.injuredMatches).toBe(2);
    expect(injuredAth.injuryLabel).toBeTruthy();
    expect(isAthleteUnavailable(injuredAth)).toBe(true);
    expect(redAth.suspendedMatches).toBe(1);
    expect(yellowBanAth.seasonYellowCards).toBe(3);
    expect(yellowBanAth.suspendedMatches).toBe(1);
    expect(avail.alerts.length).toBeGreaterThanOrEqual(3);

    // Unavailable starters were auto-rotated out for healthy bench players
    expect(avail.starterIds).not.toContain(knockedStarter.id);
    expect(avail.starterIds).not.toContain(redCardStarter.id);

    // Manual swap cannot place an injured bench player back into starters
    const stateWithInjuries = {
      ...base,
      sports: {
        ...base.sports,
        football: { ...fb, roster: avail.roster, starterIds: avail.starterIds },
      },
    };
    const blockedSwap = swapLineupPlayers(
      stateWithInjuries,
      'football',
      avail.starterIds[0],
      knockedStarter.id,
      t0 + 500
    );
    expect(blockedSwap).toBe(stateWithInjuries);

    // Medical Kit heals injury immediately
    const healed = applySupplyToAthlete(
      stateWithInjuries,
      'football',
      knockedStarter.id,
      'medicalKits',
      t0 + 1000
    );
    expect(healed.ok).toBe(true);
    const healedAth = healed.state.sports.football!.roster.find((a) => a.id === knockedStarter.id)!;
    expect(healedAth.injuredMatches).toBe(0);
    expect(healedAth.injuryLabel).toBeUndefined();
    expect(isAthleteUnavailable(healedAth)).toBe(false);
  });

  it('unlocks Continental Champions Cup via Top-2 League finish or Cup Win and progresses through knockout rounds', () => {
    const base = makeClub(37);
    const fb = base.sports.football!;

    // Season 1 Tier 1 starts unqualified
    expect(isContinentalQualified(fb)).toBe(false);
    expect(ensureContinentalCup(fb)).toBeNull();

    // Qualify directly in Season 2 via Top-2 league finish
    const summary = { ...buildSeasonSummary(fb, t0), userRank: 2 };
    const readyForS2 = {
      ...base,
      sports: {
        ...base.sports,
        football: { ...fb, pendingSeasonSummary: summary },
      },
    };
    const s2 = startNextSeason(readyForS2, 'football', t0 + 5000, createRng(88));
    expect(s2.ok).toBe(true);
    const s2Div = s2.state.sports.football!;
    expect(isContinentalQualified(s2Div)).toBe(true);

    const contCup = ensureContinentalCup(s2Div)!;
    expect(contCup).not.toBeNull();
    expect(contCup.isContinental).toBe(true);
    expect(contCup.participants).toHaveLength(8);
    expect(contCup.matches).toHaveLength(7);

    // Prepare & win Quarterfinal
    const prep = prepareContinentalCupMatch(s2.state, 'football', t0 + 6000);
    expect(prep.ok).toBe(true);
    expect(prep.prepared?.stage).toBe('quarterfinal');

    const sim = simulateMatch({
      state: prep.state,
      sportId: 'football',
      mode: 'cup',
      allowDrawsOverride: false,
      season: prep.prepared!.season,
      round: 1,
      homeTeam: prep.prepared!.homeTeam,
      awayTeam: prep.prepared!.awayTeam,
      now: t0 + 6000,
      rng: createRng(101),
    });
    const winningResult: MatchResult = {
      ...sim,
      homeScore: sim.userIsHome ? 3 : 1,
      awayScore: sim.userIsHome ? 1 : 3,
    };
    const afterQf = commitContinentalCupMatchResult(
      prep.state,
      'football',
      prep.prepared!.cupMatchId,
      winningResult,
      t0 + 7000,
      42
    );
    const activeSf = getUserActiveContinentalMatch(afterQf.sports.football!);
    expect(activeSf?.match.stage).toBe('semifinal');
    expect(afterQf.treasury).toBeGreaterThan(prep.state.treasury);

    // Standalone creator sanity check
    const standalone = createContinentalCup(s2Div, createRng(99));
    expect(standalone.name).toContain('Continental Champions Cup');

    // Winning Domestic Cup Final marks continentalQualifiedNext = true
    const domesticCup = base.sports.football!.cup;
    expect(domesticCup === undefined || domesticCup.season === 1).toBe(true);
    const cupTestDiv = base.sports.football!;
    const cupFinalState = {
      ...base,
      sports: {
        ...base.sports,
        football: {
          ...cupTestDiv,
          cup: {
            season: 1,
            name: 'Football Cup',
            stage: 'final' as const,
            userEliminated: false,
            matches: [
              {
                id: 'cup_final_1',
                stage: 'final' as const,
                slot: 0,
                homeTeamId: cupTestDiv.teams[0].id,
                awayTeamId: cupTestDiv.teams[1].id,
                played: false,
              },
            ],
          },
        },
      },
    };
    const afterDomesticWin = commitCupMatchResult(
      cupFinalState,
      'football',
      'cup_final_1',
      {
        ...winningResult,
        homeTeamId: cupTestDiv.teams[0].id,
        homeTeamName: cupTestDiv.teams[0].name,
        awayTeamId: cupTestDiv.teams[1].id,
        awayTeamName: cupTestDiv.teams[1].name,
        userIsHome: true,
        homeScore: 2,
        awayScore: 0,
      },
      t0 + 8000,
      11
    );
    expect(afterDomesticWin.sports.football!.continentalQualifiedNext).toBe(true);
  });
});
