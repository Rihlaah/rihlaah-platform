import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

// Card #703: a key that does not resolve shows its path on screen
// ("organization.page.page.supportLevels.priority"). This test reads every
// source file, finds `const x = useTranslations('ns')` (also getTranslations and
// getRequestTranslator), and checks each literal `x('key')` call against the nl
// catalog under that namespace. A translator is only seen inside the top-level
// function that declares it (a parameter named `translate` elsewhere is not
// confused with it), and the nearest declaration above a call wins. Dynamic
// keys are skipped;
// `label-helper-keys.test.ts` covers the helpers that build keys.

const ROOT = path.resolve(__dirname, '../../../..');

type Tree = { [key: string]: string | Tree };

function messageTree(): Tree {
  const files = execFileSync('git', ['ls-files', 'src/lib/i18n/messages/nl'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((file) => file.endsWith('.json'));
  const tree: Tree = {};
  for (const file of files) {
    tree[path.basename(file, '.json')] = JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));
  }
  return tree;
}

function nodeAt(tree: Tree, fullKey: string): string | Tree | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of fullKey.split('.')) {
    node = typeof node === 'object' ? node[part] : undefined;
  }
  return node;
}

function resolves(tree: Tree, fullKey: string): boolean {
  return typeof nodeAt(tree, fullKey) === 'string';
}

function sourceFiles(): string[] {
  return execFileSync('git', ['ls-files', 'src'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((file) => /\.tsx?$/.test(file));
}

const DECLARATION =
  /\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations|getRequestTranslator)\(\s*'([\w.]+)'\s*\)/g;

// Prettier starts every top-level declaration in column 0, so a chunk is one
// top-level function or constant: the scope of the translators declared in it.
const CHUNK_START =
  /^(?=(?:export\s|async\s|function\s|const\s|let\s|class\s|interface\s|type\s))/m;

interface Declaration {
  name: string;
  namespace: string;
  at: number;
}

function declarationsOf(chunk: string): Declaration[] {
  return [...chunk.matchAll(DECLARATION)].map((match) => ({
    name: match[1],
    namespace: match[2],
    at: match.index ?? 0,
  }));
}

// A call like translate(<backtick>status.${slug}<backtick>): the part before `${` must be a group of the catalog.
function groupCallsOf(chunk: string, name: string): { key: string; at: number }[] {
  const escaped = name.replace(/[$]/g, '\\$');
  const call = new RegExp(`(?<![\\w$.])${escaped}\\(\\s*\\x60([\\w.]*)\\.\\$\\{`, 'g');
  return [...chunk.matchAll(call)].map((match) => ({ key: match[1], at: match.index ?? 0 }));
}

function callsOf(chunk: string, name: string): { key: string; at: number }[] {
  const escaped = name.replace(/[$]/g, '\\$');
  const call = new RegExp(
    `(?<![\\w$.])${escaped}(?:\\.(?:rich|raw|markup|has))?\\(\\s*'([^'$]+)'`,
    'g',
  );
  return [...chunk.matchAll(call)].map((match) => ({ key: match[1], at: match.index ?? 0 }));
}

function missingKeysOfChunk(file: string, chunk: string, tree: Tree): string[] {
  const declarations = declarationsOf(chunk);
  const missing: string[] = [];
  for (const name of new Set(declarations.map((declaration) => declaration.name))) {
    const own = declarations.filter((declaration) => declaration.name === name);
    for (const { key, at } of callsOf(chunk, name)) {
      const governing = own.filter((declaration) => declaration.at < at).pop();
      if (governing && !resolves(tree, `${governing.namespace}.${key}`)) {
        missing.push(`${file}: ${governing.namespace}.${key}`);
      }
    }
    for (const { key, at } of groupCallsOf(chunk, name)) {
      const governing = own.filter((declaration) => declaration.at < at).pop();
      const group = governing && nodeAt(tree, `${governing.namespace}.${key}`);
      if (governing && typeof group !== 'object') {
        missing.push(`${file}: ${governing.namespace}.${key}.\${...}`);
      }
    }
  }
  return missing;
}

function missingKeysOf(file: string, tree: Tree): string[] {
  const text = readFileSync(path.join(ROOT, file), 'utf8');
  return text.split(CHUNK_START).flatMap((chunk) => missingKeysOfChunk(file, chunk, tree));
}

describe('literal translator keys', () => {
  it('all exist in the nl catalog under the namespace of their translator', () => {
    const tree = messageTree();

    expect(sourceFiles().flatMap((file) => missingKeysOf(file, tree))).toEqual([]);
  });
});
