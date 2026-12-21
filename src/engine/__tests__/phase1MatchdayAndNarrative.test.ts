import { describe, expect, it } from 'vitest';
import {
  consumeDilemmaMatchBuff,
  maybeSpawnDilemma,
  resolveManagerDilemma,
} from '../dilemmas';
import { createNewFranchise, playNextMatch } from '../franchise';
import {
  getDivisionTierMeta,
  resolveDivisionLeadership,
  resolveDivisionRival,
  setDivisionLeadership,
} from '../league';
import { computeMatchTeamStrengths, simulateMatch } from '../matchSimulator';
import { createRng } from '../rng';

describe('Phase 1: Named League Tiers, Leadership, Rivalries & Manager Dilemmas', () => {
  const t0 = 1_760_000_000_000;

  it('maps division tiers 1..6+ to Named League Pyramid labels', () => {
    expect(getDivisionTierMeta(1).name).toBe('Regional League');
    expect(getDivisionTierMeta(2).name).toBe('National Division');
    expect(getDivisionTierMeta(3).name).toBe('Championship');
    expect(getDivisionTierMeta(4).name).toBe('Premier League');
    expect(getDivisionTierMeta(5).name).toBe('Continental Super League');
    expect(getDivisionTierMeta(6).name).toBe('World Masters (Tier 6)');
  });

  it('resolves Captain, Designated Specialist, and Derby Rival and reflects bonuses in match strengths & financials', () => {
    const base = createNewFranchise(
      { name: 'Derby Athletic', city: 'Belgrade', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(33)
    );
    const fb = base.sports.football!;
    const leadership = resolveDivisionLeadership(fb);
    const rival = resolveDivisionRival(fb);

    expect(leadership.captain).not.toBeNull();
    expect(leadership.specialist).not.toBeNull();
    expect(rival).not.toBeNull();

    // Appointing a bench player as Captain removes active starter captain bonus vs. starter captain
    const benchPlayer = fb.roster.find((a) => !fb.starterIds.includes(a.id))!;
    const userTeam = fb.teams.find((t) => t.isUser)!;
    const withBenchCaptain = setDivisionLeadership(base, 'football', 'captain', benchPlayer.id, t0 + 100);

    const strWithStarterCap = computeMatchTeamStrengths({
      state: base,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: rival!,
    });
    const strWithBenchCap = computeMatchTeamStrengths({
      state: withBenchCaptain,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: rival!,
    });

    expect(strWithStarterCap.captainActive).toBe(true);
    expect(strWithBenchCap.captainActive).toBe(false);
    expect(strWithStarterCap.isDerby).toBe(true);
    expect(strWithStarterCap.userStrength.defense).toBeGreaterThan(strWithBenchCap.userStrength.defense);

    // Simulating a Derby match flags isDerby and emits derby atmosphere event
    const derbyMatch = simulateMatch({
      state: base,
      sportId: 'football',
      mode: 'league',
      season: 1,
      round: 1,
      homeTeam: userTeam,
      awayTeam: rival!,
      now: t0 + 200,
      seed: 101,
    });
    expect(derbyMatch.isDerby).toBe(true);
    expect(derbyMatch.events.some((e) => e.type === 'drama' && e.dramaKind === 'derby')).toBe(true);
  });

  it('spawns Opening Press Conference, applies choice trade-offs & match buff, and consumes buff after match', () => {
    const base = createNewFranchise(
      { name: 'Media Stars FC', city: 'Milan', primaryColor: '#10B981', secondaryColor: '#F8FAFC' },
      t0,
      createRng(55)
    );

    expect(base.activeDilemma).toBeTruthy();
    expect(base.activeDilemma?.templateId).toBe('opening_press_conf');

    const boldChoice = base.activeDilemma!.choices.find((c) => c.id === 'bold')!;
    const resolved = resolveManagerDilemma(base, boldChoice.id, t0 + 1000);
    expect(resolved.ok).toBe(true);
    expect(resolved.state.activeDilemma).toBeNull();
    expect(resolved.state.dilemmasResolved).toBe(1);
    expect(resolved.state.dilemmaMatchBuff?.attackBonusPct).toBe(4);
    expect(resolved.state.prestige).toBe(base.prestige + 12);

    // Buff increases attacking strength
    const fb = resolved.state.sports.football!;
    const userTeam = fb.teams.find((t) => t.isUser)!;
    const opp = fb.teams.find((t) => !t.isUser)!;
    const withBuff = computeMatchTeamStrengths({
      state: resolved.state,
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: opp,
    });
    const withoutBuff = computeMatchTeamStrengths({
      state: consumeDilemmaMatchBuff(resolved.state),
      sportId: 'football',
      homeTeam: userTeam,
      awayTeam: opp,
    });
    expect(withBuff.userStrength.attack).toBeGreaterThan(withoutBuff.userStrength.attack);

    // Playing 1 match consumes the buff; playing 2nd match spawns a new dilemma
    const m1 = playNextMatch(resolved.state, 'football', t0 + 2000, 77);
    expect(m1.ok).toBe(true);
    expect(m1.state.dilemmaMatchBuff).toBeNull();

    const m2 = playNextMatch(m1.state, 'football', t0 + 4000, 88);
    expect(m2.ok).toBe(true);
    const afterTwo = maybeSpawnDilemma(m2.state, t0 + 5000, createRng(99));
    expect(afterTwo.activeDilemma).toBeTruthy();
  });
});
