import { describe, expect, it } from 'vitest';
import {
  applyCoachAutoManagePrep,
  fireStaffRole,
  generateStaffMarket,
  getTotalStaffMatchWage,
  hireStaffCandidate,
  STAFF_ROLES_ORDER,
  toggleDivisionAutoManage,
} from '../clubOps';
import {
  evaluateSponsorMatchClauses,
  generateSponsorOffers,
  signSponsorOffer,
} from '../economy';
import { buildOppositionScoutReport, renewAthleteContract } from '../fmSystems';
import { createNewFranchise, playNextMatch } from '../franchise';
import {
  computeAthleteForm,
  computeSatisfactionBreakdown,
  getAthleteSixStats,
  getEffectiveAthleteStats,
  SPORT_STAT_LABELS,
  updateAthleteFormAndSatisfaction,
} from '../playerDepth';
import { buildPublicClubSnapshot } from '../pvp';
import { createRng } from '../rng';
import {
  buildCounterTacticsForOpponent,
  deriveOpponentTacticsForTeam,
  evaluateTacticalMatchup,
} from '../tactics';
import {
  computeRealisticTransferFee,
  respondToIncomingOffer,
  submitRealisticTransferOffer,
  togglePlayerTransferList,
} from '../transfers';

describe('All 4 FM Depth Phases — 6 Stats, Form, Satisfaction, Tactics/Ghosts, Staff Auto-Manage, Sponsors & Transfer List', () => {
  const t0 = 1_700_000_000_000;

  it('Phase 1: computes 6 sport-contextual attributes, live Form boost/dip & Satisfaction/Transfer Requests', () => {
    const state = createNewFranchise(
      { name: 'Belgrade Athletic', city: 'Belgrade', primaryColor: '#EF4444', secondaryColor: '#FFFFFF' },
      t0,
      createRng(201)
    );
    const fb = state.sports.football!;
    const player = fb.roster[0];

    // 6 attributes populated + sport-contextual labels exist for all sports
    const six = getAthleteSixStats(player);
    expect(six.technique).toBeGreaterThanOrEqual(35);
    expect(six.mentality).toBeGreaterThanOrEqual(35);
    expect(SPORT_STAT_LABELS.water_polo.physical.full).toContain('Eggbeater');
    expect(SPORT_STAT_LABELS.basketball.technique.full).toContain('Shooting');

    // Hot form boosts effective OVR; cold form dips it
    const hotPlayer = { ...player, recentRatings: [8.2, 8.4, 7.9, 8.3, 8.5] };
    const hotEff = getEffectiveAthleteStats(hotPlayer);
    expect(hotEff.form.modifier).toBeGreaterThanOrEqual(3);
    expect(hotEff.effectiveOverall).toBeGreaterThan(player.overall);

    const coldPlayer = { ...player, recentRatings: [5.4, 5.2, 5.5, 5.1, 5.3] };
    const coldForm = computeAthleteForm(coldPlayer);
    expect(coldForm.modifier).toBeLessThanOrEqual(-3);

    // Repeated benching of a Star Player lowers satisfaction and triggers a Transfer Request
    let star = {
      ...player,
      overall: 80,
      satisfaction: 48,
      contract: { rolePromise: 'star' as const, releaseClause: 900_000 },
    };
    let triggered = false;
    for (let i = 0; i < 3; i++) {
      const res = updateAthleteFormAndSatisfaction(star, {
        played: false,
        teamWon: false,
        teamLost: true,
        coachLevel: 0,
      });
      star = res.athlete;
      if (res.newTransferRequest) triggered = true;
    }
    expect(triggered).toBe(true);
    expect(star.transferRequested).toBe(true);
    expect(star.transferListed).toBe(true);

    const breakdown = computeSatisfactionBreakdown(star, fb, 0);
    expect(breakdown.transferRequested).toBe(true);
    expect(breakdown.factors.length).toBeGreaterThanOrEqual(4);
  });

  it('Phase 2: assigns pre-selected Ghost/AI tactics, rewards deep counter-tactics & gives Manual Control highest ceiling', () => {
    const state = createNewFranchise(
      { name: 'Tactica FC', city: 'Novi Sad', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(202)
    );
    const fb = state.sports.football!;
    const aiOpp = fb.teams.find((t) => !t.isUser)!;
    expect(aiOpp.formation).toBeDefined();
    expect(aiOpp.passing).toBeDefined();
    expect(aiOpp.pressing).toBeDefined();

    // Public ghost snapshot carries full tactical identity
    const snap = buildPublicClubSnapshot('uid_tactica', state);
    expect(snap.sportRatings.football?.formation).toBeDefined();
    expect(snap.sportRatings.football?.styleSummary).toBeDefined();

    // Counter-tactics vs a High-Pressing Attacking opponent deliver significant giant-killer edge
    const oppTac = deriveOpponentTacticsForTeam('football', {
      id: 'ai_giant',
      name: 'Titan FC',
      tactic: 'attacking',
      pressing: 'high',
      passing: 'short',
      focusZone: 'center',
    });
    const counter = buildCounterTacticsForOpponent('football', oppTac, fb.roster, fb.starterIds);
    const starters = fb.roster.filter((a) => fb.starterIds.includes(a.id));

    const manualMatchup = evaluateTacticalMatchup({
      myTactics: counter,
      oppTactics: oppTac,
      myStarters: starters,
      analystLevel: 3,
      headCoachLevel: 3,
      isManualControl: true,
    });
    const autoMatchup = evaluateTacticalMatchup({
      myTactics: counter,
      oppTactics: oppTac,
      myStarters: starters,
      analystLevel: 3,
      headCoachLevel: 3,
      isManualControl: false,
    });

    expect(manualMatchup.tacticalMultiplier).toBeGreaterThan(1.08);
    expect(manualMatchup.tacticalMultiplier).toBeGreaterThan(autoMatchup.tacticalMultiplier);

    const report = buildOppositionScoutReport(state, 'football');
    expect(report).not.toBeNull();
    expect(report!.opponentFormationName).toBeDefined();
    expect(report!.recommendedCounterSetup).toBeDefined();
  });

  it('Phase 3: hires specialist staff with per-match wages and enables Coach Auto-Manage automation', () => {
    let state = createNewFranchise(
      { name: 'Staff Pro SC', city: 'Belgrade', primaryColor: '#10B981', secondaryColor: '#FFFFFF' },
      t0,
      createRng(203)
    );
    state = { ...state, treasury: 5_000_000 };

    expect(STAFF_ROLES_ORDER).toContain('head_coach');
    expect(STAFF_ROLES_ORDER).toContain('medical_coach');
    expect(STAFF_ROLES_ORDER).toContain('analyst');

    // Auto-manage blocked until Head Coach or Tactician is hired
    const blocked = toggleDivisionAutoManage(state, 'football', true, t0);
    expect(blocked.ok).toBe(false);

    const market = generateStaffMarket(state.prestige, createRng(204));
    const hcCandidate = market.find((c) => c.role === 'head_coach')!;
    const withMarket = { ...state, staffMarket: market };
    const hired = hireStaffCandidate(withMarket, hcCandidate.id, t0, createRng(205));
    expect(hired.ok).toBe(true);
    expect(hired.state.staff!.head_coach.level).toBe(hcCandidate.level);
    expect(getTotalStaffMatchWage(hired.state.staff)).toBe(hcCandidate.wagePerMatch);

    // Enable Auto-Manage & run automatic lineup/tactic prep
    const autoOn = toggleDivisionAutoManage(hired.state, 'football', true, t0 + 1000);
    expect(autoOn.ok).toBe(true);
    expect(autoOn.state.sports.football!.detailedTactics!.autoManage).toBe(true);
    const prepped = applyCoachAutoManagePrep(autoOn.state, 'football', t0 + 2000);
    expect(prepped.sports.football!.starterIds.length).toBe(11);

    // Releasing staff removes their wage & safely disables auto-manage
    const fired = fireStaffRole(prepped, 'head_coach', t0 + 3000);
    expect(fired.ok).toBe(true);
    expect(getTotalStaffMatchWage(fired.state.staff)).toBe(0);
    expect(fired.state.sports.football!.detailedTactics!.autoManage).toBe(false);
  });

  it('Phase 4: signs multi-clause sponsors, negotiates realistic AI-club bids & manages two-way Transfer List', () => {
    let state = createNewFranchise(
      { name: 'Market Kings FC', city: 'Madrid', primaryColor: '#3B82F6', secondaryColor: '#F59E0B' },
      t0,
      createRng(206)
    );
    state = { ...state, treasury: 8_000_000 };

    // Multi-clause sponsor offers & signing bonus
    const offers = generateSponsorOffers(state.prestige, 2, createRng(207));
    expect(offers).toHaveLength(3);
    expect(offers[2].clauses.some((c) => c.kind === 'bottom_2_penalty')).toBe(true);

    const signedSponsor = signSponsorOffer({ ...state, sponsorOffers: offers }, offers[1].id, t0, createRng(208));
    expect(signedSponsor.ok).toBe(true);
    expect(signedSponsor.state.treasury).toBe(state.treasury + offers[1].signingBonus);
    expect(signedSponsor.state.sponsor.brandId).toBe('voltrix');

    const clauseRes = evaluateSponsorMatchClauses(signedSponsor.state.sponsor, 'win', 0, 'football', 3);
    expect(clauseRes.bonusCash).toBeGreaterThan(signedSponsor.state.sponsor.basePerMatch ?? 0);
    expect(clauseRes.triggeredLabels.length).toBeGreaterThanOrEqual(1);

    // Realistic transfer offer (club counter + personal terms + contract clauses)
    state = signedSponsor.state;
    const paidTarget = state.transferMarket.targets.find((t) => !t.isFreeAgent)!;
    expect(paidTarget.sellingClubName).toBeDefined();
    expect(paidTarget.fairValue).toBeGreaterThan(0);

    const lowball = submitRealisticTransferOffer(
      state,
      paidTarget.id,
      {
        offerFee: Math.round(paidTarget.price * 0.5),
        proposedWage: paidTarget.athlete.wage,
        contractSeasons: 3,
        rolePromise: 'starter',
        releaseClause: paidTarget.price * 2,
      },
      t0 + 500
    );
    expect(lowball.ok).toBe(false);
    expect(lowball.status).toBe('countered');

    const accepted = submitRealisticTransferOffer(
      lowball.state,
      paidTarget.id,
      {
        offerFee: lowball.counterPrice ?? paidTarget.price,
        proposedWage: paidTarget.athlete.wage,
        contractSeasons: 4,
        rolePromise: 'star',
        releaseClause: paidTarget.price * 2,
      },
      t0 + 1000
    );
    expect(accepted.ok).toBe(true);
    expect(accepted.signedAthlete?.contract?.rolePromise).toBe('star');

    // Contract negotiation rejects insulting low wage, accepts fair deal
    const myPlayer = accepted.state.sports.football!.roster[0];
    const badRenewal = renewAthleteContract(accepted.state, 'football', myPlayer.id, t0 + 1500, {
      addSeasons: 2,
      proposedWage: 100,
      rolePromise: 'starter',
      releaseClause: 500_000,
    });
    expect(badRenewal.ok).toBe(false);

    // Two-way Transfer List: list player -> receive AI club bid -> accept sale
    const listed = togglePlayerTransferList(
      accepted.state,
      'football',
      myPlayer.id,
      true,
      computeRealisticTransferFee(myPlayer, 'transfer_listed'),
      t0 + 2000,
      createRng(209)
    );
    expect(listed.ok).toBe(true);
    const bid = listed.state.transferMarket.incomingOffers?.find((o) => o.athleteId === myPlayer.id);
    expect(bid).toBeDefined();
    if (bid) {
      const sold = respondToIncomingOffer(listed.state, bid.id, 'accept', t0 + 2500, createRng(210));
      expect(sold.ok).toBe(true);
      expect(sold.state.treasury).toBe(listed.state.treasury + bid.fee);
    }

    // Full matchday updates Form & Satisfaction cleanly
    const played = playNextMatch(accepted.state, 'football', t0 + 3000, 77, true);
    expect(played.ok).toBe(true);
    expect(
      played.state.sports.football!.roster.some((a) => (a.recentRatings?.length ?? 0) > 0)
    ).toBe(true);
  });
});
