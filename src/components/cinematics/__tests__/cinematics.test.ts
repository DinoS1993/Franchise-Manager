import { describe, expect, it } from 'vitest';
import {
  buildTrophyCeremonyPayload,
  getStarAnnouncementTier,
  shouldTriggerStarSigningCinematic,
} from '../cinematicTypes';
import { resolvePenaltyVisualSpec } from '../../match/MatchPenaltyOverlay';
import type { Athlete, MatchEvent, SportId } from '../../../types/game';

function makeAthlete(overrides: Partial<Athlete>): Athlete {
  return {
    id: 'ath_test',
    name: 'Luka Novak',
    sportId: 'football',
    position: 'ST',
    age: 20,
    overall: 66,
    potential: 75,
    attack: 68,
    defense: 50,
    physical: 66,
    tacticalIQ: 64,
    morale: 85,
    marketValue: 500_000,
    wage: 12_000,
    ...overrides,
  };
}

function makeDrama(dramaKind: MatchEvent['dramaKind']): MatchEvent {
  return {
    id: 'ev_drama',
    clock: "54'",
    period: 2,
    team: 'home',
    type: 'drama',
    dramaKind,
    actorName: 'Luka Novak',
    homeScore: 1,
    awayScore: 1,
    text: 'Drama event',
  };
}

describe('Sport-specific penalty animations & broadcast cinematics', () => {
  it('resolves authentic minor and severe penalty overlays across all 8 sports', () => {
    const minorSports: [SportId, string][] = [
      ['football', 'yellow_card'],
      ['womens_football', 'yellow_card'],
      ['basketball', 'technical_foul'],
      ['ice_hockey', 'hockey_minor'],
      ['handball', 'handball_2min'],
      ['water_polo', 'water_polo_excl'],
      ['volleyball', 'yellow_card'],
      ['tennis', 'tennis_code'],
    ];

    for (const [sportId, expectedType] of minorSports) {
      const spec = resolvePenaltyVisualSpec(sportId, makeDrama('card'));
      expect(spec?.visualType).toBe(expectedType);
    }

    const severeSports: [SportId, string][] = [
      ['football', 'red_card'],
      ['womens_football', 'red_card'],
      ['basketball', 'flagrant_foul'],
      ['ice_hockey', 'hockey_major'],
      ['handball', 'red_card'],
      ['water_polo', 'red_card'],
      ['volleyball', 'red_card'],
      ['tennis', 'tennis_code'],
    ];

    for (const [sportId, expectedType] of severeSports) {
      const spec = resolvePenaltyVisualSpec(sportId, makeDrama('red_card'));
      expect(spec?.visualType).toBe(expectedType);
    }

    expect(resolvePenaltyVisualSpec('football', makeDrama('knock'))?.visualType).toBe('medical_knock');
    expect(resolvePenaltyVisualSpec('football', makeDrama('derby'))?.visualType).toBe('derby_hype');
  });

  it('triggers Star Signing unveiling video for high-OVR stars and super-talent wonderkids', () => {
    expect(shouldTriggerStarSigningCinematic(makeAthlete({ overall: 65, potential: 74 }))).toBe(false);
    expect(shouldTriggerStarSigningCinematic(makeAthlete({ overall: 75, potential: 78 }))).toBe(true);
    expect(shouldTriggerStarSigningCinematic(makeAthlete({ overall: 64, potential: 86 }))).toBe(true);
    expect(
      shouldTriggerStarSigningCinematic(
        makeAthlete({ overall: 69, potential: 76, specialAbility: 'clinical_finisher' })
      )
    ).toBe(true);

    expect(getStarAnnouncementTier(makeAthlete({ overall: 82, potential: 88 })).tag).toBe(
      'WORLD-CLASS SUPERSTAR'
    );
    expect(getStarAnnouncementTier(makeAthlete({ overall: 68, potential: 87, age: 19 })).tag).toBe(
      'GENERATIONAL WONDERKID'
    );
  });

  it('builds League, Cup, and Legend Trophy Lift ceremony payloads with shipped trophy artwork', () => {
    const fbLeague = buildTrophyCeremonyPayload({
      category: 'league',
      sportId: 'football',
      season: 3,
      tier: 2,
      captainName: 'Mateo Saric',
    });
    expect(fbLeague.trophyImageUrl).toBe('/assets/trophies/trophy_football.jpg');
    expect(fbLeague.title).toContain('LEAGUE CHAMPIONS');
    expect(fbLeague.captainName).toBe('Mateo Saric');

    const bbCup = buildTrophyCeremonyPayload({
      category: 'cup',
      sportId: 'basketball',
      season: 2,
      scoreline: '88–79',
    });
    expect(bbCup.trophyImageUrl).toBe('/assets/trophies/trophy_knockout_cup.jpg');
    expect(bbCup.title).toContain('CUP CHAMPIONS');
    expect(bbCup.subtitle).toContain('Final 88–79');

    const legend = buildTrophyCeremonyPayload({
      category: 'legend',
      sportId: 'pvp',
      season: 4,
    });
    expect(legend.trophyImageUrl).toBe('/assets/trophies/trophy_legend.jpg');
  });

  it('resolves deterministic 3D athlete appearance and club home kit configuration', async () => {
    const { pickAthleteAppearance, resolveHomeKit } = await import('../cinematic3DUtils');
    const lookA = pickAthleteAppearance('ath_1', 'balkans_east');
    const lookB = pickAthleteAppearance('ath_1', 'balkans_east');
    expect(lookA).toEqual(lookB);
    expect(lookA.skin.startsWith('#')).toBe(true);
    expect(lookA.hair.startsWith('#')).toBe(true);

    const resolved = resolveHomeKit({
      name: 'Belgrade Athletic',
      shortCode: 'BEL',
      city: 'Belgrade',
      primaryColor: '#DC2626',
      secondaryColor: '#FFFFFF',
      foundedAt: 1,
      kits: {
        home: { primary: '#DC2626', secondary: '#FFFFFF', accent: '#FBBF24', pattern: 'stripes' },
        away: { primary: '#0F172A', secondary: '#38BDF8', accent: '#FFFFFF', pattern: 'solid' },
        sponsorText: 'APEX',
      },
    });
    expect(resolved.kit.pattern).toBe('stripes');
    expect(resolved.sponsorText).toBe('APEX');
  });

  it('classifies Option 3 GLB mocap clips (named & generic Mixamo order) and HD video candidates', async () => {
    const {
      CINEMATIC_MODEL_PATHS,
      classifyCinematicClipName,
      getSigningVideoCandidates,
      getTrophyVideoCandidates,
      mapCinematicClipBuckets,
    } = await import('../cinematicAssetLoader');

    expect(CINEMATIC_MODEL_PATHS.cinematicAnims).toBe(
      '/models/cinematics/cheering-signing-kicking-kneeing-animations.glb'
    );
    expect(CINEMATIC_MODEL_PATHS.trophyModel).toBe('/models/cinematics/trophy.glb');

    expect(classifyCinematicClipName('Cheering_Victory')).toBe('cheer');
    expect(classifyCinematicClipName('Signing_Contract')).toBe('sign');
    expect(classifyCinematicClipName('Soccer_Kicking')).toBe('kick');
    expect(classifyCinematicClipName('Kneeing_Slide')).toBe('knee');

    // Generic Mixamo clip names map deterministically in pack order: cheer -> sign -> kick -> knee
    const genericBuckets = mapCinematicClipBuckets([
      { name: 'mixamo.com' },
      { name: 'mixamo.com.001' },
      { name: 'mixamo.com.002' },
      { name: 'mixamo.com.003' },
    ]);
    expect(genericBuckets.cheer?.[0].name).toBe('mixamo.com');
    expect(genericBuckets.sign?.[0].name).toBe('mixamo.com.001');
    expect(genericBuckets.kick?.[0].name).toBe('mixamo.com.002');
    expect(genericBuckets.knee?.[0].name).toBe('mixamo.com.003');

    const trophyVideos = getTrophyVideoCandidates('cup', 'football');
    expect(trophyVideos[0]).toBe('/videos/trophy_cup_football.mp4');
    expect(trophyVideos).toContain('/videos/trophy.mp4');

    const signingVideos = getSigningVideoCandidates('basketball');
    expect(signingVideos[0]).toBe('/videos/signing_basketball.mp4');
    expect(signingVideos).toContain('/videos/signing.mp4');
  });
});
