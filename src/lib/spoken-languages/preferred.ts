import { isSpokenLanguageCode } from './languages';

/**
 * Card #735 (findings): [current] with [code] as the main language: moved to the
 * front, or added in front when it was not chosen yet. The backend mirrors the
 * first code into the legacy preferred_language.
 */
export function withMainSpokenLanguage(current: readonly string[], code: string): string[] {
  return [code, ...current.filter((chosen) => chosen !== code)];
}

/**
 * The codes a preferred-language dropdown offers: the organisation's languages, plus
 * the pilgrim's current main language when the organisation no longer offers it, so
 * the dropdown can still show the stored value.
 */
export function preferredSpokenLanguageOptions(
  offered: readonly string[],
  currentMain: string | undefined,
): string[] {
  if (!currentMain || !isSpokenLanguageCode(currentMain) || offered.includes(currentMain)) {
    return [...offered];
  }
  return [currentMain, ...offered];
}
