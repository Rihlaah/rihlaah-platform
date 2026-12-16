import { isSpokenLanguageCode, SPOKEN_LANGUAGE_CODES, SPOKEN_LANGUAGE_ENDONYMS } from './languages';

import type { SpokenLanguageCode } from './languages';

/** The name of a language in the reader's language (a catalog lookup, see `useSpokenLanguageNames`). */
export type SpokenLanguageNameOf = (code: SpokenLanguageCode) => string;

function configuredList(codes: unknown): string[] | null {
  return Array.isArray(codes) && codes.length > 0 ? (codes as string[]) : null;
}

/** Trip override, else the organisation list, else the master list; display order. */
export function effectiveSpokenLanguages(
  organizationList: unknown,
  tripOverride: unknown,
): SpokenLanguageCode[] {
  const configured = configuredList(tripOverride) ?? configuredList(organizationList);
  if (configured === null) {
    return [...SPOKEN_LANGUAGE_CODES];
  }
  return SPOKEN_LANGUAGE_CODES.filter((code) => configured.includes(code));
}

/**
 * "Arabisch (العربية)"; the endonym is left out when it equals the translated name
 * or when the language has none.
 */
export function spokenLanguageLabel(code: string, nameOf: SpokenLanguageNameOf): string {
  if (!isSpokenLanguageCode(code)) {
    return code;
  }
  const name = nameOf(code);
  const endonym = SPOKEN_LANGUAGE_ENDONYMS[code];
  return !endonym || name === endonym ? name : `${name} (${endonym})`;
}

/** Names in the reader's language, in the stored order (first = main language). Unknown codes are skipped. */
export function spokenLanguageNames(
  codes: readonly string[],
  nameOf: SpokenLanguageNameOf,
): string[] {
  return codes.filter(isSpokenLanguageCode).map(nameOf);
}

export function mainSpokenLanguageName(
  codes: readonly string[],
  nameOf: SpokenLanguageNameOf,
): string | null {
  return spokenLanguageNames(codes, nameOf)[0] ?? null;
}
