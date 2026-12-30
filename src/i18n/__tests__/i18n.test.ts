import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  getLanguageInfo,
  getStoredLocale,
  isSupportedLocale,
  SUPPORTED_LANGUAGES,
} from '../languages';
import { loadLocaleBundle } from '../loader';
import { EN_BUNDLE, EN_UI } from '../locales/en';
import {
  registerFallbackUi,
  setActiveLocaleBundle,
  translateKey,
  translateText,
} from '../translator';

registerFallbackUi(EN_UI);

describe('27-language pan-European, Brazilian Portuguese & East Asian i18n system', () => {
  it('defaults strictly to English and includes full Europe + pt-BR + Chinese + Japanese', () => {
    expect(DEFAULT_LOCALE).toBe('en');
    expect(getStoredLocale()).toBe('en');
    expect(SUPPORTED_LANGUAGES.length).toBe(27);

    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    for (const required of [
      'en',
      'fr',
      'de',
      'es',
      'it',
      'pt',
      'pt-BR',
      'nl',
      'pl',
      'cs',
      'sk',
      'hu',
      'ro',
      'bg',
      'hr',
      'sr',
      'sl',
      'el',
      'uk',
      'ru',
      'tr',
      'sv',
      'no',
      'da',
      'fi',
      'zh-CN',
      'ja',
    ]) {
      expect(codes).toContain(required);
      expect(isSupportedLocale(required)).toBe(true);
    }

    expect(isSupportedLocale('xx-FAKE')).toBe(false);
    expect(getLanguageInfo('fr').nativeName).toBe('Français');
    expect(getLanguageInfo('zh-CN').nativeName).toBe('简体中文');
    expect(getLanguageInfo('ja').nativeName).toBe('日本語');
  });

  it('loads every locale bundle cleanly with 100% EN_UI key parity and intact {var} placeholders', async () => {
    const enKeys = Object.keys(EN_UI);
    const placeholderRegex = /\{[a-zA-Z0-9_]+\}/g;

    for (const lang of SUPPORTED_LANGUAGES) {
      const bundle = await loadLocaleBundle(lang.code);
      expect(bundle.code).toBe(lang.code);

      for (const key of enKeys) {
        expect(bundle.ui[key], `Missing key ${key} in ${lang.code}`).toBeTruthy();
        const expectedVars = (EN_UI[key].match(placeholderRegex) ?? []).sort();
        const actualVars = (bundle.ui[key].match(placeholderRegex) ?? []).sort();
        expect(actualVars, `Placeholder mismatch for ${key} in ${lang.code}`).toEqual(expectedVars);
      }
    }
  });

  it('enforces French, Serbian, Chinese, and Japanese across UI, compound labels, toasts, and match commentary', async () => {
    const fr = await loadLocaleBundle('fr');
    const sr = await loadLocaleBundle('sr');
    const zh = await loadLocaleBundle('zh-CN');
    const ja = await loadLocaleBundle('ja');

    // UI key lookup with interpolation
    expect(translateKey(fr, 'nav.roster')).toBe('Effectif');
    expect(translateKey(fr, 'header.nextEnergy', { time: '12:30' })).toContain('12:30');
    expect(translateKey(zh, 'nav.league')).toBe('联赛');
    expect(translateKey(ja, 'nav.pvp')).toBe('PvPアリーナ');

    // Dynamic phrases & compound separators
    expect(translateText(fr, "Men's Football")).toBe('Football masculin');
    expect(translateText(fr, 'Season 4')).toBe('Saison 4');
    expect(translateText(fr, 'Main Stadium · Lv.4 · Active')).toBe('Stade Principal · Niv.4 · Actif');
    expect(translateText(sr, 'Main Stadium')).toBe('Glavni stadion');
    expect(translateText(zh, 'Club Trophy Museum')).toBe('俱乐部荣誉奖杯博物馆');
    expect(translateText(ja, 'Kick Off')).toBe('キックオフ');

    // Live match commentary with proper-noun preservation
    const frGoal = translateText(
      fr,
      'GOAL! Marko Petrovic curls a clinical strike into the far corner for FC Beograd!'
    );
    expect(frGoal).toContain('BUT !');
    expect(frGoal).toContain('Marko Petrovic');
    expect(frGoal).toContain('FC Beograd');

    // Toast pattern with recursive facility translation
    const frToast = translateText(
      fr,
      'Construction complete: Main Stadium upgraded! (+15 Prestige)'
    );
    expect(frToast).toContain('Stade Principal');
    expect(frToast).toContain('+15');

    // Lobby badges, case-insensitive ALL-CAPS labels & MatchOdds patterns
    expect(translateText(sr, 'National Giant')).toBe('Nacionalni gigant');
    expect(translateText(sr, 'BALANCED')).toBe('Uravnoteženo');
    expect(translateText(sr, 'CLAIM')).toBe('Preuzmi');
    expect(translateText(sr, 'Next Fixture R2/22')).toBe('Sledeći meč K2/22');
    expect(translateText(sr, 'Express Kickoff · 15 Tokens')).toBe('Brzi početak · 15 Tokena');
    expect(translateText(sr, 'HOME vs FK Jadran (61 OVR)')).toBe('DOMAĆIN protiv FK Jadran (61 OCN)');
    expect(translateText(sr, 'Win 89%')).toBe('Pobeda 89%');
    expect(translateText(sr, '6 Traits Active')).toBe('6 aktivnih osobina');
    expect(translateText(sr, 'Heated Derby (+18% Gate)')).toBe('Večiti derbi (+18% Ulaznice)');
    expect(translateText(fr, 'BALANCED')).toBe('Équilibré');
    expect(translateText(zh, 'Next Fixture R2/22')).toBe('下轮赛程 R2/22');
    expect(translateText(ja, 'Apply Counter')).toBe('対策を適用');

    // Preserves English verbatim when EN_BUNDLE is active and never mangles proper nouns
    setActiveLocaleBundle(EN_BUNDLE);
    expect(translateText(EN_BUNDLE, 'Main Stadium')).toBe('Main Stadium');
    expect(translateText(fr, 'FC Nordstern')).toBe('FC Nordstern');
  });

  it('translates Campus, League, PvP Arena, Tactics Board, and Audio Settings across all 25 non-English locales', async () => {
    const coreCases = [
      '8 lvls to Pro Multi-Sport Park',
      'Next tier at Lv.4 (Pro Academy Residence)',
      'Upgrade Main Building to Lv.2 · €430k (06:00)',
      'Inside Academy — Specialized Wings',
      'Round 2 of 22 · Pre-Match Analytics',
      'Apply Counter (balanced)',
      'Your Squad: 73 OVR (ATTACKING)',
      'Rival: 61 OVR (Low Block · DEFENSIVE)',
      'FCA Win 89%',
      'FK Jadran use Low Block. Use patient Balanced buildup and high possession prep to unlock them.',
      '12-Club Standings',
      '11 AI Rivals · Auto-fills Live Players',
      'Bronze League',
      '50 ELO to Silver League',
      'Paste Friend Club Code or Name...',
      'Football Online Opponents (6)',
      'Searches live online clubs & global rivals for Football (1 Energy).',
      'Training Prep',
      'Football · 4-3-3 Wing Attack',
      'FIFA Rule: Max 5 substitutions · Subbed-off players cannot re-enter',
      'Bench (10) — Tap starter on pitch then tap bench player to swap',
      'Test Tactics in Free 3D Scrimmage (No Energy Cost)',
      'Audio & Match SFX',
      'Preview Match Sounds',
    ];

    for (const lang of SUPPORTED_LANGUAGES) {
      if (lang.code === 'en') continue;
      const bundle = await loadLocaleBundle(lang.code);
      for (const phrase of coreCases) {
        expect(
          translateText(bundle, phrase),
          `Untranslated "${phrase}" in ${lang.code}`
        ).not.toBe(phrase);
      }
    }
  });
});
