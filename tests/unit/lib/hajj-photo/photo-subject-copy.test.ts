import { describe, expect, it } from 'vitest';

import { photoCopyKeyFor, TRAVELLER_PHOTO_KEYS } from '@/lib/hajj-photo/photo-subject-copy';
import arabicCatalog from '@/lib/i18n/messages/ar/hajj.json';
import englishCatalog from '@/lib/i18n/messages/en/hajj.json';
import dutchCatalog from '@/lib/i18n/messages/nl/hajj.json';

// The photo tool on the personal package page also makes the photos of a co-traveller. Its texts
// then speak about that person. These tests find a text that still speaks to the reader.

const READER = {
  nl: /\b(?:u|uw|uzelf|je|jouw|jezelf|selfie)\b/i,
  en: /\b(?:you|your|yourself|selfie)\b/i,
};

function textsOf(node: unknown, path: string): [string, string][] {
  if (typeof node === 'string') {
    return [[path, node]];
  }
  return Object.entries(node as Record<string, unknown>).flatMap(([key, child]) =>
    textsOf(child, `${path}.${key}`),
  );
}

const placeholdersOf = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name);

type Catalog = { public: Record<string, unknown> };

function photoTexts({ public: texts }: Catalog): Map<string, string> {
  const { photo, nusuk } = texts;
  return new Map([...textsOf(photo, 'photo'), ...textsOf(nusuk, 'nusuk')]);
}

describe('photo texts about a co-traveller', () => {
  it.each([
    ['nl', dutchCatalog, READER.nl],
    ['en', englishCatalog, READER.en],
  ] as const)('%s: no text of the tool speaks to the reader', (_locale, catalog, reader) => {
    const texts = photoTexts(catalog);
    const wrong = [...texts.keys()]
      .filter((key) => !key.startsWith('photo.traveller.'))
      .map((key) => photoCopyKeyFor('traveller', key))
      .filter((key) => reader.test(texts.get(key) ?? 'you uw'));
    expect(wrong).toEqual([]);
  });

  it.each([
    ['nl', dutchCatalog],
    ['en', englishCatalog],
    ['ar', arabicCatalog],
  ] as const)('%s: every text has the values of the text it replaces', (_locale, catalog) => {
    const texts = photoTexts(catalog);
    for (const key of TRAVELLER_PHOTO_KEYS) {
      const own = texts.get(key) ?? '';
      const traveller = texts.get(photoCopyKeyFor('traveller', key)) ?? '';
      expect(traveller, key).not.toBe('');
      expect(traveller, key).not.toBe(own);
      expect(placeholdersOf(traveller), key).toEqual(placeholdersOf(own));
    }
  });

  it('leaves the texts of the main person as they are', () => {
    expect(photoCopyKeyFor('self', 'photo.choose.help.passport')).toBe(
      'photo.choose.help.passport',
    );
  });
});
