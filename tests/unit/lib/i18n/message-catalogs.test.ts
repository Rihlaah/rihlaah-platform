import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { parse } from '@formatjs/icu-messageformat-parser';
import { describe, expect, it } from 'vitest';

import { ENABLED_LOCALES } from '@/lib/i18n/locale-registry';
import { loadMessages, mergeMessages } from '@/lib/i18n/messages/load-messages';
import { MESSAGE_NAMESPACES } from '@/lib/i18n/messages/namespaces';

// Card #703 (CONTRACT section 4): every enabled language has the same
// namespace files, the same keys and the same ICU placeholders. A key missing
// at run time falls back to English, never to the raw key.

type MessageTree = { [key: string]: string | MessageTree };
type IcuElement = ReturnType<typeof parse>[number];

const MESSAGES_DIR = path.resolve(__dirname, '../../../../src/lib/i18n/messages');

function readCatalog(locale: string, namespace: string): MessageTree {
  return JSON.parse(readFileSync(path.join(MESSAGES_DIR, locale, `${namespace}.json`), 'utf8'));
}

function namespaceFilesOf(locale: string): string[] {
  return readdirSync(path.join(MESSAGES_DIR, locale))
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.replace(/\.json$/, ''))
    .sort();
}

function flatten(tree: MessageTree, prefix = ''): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      entries.set(fullKey, value);
    } else {
      flatten(value, fullKey).forEach((text, nestedKey) => entries.set(nestedKey, text));
    }
  }
  return entries;
}

function collectArguments(elements: IcuElement[], found: Set<string>): Set<string> {
  for (const element of elements) {
    if ('value' in element && typeof element.value === 'string' && element.type !== 0) {
      found.add(element.value);
    }
    if ('options' in element) {
      Object.values(element.options).forEach((option) => collectArguments(option.value, found));
    }
    if ('children' in element) {
      collectArguments(element.children, found);
    }
  }
  return found;
}

function placeholdersOf(message: string): string[] {
  return [...collectArguments(parse(message), new Set())].sort();
}

describe('message catalogs', () => {
  it('has one file per registered namespace for every enabled language', () => {
    const registered = [...MESSAGE_NAMESPACES].sort();
    for (const locale of ENABLED_LOCALES) {
      expect(namespaceFilesOf(locale), locale).toEqual(registered);
    }
  });

  it.each(MESSAGE_NAMESPACES.map((namespace) => [namespace]))(
    '%s has the same keys and placeholders in nl, en and ar',
    (namespace) => {
      const english = flatten(readCatalog('en', namespace));
      for (const locale of ENABLED_LOCALES) {
        const catalog = flatten(readCatalog(locale, namespace));
        expect([...catalog.keys()].sort(), `${locale}/${namespace}`).toEqual(
          [...english.keys()].sort(),
        );
        english.forEach((text, key) => {
          expect(placeholdersOf(catalog.get(key) ?? ''), `${locale}/${namespace}:${key}`).toEqual(
            placeholdersOf(text),
          );
        });
      }
    },
  );
});

describe('loadMessages', () => {
  it('loads every namespace of a language', async () => {
    const messages = await loadMessages('nl');
    expect(Object.keys(messages).sort()).toEqual([...MESSAGE_NAMESPACES].sort());
  });

  it('fills a missing key with the English text', () => {
    const merged = mergeMessages(
      { auth: { login: { submit: 'Sign in', forgot: 'Forgot your password?' } } },
      { auth: { login: { submit: 'تسجيل الدخول' } } },
    );
    expect(merged).toEqual({
      auth: { login: { submit: 'تسجيل الدخول', forgot: 'Forgot your password?' } },
    });
  });
});
