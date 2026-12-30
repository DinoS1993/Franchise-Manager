import { EN_BUNDLE } from './locales/en';
import type { LocaleBundle, LocaleCode } from './types';

const bundleCache = new Map<LocaleCode, LocaleBundle>([['en', EN_BUNDLE]]);

async function importLocaleBundle(code: LocaleCode): Promise<LocaleBundle> {
  switch (code) {
    case 'en':
      return EN_BUNDLE;
    case 'fr':
      return (await import('./locales/fr')).default;
    case 'de':
      return (await import('./locales/de')).default;
    case 'es':
      return (await import('./locales/es')).default;
    case 'it':
      return (await import('./locales/it')).default;
    case 'pt':
      return (await import('./locales/pt')).default;
    case 'pt-BR':
      return (await import('./locales/pt-BR')).default;
    case 'nl':
      return (await import('./locales/nl')).default;
    case 'pl':
      return (await import('./locales/pl')).default;
    case 'cs':
      return (await import('./locales/cs')).default;
    case 'sk':
      return (await import('./locales/sk')).default;
    case 'hu':
      return (await import('./locales/hu')).default;
    case 'ro':
      return (await import('./locales/ro')).default;
    case 'bg':
      return (await import('./locales/bg')).default;
    case 'hr':
      return (await import('./locales/hr')).default;
    case 'sr':
      return (await import('./locales/sr')).default;
    case 'sl':
      return (await import('./locales/sl')).default;
    case 'el':
      return (await import('./locales/el')).default;
    case 'uk':
      return (await import('./locales/uk')).default;
    case 'ru':
      return (await import('./locales/ru')).default;
    case 'tr':
      return (await import('./locales/tr')).default;
    case 'sv':
      return (await import('./locales/sv')).default;
    case 'no':
      return (await import('./locales/no')).default;
    case 'da':
      return (await import('./locales/da')).default;
    case 'fi':
      return (await import('./locales/fi')).default;
    case 'zh-CN':
      return (await import('./locales/zh-CN')).default;
    case 'ja':
      return (await import('./locales/ja')).default;
    default:
      return EN_BUNDLE;
  }
}

export function getCachedLocaleBundle(code: LocaleCode): LocaleBundle | undefined {
  return bundleCache.get(code);
}

export async function loadLocaleBundle(code: LocaleCode): Promise<LocaleBundle> {
  const existing = bundleCache.get(code);
  if (existing) return existing;
  const loaded = await importLocaleBundle(code);
  bundleCache.set(code, loaded);
  return loaded;
}
