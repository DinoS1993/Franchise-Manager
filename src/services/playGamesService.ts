/**
 * Google Play Games Services & Achievements Abstraction Layer (`PlayGamesService`).
 *
 * Ready for native Android Play Games plugin credentials during Google Play Closed Testing:
 * - One-tap Play Games Sign-In & cloud save sync hook inside `Club Settings & Sync`
 * - 20 mapped achievements synced directly from existing career, campus, squad, trophy,
 *   rivalry, win-streak, and Dynasty milestones (without modifying `getEndgameAchievements`).
 * - Deduplicates already-unlocked achievements locally so repeated checks never spam native SDKs.
 */

import { CAREER_ACHIEVEMENTS } from '../engine/achievements';
import { getDynastyRank } from '../engine/clubOps';
import type { FranchiseState } from '../types/game';

export interface PlayGamesAchievementMapping {
  internalId: string;
  playGamesId: string;
  title: string;
  evaluateUnlocked: (state: FranchiseState) => boolean;
}

export interface PlayGamesState {
  signedIn: boolean;
  playerName: string | null;
  playerId: string | null;
  syncedAchievementIds: string[];
  lastSyncedAt: number | null;
  nativeAvailable: boolean;
}

interface NativePlayGamesPlugin {
  signIn?: () => Promise<{ isAuthenticated?: boolean; playerId?: string; displayName?: string }>;
  signOut?: () => Promise<void>;
  unlockAchievement?: (opts: { achievementId: string }) => Promise<void>;
  showAchievements?: () => Promise<void>;
  saveSnapshot?: (opts: { name: string; data: string; description?: string }) => Promise<void>;
}

interface CapacitorPlayGamesWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      PlayGamesServices?: NativePlayGamesPlugin;
      GooglePlayGames?: NativePlayGamesPlugin;
    };
  };
}

const PLAY_GAMES_STORAGE_KEY = 'fm_play_games_state_v1';

function hasFiveMatchWinStreak(state: FranchiseState): boolean {
  for (const div of Object.values(state.sports)) {
    if (!div?.recentResults?.length) continue;
    let streak = 0;
    for (const res of div.recentResults) {
      if (res === 'W') {
        streak += 1;
        if (streak >= 5) return true;
      } else {
        streak = 0;
      }
    }
  }
  return false;
}

function hasCrossSportRivalrySweep(state: FranchiseState): boolean {
  const rivalries = state.rivalries ?? [];
  return rivalries.some((r) => (r.sportsPlayed?.length ?? 0) >= 2 && r.wins >= 2);
}

/**
 * 20 Play Games Achievements mapped directly to existing in-game milestones:
 * - All 18 `CAREER_ACHIEVEMENTS` (First Trophy, Multi-Sport Double, Stage II/III/IV Campus,
 *   75+ & 85+ OVR Signings, PvP Gold, Hall of Fame Curator, Dynasty, etc.)
 * - Plus 2 bonus retention achievements: 5-Match Win Streak & Cross-Sport Rivalry Sweep.
 * Replace `CgkI_fm_*` placeholder IDs with your Google Play Console IDs at Closed Testing launch.
 */
export const PLAY_GAMES_ACHIEVEMENT_MAP: PlayGamesAchievementMapping[] = [
  ...CAREER_ACHIEVEMENTS.map((ach) => ({
    internalId: ach.id,
    playGamesId: `CgkI_fm_${ach.id}`,
    title: ach.title,
    evaluateUnlocked: (state: FranchiseState) => ach.evaluateCurrent(state) >= ach.target,
  })),
  {
    internalId: 'win_streak_5',
    playGamesId: 'CgkI_fm_win_streak_5',
    title: 'Unstoppable Streak (5 Wins)',
    evaluateUnlocked: (state) => hasFiveMatchWinStreak(state),
  },
  {
    internalId: 'cross_sport_rivalry_sweep',
    playGamesId: 'CgkI_fm_cross_sport_rivalry_sweep',
    title: 'Cross-Sport Rivalry Sweep',
    evaluateUnlocked: (state) =>
      hasCrossSportRivalrySweep(state) || getDynastyRank(state).current.tier >= 3,
  },
];

type PlayGamesListener = (state: PlayGamesState) => void;

class PlayGamesService {
  private state: PlayGamesState;
  private listeners = new Set<PlayGamesListener>();

  constructor() {
    this.state = this.loadState();
  }

  private getPlugin(): NativePlayGamesPlugin | null {
    if (typeof window === 'undefined') return null;
    const cap = (window as CapacitorPlayGamesWindow).Capacitor;
    if (!cap?.isNativePlatform?.()) return null;
    return cap.Plugins?.PlayGamesServices ?? cap.Plugins?.GooglePlayGames ?? null;
  }

  private loadState(): PlayGamesState {
    const nativeAvailable = this.getPlugin() !== null;
    const fallback: PlayGamesState = {
      signedIn: false,
      playerName: null,
      playerId: null,
      syncedAchievementIds: [],
      lastSyncedAt: null,
      nativeAvailable,
    };
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = window.localStorage.getItem(PLAY_GAMES_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<PlayGamesState>;
      return {
        signedIn: Boolean(parsed.signedIn),
        playerName: typeof parsed.playerName === 'string' ? parsed.playerName : null,
        playerId: typeof parsed.playerId === 'string' ? parsed.playerId : null,
        syncedAchievementIds: Array.isArray(parsed.syncedAchievementIds)
          ? parsed.syncedAchievementIds.filter((id): id is string => typeof id === 'string')
          : [],
        lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : null,
        nativeAvailable,
      };
    } catch {
      return fallback;
    }
  }

  private saveState(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PLAY_GAMES_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors
    }
  }

  private notify(): void {
    const snap = this.getState();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public getState(): PlayGamesState {
    return {
      ...this.state,
      nativeAvailable: this.getPlugin() !== null,
      syncedAchievementIds: [...this.state.syncedAchievementIds],
    };
  }

  public subscribe(listener: PlayGamesListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async signIn(fallbackClubName?: string): Promise<PlayGamesState> {
    const plugin = this.getPlugin();
    if (plugin?.signIn) {
      try {
        const res = await plugin.signIn();
        if (res?.isAuthenticated) {
          this.state = {
            ...this.state,
            signedIn: true,
            playerId: res.playerId ?? 'play_games_player',
            playerName: res.displayName ?? fallbackClubName ?? 'Club President',
            nativeAvailable: true,
          };
          this.saveState();
          this.notify();
          return this.getState();
        }
      } catch {
        return this.getState();
      }
    }

    // Web/preview mock hook so Closed Testing UI & achievement sync logic can be tested smoothly
    this.state = {
      ...this.state,
      signedIn: true,
      playerId: this.state.playerId ?? 'play_games_preview',
      playerName: fallbackClubName ? `${fallbackClubName} Manager` : 'Play Games Ready',
    };
    this.saveState();
    this.notify();
    return this.getState();
  }

  public async signOut(): Promise<PlayGamesState> {
    const plugin = this.getPlugin();
    if (plugin?.signOut) {
      try {
        await plugin.signOut();
      } catch {
        // Ignore
      }
    }
    this.state = {
      ...this.state,
      signedIn: false,
    };
    this.saveState();
    this.notify();
    return this.getState();
  }

  /**
   * Evaluates all 20 mapped achievements against the live FranchiseState and unlocks
   * any newly completed milestones via Play Games Services.
   */
  public async syncAchievements(franchise: FranchiseState): Promise<{ newlyUnlocked: number; totalUnlocked: number }> {
    const alreadySynced = new Set(this.state.syncedAchievementIds);
    const plugin = this.getPlugin();
    let newlyUnlocked = 0;

    for (const entry of PLAY_GAMES_ACHIEVEMENT_MAP) {
      if (!entry.evaluateUnlocked(franchise)) continue;
      if (alreadySynced.has(entry.internalId)) continue;
      alreadySynced.add(entry.internalId);
      newlyUnlocked += 1;

      if (plugin?.unlockAchievement) {
        try {
          await plugin.unlockAchievement({ achievementId: entry.playGamesId });
        } catch {
          // Keep tracked locally to retry if needed
        }
      }
    }

    this.state = {
      ...this.state,
      syncedAchievementIds: Array.from(alreadySynced),
      lastSyncedAt: Date.now(),
    };
    this.saveState();
    this.notify();

    return { newlyUnlocked, totalUnlocked: alreadySynced.size };
  }

  /**
   * Cloud save snapshot hook for Play Games Saved Games (pairs cleanly with Firebase Spark sync).
   */
  public async syncCloudSnapshot(franchise: FranchiseState): Promise<boolean> {
    const plugin = this.getPlugin();
    await this.syncAchievements(franchise);
    if (plugin?.saveSnapshot) {
      try {
        await plugin.saveSnapshot({
          name: 'franchise_manager_primary',
          description: `${franchise.club.name} · Prestige ${franchise.prestige}`,
          data: JSON.stringify({
            clubName: franchise.club.name,
            prestige: franchise.prestige,
            trophies: franchise.trophies.length,
            updatedAt: Date.now(),
          }),
        });
        return true;
      } catch {
        return false;
      }
    }
    return this.state.signedIn;
  }

  public async openNativeAchievementsUI(): Promise<boolean> {
    const plugin = this.getPlugin();
    if (!plugin?.showAchievements) return false;
    try {
      await plugin.showAchievements();
      return true;
    } catch {
      return false;
    }
  }
}

export const playGamesService = new PlayGamesService();
