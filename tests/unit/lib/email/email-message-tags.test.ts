import { describe, expect, it } from 'vitest';

import arabic from '@/lib/i18n/messages/ar/email.json';
import english from '@/lib/i18n/messages/en/email.json';
import dutch from '@/lib/i18n/messages/nl/email.json';

// Card #703: every rich e-mail message receives the tags <strong>, <code>,
// <name>, <ltr> and <bidi> as functions. A placeholder with the same name
// ({name}) would replace the tag and break the whole message.

const RICH_TAGS = ['strong', 'code', 'name', 'ltr', 'bidi'];

function messagesOf(tree: unknown, path = ''): [string, string][] {
  if (typeof tree === 'string') {
    return [[path, tree]];
  }
  return Object.entries(tree as Record<string, unknown>).flatMap(([key, value]) =>
    messagesOf(value, path ? `${path}.${key}` : key),
  );
}

describe('email message tags', () => {
  it.each([
    ['nl', dutch],
    ['en', english],
    ['ar', arabic],
  ])('has no placeholder named like a rich tag in %s', (_locale, catalog) => {
    const clashes = messagesOf(catalog).filter(([, message]) =>
      RICH_TAGS.some((tag) => message.includes(`<${tag}>`) && message.includes(`{${tag}}`)),
    );

    expect(clashes.map(([key]) => key)).toEqual([]);
  });
});
