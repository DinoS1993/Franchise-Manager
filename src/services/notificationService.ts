/**
 * Smart Local Push Notifications Service (`@capacitor/local-notifications`).
 *
 * Retention & Play Store UX rules:
 * - Persisted `Smart Reminders: On/Off` toggle in `Club Settings & Sync`.
 * - NEVER prompts for Android 13–16 POST_NOTIFICATIONS permission on first app launch.
 *   Permission is requested contextually ONLY after the manager starts their first Campus upgrade.
 * - Schedules strictly high-value reminders (Campus upgrade complete, next League match ready,
 *   watched Transfer Auction ending in 5 minutes) and auto-cancels pending reminders when the
 *   player opens/resumes the app early.
 */

import {
  cancelLocalNotification,
  getFacilityNotificationId,
  isNativeRuntime,
} from './nativeServices';

export const NOTIF_ENABLED_STORAGE_KEY = 'fm_notifications_enabled_v1';
export const NOTIF_FIRST_UPGRADE_PROMPTED_KEY = 'fm_notif_first_upgrade_prompted_v1';
const SCHEDULED_IDS_STORAGE_KEY = 'fm_scheduled_notif_ids_v1';

interface LocalNotificationsPlugin {
  checkPermissions?: () => Promise<{ display?: string }>;
  requestPermissions?: () => Promise<{ display?: string }>;
  schedule?: (opts: {
    notifications: { id: number; title: string; body: string; schedule: { at: Date } }[];
  }) => Promise<void>;
  cancel?: (opts: { notifications: { id: number }[] }) => Promise<void>;
}

interface CapacitorNotifWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      LocalNotifications?: LocalNotificationsPlugin;
    };
  };
}

type NotifListener = (enabled: boolean) => void;

function hashNotificationId(namespace: number, key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) % 9_000;
  }
  return namespace + Math.abs(h);
}

export function getLeagueMatchNotificationId(sportId: string): number {
  return hashNotificationId(20_000, sportId);
}

export function getAuctionNotificationId(auctionId: string): number {
  return hashNotificationId(30_000, auctionId);
}

class NotificationService {
  private enabled: boolean;
  private listeners = new Set<NotifListener>();

  constructor() {
    this.enabled = this.loadEnabled();
  }

  private loadEnabled(): boolean {
    if (typeof window === 'undefined') return true;
    try {
      const raw = window.localStorage.getItem(NOTIF_ENABLED_STORAGE_KEY);
      if (raw === '0' || raw === 'false') return false;
      return true;
    } catch {
      return true;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): boolean {
    this.enabled = Boolean(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(NOTIF_ENABLED_STORAGE_KEY, this.enabled ? '1' : '0');
      } catch {
        // Ignore
      }
    }
    if (!this.enabled) {
      void this.cancelAllTracked();
    }
    for (const listener of this.listeners) {
      listener(this.enabled);
    }
    return this.enabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public subscribe(listener: NotifListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private getPlugin(): LocalNotificationsPlugin | null {
    if (typeof window === 'undefined') return null;
    const cap = (window as CapacitorNotifWindow).Capacitor;
    if (!cap?.isNativePlatform?.()) return null;
    return cap.Plugins?.LocalNotifications ?? null;
  }

  private readTrackedIds(): number[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(SCHEDULED_IDS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : [];
    } catch {
      return [];
    }
  }

  private writeTrackedIds(ids: number[]): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(SCHEDULED_IDS_STORAGE_KEY, JSON.stringify(Array.from(new Set(ids))));
    } catch {
      // Ignore
    }
  }

  private trackId(id: number): void {
    const ids = this.readTrackedIds();
    ids.push(id);
    this.writeTrackedIds(ids);
  }

  private untrackId(id: number): void {
    const ids = this.readTrackedIds().filter((existing) => existing !== id);
    this.writeTrackedIds(ids);
  }

  /**
   * Context-timed permission request: invoked ONLY when the manager starts their first
   * Campus upgrade (or explicitly enables reminders), never on initial app boot.
   */
  public async ensurePermission(allowPrompt: boolean): Promise<boolean> {
    if (!this.enabled) return false;
    const plugin = this.getPlugin();
    if (!plugin?.checkPermissions) return false;
    try {
      const current = await plugin.checkPermissions();
      if (current?.display === 'granted') return true;
      if (!allowPrompt || !plugin.requestPermissions) return false;
      const req = await plugin.requestPermissions();
      return req?.display === 'granted';
    } catch {
      return false;
    }
  }

  private async scheduleInternal(
    id: number,
    title: string,
    body: string,
    triggerAtMs: number,
    allowPrompt: boolean
  ): Promise<boolean> {
    if (!this.enabled || triggerAtMs <= Date.now() + 10_000) return false;
    if (!isNativeRuntime()) return false;
    const plugin = this.getPlugin();
    if (!plugin?.schedule) return false;

    const granted = await this.ensurePermission(allowPrompt);
    if (!granted) return false;

    try {
      await plugin.schedule({
        notifications: [{ id, title, body, schedule: { at: new Date(triggerAtMs) } }],
      });
      this.trackId(id);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Reminder 1: Campus facility upgrade completed.
   * Requests Android notification permission on the manager's very first Campus upgrade.
   */
  public async scheduleFacilityUpgradeComplete(
    facilityId: string,
    clubName: string,
    facilityName: string,
    endsAtMs: number
  ): Promise<boolean> {
    let allowPrompt = false;
    if (typeof window !== 'undefined') {
      try {
        if (!window.localStorage.getItem(NOTIF_FIRST_UPGRADE_PROMPTED_KEY)) {
          window.localStorage.setItem(NOTIF_FIRST_UPGRADE_PROMPTED_KEY, '1');
          allowPrompt = true;
        }
      } catch {
        allowPrompt = true;
      }
    }
    const id = getFacilityNotificationId(facilityId);
    return this.scheduleInternal(
      id,
      `${facilityName} Complete!`,
      `${clubName}: ${facilityName} upgrade is finished and ready on Campus.`,
      endsAtMs,
      allowPrompt
    );
  }

  public async cancelFacilityUpgrade(facilityId: string): Promise<void> {
    const id = getFacilityNotificationId(facilityId);
    this.untrackId(id);
    await cancelLocalNotification(id);
  }

  /**
   * Reminder 2: Next League match cooldown / energy recharge ready.
   * Never triggers a first-time permission dialog (uses already-granted permission only).
   */
  public async scheduleNextLeagueMatchReady(
    sportId: string,
    clubName: string,
    sportName: string,
    readyAtMs: number
  ): Promise<boolean> {
    const id = getLeagueMatchNotificationId(sportId);
    return this.scheduleInternal(
      id,
      `${sportName} Match Ready`,
      `${clubName}: Squad energy is recharged — your next ${sportName} fixture awaits!`,
      readyAtMs,
      false
    );
  }

  /**
   * Reminder 3: Watched Transfer Auction ending in 5 minutes.
   */
  public async scheduleAuctionEndingSoon(
    auctionId: string,
    athleteName: string,
    auctionEndsAtMs: number
  ): Promise<boolean> {
    const remindAtMs = auctionEndsAtMs - 5 * 60 * 1000;
    const id = getAuctionNotificationId(auctionId);
    return this.scheduleInternal(
      id,
      'Transfer Auction · 5 Min Left!',
      `Final call to secure ${athleteName} before the auction hammer falls.`,
      remindAtMs,
      false
    );
  }

  /**
   * Auto-cancels tracked pending reminders if the manager opens/returns to the app early.
   */
  public async cancelAllTracked(): Promise<void> {
    const ids = this.readTrackedIds();
    this.writeTrackedIds([]);
    if (ids.length === 0) return;
    const plugin = this.getPlugin();
    if (!plugin?.cancel) return;
    try {
      await plugin.cancel({ notifications: ids.map((id) => ({ id })) });
    } catch {
      // Ignore cancellation errors
    }
  }
}

export const notificationService = new NotificationService();
