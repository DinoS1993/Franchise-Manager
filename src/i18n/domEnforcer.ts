import { translateText } from './translator';
import type { LocaleBundle } from './types';

const TRANSLATABLE_ATTRS = ['title', 'placeholder', 'aria-label'] as const;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA']);

/**
 * WeakMap-backed DOM enforcer that strictly enforces the selected locale
 * across all rendered views, modals, and dynamic engine outputs without
 * mutating DOM node structure (keeping React Fiber reconciliation 100% safe).
 *
 * When switching back to English ('en'), every modified Text node and attribute
 * is restored verbatim to its original English value.
 */
export class DomLocaleEnforcer {
  private originalText = new WeakMap<Text, string>();
  private appliedText = new WeakMap<Text, string>();
  private modifiedTexts = new Set<Text>();

  private originalAttrs = new WeakMap<Element, Partial<Record<string, string>>>();
  private appliedAttrs = new WeakMap<Element, Partial<Record<string, string>>>();
  private modifiedElements = new Set<Element>();

  private observer: MutationObserver | null = null;
  private bundle: LocaleBundle | null = null;
  private root: HTMLElement | null = null;
  private isApplying = false;

  public apply(root: HTMLElement, bundle: LocaleBundle): void {
    this.root = root;
    this.bundle = bundle;

    if (bundle.code === 'en') {
      this.disconnect();
      this.restoreAllToEnglish();
      return;
    }

    this.disconnect();
    this.isApplying = true;
    try {
      this.walkAndTranslate(root, bundle);
    } finally {
      this.isApplying = false;
    }

    this.observe(root);
  }

  public disconnect(): void {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }

  private isIgnoredElement(el: Element | null): boolean {
    let cur: Element | null = el;
    while (cur && cur !== this.root) {
      if (SKIP_TAGS.has(cur.tagName)) return true;
      if (
        cur.getAttribute('data-i18n-ignore') === 'true' ||
        cur.getAttribute('data-i18n-bound') === 'true'
      ) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  private translateTextNode(node: Text, bundle: LocaleBundle): void {
    if (this.isIgnoredElement(node.parentElement)) return;
    const currentVal = node.nodeValue ?? '';
    if (!currentVal.trim()) return;

    // Determine the authoritative original English source string
    const prevApplied = this.appliedText.get(node);
    let sourceText: string;
    if (prevApplied !== undefined && currentVal === prevApplied) {
      // Unchanged since our last translation -> re-translate from original English
      sourceText = this.originalText.get(node) ?? currentVal;
    } else {
      // Fresh node OR React updated the text content -> record new English source
      sourceText = currentVal;
      this.originalText.set(node, sourceText);
    }

    const translated = translateText(bundle, sourceText);
    if (translated !== currentVal) {
      node.nodeValue = translated;
      this.appliedText.set(node, translated);
      this.modifiedTexts.add(node);
    } else if (translated === sourceText && prevApplied !== undefined) {
      this.appliedText.delete(node);
    }
  }

  private translateElementAttrs(el: Element, bundle: LocaleBundle): void {
    if (this.isIgnoredElement(el)) return;
    for (const attr of TRANSLATABLE_ATTRS) {
      const currentVal = el.getAttribute(attr);
      if (!currentVal || !currentVal.trim()) continue;

      let origMap = this.originalAttrs.get(el);
      let appMap = this.appliedAttrs.get(el);
      const prevApplied = appMap?.[attr];

      let sourceVal: string;
      if (prevApplied !== undefined && currentVal === prevApplied) {
        sourceVal = origMap?.[attr] ?? currentVal;
      } else {
        sourceVal = currentVal;
        if (!origMap) {
          origMap = {};
          this.originalAttrs.set(el, origMap);
        }
        origMap[attr] = sourceVal;
      }

      const translated = translateText(bundle, sourceVal);
      if (translated !== currentVal) {
        el.setAttribute(attr, translated);
        if (!appMap) {
          appMap = {};
          this.appliedAttrs.set(el, appMap);
        }
        appMap[attr] = translated;
        this.modifiedElements.add(el);
      }
    }
  }

  private walkAndTranslate(container: Node, bundle: LocaleBundle): void {
    if (container.nodeType === Node.TEXT_NODE) {
      this.translateTextNode(container as Text, bundle);
      return;
    }
    if (container.nodeType !== Node.ELEMENT_NODE) return;

    const el = container as Element;
    if (this.isIgnoredElement(el)) return;

    this.translateElementAttrs(el, bundle);

    const children = el.childNodes;
    for (let i = 0; i < children.length; i += 1) {
      this.walkAndTranslate(children[i], bundle);
    }
  }

  private restoreAllToEnglish(): void {
    this.isApplying = true;
    try {
      for (const node of this.modifiedTexts) {
        if (!node.isConnected) continue;
        const orig = this.originalText.get(node);
        const applied = this.appliedText.get(node);
        if (orig !== undefined && node.nodeValue === applied) {
          node.nodeValue = orig;
        }
        this.appliedText.delete(node);
      }
      this.modifiedTexts.clear();

      for (const el of this.modifiedElements) {
        if (!el.isConnected) continue;
        const origMap = this.originalAttrs.get(el);
        const appMap = this.appliedAttrs.get(el);
        if (origMap && appMap) {
          for (const attr of TRANSLATABLE_ATTRS) {
            if (origMap[attr] !== undefined && el.getAttribute(attr) === appMap[attr]) {
              el.setAttribute(attr, origMap[attr]!);
            }
          }
        }
        this.appliedAttrs.delete(el);
      }
      this.modifiedElements.clear();
    } finally {
      this.isApplying = false;
    }
  }

  private observe(root: HTMLElement): void {
    if (typeof MutationObserver === 'undefined') return;
    this.observer = new MutationObserver((mutations) => {
      if (this.isApplying || !this.bundle || this.bundle.code === 'en') return;
      this.isApplying = true;
      try {
        for (const m of mutations) {
          if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
            this.translateTextNode(m.target as Text, this.bundle);
          } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
            this.translateElementAttrs(m.target as Element, this.bundle);
          } else if (m.type === 'childList') {
            for (let i = 0; i < m.addedNodes.length; i += 1) {
              this.walkAndTranslate(m.addedNodes[i], this.bundle);
            }
          }
        }
      } finally {
        this.isApplying = false;
      }
    });

    this.observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATABLE_ATTRS],
    });
  }
}
