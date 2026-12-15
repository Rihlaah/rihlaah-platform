import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

// Card #703: every `serverMessage('group.key')` and `refusal('group.key')` in the
// source names a key that exists in common.server for every enabled language.

const ROOT = path.resolve(__dirname, '../../../..');
const LOCALES = ['nl', 'en', 'ar'] as const;
const KEY_CALL = /(?:serverMessage|refusal|getServerTranslator\(\)\))\(\s*'([a-zA-Z.]+)'/g;

type Tree = { [key: string]: string | Tree };

function serverTree(locale: string): Tree {
  const file = path.join(ROOT, `src/lib/i18n/messages/${locale}/common.json`);
  return (JSON.parse(readFileSync(file, 'utf8')) as { server: Tree }).server;
}

function hasKey(tree: Tree, key: string): boolean {
  let node: string | Tree | undefined = tree;
  for (const part of key.split('.')) {
    node = typeof node === 'object' ? node[part] : undefined;
  }
  return typeof node === 'string';
}

function usedKeys(): string[] {
  const files = execFileSync('git', ['ls-files', 'src', '*.ts', '*.tsx'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((file) => file.startsWith('src/') && /\.tsx?$/.test(file));
  const keys = new Set<string>();
  for (const file of files) {
    const source = readFileSync(path.join(ROOT, file), 'utf8');
    for (const match of source.matchAll(KEY_CALL)) {
      keys.add(match[1]);
    }
  }
  return [...keys].sort();
}

describe('common.server keys used by the server code', () => {
  it.each(LOCALES)('exist in %s', (locale) => {
    const tree = serverTree(locale);

    expect(usedKeys().filter((key) => !hasKey(tree, key))).toEqual([]);
  });
});
