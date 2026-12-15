import { isSpokenLanguageCode, SPOKEN_LANGUAGE_CODES, SPOKEN_LANGUAGE_NAMES } from './languages';

import type { SpokenLanguageCode } from './languages';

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

/** "Arabisch (العربية)"; the endonym is left out when it equals the Dutch name. */
export function spokenLanguageLabel(code: string): string {
  if (!isSpokenLanguageCode(code)) {
    return code;
  }
  const { dutch, endonym } = SPOKEN_LANGUAGE_NAMES[code];
  return dutch === endonym ? dutch : `${dutch} (${endonym})`;
}

/** Dutch names in the stored order (first = main language). Unknown codes are skipped. */
export function spokenLanguageNames(codes: readonly string[]): string[] {
  return codes.filter(isSpokenLanguageCode).map((code) => SPOKEN_LANGUAGE_NAMES[code].dutch);
}

export function mainSpokenLanguageName(codes: readonly string[]): string | null {
  return spokenLanguageNames(codes)[0] ?? null;
}
