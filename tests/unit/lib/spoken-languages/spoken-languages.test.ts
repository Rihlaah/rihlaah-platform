import { describe, expect, it } from 'vitest';

import {
  effectiveSpokenLanguages,
  mainSpokenLanguageName,
  SPOKEN_LANGUAGE_CODES,
  SPOKEN_LANGUAGE_ENDONYMS,
  spokenLanguageLabel,
  spokenLanguageNames,
} from '@/lib/spoken-languages';
import { spokenLanguageListSchema } from '@/lib/spoken-languages/schema';

describe('master list (card #735)', () => {
  it('holds the 23 codes in the backend display order', () => {
    expect(SPOKEN_LANGUAGE_CODES.join(' ')).toBe(
      'en nl ar fr es it de pt ru tr sv bg nb sq az bs el ber so ur id bn ku',
    );
  });

  it('has an endonym for every code', () => {
    for (const code of SPOKEN_LANGUAGE_CODES) {
      expect(SPOKEN_LANGUAGE_ENDONYMS[code].length).toBeGreaterThan(0);
    }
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
