/**
 * Runtime-safe Capacitor Android & Web Lifecycle Bridge.
 * Works seamlessly both inside Capacitor Android WebView (API 36+) and standard mobile browsers
 * without requiring @capacitor/app to be bundled before `npx cap add android` is run locally.
 */

interface CapacitorPluginHandle {
  remove?: () => Promise<void> | void;
}

interface CapacitorAppPlugin {
  addListener?: (
    eventName: 'backButton' | 'appStateChange',
    listenerFunc: (data: { isActive?: boolean; canGoBack?: boolean }) => void
  ) => Promise<CapacitorPluginHandle> | CapacitorPluginHandle;
  exitApp?: () => Promise<void> | void;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      App?: CapacitorAppPlugin;
    };
  };
}

export type BackButtonHandler = () => boolean;
export type AppVisibilityListener = (isActive: boolean) => void;

const backHandlers: BackButtonHandler[] = [];
const visibilityListeners = new Set<AppVisibilityListener>();
let initialized = false;
let currentActive = true;

function getCapacitorApp(): CapacitorAppPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as CapacitorWindow).Capacitor;
  return cap?.Plugins?.App ?? null;
}

export function isNativeAndroidPlatform(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  return Boolean(cap?.isNativePlatform?.() && cap.getPlatform?.() === 'android');
}

export function exitNativeApp(): void {
  const appPlugin = getCapacitorApp();
  if (appPlugin?.exitApp) {
    try {
      void appPlugin.exitApp();
    } catch {
      // Ignore on web
    }
  }
}

function dispatchBackButton(): void {
  // Walk stack LIFO so topmost modal/drawer handles Back first
  for (let i = backHandlers.length - 1; i >= 0; i--) {
    try {
      if (backHandlers[i]()) return;
    } catch {
      // Keep unwinding cleanly
    }
  }
}

function emitVisibility(nextActive: boolean): void {
  if (nextActive === currentActive) return;
  currentActive = nextActive;
  for (const listener of visibilityListeners) {
    try {
      listener(nextActive);
    } catch {
      // Ignore individual listener errors
    }
  }
}

export function initNativeLifecycle(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // 1. Standard browser / WebView visibility events
  const onVisibilityChange = () => {
    emitVisibility(document.visibilityState === 'visible');
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', () => emitVisibility(false));
  window.addEventListener('pageshow', () => emitVisibility(true));

  // 2. Legacy Cordova/Capacitor backbutton DOM event fallback
  document.addEventListener('backbutton', (e) => {
    e.preventDefault?.();
    dispatchBackButton();
  });

  // 3. Capacitor App plugin listeners (when running inside native Android shell)
  const appPlugin = getCapacitorApp();
  if (appPlugin?.addListener) {
    try {
      void appPlugin.addListener('appStateChange', (state) => {
        emitVisibility(Boolean(state.isActive));
      });
      void appPlugin.addListener('backButton', () => {
        dispatchBackButton();
      });
    } catch {
      // Ignore if plugin unavailable in browser
    }
  }
}

/**
 * Registers a LIFO hardware back-button handler. Return `true` if handled (stops propagation).
 */
export function registerBackHandler(handler: BackButtonHandler): () => void {
  initNativeLifecycle();
  backHandlers.push(handler);
  return () => {
    const idx = backHandlers.lastIndexOf(handler);
    if (idx !== -1) backHandlers.splice(idx, 1);
  };
}

/**
 * Subscribes to foreground/background transitions (Capacitor appStateChange + visibilitychange).
 */
export function subscribeAppVisibility(listener: AppVisibilityListener): () => void {
  initNativeLifecycle();
  visibilityListeners.add(listener);
  return () => {
    visibilityListeners.delete(listener);
  };
}
