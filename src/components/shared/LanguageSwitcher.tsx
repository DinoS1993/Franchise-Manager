import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Globe, Loader2, Search, X } from 'lucide-react';
import {
  LANGUAGE_REGION_ORDER,
  useI18n,
  type LanguageInfo,
  type LocaleCode,
} from '../../i18n';

interface LanguageSwitcherProps {
  /** Compact button style for TopHeader vs labeled pill for Onboarding / Settings */
  variant?: 'header' | 'pill' | 'settings-row';
  onLanguageChanged?: (lang: LanguageInfo) => void;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'header',
  onLanguageChanged,
}) => {
  const { locale, language, languages, isLoadingLocale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const groupedLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? languages.filter(
          (l) =>
            l.name.toLowerCase().includes(q) ||
            l.nativeName.toLowerCase().includes(q) ||
            l.code.toLowerCase().includes(q)
        )
      : languages;

    return LANGUAGE_REGION_ORDER.map((region) => ({
      region,
      items: filtered.filter((l) => l.region === region),
    })).filter((g) => g.items.length > 0);
  }, [languages, query]);

  const handleSelect = async (nextCode: LocaleCode) => {
    const chosen = languages.find((l) => l.code === nextCode);
    await setLocale(nextCode);
    setOpen(false);
    setQuery('');
    if (chosen && onLanguageChanged) {
      onLanguageChanged(chosen);
    }
  };

  const modalContent = open ? (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-4"
      onClick={() => setOpen(false)}
      data-i18n-bound="true"
    >
      <div
        className="surface-card flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-sky-400/25 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800/90 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold uppercase tracking-wide text-white">
              <Globe className="h-5 w-5 text-sky-400" />
              <span>{t('app.selectLanguage')}</span>
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {t('app.defaultEnglishNote')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t('common.close')}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search bar */}
        <div className="shrink-0 border-b border-slate-800/70 px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('app.searchLanguage')}
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none transition focus:border-sky-400"
            />
          </div>
        </div>

        {/* Grouped language grid */}
        <div
          ref={listRef}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4"
        >
          {groupedLanguages.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              {t('app.noLanguagesFound')}
            </p>
          ) : (
            groupedLanguages.map((group) => (
              <div key={group.region}>
                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-widest text-sky-400/90">
                  {t(`app.region.${group.region}`)}
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {group.items.map((item) => {
                    const isSelected = item.code === locale;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        data-locale-option={item.code}
                        onClick={() => void handleSelect(item.code)}
                        className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                          isSelected
                            ? 'border-sky-400 bg-sky-500/20 text-white shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                            : 'border-slate-800 bg-slate-950/70 text-slate-200 hover:border-slate-600 hover:bg-slate-900'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="text-base leading-none" aria-hidden="true">
                            {item.flag}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold leading-tight text-white">
                              {item.nativeName}
                            </p>
                            <p className="truncate text-[10px] text-slate-400">
                              {item.name}
                            </p>
                          </div>
                        </div>
                        {isSelected && (
                          <Check className="h-4 w-4 shrink-0 text-sky-300" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      {variant === 'header' && (
        <button
          id="language-switcher-btn"
          type="button"
          onClick={() => setOpen(true)}
          title={`${t('app.language')}: ${language.nativeName}`}
          aria-label={t('app.selectLanguage')}
          data-i18n-bound="true"
          className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/85 px-2 py-1.5 text-[11px] font-bold text-slate-200 transition hover:border-sky-400/60 hover:text-white"
        >
          {isLoadingLocale ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
          ) : (
            <span className="text-xs leading-none" aria-hidden="true">
              {language.flag}
            </span>
          )}
          <span className="hidden font-mono-num uppercase sm:inline">{language.shortLabel}</span>
        </button>
      )}

      {variant === 'pill' && (
        <button
          id="onboarding-language-btn"
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('app.selectLanguage')}
          data-i18n-bound="true"
          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-slate-900/90 px-2.5 py-1 text-[11px] font-bold text-slate-100 backdrop-blur-md transition hover:border-sky-400 hover:bg-slate-800"
        >
          {isLoadingLocale ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
          ) : (
            <Globe className="h-3.5 w-3.5 text-sky-400" />
          )}
          <span aria-hidden="true">{language.flag}</span>
          <span>{language.nativeName}</span>
        </button>
      )}

      {variant === 'settings-row' && (
        <div
          data-i18n-bound="true"
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
        >
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-semibold text-slate-100">
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              <span>{t('header.languageLabel')}</span>
            </p>
            <p className="mt-0.5 text-slate-400">{t('header.languageDesc')}</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 font-bold text-sky-200 transition hover:bg-sky-500/25"
          >
            <span aria-hidden="true">{language.flag}</span>
            <span>{language.nativeName}</span>
          </button>
        </div>
      )}

      {modalContent && typeof document !== 'undefined'
        ? createPortal(modalContent, document.body)
        : null}
    </>
  );
};
