import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { ALL_EXEMPTIONS, ALL_LOOKUPS, WRAPPER_CALLEES } from './registries';
import { allDynamicSites, type DynamicSite, ROOT } from './scan';

// Card #703: a key that is built or looked up at run time ("columns.${column}",
// translate(labelKey), translate(statusKey(x))) is invisible to translator-keys-exist.test.ts,
// which only reads literal keys. The pilgrim detail page printed
// "pilgrims.detail.detail.statuses.paid" because of that: a helper answered a key with one
// segment too many for the translator the caller had opened.
//
// This test finds EVERY such call in `src` (the same parser ESLint uses), requires the call to
// be written down in the registries with the keys it can ask for, and checks that each of
// those keys exists under the call's namespace in nl, en and ar. A new dynamic call that is
// not registered fails here; docs/i18n.md ("Dynamic keys") says how to register one.

const LOCALES = ['nl', 'en', 'ar'] as const;
const SCAN_TIMEOUT_MS = 60_000;

type Tree = { [key: string]: string | Tree };

const catalogCache = new Map<string, Tree>();

function catalog(locale: string, file: string): Tree {
  const cacheKey = `${locale}/${file}`;
  const cached = catalogCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const tree = JSON.parse(
    readFileSync(path.join(ROOT, `src/lib/i18n/messages/${locale}/${file}.json`), 'utf8'),
  ) as Tree;
  catalogCache.set(cacheKey, tree);
  return tree;
}

function resolves(locale: string, namespace: string, key: string): boolean {
  const [file, ...rest] = [...namespace.split('.'), ...key.split('.')].filter(Boolean);
  let node: string | Tree | undefined = catalog(locale, file);
  for (const part of rest) {
    node = typeof node === 'object' ? node[part] : undefined;
  }
  return typeof node === 'string';
}

const sites = allDynamicSites();
const lookupById = new Map(ALL_LOOKUPS.map((entry) => [entry.id, entry]));
const exemptIds = new Set(ALL_EXEMPTIONS.map((entry) => entry.id));
const siteIds = new Set(sites.map((site) => site.id));

/** Keys written in the call itself, under a namespace the file declares: checked without a registry entry. */
function isWrittenOut(site: DynamicSite): boolean {
  return site.writtenKeys !== null && site.declaredNamespace !== null;
}

function calleeOf(siteId: string): string {
  return siteId.slice(siteId.indexOf('::') + 2).split('(')[0];
}

describe('dynamic translator calls', () => {
  it(
    'are all registered with the keys they can ask for',
    () => {
      const unregistered = sites
        .filter((site) => !WRAPPER_CALLEES.has(calleeOf(site.id)))
        .filter((site) => !isWrittenOut(site))
        .filter((site) => !lookupById.has(site.id) && !exemptIds.has(site.id))
        .map(
          (site) =>
            `${site.file}:${site.line} [${site.declaredNamespace}] ${site.id.split('::')[1]}`,
        );

      expect(unregistered).toEqual([]);
    },
    SCAN_TIMEOUT_MS,
  );

  it('are still in the code (no stale registry entry)', () => {
    const stale = [...ALL_LOOKUPS, ...ALL_EXEMPTIONS]
      .map((entry) => entry.id)
      .filter((id) => !siteIds.has(id));

    expect(stale).toEqual([]);
  });

  it('name at least one key and a namespace', () => {
    const incomplete = ALL_LOOKUPS.filter((entry) => {
      const site = sites.find((candidate) => candidate.id === entry.id);
      const known =
        entry.namespaces ?? (site?.declaredNamespace == null ? [] : [site.declaredNamespace]);
      return entry.keys.length === 0 || known.length === 0;
    }).map((entry) => entry.id);

    expect(incomplete).toEqual([]);
  });
});

describe.each(LOCALES)('keys written out in the dynamic calls in %s', (locale) => {
  it('all exist under the namespace the file declares', () => {
    const missing = sites
      .filter(isWrittenOut)
      .flatMap((site) =>
        (site.writtenKeys ?? [])
          .filter((key) => !resolves(locale, site.declaredNamespace ?? '', key))
          .map((key) => `${site.file}:${site.line} ${site.declaredNamespace}.${key}`),
      );

    expect(missing).toEqual([]);
  });
});

describe.each(LOCALES)('keys of the dynamic calls in %s', (locale) => {
  it('all exist under the namespace of their call', () => {
    const missing = ALL_LOOKUPS.flatMap((entry) => {
      const site = sites.find((candidate) => candidate.id === entry.id);
      const namespaces = entry.namespaces ?? [site?.declaredNamespace ?? ''];
      return namespaces.flatMap((namespace) =>
        entry.keys
          .filter((key) => !resolves(locale, namespace, key))
          .map((key) => `${entry.id} -> ${namespace}.${key}`),
      );
    });

    expect(missing).toEqual([]);
  });
});
