import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DomLocaleEnforcer } from './domEnforcer';
import {
  DEFAULT_LOCALE,
  getLanguageInfo,
  getStoredLocale,
  saveStoredLocale,
  SUPPORTED_LANGUAGES,
} from './languages';
import { getCachedLocaleBundle, loadLocaleBundle } from './loader';
import { EN_BUNDLE, EN_UI } from './locales/en';
import {
  registerFallbackUi,
  setActiveLocaleBundle,
  translateKey,
  translateText,
} from './translator';
import type { LanguageInfo, LocaleBundle, LocaleCode, TranslationVars } from './types';

registerFallbackUi(EN_UI);

export interface I18nContextValue {
  locale: LocaleCode;
  language: LanguageInfo;
  languages: LanguageInfo[];
  isLoadingLocale: boolean;
  setLocale: (code: LocaleCode) => Promise<void>;
  /** Key-based translation with optional {var} interpolation */
  t: (key: string, vars?: TranslationVars) => string;
  /** Dynamic phrase/sentence translation for engine outputs, toasts, commentary, etc. */
  tt: (rawText: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialLocale = useMemo(() => getStoredLocale(), []);
  const [locale, setLocaleState] = useState<LocaleCode>(initialLocale);
  const [bundle, setBundle] = useState<LocaleBundle>(
    () => getCachedLocaleBundle(initialLocale) ?? EN_BUNDLE
  );
  const [isLoadingLocale, setIsLoadingLocale] = useState<boolean>(
    initialLocale !== DEFAULT_LOCALE && !getCachedLocaleBundle(initialLocale)
  );

  const enforcerRef = useRef<DomLocaleEnforcer | null>(null);
  const requestIdRef = useRef(0);

  // Sync active runtime bundle synchronously so helper functions read the right locale
  setActiveLocaleBundle(bundle);

  // Load saved non-English locale on initial mount
  useEffect(() => {
    if (initialLocale === DEFAULT_LOCALE) return;
    let cancelled = false;
    setIsLoadingLocale(true);
    loadLocaleBundle(initialLocale)
      .then((loaded) => {
        if (cancelled) return;
        setActiveLocaleBundle(loaded);
        setBundle(loaded);
      })
      .catch(() => {
        if (cancelled) return;
        setLocaleState(DEFAULT_LOCALE);
        setActiveLocaleBundle(EN_BUNDLE);
        setBundle(EN_BUNDLE);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLocale(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialLocale]);

  // Enforce locale across document metadata + live DOM whenever bundle changes
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const info = getLanguageInfo(bundle.code);
    document.documentElement.lang = info.code;
    document.title = translateKey(bundle, 'app.title');

    if (!enforcerRef.current) {
      enforcerRef.current = new DomLocaleEnforcer();
    }
    const rootEl = document.getElementById('root') ?? document.body;
    if (rootEl) {
      enforcerRef.current.apply(rootEl, bundle);
    }
  }, [bundle]);

  useEffect(() => {
    return () => {
      enforcerRef.current?.disconnect();
    };
  }, []);

  const setLocale = useCallback(async (nextCode: LocaleCode) => {
    const reqId = ++requestIdRef.current;
    saveStoredLocale(nextCode);
    setLocaleState(nextCode);

    const cached = getCachedLocaleBundle(nextCode);
    if (cached) {
      setActiveLocaleBundle(cached);
      setBundle(cached);
      setIsLoadingLocale(false);
      return;
    }

    setIsLoadingLocale(true);
    try {
      const loaded = await loadLocaleBundle(nextCode);
      if (reqId !== requestIdRef.current) return;
      setActiveLocaleBundle(loaded);
      setBundle(loaded);
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoadingLocale(false);
      }
    }
  }, []);

  const t = useCallback(
    (key: string, vars?: TranslationVars) => translateKey(bundle, key, vars),
    [bundle]
  );

  const tt = useCallback(
    (rawText: string) => translateText(bundle, rawText),
    [bundle]
  );

  const language = useMemo(() => getLanguageInfo(locale), [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      language,
      languages: SUPPORTED_LANGUAGES,
      isLoadingLocale,
      setLocale,
      t,
      tt,
    }),
    [locale, language, isLoadingLocale, setLocale, t, tt]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
