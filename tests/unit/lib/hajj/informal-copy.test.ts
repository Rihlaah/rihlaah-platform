import { describe, expect, it } from 'vitest';

import { INFORMAL_COPY_KEYS, informalCopyOf } from '@/lib/hajj/informal-copy';
import { dutchText } from '@/lib/i18n/dutch-text';
import hajjCatalog from '@/lib/i18n/messages/nl/hajj.json';

// Card #703: the informal ("je") Dutch of the Celebrity Hajj skin sits next to the catalog key of
// the formal text it replaces. These tests keep the two in step.

const PLACEHOLDER = /\{([A-Za-z]+)\}/g;
const FORMAL_PRONOUN = /\b(?:u|uw|uzelf)\b/i;

function placeholdersOf(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((match) => match[1] ?? '').sort();
}

function catalogNode(key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      hajjCatalog.public,
    );
}

function catalogText(key: string): string {
  const value = catalogNode(key);
  return typeof value === 'string' ? value : '';
}

function keysBelow(group: string): string[] {
  return Object.keys(catalogNode(group) as object).map((key) => `${group}.${key}`);
}

describe('informal copy', () => {
  it.each(INFORMAL_COPY_KEYS)(
    '%s: a catalog key with the same placeholders, without u/uw',
    (key) => {
      const formal = catalogText(key);
      const values = Object.fromEntries(placeholdersOf(formal).map((name) => [name, `<${name}>`]));
      const informal = informalCopyOf(key, values) ?? '';

      expect(formal).not.toBe('');
      expect(informal).not.toBe('');
      expect(informal).not.toMatch(/\{/);
      expect(informal).not.toMatch(FORMAL_PRONOUN);
      expect(informal).not.toBe(dutchText('hajj.public')(key, values));
    },
  );

  it('has a "je" text for every message of the public page that says "u"', () => {
    const groups = [
      'api',
      'validation',
      'nusuk.messages',
      'registration.errors',
      'registration.notices',
    ];
    const missing = groups
      .flatMap((group) => keysBelow(group))
      .filter((key) => FORMAL_PRONOUN.test(catalogText(key)))
      .filter((key) => informalCopyOf(key) === null);

    expect(missing).toEqual([]);
  });

  it('has nothing for a key without an informal voice', () => {
    expect(informalCopyOf('landing.register')).toBeNull();
  });

  it('fills the organization name', () => {
    expect(informalCopyOf('landing.closedHelp', { name: 'Testreizen' })).toBe(
      'Heb je een vraag? Neem gerust contact op met Testreizen.',
    );
  });
});
