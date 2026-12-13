// Card #703: the language registry (CONTRACT section 2). The same 17 rows
// live in the admin app, the mobile app and the backend's
// is_supported_locale(). Enabling a language = add its message folder under
// src/lib/i18n/messages/<code>/ and flip `enabled` here.

export type TextDirection = 'ltr' | 'rtl';

export interface Language {
  code: string;
  nativeName: string;
  direction: TextDirection;
  enabled: boolean;
  intlTag: string;
}

export const LANGUAGES: readonly Language[] = [
  { code: 'en', nativeName: 'English', direction: 'ltr', enabled: true, intlTag: 'en-GB' },
  { code: 'nl', nativeName: 'Nederlands', direction: 'ltr', enabled: true, intlTag: 'nl-NL' },
  {
    code: 'ar',
    nativeName: 'العربية',
    direction: 'rtl',
    enabled: true,
    intlTag: 'ar-u-nu-latn-ca-gregory',
  },
  { code: 'fr', nativeName: 'Français', direction: 'ltr', enabled: false, intlTag: 'fr-FR' },
  { code: 'es', nativeName: 'Español', direction: 'ltr', enabled: false, intlTag: 'es-ES' },
  { code: 'it', nativeName: 'Italiano', direction: 'ltr', enabled: false, intlTag: 'it-IT' },
  { code: 'de', nativeName: 'Deutsch', direction: 'ltr', enabled: false, intlTag: 'de-DE' },
  { code: 'pt', nativeName: 'Português', direction: 'ltr', enabled: false, intlTag: 'pt-PT' },
  { code: 'ru', nativeName: 'Русский', direction: 'ltr', enabled: false, intlTag: 'ru-RU' },
  { code: 'tr', nativeName: 'Türkçe', direction: 'ltr', enabled: false, intlTag: 'tr-TR' },
  { code: 'sv', nativeName: 'Svenska', direction: 'ltr', enabled: false, intlTag: 'sv-SE' },
  { code: 'bg', nativeName: 'Български', direction: 'ltr', enabled: false, intlTag: 'bg-BG' },
  { code: 'nb', nativeName: 'Norsk bokmål', direction: 'ltr', enabled: false, intlTag: 'nb-NO' },
  { code: 'sq', nativeName: 'Shqip', direction: 'ltr', enabled: false, intlTag: 'sq-AL' },
  { code: 'az', nativeName: 'Azərbaycanca', direction: 'ltr', enabled: false, intlTag: 'az-AZ' },
  { code: 'bs', nativeName: 'Bosanski', direction: 'ltr', enabled: false, intlTag: 'bs-BA' },
  { code: 'el', nativeName: 'Ελληνικά', direction: 'ltr', enabled: false, intlTag: 'el-GR' },
];

/** The languages with a translation: selectable, auto-detected, rendered. */
export const ENABLED_LOCALES = ['en', 'nl', 'ar'] as const;

export type EnabledLocale = (typeof ENABLED_LOCALES)[number];

/** Missing key, unsupported language, unknown recipient: English. */
export const FALLBACK_LOCALE: EnabledLocale = 'en';

const LANGUAGE_BY_CODE = new Map(LANGUAGES.map((language) => [language.code, language]));

export function isEnabledLocale(code: unknown): code is EnabledLocale {
  return typeof code === 'string' && (ENABLED_LOCALES as readonly string[]).includes(code);
}

/** The base language of a tag ("nl-BE" → "nl", "ar-u-nu-latn" → "ar"), lower case. */
export function baseLanguageOf(tag: string): string {
  return tag.trim().toLowerCase().split(/[-_]/)[0] ?? '';
}

/**
 * Any stored or received value (a code, an Intl tag, null) as an enabled
 * locale; everything else is English. Use it on every value read from the
 * database, a cookie or a header.
 */
export function toEnabledLocale(value: string | null | undefined): EnabledLocale {
  const base = value ? baseLanguageOf(value) : '';
  return isEnabledLocale(base) ? base : FALLBACK_LOCALE;
}

function languageOf(locale: EnabledLocale): Language {
  return LANGUAGE_BY_CODE.get(locale) as Language;
}

export function directionOf(locale: EnabledLocale): TextDirection {
  return languageOf(locale).direction;
}

/** The tag every Intl formatter gets (Arabic: Western digits, Gregorian calendar). */
export function intlTagOf(locale: EnabledLocale): string {
  return languageOf(locale).intlTag;
}

export function nativeNameOf(locale: EnabledLocale): string {
  return languageOf(locale).nativeName;
}
