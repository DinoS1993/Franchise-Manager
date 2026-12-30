/**
 * Lightweight Crash, WebGL & Performance Telemetry Wrapper.
 * Ready for native Firebase Crashlytics & Firebase Analytics Capacitor plugins
 * (`@capacitor-firebase/crashlytics`, `@capacitor-firebase/analytics`), while keeping
 * a compact local ring buffer (max 40 events) for desktop/web debugging at $0 cost.
 */

export type TelemetryEventName =
  | 'webgl_init_error'
  | 'webgl_shader_error'
  | 'webgl_context_lost'
  | 'webgl_context_restored'
  | 'webgl_fallback_2d'
  | 'low_fps_fallback_2d'
  | 'glb_load_error'
  | 'offline_save_queued'
  | 'offline_save_synced';

export interface TelemetryRecord {
  ts: number;
  name: TelemetryEventName;
  severity: 'info' | 'warn' | 'error';
  detail?: string;
  meta?: Record<string, string | number | boolean>;
}

interface NativeTelemetryPlugins {
  FirebaseCrashlytics?: {
    log?: (opts: { message: string }) => Promise<void>;
    recordException?: (opts: { message: string }) => Promise<void>;
    setCustomKey?: (opts: { key: string; value: string; type?: string }) => Promise<void>;
  };
  FirebaseAnalytics?: {
    logEvent?: (opts: { name: string; params?: Record<string, string | number | boolean> }) => Promise<void>;
  };
}

interface CapacitorTelemetryWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: NativeTelemetryPlugins;
  };
}

const TELEMETRY_LOG_KEY = 'fm_telemetry_ring_v1';
const MAX_RECORDS = 40;

class TelemetryService {
  private buffer: TelemetryRecord[] = [];

  constructor() {
    this.buffer = this.loadBuffer();
  }

  private loadBuffer(): TelemetryRecord[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(TELEMETRY_LOG_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as TelemetryRecord[]).slice(-MAX_RECORDS) : [];
    } catch {
      return [];
    }
  }

  private persist(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(TELEMETRY_LOG_KEY, JSON.stringify(this.buffer.slice(-MAX_RECORDS)));
    } catch {
      // Ignore storage quota errors
    }
  }

  private getNativePlugins(): NativeTelemetryPlugins | null {
    if (typeof window === 'undefined') return null;
    const cap = (window as CapacitorTelemetryWindow).Capacitor;
    if (!cap?.isNativePlatform?.()) return null;
    return cap.Plugins ?? null;
  }

  public record(
    name: TelemetryEventName,
    severity: 'info' | 'warn' | 'error' = 'info',
    detail?: string,
    meta?: Record<string, string | number | boolean>
  ): void {
    const entry: TelemetryRecord = {
      ts: Date.now(),
      name,
      severity,
      detail,
      meta,
    };
    this.buffer.push(entry);
    if (this.buffer.length > MAX_RECORDS) {
      this.buffer = this.buffer.slice(-MAX_RECORDS);
    }
    this.persist();

    const plugins = this.getNativePlugins();
    if (!plugins) return;

    const message = `[FM:${name}] ${detail ?? ''}`.trim();
    if (plugins.FirebaseAnalytics?.logEvent) {
      void plugins.FirebaseAnalytics.logEvent({
        name,
        params: {
          severity,
          ...(detail ? { detail: detail.slice(0, 96) } : {}),
          ...(meta ?? {}),
        },
      }).catch(() => undefined);
    }

    if (plugins.FirebaseCrashlytics) {
      if (severity === 'error' && plugins.FirebaseCrashlytics.recordException) {
        void plugins.FirebaseCrashlytics.recordException({ message }).catch(() => undefined);
      } else if (plugins.FirebaseCrashlytics.log) {
        void plugins.FirebaseCrashlytics.log({ message }).catch(() => undefined);
      }
    }
  }

  public logWebGLContextLost(surface: string, sportId?: string): void {
    this.record('webgl_context_lost', 'warn', `Context lost on ${surface}`, {
      surface,
      ...(sportId ? { sportId } : {}),
    });
  }

  public logWebGLContextRestored(surface: string, sportId?: string): void {
    this.record('webgl_context_restored', 'info', `Context restored on ${surface}`, {
      surface,
      ...(sportId ? { sportId } : {}),
    });
  }

  public logWebGLInitError(surface: string, error: unknown): void {
    const msg = error instanceof Error ? error.message : String(error ?? 'WebGL init failure');
    this.record('webgl_init_error', 'error', `${surface}: ${msg}`, { surface });
  }

  public logShaderError(surface: string, error: unknown): void {
    const msg = error instanceof Error ? error.message : String(error ?? 'Shader error');
    this.record('webgl_shader_error', 'error', `${surface}: ${msg}`, { surface });
  }

  public logAutoFallbackTo2D(reason: 'context_lost' | 'low_fps' | 'init_error', sportId?: string): void {
    const eventName: TelemetryEventName =
      reason === 'low_fps' ? 'low_fps_fallback_2d' : 'webgl_fallback_2d';
    this.record(eventName, 'warn', `Auto-switched to 2D TV Broadcast (${reason})`, {
      reason,
      ...(sportId ? { sportId } : {}),
    });
  }

  public getRecentEvents(): TelemetryRecord[] {
    return [...this.buffer];
  }

  public clear(): void {
    this.buffer = [];
    this.persist();
  }
}

export const telemetryService = new TelemetryService();
