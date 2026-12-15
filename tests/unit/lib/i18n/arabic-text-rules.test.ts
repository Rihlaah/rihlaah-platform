import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

// Card #703 (CONTRACT): Arabic text is written without diacritics (U+064B to
// U+0652: tanwin, damma, kasra, shadda, sukun) and with Western digits. The one
// exception is the glossary word for "organizer".

type MessageTree = { [key: string]: string | MessageTree };

const ARABIC_DIR = path.resolve(__dirname, '../../../../src/lib/i18n/messages/ar');
const GLOSSARY_ORGANIZER = 'المنظِّم';
const DIACRITICS = /[ً-ْ]/;
const ARABIC_INDIC_DIGITS = /[٠-٩]/;
const ARABIC_PASSPORT_PHOTO = /صور[ةه]? جواز|صور جواز/;
const DUTCH_PASFOTO = /pasfoto/i;
const DUTCH_PASSPORT = /pas?poort/i;

function valuesOf(tree: MessageTree, prefix: string): Array<[string, string]> {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [[`${prefix}.${key}`, value] as [string, string]]
      : valuesOf(value, `${prefix}.${key}`),
  );
}

function valuesOfLocale(locale: string): Map<string, string> {
  const directory = path.resolve(ARABIC_DIR, '..', locale);
  return new Map(
    readdirSync(directory)
      .filter((file) => file.endsWith('.json'))
      .flatMap((file) =>
        valuesOf(JSON.parse(readFileSync(path.join(directory, file), 'utf8')), file),
      ),
  );
}

function allArabicValues(): Array<[string, string]> {
  return readdirSync(ARABIC_DIR)
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) =>
      valuesOf(JSON.parse(readFileSync(path.join(ARABIC_DIR, file), 'utf8')), file),
    );
}

describe('Arabic catalog text rules', () => {
  it('holds no diacritics outside the glossary word for organizer', () => {
    const offenders = allArabicValues()
      .filter(([, value]) => DIACRITICS.test(value.split(GLOSSARY_ORGANIZER).join('')))
      .map(([key]) => key);
    expect(offenders).toEqual([]);
  });

  it('holds no Arabic-Indic digits', () => {
    const offenders = allArabicValues()
      .filter(([, value]) => ARABIC_INDIC_DIGITS.test(value))
      .map(([key]) => key);
    expect(offenders).toEqual([]);
  });

  // The passport-size photo ("pasfoto") is الصورة الشخصية; a picture of the passport
  // document is صورة جواز السفر. A line about the first never uses the second word.
  it('names the pasfoto the personal photo, never the passport photo', () => {
    const dutch = valuesOfLocale('nl');
    const offenders = allArabicValues()
      .filter(([key, value]) => {
        const dutchText = dutch.get(key) ?? '';
        const aboutOnlyPasfoto = DUTCH_PASFOTO.test(dutchText) && !DUTCH_PASSPORT.test(dutchText);
        return aboutOnlyPasfoto && ARABIC_PASSPORT_PHOTO.test(value);
      })
      .map(([key]) => key);
    expect(offenders).toEqual([]);
  });
});
