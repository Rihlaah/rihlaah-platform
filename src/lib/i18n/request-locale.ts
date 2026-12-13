import { readLocaleCookie } from './locale-cookie';
import { type EnabledLocale, FALLBACK_LOCALE, isEnabledLocale } from './locale-registry';
import { matchEnabledLocale } from './resolve-locale';

// Card #703 (CONTRACT sections 1 and 4): the language of one request, as a
// pure function of the facts request.ts collects.

export interface RequestLocaleFacts {
  /** Value of the rihlaah_locale cookie (an explicit choice). */
  cookieValue: string | null | undefined;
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

export function decideRequestLocale(facts: RequestLocaleFacts): EnabledLocale {
  if (facts.forceDutch) {
    return 'nl';
  }
  return (
    readLocaleCookie(facts.cookieValue) ??
    matchEnabledLocale(parseAcceptLanguage(facts.acceptLanguage)) ??
    organizationDefaultFor(facts) ??
    FALLBACK_LOCALE
  );
}
