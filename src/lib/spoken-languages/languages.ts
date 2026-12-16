/** Card #735: the 23 spoken-language codes, in the backend display order. */
export const SPOKEN_LANGUAGE_CODES = [
  ...['en', 'nl', 'ar', 'fr', 'es', 'it', 'de', 'pt', 'ru', 'tr', 'sv', 'bg', 'nb', 'sq', 'az'],
  ...['bs', 'el', 'ber', 'so', 'ur', 'id', 'bn', 'ku'],
] as const;

export type SpokenLanguageCode = (typeof SPOKEN_LANGUAGE_CODES)[number];

/**
 * The name of a language in its own language. It is not translated; the name in the
 * reader's language is a catalog key (`pilgrims.spokenLanguages.names.<code>`).
 */
export const SPOKEN_LANGUAGE_ENDONYMS: Record<SpokenLanguageCode, string> = {
  en: 'English',
  nl: 'Nederlands',
  ar: 'العربية',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  de: 'Deutsch',
  pt: 'Português',
  ru: 'Русский',
  tr: 'Türkçe',
  sv: 'Svenska',
  bg: 'Български',
  nb: 'Norsk bokmål',
  sq: 'Shqip',
  az: 'Azərbaycanca',
  bs: 'Bosanski',
  el: 'Ελληνικά',
  ber: 'ⵜⴰⵎⴰⵣⵉⵖⵜ',
  so: 'Soomaali',
  ur: 'اردو',
  id: 'Bahasa Indonesia',
  bn: 'বাংলা',
  ku: 'Kurdî',
};

export function isSpokenLanguageCode(value: unknown): value is SpokenLanguageCode {
  return typeof value === 'string' && value in SPOKEN_LANGUAGE_ENDONYMS;
}
