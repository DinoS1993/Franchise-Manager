/**
 * Production Android / Native Integration Service Wrappers (Capacitor API 36 + Firebase Spark $0).
 * Bridges real Capacitor Android plugins at runtime via `window.Capacitor.Plugins`:
 * - `@capacitor-community/admob` (Rewarded Video Ads + Google UMP GDPR Consent)
 * - `@capgo/native-purchases` / `GooglePlayBilling` (Google Play Billing IAP)
 * - `@capacitor/local-notifications` (Android 13–16 POST_NOTIFICATIONS permission + upgrade/match alerts)
 * - Firebase Analytics FTUE Funnel events
 *
 * Uses runtime plugin lookup so web/PWA builds and Vitest stay zero-dependency and 100% green,
 * while activating native SDK calls automatically when packaged with Capacitor for Android.
 */

export type FtueAnalyticsEvent =
  | 'ftue_start'
  | 'first_match_complete'
  | 'first_signing'
  | 'ftue_complete';

interface AdMobPluginBridge {
  initialize?: (opts?: { initializeForTesting?: boolean; testingDevices?: string[] }) => Promise<void>;
  requestConsentInfo?: (opts?: { debugGeography?: number }) => Promise<{
    status?: string;
    isConsentFormAvailable?: boolean;
  }>;
  showConsentForm?: () => Promise<{ status?: string }>;
  prepareRewardVideoAd?: (opts: { adId: string; isTesting?: boolean }) => Promise<void>;
  showRewardVideoAd?: (opts?: { adId: string }) => Promise<{
    rewarded?: boolean;
    type?: string;
    amount?: number;
  }>;
}

interface NativePluginRegistry {
  AdMob?: AdMobPluginBridge;
  UserMessagingPlatform?: {
    requestConsentInfoUpdate?: () => Promise<{ consentStatus?: string }>;
    showConsentFormIfRequired?: () => Promise<void>;
  };
  GooglePlayBilling?: {
    purchaseProduct?: (opts: { productId: string }) => Promise<{ purchased?: boolean; token?: string }>;
    restorePurchases?: () => Promise<{ productIds?: string[] }>;
  };
  NativePurchases?: {
    purchaseProduct?: (opts: {
      productIdentifier: string;
      productType?: 'inapp' | 'subs';
    }) => Promise<{ transactionId?: string; purchaseState?: string }>;
    restorePurchases?: () => Promise<{ transactions?: { productIdentifier?: string }[] }>;
  };
  LocalNotifications?: {
    checkPermissions?: () => Promise<{ display?: string }>;
    requestPermissions?: () => Promise<{ display?: string }>;
    schedule?: (opts: {
      notifications: { id: number; title: string; body: string; schedule: { at: Date } }[];
    }) => Promise<void>;
    cancel?: (opts: { notifications: { id: number }[] }) => Promise<void>;
  };
  FirebaseAnalytics?: {
    logEvent?: (opts: { name: string; params?: Record<string, string | number | boolean> }) => Promise<void>;
  };
}

interface CapacitorServiceWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: NativePluginRegistry;
  };
}

const UMP_CONSENT_KEY = 'fm_ump_gdpr_consent_v1';
const ANALYTICS_LOG_KEY = 'fm_analytics_funnel_v1';

/** Official Google AdMob Android Test Rewarded Ad Unit ID (safe fallback until production ID is set via env). */
export const DEFAULT_TEST_REWARDED_AD_ID = 'ca-app-pub-3940256099942544/5224354917';

let adMobInitialized = false;

export function getRewardedAdUnitId(): string {
  const configured = (import.meta.env?.VITE_ADMOB_REWARDED_AD_ID as string | undefined)?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_TEST_REWARDED_AD_ID;
}

export function getPlayProductId(sku: string): string {
  // Normalized Play Console product ID format (lowercase alphanumeric + underscores)
  return `fm_${sku.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`;
}

export function getFacilityNotificationId(facilityId: string): number {
  let h = 1000;
  for (let i = 0; i < facilityId.length; i++) {
    h = (h * 31 + facilityId.charCodeAt(i)) % 90_000;
  }
  return 10_000 + Math.abs(h);
}

function getNativePlugins(): NativePluginRegistry | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as CapacitorServiceWindow).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins ?? null;
}

export function isNativeRuntime(): boolean {
  return getNativePlugins() !== null;
}

async function ensureAdMobInitialized(adMob: AdMobPluginBridge): Promise<void> {
  if (adMobInitialized || !adMob.initialize) return;
  try {
    const isTestAd = getRewardedAdUnitId() === DEFAULT_TEST_REWARDED_AD_ID;
    await adMob.initialize({ initializeForTesting: isTestAd });
    adMobInitialized = true;
  } catch {
    // Allow retry on next invocation
  }
}

/**
 * Google UMP (GDPR / EEA Privacy Consent) wrapper.
 * Supports both `@capacitor-community/admob` built-in UMP and standalone `UserMessagingPlatform`.
 */
export async function ensureUmpConsent(): Promise<'granted' | 'not_required' | 'pending'> {
  if (typeof window === 'undefined') return 'not_required';
  const plugins = getNativePlugins();

  if (plugins?.AdMob?.requestConsentInfo) {
    try {
      await ensureAdMobInitialized(plugins.AdMob);
      const info = await plugins.AdMob.requestConsentInfo();
      if (info?.isConsentFormAvailable && info.status === 'REQUIRED') {
        await plugins.AdMob.showConsentForm?.();
      }
      window.localStorage.setItem(UMP_CONSENT_KEY, 'granted');
      return 'granted';
    } catch {
      return 'pending';
    }
  }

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
 * AdMob Rewarded Broadcast wrapper (`@capacitor-community/admob`).
 * Returns `{ handledByNative: true, rewarded }` on Android when AdMob plugin is installed,
 * or `{ handledByNative: false, rewarded: false }` on web so RewardedAdModal handles preview cleanly.
 */
export async function showNativeRewardedAd(
  placementId?: string
): Promise<{ handledByNative: boolean; rewarded: boolean }> {
  const plugins = getNativePlugins();
  if (!plugins?.AdMob?.showRewardVideoAd) {
    return { handledByNative: false, rewarded: false };
  }
  const adId = placementId && placementId.startsWith('ca-app-pub-')
    ? placementId
    : getRewardedAdUnitId();
  const isTesting = adId === DEFAULT_TEST_REWARDED_AD_ID;

  try {
    await ensureAdMobInitialized(plugins.AdMob);
    await ensureUmpConsent();
    if (plugins.AdMob.prepareRewardVideoAd) {
      await plugins.AdMob.prepareRewardVideoAd({ adId, isTesting });
    }
    const res = await plugins.AdMob.showRewardVideoAd({ adId });
    const rewarded = Boolean(res?.rewarded) || (typeof res?.amount === 'number' && res.amount > 0);
    return { handledByNative: true, rewarded };
  } catch {
    return { handledByNative: true, rewarded: false };
  }
}

/**
 * Google Play Billing wrapper for Fair-F2P Club Store SKUs (Cosmetics, VIP Chairman Pass, Season Pass).
 * Supports both `GooglePlayBilling` and `@capgo/native-purchases` (`NativePurchases`).
 */
export async function purchaseNativePlaySku(
  sku: string
): Promise<{ handledByNative: boolean; purchased: boolean }> {
  const plugins = getNativePlugins();
  const productId = getPlayProductId(sku);

  if (plugins?.GooglePlayBilling?.purchaseProduct) {
    try {
      const res = await plugins.GooglePlayBilling.purchaseProduct({ productId });
      return { handledByNative: true, purchased: Boolean(res?.purchased) };
    } catch {
      return { handledByNative: true, purchased: false };
    }
  }

  if (plugins?.NativePurchases?.purchaseProduct) {
    try {
      const res = await plugins.NativePurchases.purchaseProduct({
        productIdentifier: productId,
        productType: 'inapp',
      });
      const purchased = Boolean(res?.transactionId) || res?.purchaseState === 'PURCHASED';
      return { handledByNative: true, purchased };
    } catch {
      return { handledByNative: true, purchased: false };
    }
  }

  return { handledByNative: false, purchased: false };
}

/**
 * Restores non-consumable / subscription Google Play purchases when running natively on Android.
 */
export async function restoreNativePurchases(): Promise<string[]> {
  const plugins = getNativePlugins();
  if (plugins?.GooglePlayBilling?.restorePurchases) {
    try {
      const res = await plugins.GooglePlayBilling.restorePurchases();
      return res?.productIds ?? [];
    } catch {
      return [];
    }
  }
  if (plugins?.NativePurchases?.restorePurchases) {
    try {
      const res = await plugins.NativePurchases.restorePurchases();
      return (res?.transactions ?? [])
        .map((tx) => tx.productIdentifier)
        .filter((id): id is string => Boolean(id));
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Local Push Notifications wrapper (`@capacitor/local-notifications`).
 * Requests Android 13–16 POST_NOTIFICATIONS runtime permission before scheduling.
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
    if (plugins.LocalNotifications.checkPermissions && plugins.LocalNotifications.requestPermissions) {
      const perm = await plugins.LocalNotifications.checkPermissions();
      if (perm?.display !== 'granted') {
        const req = await plugins.LocalNotifications.requestPermissions();
        if (req?.display !== 'granted') return false;
      }
    }
    await plugins.LocalNotifications.schedule({
      notifications: [{ id, title, body, schedule: { at: new Date(triggerAtMs) } }],
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelLocalNotification(id: number): Promise<void> {
  const plugins = getNativePlugins();
  if (!plugins?.LocalNotifications?.cancel) return;
  try {
    await plugins.LocalNotifications.cancel({ notifications: [{ id }] });
  } catch {
    // Ignore cancellation failures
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
