import { describe, expect, it } from 'vitest';
import { SPORT_ORDER } from '../../data/sports';
import { generateStarterRoster } from '../athlete';
import { updateDivisionDetailedTactics } from '../clubOps';
import { autoPickBestLineup, createNewFranchise, swapLineupPlayers } from '../franchise';
import { createRng } from '../rng';
import {
  alignStarterIdsToFormation,
  getFormationPreset,
  isAthleteNaturalForSlot,
} from '../tactics';

describe('Squad Lineup Swaps & Formation Slot Alignment', () => {
  const t0 = 1_750_000_000_000;

  const makeClub = (seed = 77) =>
    createNewFranchise(
      { name: 'AC Valen', city: 'Valen', primaryColor: '#0284C7', secondaryColor: '#F59E0B' },
      t0,
      createRng(seed)
    );

  it('aligns freshly generated starterIds to natural formation slots across all 8 divisions', () => {
    for (const sportId of SPORT_ORDER) {
      const { roster, starterIds } = generateStarterRoster(sportId, 0, createRng(19));
      const formation = getFormationPreset(sportId);
      const byId = new Map(roster.map((a) => [a.id, a]));

      expect(starterIds).toHaveLength(formation.slots.length);
      formation.slots.forEach((slot, idx) => {
        const ath = byId.get(starterIds[idx]);
        expect(ath).toBeDefined();
        expect(isAthleteNaturalForSlot(sportId, ath!.position, slot.label)).toBe(true);
      });
    }
  });

  it('places a bench player into the exact pitch slot of the replaced starter without moving anyone else', () => {
    const base = makeClub(12);
    const fb = base.sports.football!;
    const originalStarterIds = [...fb.starterIds];
    const targetSlotIdx = 4; // RB in 4-3-3
    const replacedStarterId = originalStarterIds[targetSlotIdx];
    const benchAthlete = fb.roster.find((a) => !fb.starterIds.includes(a.id))!;

    const swapped = swapLineupPlayers(base, 'football', benchAthlete.id, replacedStarterId, t0 + 500);
    const nextStarterIds = swapped.sports.football!.starterIds;

    expect(nextStarterIds[targetSlotIdx]).toBe(benchAthlete.id);
    expect(nextStarterIds).not.toContain(replacedStarterId);
    for (let i = 0; i < originalStarterIds.length; i++) {
      if (i === targetSlotIdx) continue;
      expect(nextStarterIds[i]).toBe(originalStarterIds[i]);
    }
  });

  it('swaps two starters directly between their exact formation slots on the pitch', () => {
    const base = makeClub(24);
    const fb = base.sports.football!;
    const originalStarterIds = [...fb.starterIds];
    const slotA = 1; // LB
    const slotB = 9; // ST
    const playerA = originalStarterIds[slotA];
    const playerB = originalStarterIds[slotB];

    const swapped = swapLineupPlayers(base, 'football', playerA, playerB, t0 + 500);
    const nextStarterIds = swapped.sports.football!.starterIds;

    expect(nextStarterIds[slotA]).toBe(playerB);
    expect(nextStarterIds[slotB]).toBe(playerA);
    for (let i = 0; i < originalStarterIds.length; i++) {
      if (i === slotA || i === slotB) continue;
      expect(nextStarterIds[i]).toBe(originalStarterIds[i]);
    }
  });

  it('keeps bench-to-bench swaps as a no-op and disables autoManage on manual swap', () => {
    const base = makeClub(31);
    const fb = base.sports.football!;
    const benchPlayers = fb.roster.filter((a) => !fb.starterIds.includes(a.id));
    expect(benchPlayers.length).toBeGreaterThanOrEqual(2);

    const noop = swapLineupPlayers(base, 'football', benchPlayers[0].id, benchPlayers[1].id, t0 + 500);
    expect(noop).toBe(base);

    const autoManaged = {
      ...base,
      sports: {
        ...base.sports,
        football: {
          ...fb,
          detailedTactics: {
            ...(fb.detailedTactics ?? {
              formation: '4-3-3',
              mentality: 'balanced',
              passing: 'mixed',
              pressing: 'medium',
              focusZone: 'balanced',
            }),
            autoManage: true,
          },
        },
      },
    };
    const manualSwap = swapLineupPlayers(
      autoManaged,
      'football',
      fb.starterIds[0],
      benchPlayers[0].id,
      t0 + 1000
    );
    expect(manualSwap.sports.football!.detailedTactics?.autoManage).toBe(false);
  });

  it('auto-picks the highest-rated non-loaned starters aligned to the active formation', () => {
    const base = makeClub(45);
    const fb = base.sports.football!;
    // Boost a bench FWD to 95 OVR and scramble starterIds
    const benchFwd = fb.roster.find((a) => !fb.starterIds.includes(a.id) && a.position === 'FWD')!;
    const boostedState = {
      ...base,
      sports: {
        ...base.sports,
        football: {
          ...fb,
          starterIds: [...fb.starterIds].reverse(),
          roster: fb.roster.map((a) =>
            a.id === benchFwd.id ? { ...a, overall: 95, condition: 100 } : a
          ),
        },
      },
    };

    const picked = autoPickBestLineup(boostedState, 'football', t0 + 2000);
    const nextDiv = picked.sports.football!;
    const formation = getFormationPreset('football', nextDiv.detailedTactics?.formation);
    const byId = new Map(nextDiv.roster.map((a) => [a.id, a]));

    expect(nextDiv.starterIds).toContain(benchFwd.id);
    // Boosted FWD must sit in a natural FWD slot (LW / ST / RW), not GK/DEF
    const fwdSlotIdx = nextDiv.starterIds.indexOf(benchFwd.id);
    expect(isAthleteNaturalForSlot('football', 'FWD', formation.slots[fwdSlotIdx].label)).toBe(true);
    // Every starter sits in a natural slot for 4-3-3
    formation.slots.forEach((slot, idx) => {
      expect(isAthleteNaturalForSlot('football', byId.get(nextDiv.starterIds[idx])!.position, slot.label)).toBe(
        true
      );
    });
  });

  it('re-aligns starterIds to natural slots when switching formations', () => {
    const base = makeClub(55);
    const fb = base.sports.football!;
    const scrambled = {
      ...base,
      sports: {
        ...base.sports,
        football: {
          ...fb,
          starterIds: [...fb.starterIds].reverse(),
        },
      },
    };

    const switched = updateDivisionDetailedTactics(
      scrambled,
      'football',
      { formation: '4-4-2', autoManage: false },
      t0 + 3000
    );
    const nextDiv = switched.sports.football!;
    const formation = getFormationPreset('football', '4-4-2');
    const byId = new Map(nextDiv.roster.map((a) => [a.id, a]));

    // GK must be back in slot 0 (GK)
    expect(byId.get(nextDiv.starterIds[0])?.position).toBe('GK');
    expect(formation.slots[0].label).toBe('GK');
    // alignStarterIdsToFormation preserves the exact starter set
    const aligned = alignStarterIdsToFormation('football', nextDiv.roster, nextDiv.starterIds, '4-4-2');
    expect(aligned).toEqual(nextDiv.starterIds);
  });
});
