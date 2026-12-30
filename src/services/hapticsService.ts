/**
 * Centralized Native Haptics Service (`@capacitor/haptics` with safe web fallback).
 * Uses runtime `window.Capacitor?.Plugins?.Haptics` lookup so desktop browsers and Vitest
 * stay zero-dependency and cleanly no-op, while Android Capacitor builds trigger native
 * tactile feedback respecting the user's persisted Settings toggle.
 */

export const HAPTICS_STORAGE_KEY = 'fm_haptics_enabled_v1';

interface CapacitorHapticsPlugin {
  impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
  notification?: (opts: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
  vibrate?: (opts?: { duration?: number }) => Promise<void>;
  selectionStart?: () => Promise<void>;
  selectionChanged?: () => Promise<void>;
  selectionEnd?: () => Promise<void>;
}

interface CapacitorHapticsWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      Haptics?: CapacitorHapticsPlugin;
    };
  };
}

type HapticsListener = (enabled: boolean) => void;

class HapticsService {
  private enabled: boolean;
  private listeners = new Set<HapticsListener>();
  private lastPulseMs = 0;

  constructor() {
    this.enabled = this.loadEnabled();
  }

  private loadEnabled(): boolean {
    if (typeof window === 'undefined') return true;
    try {
      const raw = window.localStorage.getItem(HAPTICS_STORAGE_KEY);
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
        window.localStorage.setItem(HAPTICS_STORAGE_KEY, this.enabled ? '1' : '0');
      } catch {
        // Ignore storage quota errors
      }
    }
    for (const listener of this.listeners) {
      listener(this.enabled);
    }
    return this.enabled;
  }

  public toggle(): boolean {
    const next = this.setEnabled(!this.enabled);
    if (next) this.light();
    return next;
  }

  public subscribe(listener: HapticsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private getNativePlugin(): CapacitorHapticsPlugin | null {
    if (typeof window === 'undefined') return null;
    const cap = (window as CapacitorHapticsWindow).Capacitor;
    if (!cap?.isNativePlatform?.()) return null;
    return cap.Plugins?.Haptics ?? null;
  }

  private canPulse(minIntervalMs = 24): boolean {
    if (!this.enabled || typeof window === 'undefined') return false;
    const now = Date.now();
    if (now - this.lastPulseMs < minIntervalMs) return false;
    this.lastPulseMs = now;
    return true;
  }

  private safeWebVibrate(pattern: number | number[]): void {
    // Only use Vibration API on touch/coarse-pointer devices so desktop never logs warnings
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      !window.matchMedia('(pointer: coarse)').matches
    ) {
      return;
    }
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore blocked vibration calls
    }
  }

  /** Subtle tap: nav rail switches, tab changes, toggles */
  public light(): void {
    if (!this.canPulse(28)) return;
    const plugin = this.getNativePlugin();
    if (plugin?.impact) {
      void plugin.impact({ style: 'LIGHT' }).catch(() => undefined);
      return;
    }
    this.safeWebVibrate(10);
  }

  /** Crisp tactical pulse: shouts, formation changes, Campus upgrades, transfer bids */
  public medium(): void {
    if (!this.canPulse(35)) return;
    const plugin = this.getNativePlugin();
    if (plugin?.impact) {
      void plugin.impact({ style: 'MEDIUM' }).catch(() => undefined);
      return;
    }
    this.safeWebVibrate(22);
  }

  /** Punchy impact: goals, dunks, spikes, slap shots, big saves */
  public heavy(): void {
    if (!this.canPulse(45)) return;
    const plugin = this.getNativePlugin();
    if (plugin?.impact) {
      void plugin.impact({ style: 'HEAVY' }).catch(() => undefined);
      return;
    }
    this.safeWebVibrate(38);
  }

  /** Celebratory double-pulse: match victories, Star Signing walkout climax, Trophy Lift climax */
  public celebrate(): void {
    if (!this.canPulse(80)) return;
    const plugin = this.getNativePlugin();
    if (plugin?.impact || plugin?.notification) {
      if (plugin.impact) {
        void plugin.impact({ style: 'HEAVY' }).catch(() => undefined);
      }
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          if (!this.enabled) return;
          if (plugin.notification) {
            void plugin.notification({ type: 'SUCCESS' }).catch(() => undefined);
          } else if (plugin.impact) {
            void plugin.impact({ style: 'HEAVY' }).catch(() => undefined);
          }
        }, 125);
      }
      return;
    }
    this.safeWebVibrate([32, 75, 48]);
  }
}

export const hapticsService = new HapticsService();
