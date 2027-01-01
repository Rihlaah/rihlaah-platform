import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Card #867: nothing the automatic run is built from may know about linked bookings. This walks
 * the imports of the run and reads the source of every module it reaches.
 */

const SOURCE = resolve(process.cwd(), 'src');
const RUN_FOLDER = join(SOURCE, 'lib/services/room-assignment');
const RUN_FILES =
  /^(room-matcher|hotel-run-.+|trip-run-.+|trip-roommates|room-choices|room-assignment-service)\.ts$/;
const IMPORTS = /(?:from|import\()\s*'((?:\.|@\/)[^']+)'/g;
const LINK_TRACES = /booking-links|booking_room_links|room_unlinked/;
/** The run is spread over more files than this; fewer means the file pattern stopped matching. */
const FEWEST_RUN_FILES = 9;

function fileOf(specifier: string, importer: string): string | null {
  const base = specifier.startsWith('@/')
    ? join(SOURCE, specifier.slice(2))
    : resolve(dirname(importer), specifier);
  return [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find(existsSync) ?? null;
}

function importsOf(file: string): string[] {
  const specifiers = [...readFileSync(file, 'utf8').matchAll(IMPORTS)].map((match) => match[1]);
  return specifiers.flatMap((specifier) => fileOf(specifier, file) ?? []);
}

function moduleGraph(entries: string[]): string[] {
  const seen = new Set(entries);
  for (const file of seen) {
    importsOf(file).forEach((imported) => seen.add(imported));
  }
  return [...seen];
}

const entries = readdirSync(RUN_FOLDER)
  .filter((name) => RUN_FILES.test(name))
  .map((name) => join(RUN_FOLDER, name));

describe('the modules of the automatic run', () => {
  const graph = moduleGraph(entries).map((file) => relative(SOURCE, file));

  it('are really walked, beyond the files the walk starts with', () => {
    expect(entries.length).toBeGreaterThanOrEqual(FEWEST_RUN_FILES);
    expect(graph).toContain('lib/services/room-assignment/upgrade-stay-fetch-service.ts');
  });

  it('never read or import the linked bookings', () => {
    const guilty = graph.filter((file) =>
      LINK_TRACES.test(`${file}\n${readFileSync(join(SOURCE, file), 'utf8')}`),
    );

    expect(guilty).toEqual([]);
  });
});
