import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_AUDIO_SETTINGS,
  resolveMatchEventSound,
  soundEngine,
} from '../soundEngine';
import type { MatchEvent, SportId } from '../../types/game';

function makeEvent(overrides: Partial<MatchEvent>): MatchEvent {
  return {
    id: 'ev_1',
    clock: "42'",
    period: 1,
    team: 'home',
    type: 'highlight',
    homeScore: 1,
    awayScore: 0,
    text: 'Test event',
    ...overrides,
  };
}

describe('SportsSoundEngine & resolveMatchEventSound', () => {
  beforeEach(() => {
    soundEngine.updateSettings({ ...DEFAULT_AUDIO_SETTINGS });
    soundEngine.stopMatchAmbience();
  });

  it('manages settings, clamps masterVolume to 0..1, toggles mute, and notifies subscribers', () => {
    const snapshots: boolean[] = [];
    const unsubscribe = soundEngine.subscribe((s) => snapshots.push(s.muted));

    soundEngine.updateSettings({ masterVolume: 1.8 });
    expect(soundEngine.getSettings().masterVolume).toBe(1);

    soundEngine.updateSettings({ masterVolume: -0.5 });
    expect(soundEngine.getSettings().masterVolume).toBe(0);

    const mutedState = soundEngine.toggleMute();
    expect(mutedState.muted).toBe(true);
    expect(snapshots[snapshots.length - 1]).toBe(true);

    const unmutedState = soundEngine.toggleMute();
    expect(unmutedState.muted).toBe(false);

    unsubscribe();
  });

  it('safely executes play and ambience controls in headless Node environments without AudioContext', () => {
    expect(() => soundEngine.play('ui_click')).not.toThrow();
    expect(() => soundEngine.play('goal_celebration')).not.toThrow();
    expect(() => soundEngine.play('basket_celebration')).not.toThrow();
    expect(() => soundEngine.play('yellow_card')).not.toThrow();
    expect(() => soundEngine.play('red_card')).not.toThrow();
    expect(() => soundEngine.play('injury')).not.toThrow();
    expect(() => soundEngine.play('referee_whistle')).not.toThrow();
    expect(() => soundEngine.play('crowd_cheer')).not.toThrow();
    expect(() => soundEngine.startMatchAmbience(true)).not.toThrow();
    expect(() => soundEngine.stopMatchAmbience()).not.toThrow();
  });

  it('maps user and opponent scoring events across all 8 sports', () => {
    const userHomeScore = makeEvent({ type: 'score', team: 'home', points: 1 });
    const oppAwayScore = makeEvent({ type: 'score', team: 'away', points: 1 });

    expect(resolveMatchEventSound(userHomeScore, 'football', true)).toBe('goal_celebration');
    expect(resolveMatchEventSound(userHomeScore, 'womens_football', true)).toBe('goal_celebration');
    expect(resolveMatchEventSound(userHomeScore, 'handball', true)).toBe('goal_celebration');
    expect(resolveMatchEventSound(userHomeScore, 'water_polo', true)).toBe('goal_celebration');
    expect(resolveMatchEventSound(userHomeScore, 'basketball', true)).toBe('basket_celebration');
    expect(resolveMatchEventSound(userHomeScore, 'ice_hockey', true)).toBe('hockey_goal');
    expect(resolveMatchEventSound(userHomeScore, 'volleyball', true)).toBe('volleyball_point');
    expect(resolveMatchEventSound(userHomeScore, 'tennis', true)).toBe('tennis_point');

    // When opponent scores, play opponent groan/buzz regardless of home/away
    expect(resolveMatchEventSound(oppAwayScore, 'football', true)).toBe('opponent_score');
    expect(resolveMatchEventSound(userHomeScore, 'basketball', false)).toBe('opponent_score');
    expect(resolveMatchEventSound(oppAwayScore, 'basketball', false)).toBe('basket_celebration');
  });

  it('maps yellow card, red card, injury/knock, and derby match drama accurately', () => {
    expect(
      resolveMatchEventSound(
        makeEvent({ type: 'drama', dramaKind: 'card', text: 'YELLOW CARD! Late tackle.' }),
        'football',
        true
      )
    ).toBe('yellow_card');

    expect(
      resolveMatchEventSound(
        makeEvent({ type: 'drama', dramaKind: 'red_card', text: 'RED CARD! Sent off!' }),
        'football',
        true
      )
    ).toBe('red_card');

    // Legacy text fallback if dramaKind is 'card' but text contains RED CARD
    expect(
      resolveMatchEventSound(
        makeEvent({ type: 'drama', dramaKind: 'card', text: 'RED CARD! Violent conduct!' }),
        'football',
        true
      )
    ).toBe('red_card');

    expect(
      resolveMatchEventSound(
        makeEvent({ type: 'drama', dramaKind: 'knock', text: 'MEDICAL ALERT! Limping heavily.' }),
        'football',
        true
      )
    ).toBe('injury');

    expect(
      resolveMatchEventSound(
        makeEvent({ type: 'drama', dramaKind: 'derby', text: 'HEATED DERBY ATMOSPHERE!' }),
        'football',
        true
      )
    ).toBe('derby_hype');
  });

  it('maps referee whistles vs indoor arena horns, saves, crowd cheers, and coaching shouts', () => {
    const kickoff = makeEvent({ type: 'kickoff', team: 'neutral' });
    const periodEnd = makeEvent({ type: 'period_end', team: 'neutral' });
    const fullTime = makeEvent({ type: 'full_time', team: 'neutral' });

    expect(resolveMatchEventSound(kickoff, 'football', true)).toBe('referee_kickoff');
    expect(resolveMatchEventSound(periodEnd, 'football', true)).toBe('referee_halftime');
    expect(resolveMatchEventSound(fullTime, 'football', true)).toBe('referee_fulltime');

    const arenaSports: SportId[] = ['basketball', 'ice_hockey'];
    for (const sport of arenaSports) {
      expect(resolveMatchEventSound(kickoff, sport, true)).toBe('arena_buzzer');
      expect(resolveMatchEventSound(periodEnd, sport, true)).toBe('arena_buzzer');
      expect(resolveMatchEventSound(fullTime, sport, true)).toBe('arena_buzzer');
    }

    expect(
      resolveMatchEventSound(makeEvent({ type: 'defense', team: 'home' }), 'football', true)
    ).toBe('defense_save');
    expect(
      resolveMatchEventSound(makeEvent({ type: 'highlight', team: 'home' }), 'football', true)
    ).toBe('crowd_cheer');
    expect(
      resolveMatchEventSound(makeEvent({ type: 'tactic', team: 'home' }), 'football', true)
    ).toBe('coach_shout');
  });
});
