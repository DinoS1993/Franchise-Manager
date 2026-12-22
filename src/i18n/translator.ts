import type { LocaleBundle, TranslationVars } from './types';
import { PATTERN_REGISTRY } from './patternRegistry';
import { getLanguageInfo } from './languages';

let activeBundle: LocaleBundle | null = null;
let fallbackUi: Record<string, string> = {};

let normalizedPhraseCache = new WeakMap<LocaleBundle, Map<string, string>>();

function normalizeKey(input: string): string {
  return input
    .replace(/\u2019/g, "'")
    .replace(/\u2018/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function getPhraseMap(bundle: LocaleBundle): Map<string, string> {
  let cached = normalizedPhraseCache.get(bundle);
  if (cached) return cached;
  cached = new Map<string, string>();
  for (const [key, enVal] of Object.entries(fallbackUi)) {
    const locVal = bundle.ui[key];
    if (locVal && !enVal.includes('{')) {
      cached.set(normalizeKey(enVal), locVal);
    }
  }
  for (const [k, v] of Object.entries(bundle.phrases)) {
    cached.set(normalizeKey(k), v);
  }
  normalizedPhraseCache.set(bundle, cached);
  return cached;
}

export function registerFallbackUi(ui: Record<string, string>): void {
  fallbackUi = ui;
  normalizedPhraseCache = new WeakMap<LocaleBundle, Map<string, string>>();
}

export function setActiveLocaleBundle(bundle: LocaleBundle): void {
  activeBundle = bundle;
}

export function getActiveLocaleBundle(): LocaleBundle | null {
  return activeBundle;
}

export function getActiveIntlLocale(): string {
  if (!activeBundle) return 'en-GB';
  return getLanguageInfo(activeBundle.code).intlLocale;
}

export function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k: string) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`
  );
}

export function translateKey(
  bundle: LocaleBundle,
  key: string,
  vars?: TranslationVars
): string {
  const raw = bundle.ui[key] ?? fallbackUi[key] ?? key;
  return interpolate(raw, vars);
}

function applyPatternTemplate(
  bundle: LocaleBundle,
  template: string,
  match: RegExpMatchArray
): string {
  // First resolve {{n}} recursive sub-translations
  let out = template.replace(/\{\{(\d+)\}\}/g, (_, idxStr: string) => {
    const idx = Number(idxStr);
    const val = match[idx] ?? '';
    return translateText(bundle, val);
  });
  // Then resolve $n verbatim substitutions
  out = out.replace(/\$(\d+)/g, (_, idxStr: string) => {
    const idx = Number(idxStr);
    return match[idx] ?? '';
  });
  return out;
}

const COMPOUND_SEPARATORS = [' · ', ' • ', ' — ', ' | '];

/**
 * Translates any English UI/engine string into the active locale bundle.
 * Preserves leading/trailing whitespace so inline React text nodes remain intact.
 */
export function translateText(bundle: LocaleBundle, rawText: string): string {
  if (!rawText || bundle.code === 'en') return rawText;
  if (!/[A-Za-z]/.test(rawText)) return rawText;

  const leadingMatch = rawText.match(/^(\s*)/);
  const trailingMatch = rawText.match(/(\s*)$/);
  const leading = leadingMatch ? leadingMatch[1] : '';
  const trailing = trailingMatch ? trailingMatch[1] : '';
  const core = rawText.trim();
  if (!core) return rawText;

  const normalized = normalizeKey(core);
  const phraseMap = getPhraseMap(bundle);

  // 1. Exact phrase match
  const exact = phraseMap.get(normalized);
  if (exact !== undefined) {
    return `${leading}${exact}${trailing}`;
  }

  // 2. Parameterized sentence/label patterns
  for (const spec of PATTERN_REGISTRY) {
    const tpl = bundle.patterns[spec.id];
    if (!tpl) continue;
    const m = normalized.match(spec.regex);
    if (m) {
      return `${leading}${applyPatternTemplate(bundle, tpl, m)}${trailing}`;
    }
  }

  // 3. Compound separator decomposition ("A · B · C")
  for (const sep of COMPOUND_SEPARATORS) {
    if (normalized.includes(sep)) {
      const parts = normalized.split(sep);
      let changed = false;
      const translatedParts = parts.map((part) => {
        const res = translateText(bundle, part);
        if (res !== part) changed = true;
        return res;
      });
      if (changed) {
        return `${leading}${translatedParts.join(sep)}${trailing}`;
      }
    }
  }

  // 4. Label + colon value decomposition ("Champion: FC Sol" or "Storage Mode: ...")
  const colonIdx = normalized.indexOf(': ');
  if (colonIdx > 1 && colonIdx < 48) {
    const left = normalized.slice(0, colonIdx);
    const right = normalized.slice(colonIdx + 2);
    const leftHit = phraseMap.get(left) ?? phraseMap.get(`${left}:`);
    const rightRes = translateText(bundle, right);
    if (leftHit || rightRes !== right) {
      const cleanLeft = (leftHit ?? left).replace(/:$/, '');
      return `${leading}${cleanLeft}: ${rightRes}${trailing}`;
    }
  }

  // 5. Trailing colon exact label ("Champion:")
  if (normalized.endsWith(':')) {
    const base = normalized.slice(0, -1);
    const hit = phraseMap.get(base);
    if (hit) {
      return `${leading}${hit}:${trailing}`;
    }
  }

  return rawText;
}

/**
 * Synchronous helper for non-React utilities (e.g. formatCountdown, toasts).
 */
export function localizeRuntimeText(rawText: string): string {
  if (!activeBundle || activeBundle.code === 'en') return rawText;
  return translateText(activeBundle, rawText);
}
