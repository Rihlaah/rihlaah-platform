import {
  baseLanguageOf,
  type EnabledLocale,
  FALLBACK_LOCALE,
  isEnabledLocale,
} from './locale-registry';

// Card #703 (CONTRACT section 2): the first tag whose base language is an
// enabled registry code wins; region and script are ignored. Norwegian
// variants all mean the registry code nb.

const NORWEGIAN_BOKMAL = 'nb';
const NORWEGIAN_TAGS = new Set(['no', 'nb', 'nn']);

function registryCodeOf(tag: string): string {
  const base = baseLanguageOf(tag);
  return NORWEGIAN_TAGS.has(base) ? NORWEGIAN_BOKMAL : base;
}

/** The first enabled language in the list, or null when none is enabled. */
export function matchEnabledLocale(tags: readonly string[]): EnabledLocale | null {
  for (const tag of tags) {
    const code = registryCodeOf(tag);
    if (isEnabledLocale(code)) {
      return code;
    }
  }
  return null;
}

/** The first enabled language in the list, English when none matches. */
export function resolveLocale(tags: readonly string[]): EnabledLocale {
  return matchEnabledLocale(tags) ?? FALLBACK_LOCALE;
}
