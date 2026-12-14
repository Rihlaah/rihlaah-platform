import { readLocaleCookie } from './locale-cookie';
import { type EnabledLocale, FALLBACK_LOCALE, isEnabledLocale } from './locale-registry';
import { matchEnabledLocale } from './resolve-locale';

// Card #703 (CONTRACT sections 1 and 4): the language of one request, as a
// pure function of the facts request.ts collects.

export interface RequestLocaleFacts {
  /** Value of the rihlaah_locale cookie (an explicit choice). */
  cookieValue: string | null | undefined;
  /** Value of the x-app-locale request header (the mobile app sends it). */
  appLocaleHeader: string | null;
  acceptLanguage: string | null;
  /** organizations.default_locale of the public page's organisation. */
  organizationDefault: string | null;
  /** A Supabase session cookie is present. */
  signedIn: boolean;
  /** The request renders an organisation (custom) template. */
  forceDutch: boolean;
}

interface WeightedTag {
  tag: string;
  quality: number;
}

function parseWeightedTag(part: string): WeightedTag | null {
  const [rawTag, ...params] = part.split(';').map((piece) => piece.trim());
  const qualityParam = params.find((param) => param.startsWith('q='));
  const quality = qualityParam ? Number(qualityParam.slice(2)) : 1;
  if (!rawTag || rawTag === '*' || !Number.isFinite(quality) || quality <= 0) {
    return null;
  }
  return { tag: rawTag, quality };
}

/** The tags of an Accept-Language header, best first. */
export function parseAcceptLanguage(header: string | null): string[] {
  if (!header) {
    return [];
  }
  return header
    .split(',')
    .map(parseWeightedTag)
    .filter((entry): entry is WeightedTag => entry !== null)
    .sort((first, second) => second.quality - first.quality)
    .map((entry) => entry.tag);
}

function organizationDefaultFor(facts: RequestLocaleFacts): EnabledLocale | null {
  if (facts.signedIn || !isEnabledLocale(facts.organizationDefault)) {
    return null;
  }
  return facts.organizationDefault;
}

function appLocaleFor(facts: RequestLocaleFacts): EnabledLocale | null {
  return facts.appLocaleHeader ? matchEnabledLocale([facts.appLocaleHeader.trim()]) : null;
}

/**
 * A request with no cookie, no x-app-locale and no Accept-Language is a legacy
 * or server-side caller (old app builds, organisation template sites,
 * scripts): it keeps getting Dutch, as before the card.
 */
function hasNoLanguageSignal(facts: RequestLocaleFacts): boolean {
  return !facts.cookieValue && !facts.appLocaleHeader && !facts.acceptLanguage;
}

export function decideRequestLocale(facts: RequestLocaleFacts): EnabledLocale {
  if (facts.forceDutch) {
    return 'nl';
  }
  return (
    readLocaleCookie(facts.cookieValue) ??
    appLocaleFor(facts) ??
    matchEnabledLocale(parseAcceptLanguage(facts.acceptLanguage)) ??
    organizationDefaultFor(facts) ??
    (hasNoLanguageSignal(facts) ? 'nl' : FALLBACK_LOCALE)
  );
}
