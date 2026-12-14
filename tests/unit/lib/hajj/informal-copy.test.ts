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

function catalogText(key: string): string {
  const value = key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      hajjCatalog.public,
    );
  return typeof value === 'string' ? value : '';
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

  it('has nothing for a key without an informal voice', () => {
    expect(informalCopyOf('landing.register')).toBeNull();
  });

  it('fills the organization name', () => {
    expect(informalCopyOf('landing.closedHelp', { name: 'Testreizen' })).toBe(
      'Heb je een vraag? Neem gerust contact op met Testreizen.',
    );
  });
});
