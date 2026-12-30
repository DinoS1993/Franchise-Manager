import type { LanguageInfo, LanguageRegion, LocaleCode } from './types';

export const DEFAULT_LOCALE: LocaleCode = 'en';
export const LOCALE_STORAGE_KEY = 'franchise_manager_locale_v1';

export const SUPPORTED_LANGUAGES: LanguageInfo[] = [
  // Default
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    shortLabel: 'EN',
    flag: '🇬🇧',
    region: 'default',
    intlLocale: 'en-GB',
  },
  // Western & Southern Europe
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    shortLabel: 'FR',
    flag: '🇫🇷',
    region: 'western_southern_europe',
    intlLocale: 'fr-FR',
  },
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    shortLabel: 'DE',
    flag: '🇩🇪',
    region: 'western_southern_europe',
    intlLocale: 'de-DE',
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    shortLabel: 'ES',
    flag: '🇪🇸',
    region: 'western_southern_europe',
    intlLocale: 'es-ES',
  },
  {
    code: 'it',
    name: 'Italian',
    nativeName: 'Italiano',
    shortLabel: 'IT',
    flag: '🇮🇹',
    region: 'western_southern_europe',
    intlLocale: 'it-IT',
  },
  {
    code: 'pt',
    name: 'Portuguese',
    nativeName: 'Português',
    shortLabel: 'PT',
    flag: '🇵🇹',
    region: 'western_southern_europe',
    intlLocale: 'pt-PT',
  },
  {
    code: 'pt-BR',
    name: 'Portuguese (Brazil)',
    nativeName: 'Português (Brasil)',
    shortLabel: 'PT-BR',
    flag: '🇧🇷',
    region: 'western_southern_europe',
    intlLocale: 'pt-BR',
  },
  {
    code: 'nl',
    name: 'Dutch',
    nativeName: 'Nederlands',
    shortLabel: 'NL',
    flag: '🇳🇱',
    region: 'western_southern_europe',
    intlLocale: 'nl-NL',
  },
  {
    code: 'el',
    name: 'Greek',
    nativeName: 'Ελληνικά',
    shortLabel: 'EL',
    flag: '🇬🇷',
    region: 'western_southern_europe',
    intlLocale: 'el-GR',
  },
  // Central & Eastern Europe
  {
    code: 'pl',
    name: 'Polish',
    nativeName: 'Polski',
    shortLabel: 'PL',
    flag: '🇵🇱',
    region: 'central_eastern_europe',
    intlLocale: 'pl-PL',
  },
  {
    code: 'cs',
    name: 'Czech',
    nativeName: 'Čeština',
    shortLabel: 'CS',
    flag: '🇨🇿',
    region: 'central_eastern_europe',
    intlLocale: 'cs-CZ',
  },
  {
    code: 'sk',
    name: 'Slovak',
    nativeName: 'Slovenčina',
    shortLabel: 'SK',
    flag: '🇸🇰',
    region: 'central_eastern_europe',
    intlLocale: 'sk-SK',
  },
  {
    code: 'hu',
    name: 'Hungarian',
    nativeName: 'Magyar',
    shortLabel: 'HU',
    flag: '🇭🇺',
    region: 'central_eastern_europe',
    intlLocale: 'hu-HU',
  },
  {
    code: 'ro',
    name: 'Romanian',
    nativeName: 'Română',
    shortLabel: 'RO',
    flag: '🇷🇴',
    region: 'central_eastern_europe',
    intlLocale: 'ro-RO',
  },
  {
    code: 'bg',
    name: 'Bulgarian',
    nativeName: 'Български',
    shortLabel: 'BG',
    flag: '🇧🇬',
    region: 'central_eastern_europe',
    intlLocale: 'bg-BG',
  },
  {
    code: 'uk',
    name: 'Ukrainian',
    nativeName: 'Українська',
    shortLabel: 'UK',
    flag: '🇺🇦',
    region: 'central_eastern_europe',
    intlLocale: 'uk-UA',
  },
  {
    code: 'ru',
    name: 'Russian',
    nativeName: 'Русский',
    shortLabel: 'RU',
    flag: '🇷🇺',
    region: 'central_eastern_europe',
    intlLocale: 'ru-RU',
  },
  {
    code: 'tr',
    name: 'Turkish',
    nativeName: 'Türkçe',
    shortLabel: 'TR',
    flag: '🇹🇷',
    region: 'central_eastern_europe',
    intlLocale: 'tr-TR',
  },
  // Balkans
  {
    code: 'sr',
    name: 'Serbian',
    nativeName: 'Srpski',
    shortLabel: 'SR',
    flag: '🇷🇸',
    region: 'balkans',
    intlLocale: 'sr-Latn-RS',
  },
  {
    code: 'hr',
    name: 'Croatian',
    nativeName: 'Hrvatski',
    shortLabel: 'HR',
    flag: '🇭🇷',
    region: 'balkans',
    intlLocale: 'hr-HR',
  },
  {
    code: 'sl',
    name: 'Slovenian',
    nativeName: 'Slovenščina',
    shortLabel: 'SL',
    flag: '🇸🇮',
    region: 'balkans',
    intlLocale: 'sl-SI',
  },
  // Northern Europe
  {
    code: 'sv',
    name: 'Swedish',
    nativeName: 'Svenska',
    shortLabel: 'SV',
    flag: '🇸🇪',
    region: 'northern_europe',
    intlLocale: 'sv-SE',
  },
  {
    code: 'no',
    name: 'Norwegian',
    nativeName: 'Norsk',
    shortLabel: 'NO',
    flag: '🇳🇴',
    region: 'northern_europe',
    intlLocale: 'nb-NO',
  },
  {
    code: 'da',
    name: 'Danish',
    nativeName: 'Dansk',
    shortLabel: 'DA',
    flag: '🇩🇰',
    region: 'northern_europe',
    intlLocale: 'da-DK',
  },
  {
    code: 'fi',
    name: 'Finnish',
    nativeName: 'Suomi',
    shortLabel: 'FI',
    flag: '🇫🇮',
    region: 'northern_europe',
    intlLocale: 'fi-FI',
  },
  // East Asia
  {
    code: 'zh-CN',
    name: 'Chinese (Simplified)',
    nativeName: '简体中文',
    shortLabel: '中文',
    flag: '🇨🇳',
    region: 'east_asia',
    intlLocale: 'zh-CN',
  },
  {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    shortLabel: '日本語',
    flag: '🇯🇵',
    region: 'east_asia',
    intlLocale: 'ja-JP',
  },
];

export const LANGUAGE_REGION_ORDER: LanguageRegion[] = [
  'default',
  'western_southern_europe',
  'central_eastern_europe',
  'balkans',
  'northern_europe',
  'east_asia',
];

const SUPPORTED_CODE_SET = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

export function isSupportedLocale(value: unknown): value is LocaleCode {
  return typeof value === 'string' && SUPPORTED_CODE_SET.has(value);
}

export function getLanguageInfo(code: LocaleCode): LanguageInfo {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}

/**
 * Strictly defaults to English ('en') unless the player explicitly selected
 * and saved a supported language.
 */
export function getStoredLocale(): LocaleCode {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isSupportedLocale(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access failures in restricted environments
  }
  return DEFAULT_LOCALE;
}

export function saveStoredLocale(code: LocaleCode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, code);
  } catch {
    // Ignore storage access failures
  }
}
