/** Card #735: the 23 spoken-language codes, in the backend display order. */
export const SPOKEN_LANGUAGE_CODES = [
  ...['en', 'nl', 'ar', 'fr', 'es', 'it', 'de', 'pt', 'ru', 'tr', 'sv', 'bg', 'nb', 'sq', 'az'],
  ...['bs', 'el', 'ber', 'so', 'ur', 'id', 'bn', 'ku'],
] as const;

export type SpokenLanguageCode = (typeof SPOKEN_LANGUAGE_CODES)[number];

interface SpokenLanguageName {
  dutch: string;
  endonym: string;
}

export const SPOKEN_LANGUAGE_NAMES: Record<SpokenLanguageCode, SpokenLanguageName> = {
  en: { dutch: 'Engels', endonym: 'English' },
  nl: { dutch: 'Nederlands', endonym: 'Nederlands' },
  ar: { dutch: 'Arabisch', endonym: 'العربية' },
  fr: { dutch: 'Frans', endonym: 'Français' },
  es: { dutch: 'Spaans', endonym: 'Español' },
  it: { dutch: 'Italiaans', endonym: 'Italiano' },
  de: { dutch: 'Duits', endonym: 'Deutsch' },
  pt: { dutch: 'Portugees', endonym: 'Português' },
  ru: { dutch: 'Russisch', endonym: 'Русский' },
  tr: { dutch: 'Turks', endonym: 'Türkçe' },
  sv: { dutch: 'Zweeds', endonym: 'Svenska' },
  bg: { dutch: 'Bulgaars', endonym: 'Български' },
  nb: { dutch: 'Noors', endonym: 'Norsk bokmål' },
  sq: { dutch: 'Albanees', endonym: 'Shqip' },
  az: { dutch: 'Azerbeidzjaans', endonym: 'Azərbaycanca' },
  bs: { dutch: 'Bosnisch', endonym: 'Bosanski' },
  el: { dutch: 'Grieks', endonym: 'Ελληνικά' },
  ber: { dutch: 'Berbers', endonym: 'ⵜⴰⵎⴰⵣⵉⵖⵜ' },
  so: { dutch: 'Somalisch', endonym: 'Soomaali' },
  ur: { dutch: 'Urdu', endonym: 'اردو' },
  id: { dutch: 'Indonesisch', endonym: 'Bahasa Indonesia' },
  bn: { dutch: 'Bengaals', endonym: 'বাংলা' },
  ku: { dutch: 'Koerdisch', endonym: 'Kurdî' },
};

export function isSpokenLanguageCode(value: unknown): value is SpokenLanguageCode {
  return typeof value === 'string' && value in SPOKEN_LANGUAGE_NAMES;
}
