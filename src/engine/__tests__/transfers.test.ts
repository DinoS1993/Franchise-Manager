import { describe, expect, it } from 'vitest';
import { getSportConfig } from '../../data/sports';
import { generateAthlete } from '../athlete';
import { createNewFranchise } from '../franchise';
import { createRng } from '../rng';
import { buyTransferTarget, sellOrReleaseAthlete } from '../transfers';

describe('transfer market atomic validation', () => {
  const t0 = 1_700_000_000_000;

  it('atomically signs a valid transfer target and removes it from the market', () => {
    const state = createNewFranchise(
      { name: 'Market FC', city: 'Milan', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(51)
    );
    const target = state.transferMarket.targets[0];
    const sportId = target.athlete.sportId;
    const prevCount = state.sports[sportId]!.roster.length;

    const res = buyTransferTarget(state, target.id, t0 + 1000);
    expect(res.ok).toBe(true);
    expect(res.state.treasury).toBe(state.treasury - target.price);
    expect(res.state.sports[sportId]!.roster.length).toBe(prevCount + 1);
    expect(res.state.transferMarket.targets.some((t) => t.id === target.id)).toBe(false);
  });

  it('rejects signing when treasury is insufficient', () => {
    const state = createNewFranchise(
      { name: 'Broke FC', city: 'Lyon', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(52)
    );
    const target = state.transferMarket.targets[0];
    const broke = { ...state, treasury: target.price - 1 };

    const res = buyTransferTarget(broke, target.id, t0);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('Insufficient treasury');
    expect(res.state.treasury).toBe(broke.treasury);
  });

  it('rejects signing when squad cap is full', () => {
    const state = createNewFranchise(
      { name: 'Full Squad FC', city: 'Lisbon', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(53)
    );
    const target = state.transferMarket.targets.find((t) => t.athlete.sportId === 'basketball')!;
    const cfg = getSportConfig('basketball');
    const div = state.sports.basketball!;
    const extraNeeded = cfg.maxSquadSize - div.roster.length;
    const filler = Array.from({ length: extraNeeded }, (_, i) =>
      generateAthlete({ sportId: 'basketball', targetOverall: 55, rng: createRng(100 + i) })
    );

    const cappedState = {
      ...state,
      treasury: 10_000_000,
      sports: {
        ...state.sports,
        basketball: {
          ...div,
          roster: [...div.roster, ...filler],
        },
      },
    };

    const res = buyTransferTarget(cappedState, target.id, t0);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('squad cap');
  });

  it('rejects signing an athlete from a locked sport division', () => {
    const state = createNewFranchise(
      { name: 'Locked FC', city: 'Vienna', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(54)
    );
    const lockedAthlete = generateAthlete({
      sportId: 'handball',
      targetOverall: 65,
      rng: createRng(55),
    });
    const injected = {
      ...state,
      transferMarket: {
        ...state.transferMarket,
        targets: [
          {
            id: 'locked_target_1',
            athlete: lockedAthlete,
            price: 100_000,
            isFreeAgent: false,
            listedAt: t0,
          },
        ],
      },
    };

    const res = buyTransferTarget(injected, 'locked_target_1', t0);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('unlock');
  });

  it('protects minimum starting lineup count on sell/release and promotes bench replacement', () => {
    const state = createNewFranchise(
      { name: 'Trim FC', city: 'Porto', primaryColor: '#0EA5E9', secondaryColor: '#F59E0B' },
      t0,
      createRng(56)
    );
    const starterId = state.sports.basketball!.starterIds[0];

    // Selling a starter should succeed and auto-fill starterIds back to 5
    const sold = sellOrReleaseAthlete(state, 'basketball', starterId, 'sell', t0);
    expect(sold.ok).toBe(true);
    expect(sold.proceeds).toBeGreaterThan(0);
    expect(sold.state.sports.basketball!.starterIds).toHaveLength(5);

    // Reduce roster to exact starterCount (5) and confirm further release is blocked
    let working = sold.state;
    while (working.sports.basketball!.roster.length > 5) {
      const benchId = working.sports.basketball!.roster.find(
        (a) => !working.sports.basketball!.starterIds.includes(a.id)
      )!.id;
      working = sellOrReleaseAthlete(working, 'basketball', benchId, 'release', t0).state;
    }

    const blocked = sellOrReleaseAthlete(
      working,
      'basketball',
      working.sports.basketball!.starterIds[0],
      'release',
      t0
    );
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain('Cannot drop below 5');
  });
});
