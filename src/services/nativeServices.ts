/**
 * Production Android / Native Integration Service Wrappers (Capacitor + Firebase Spark $0).
 * Cleanly abstracts AdMob Rewarded Broadcasts, Google UMP GDPR Consent, Google Play Billing,
 * Local Push Notifications, and Firebase Analytics FTUE Funnel events behind runtime-safe bridges.
 */

export type FtueAnalyticsEvent =
  | 'ftue_start'
  | 'first_match_complete'
  | 'first_signing'
  | 'ftue_complete';

interface NativePluginRegistry {
  AdMob?: {
    showRewardVideoAd?: (opts: { adId: string }) => Promise<{ rewarded?: boolean }>;
  };
  UserMessagingPlatform?: {
    requestConsentInfoUpdate?: () => Promise<{ consentStatus?: string }>;
    showConsentFormIfRequired?: () => Promise<void>;
  };
  GooglePlayBilling?: {
    purchaseProduct?: (opts: { productId: string }) => Promise<{ purchased?: boolean; token?: string }>;
  };
  LocalNotifications?: {
    schedule?: (opts: {
      notifications: { id: number; title: string; body: string; schedule: { at: Date } }[];
    }) => Promise<void>;
  };
  FirebaseAnalytics?: {
    logEvent?: (opts: { name: string; params?: Record<string, string | number | boolean> }) => Promise<void>;
  };
}

interface CapacitorServiceWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: NativePluginRegistry;
  };
}

const UMP_CONSENT_KEY = 'fm_ump_gdpr_consent_v1';
const ANALYTICS_LOG_KEY = 'fm_analytics_funnel_v1';

function getNativePlugins(): NativePluginRegistry | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as CapacitorServiceWindow).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins ?? null;
}

/**
 * Google UMP (GDPR / EEA Privacy Consent) wrapper.
 * Runs native UMP form on Android when required; stores consent status locally on web.
 */
export async function ensureUmpConsent(): Promise<'granted' | 'not_required' | 'pending'> {
  if (typeof window === 'undefined') return 'not_required';
  const plugins = getNativePlugins();
  if (plugins?.UserMessagingPlatform?.requestConsentInfoUpdate) {
    try {
      await plugins.UserMessagingPlatform.requestConsentInfoUpdate();
      await plugins.UserMessagingPlatform.showConsentFormIfRequired?.();
      window.localStorage.setItem(UMP_CONSENT_KEY, 'granted');
      return 'granted';
    } catch {
      return 'pending';
    }
  }
  const existing = window.localStorage.getItem(UMP_CONSENT_KEY);
  if (!existing) {
    window.localStorage.setItem(UMP_CONSENT_KEY, 'not_required');
  }
  return (existing as 'granted' | 'not_required') ?? 'not_required';
}

/**
 * AdMob Rewarded Broadcast wrapper.
 * Returns `{ handledByNative: true, rewarded }` on Android when AdMob plugin is installed,
 * or `{ handledByNative: false, rewarded: false }` on web so RewardedAdModal handles preview cleanly.
 */
export async function showNativeRewardedAd(
  placementId: string
): Promise<{ handledByNative: boolean; rewarded: boolean }> {
  const plugins = getNativePlugins();
  if (!plugins?.AdMob?.showRewardVideoAd) {
    return { handledByNative: false, rewarded: false };
  }
  try {
    await ensureUmpConsent();
    const res = await plugins.AdMob.showRewardVideoAd({ adId: placementId });
    return { handledByNative: true, rewarded: Boolean(res?.rewarded) };
  } catch {
    return { handledByNative: true, rewarded: false };
  }
}

/**
 * Google Play Billing wrapper for Starter Packs, VIP Chairman Pass & Season Pass SKUs.
 */
export async function purchaseNativePlaySku(
  sku: string
): Promise<{ handledByNative: boolean; purchased: boolean }> {
  const plugins = getNativePlugins();
  if (!plugins?.GooglePlayBilling?.purchaseProduct) {
    return { handledByNative: false, purchased: false };
  }
  try {
    const res = await plugins.GooglePlayBilling.purchaseProduct({ productId: sku });
    return { handledByNative: true, purchased: Boolean(res?.purchased) };
  } catch {
    return { handledByNative: true, purchased: false };
  }
}

/**
 * Local Push Notifications wrapper (e.g. Campus Upgrade Complete / Match Energy Ready).
 */
export async function scheduleLocalNotification(
  id: number,
  title: string,
  body: string,
  triggerAtMs: number
): Promise<boolean> {
  if (triggerAtMs <= Date.now() + 5_000) return false;
  const plugins = getNativePlugins();
  if (!plugins?.LocalNotifications?.schedule) {
    return false;
  }
  try {
    await plugins.LocalNotifications.schedule({
      notifications: [{ id, title, body, schedule: { at: new Date(triggerAtMs) } }],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Firebase Analytics FTUE Funnel logger (`ftue_start`, `first_match_complete`, `first_signing`, `ftue_complete`).
 * Deduplicates one-time FTUE events locally and forwards to native Firebase Analytics when installed.
 */
export function logFtueAnalyticsEvent(
  eventName: FtueAnalyticsEvent,
  params: Record<string, string | number | boolean> = {}
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(ANALYTICS_LOG_KEY);
    const seen = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    if (seen[eventName]) return;
    seen[eventName] = Date.now();
    window.localStorage.setItem(ANALYTICS_LOG_KEY, JSON.stringify(seen));
  } catch {
    // Ignore storage quota issues
  }

  const plugins = getNativePlugins();
  if (plugins?.FirebaseAnalytics?.logEvent) {
    void plugins.FirebaseAnalytics.logEvent({ name: eventName, params }).catch(() => undefined);
  }
}
