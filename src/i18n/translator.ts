import type { LocaleBundle, TranslationVars } from './types';
import { PATTERN_REGISTRY } from './patternRegistry';
import { getLanguageInfo } from './languages';

let activeBundle: LocaleBundle | null = null;
let fallbackUi: Record<string, string> = {};

interface PhraseMaps {
  exact: Map<string, string>;
  lower: Map<string, string>;
}

let normalizedPhraseCache = new WeakMap<LocaleBundle, PhraseMaps>();

function normalizeKey(input: string): string {
  return input
    .replace(/\u2019/g, "'")
    .replace(/\u2018/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/(\d)x\b/g, '$1×')
    .replace(/\s+/g, ' ')
    .trim();
}

function getPhraseMaps(bundle: LocaleBundle): PhraseMaps {
  let cached = normalizedPhraseCache.get(bundle);
  if (cached) return cached;
  const exact = new Map<string, string>();
  const lower = new Map<string, string>();
  const add = (rawKey: string, val: string) => {
    const norm = normalizeKey(rawKey);
    exact.set(norm, val);
    lower.set(norm.toLowerCase(), val);
  };
  for (const [key, enVal] of Object.entries(fallbackUi)) {
    const locVal = bundle.ui[key];
    if (locVal && !enVal.includes('{')) {
      add(enVal, locVal);
    }
  }
  for (const [k, v] of Object.entries(bundle.phrases)) {
    add(k, v);
  }
  cached = { exact, lower };
  normalizedPhraseCache.set(bundle, cached);
  return cached;
}

function lookupPhrase(maps: PhraseMaps, normalized: string): string | undefined {
  return maps.exact.get(normalized) ?? maps.lower.get(normalized.toLowerCase());
}

export function registerFallbackUi(ui: Record<string, string>): void {
  fallbackUi = ui;
  normalizedPhraseCache = new WeakMap<LocaleBundle, PhraseMaps>();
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
  const phraseMaps = getPhraseMaps(bundle);

  // 1. Exact or case-insensitive phrase match
  const exact = lookupPhrase(phraseMaps, normalized);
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

  // 3b. Leading star badge ("★ Clinical Finisher")
  if (normalized.startsWith('★ ')) {
    const rest = normalized.slice(2);
    const restRes = translateText(bundle, rest);
    if (restRes !== rest) {
      return `${leading}★ ${restRes}${trailing}`;
    }
  }

  // 4. Label + colon value decomposition ("Champion: FC Sol" or "Style: Low Block")
  const colonIdx = normalized.indexOf(': ');
  if (colonIdx > 1 && colonIdx < 48) {
    const left = normalized.slice(0, colonIdx);
    const right = normalized.slice(colonIdx + 2);
    const leftHit = lookupPhrase(phraseMaps, left) ?? lookupPhrase(phraseMaps, `${left}:`);
    const rightRes = translateText(bundle, right);
    if (leftHit || rightRes !== right) {
      const cleanLeft = (leftHit ?? left).replace(/:$/, '');
      return `${leading}${cleanLeft}: ${rightRes}${trailing}`;
    }
  }

  // 4b. Parenthetical decomposition ("Silver (1050)", "Apply Counter (Balanced)", "Preview (Lv.4+)")
  const parenMatch = normalized.match(/^(.+?)\s+\(([^()]+)\)$/);
  if (parenMatch) {
    const left = parenMatch[1];
    const inside = parenMatch[2];
    const leftRes = translateText(bundle, left);
    const insideRes = translateText(bundle, inside);
    if (leftRes !== left || insideRes !== inside) {
      return `${leading}${leftRes} (${insideRes})${trailing}`;
    }
  }

  // 5. Trailing colon exact label ("Champion:", "Style:", "Counter:", "Last:")
  if (normalized.endsWith(':')) {
    const base = normalized.slice(0, -1);
    const hit = lookupPhrase(phraseMaps, base);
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
