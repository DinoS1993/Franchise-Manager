export type LocaleCode =
  | 'en'
  | 'fr'
  | 'de'
  | 'es'
  | 'it'
  | 'pt'
  | 'pt-BR'
  | 'nl'
  | 'pl'
  | 'cs'
  | 'sk'
  | 'hu'
  | 'ro'
  | 'bg'
  | 'hr'
  | 'sr'
  | 'sl'
  | 'el'
  | 'uk'
  | 'ru'
  | 'tr'
  | 'sv'
  | 'no'
  | 'da'
  | 'fi'
  | 'zh-CN'
  | 'ja';

export type LanguageRegion =
  | 'default'
  | 'western_southern_europe'
  | 'central_eastern_europe'
  | 'balkans'
  | 'northern_europe'
  | 'east_asia';

export interface LanguageInfo {
  code: LocaleCode;
  name: string;
  nativeName: string;
  shortLabel: string;
  flag: string;
  region: LanguageRegion;
  intlLocale: string;
}

export interface LocaleBundle {
  code: LocaleCode;
  ui: Record<string, string>;
  phrases: Record<string, string>;
  patterns: Record<string, string>;
}

export type TranslationVars = Record<string, string | number>;
