import { describe, expect, it } from 'vitest';

import {
  effectiveSpokenLanguages,
  mainSpokenLanguageName,
  preferredSpokenLanguageOptions,
  SPOKEN_LANGUAGE_CODES,
  SPOKEN_LANGUAGE_ENDONYMS,
  spokenLanguageLabel,
  spokenLanguageNames,
  withMainSpokenLanguage,
} from '@/lib/spoken-languages';
import { spokenLanguageListSchema } from '@/lib/spoken-languages/schema';

const FIRST_CODES =
  'en nl ar ary fr es it de pt ru tr sv bg nb sq az bs el ber so ur id bn ku'.split(' ');
/** Every ISO 639-1 code without no (183 - 1), plus ber and ary. */
const EVERY_LANGUAGE_COUNT = 184;

describe('master list (card #735)', () => {
  it('starts with the first 24 codes in the backend display order', () => {
    expect(SPOKEN_LANGUAGE_CODES.slice(0, FIRST_CODES.length)).toEqual(FIRST_CODES);
  });

  it('offers every language: ISO 639-1 (without no) plus ber and ary', () => {
    expect(SPOKEN_LANGUAGE_CODES).toHaveLength(EVERY_LANGUAGE_COUNT);
    expect(new Set(SPOKEN_LANGUAGE_CODES).size).toBe(EVERY_LANGUAGE_COUNT);
    for (const code of ['sw', 'ha', 'fa', 'ps', 'zh', 'ja', 'hi', 'uk', 'pl', 'zu']) {
      expect(SPOKEN_LANGUAGE_CODES).toContain(code);
    }
  });

  it('has an endonym for the first 24 codes', () => {
    for (const code of SPOKEN_LANGUAGE_CODES.slice(0, FIRST_CODES.length)) {
      expect(SPOKEN_LANGUAGE_ENDONYMS[code]?.length ?? 0).toBeGreaterThan(0);
    }
  });
});

describe('preferred language (card #735 findings)', () => {
  it('moves the chosen code to the front or adds it there', () => {
    expect(withMainSpokenLanguage(['nl', 'en'], 'en')).toEqual(['en', 'nl']);
    expect(withMainSpokenLanguage(['nl'], 'sw')).toEqual(['sw', 'nl']);
    expect(withMainSpokenLanguage([], 'ar')).toEqual(['ar']);
  });

  it('offers the organisation list plus a current main language it no longer offers', () => {
    expect(preferredSpokenLanguageOptions(['nl', 'ar'], 'nl')).toEqual(['nl', 'ar']);
    expect(preferredSpokenLanguageOptions(['nl', 'ar'], 'tr')).toEqual(['tr', 'nl', 'ar']);
    expect(preferredSpokenLanguageOptions(['nl'], undefined)).toEqual(['nl']);
    expect(preferredSpokenLanguageOptions(['nl'], 'xx')).toEqual(['nl']);
  });
});

describe('effectiveSpokenLanguages', () => {
  it('uses the trip override first', () => {
    expect(effectiveSpokenLanguages(['en'], ['ar', 'nl'])).toEqual(['nl', 'ar']);
  });

  it('falls back to the organisation list when the override is empty or null', () => {
    expect(effectiveSpokenLanguages(['tr', 'nl'], [])).toEqual(['nl', 'tr']);
    expect(effectiveSpokenLanguages(['tr', 'nl'], null)).toEqual(['nl', 'tr']);
  });

  it('falls back to the whole master list when both are empty or missing', () => {
    expect(effectiveSpokenLanguages(null, null)).toEqual([...SPOKEN_LANGUAGE_CODES]);
    expect(effectiveSpokenLanguages([], undefined)).toEqual([...SPOKEN_LANGUAGE_CODES]);
  });

  it('returns display order and drops unknown codes', () => {
    expect(effectiveSpokenLanguages(['ku', 'xx', 'en'], null)).toEqual(['en', 'ku']);
  });
});

describe('labels', () => {
  const dutchNames: Record<string, string> = {
    ar: 'Arabisch',
    nl: 'Nederlands',
    tr: 'Turks',
  };
  const nameOf = (code: string) => dutchNames[code] ?? code;

  it('shows the endonym next to the translated name', () => {
    expect(spokenLanguageLabel('ar', nameOf)).toBe('Arabisch (العربية)');
  });

  it('does not repeat a name that is the same in both', () => {
    expect(spokenLanguageLabel('nl', nameOf)).toBe('Nederlands');
    expect(spokenLanguageLabel('ar', () => 'العربية')).toBe('العربية');
  });

  it('falls back to the raw code for an unknown code', () => {
    expect(spokenLanguageLabel('xx', nameOf)).toBe('xx');
  });

  it('lists names in the stored order, main first', () => {
    expect(spokenLanguageNames(['tr', 'nl'], nameOf)).toEqual(['Turks', 'Nederlands']);
    expect(mainSpokenLanguageName(['tr', 'nl'], nameOf)).toBe('Turks');
    expect(mainSpokenLanguageName([], nameOf)).toBeNull();
  });
});

describe('spokenLanguageListSchema', () => {
  it('accepts distinct supported codes, null and the empty list', () => {
    expect(spokenLanguageListSchema.safeParse(['nl', 'ar']).success).toBe(true);
    expect(spokenLanguageListSchema.safeParse(null).success).toBe(true);
    expect(spokenLanguageListSchema.safeParse([]).success).toBe(true);
  });

  it('refuses unknown and duplicate codes', () => {
    expect(spokenLanguageListSchema.safeParse(['xx']).success).toBe(false);
    expect(spokenLanguageListSchema.safeParse(['nl', 'nl']).success).toBe(false);
  });
});
