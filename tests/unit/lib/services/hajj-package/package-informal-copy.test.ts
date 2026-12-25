import { describe, expect, it } from 'vitest';

import messages from '@/lib/i18n/messages/nl/hajj.json';
import {
  INFORMAL_PACKAGE_NL,
  informalPackageCopyOf,
} from '@/lib/services/hajj-package/page/package-informal-copy';

// Card #768: the Celebrity Hajj skin says "je" everywhere, the package page included.

const FORMAL = /\b(?:u|uw|uzelf)\b/i;
const PLACEHOLDER = /\{([a-z]+)\}/gi;

function textsOf(tree: object, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [[`${prefix}${key}`, value] as [string, string]]
      : textsOf(value as object, `${prefix}${key}.`),
  );
}

const CATALOG = new Map(textsOf(messages.public.package));
const placeholdersOf = (text: string) =>
  [...text.matchAll(PLACEHOLDER)].map((hit) => hit[1]).sort();

describe('the informal texts of the package page', () => {
  it('has a "je" text for every page text that says "u"', () => {
    const missing = [...CATALOG]
      // Server sentences of the API are not written by the page.
      .filter(([key, text]) => !key.startsWith('api.') && FORMAL.test(text))
      .map(([key]) => key)
      .filter((key) => !Object.hasOwn(INFORMAL_PACKAGE_NL, key));

    expect(missing).toEqual([]);
  });

  it('only replaces texts that exist, keeps their placeholders and never says "u"', () => {
    for (const [key, text] of Object.entries(INFORMAL_PACKAGE_NL)) {
      expect(CATALOG.has(key), key).toBe(true);
      expect(placeholdersOf(text), key).toEqual(placeholdersOf(CATALOG.get(key)!));
      expect(text, key).not.toMatch(FORMAL);
    }
  });

  it('fills in the values, and answers null for a text without a "je" form', () => {
    expect(informalPackageCopyOf('converted.title', { trip: 'Hadj 2027' })).toBe(
      'Je bent ingedeeld op Hadj 2027',
    );
    expect(informalPackageCopyOf('save')).toBeNull();
  });
});
