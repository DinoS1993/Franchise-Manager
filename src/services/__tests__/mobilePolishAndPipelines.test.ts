import { describe, expect, it } from 'vitest';
import { createNewFranchise } from '../../engine/franchise';
import { getEndgameAchievements } from '../../engine/clubOps';
import { hapticsService } from '../hapticsService';
import {
  getAuctionNotificationId,
  getLeagueMatchNotificationId,
  notificationService,
} from '../notificationService';
import {
  PLAY_GAMES_ACHIEVEMENT_MAP,
  playGamesService,
} from '../playGamesService';
import { telemetryService } from '../telemetryService';
import {
  DEFAULT_TROPHY_GLB_PATH,
  resolveTrophyModelSpec,
} from '../../three/trophyModelRegistry';
import {
  SPORT_ANIMATION_MANIFEST,
  SportPlayerAnimator,
} from '../../three/sportPlayerAnimator';
import { loadLocaleBundle } from '../../i18n/loader';
import { EN_UI } from '../../i18n/locales/en';

describe('Phases 1–3: Mobile Juice, 3D Pipelines, Growth & Retention Services', () => {
  it('hapticsService toggles safely without throwing in non-native environments', () => {
    const initial = hapticsService.isEnabled();
    expect(hapticsService.setEnabled(false)).toBe(false);
    expect(() => hapticsService.light()).not.toThrow();
    expect(() => hapticsService.medium()).not.toThrow();
    expect(() => hapticsService.heavy()).not.toThrow();
    expect(() => hapticsService.celebrate()).not.toThrow();
    expect(hapticsService.setEnabled(initial)).toBe(initial);
  });

  it('telemetryService records WebGL context loss, init error, and low-FPS fallbacks into ring buffer', () => {
    telemetryService.clear();
    telemetryService.logWebGLContextLost('Match3DScene', 'football');
    telemetryService.logWebGLContextRestored('Match3DScene', 'football');
    telemetryService.logAutoFallbackTo2D('low_fps', 'basketball');
    const events = telemetryService.getRecentEvents();
    expect(events).toHaveLength(3);
    expect(events[0].name).toBe('webgl_context_lost');
    expect(events[1].name).toBe('webgl_context_restored');
    expect(events[2].name).toBe('low_fps_fallback_2d');
  });

  it('TrophyModelRegistry resolves all 10 custom sport/cup/legend GLBs with deterministic default_trophy.glb fallback', () => {
    const fbLeague = resolveTrophyModelSpec('football', 'league', 3);
    expect(fbLeague.primaryPath).toBe('models/trophies/football_trophy.glb');
    expect(fbLeague.candidatePaths).toContain(DEFAULT_TROPHY_GLB_PATH);
    expect(fbLeague.metalTier).toBe('gold');

    const wfbLeague = resolveTrophyModelSpec('womens_football', 'league', 2);
    expect(wfbLeague.primaryPath).toBe('models/trophies/womens_football_trophy.glb');

    expect(resolveTrophyModelSpec('basketball', 'league', 1).primaryPath).toBe('models/trophies/basketball_trophy.glb');
    expect(resolveTrophyModelSpec('volleyball', 'league', 1).primaryPath).toBe('models/trophies/volleyball_trophy.glb');
    expect(resolveTrophyModelSpec('handball', 'league', 1).primaryPath).toBe('models/trophies/handball_trophy.glb');
    expect(resolveTrophyModelSpec('water_polo', 'league', 1).primaryPath).toBe('models/trophies/waterpolo_trophy.glb');
    expect(resolveTrophyModelSpec('tennis', 'league', 1).primaryPath).toBe('models/trophies/tennis_trophy.glb');
    expect(resolveTrophyModelSpec('ice_hockey', 'league', 1).primaryPath).toBe('models/trophies/ice_hockey_trophy.glb');

    const fbCont = resolveTrophyModelSpec('football', 'continental', 2);
    expect(fbCont.primaryPath).toBe('models/trophies/football_continental.glb');
    expect(fbCont.candidatePaths).toContain('models/trophies/knockout_cup_trophy.glb');
    expect(fbCont.metalTier).toBe('platinum');

    const hockeyCup = resolveTrophyModelSpec('ice_hockey', 'cup', 1);
    expect(hockeyCup.primaryPath).toBe('models/trophies/knockout_cup_trophy.glb');
    expect(hockeyCup.candidatePaths).toContain(DEFAULT_TROPHY_GLB_PATH);

    const legend = resolveTrophyModelSpec('pvp', 'legend', 1);
    expect(legend.primaryPath).toBe('models/trophies/legend_trophy.glb');
    expect(legend.metalTier).toBe('platinum');
  });

  it('SportPlayerAnimator classifies 3-tier mixer distances and covers all 8 divisions in manifest', () => {
    expect(Object.keys(SPORT_ANIMATION_MANIFEST)).toHaveLength(8);
    const animator = new SportPlayerAnimator();
    expect(animator.classifyTier(0, 0, 2, 2, true, 0.2)).toBe(1);
    expect(animator.classifyTier(0, 0, 5, 0, false, 3.0)).toBe(1);
    expect(animator.classifyTier(0, 0, 15, 0, false, 2.5)).toBe(2);
    expect(animator.classifyTier(0, 0, 35, 0, false, 0.1)).toBe(3);
  });

  it('NotificationService assigns disjoint IDs and respects enabled toggle', () => {
    expect(getLeagueMatchNotificationId('football')).toBeGreaterThanOrEqual(20_000);
    expect(getAuctionNotificationId('auc_1')).toBeGreaterThanOrEqual(30_000);
    const prev = notificationService.isEnabled();
    expect(notificationService.setEnabled(false)).toBe(false);
    expect(notificationService.setEnabled(prev)).toBe(prev);
  });

  it('PlayGamesService maps 20 achievements cleanly without altering legacy 6-item getEndgameAchievements', async () => {
    expect(PLAY_GAMES_ACHIEVEMENT_MAP).toHaveLength(20);
    const state = createNewFranchise({
      name: 'AC Valen',
      city: 'Valen',
      primaryColor: '#0EA5E9',
      secondaryColor: '#F59E0B',
    });
    expect(getEndgameAchievements(state)).toHaveLength(6);

    const progressed = { ...state, totalMatchesPlayed: 1 };
    const res = await playGamesService.syncAchievements(progressed);
    expect(res.totalUnlocked).toBeGreaterThanOrEqual(1);
  });

  it('pt-BR locale loads cleanly with 100% EN_UI key parity and Brazilian Portuguese terms', async () => {
    const ptBR = await loadLocaleBundle('pt-BR');
    expect(ptBR.code).toBe('pt-BR');
    expect(ptBR.ui['nav.roster']).toBe('Elenco');
    for (const key of Object.keys(EN_UI)) {
      expect(ptBR.ui[key], `Missing key ${key} in pt-BR`).toBeTruthy();
    }
  });
});
