import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

// The web app deploys together with the backend, so it always reads the newest `public` schema.
// Only mobile pins an app contract (schema app_vN). These checks keep it that way, and ban the
// embed that broke /reizen when schema app_v1 arrived: a many-to-many embed (guides!group_guides)
// finds one path per group_guides relation, also the app_vN views, and PostgREST answers 300
// (PGRST201). Embed through the join table instead: group_guides(guide:guides(...)).

const SOURCE_ROOT = join(__dirname, '../../../../src');
const JOIN_TABLE_HINT =
  /\b[a-z_]+!(?:group_guides|dua_tag_links|dua_list_items|checklist_checks|discount_code_trips|room_guide_assignments)\b/;
const CONTRACT_PIN =
  /\.schema\(\s*['"`]app_v\d|db:\s*\{\s*schema:\s*['"`]app_v\d|x-app-contract|(?:Accept|Content)-Profile/i;
const LEGACY_GROUP_GUIDE =
  /groups_guide_id_fkey|from\(\s*['"`]groups['"`]\s*\)\s*\.select\(\s*['"`][^'"`(]*\bguide_id\b/;

function sourceFiles(): string[] {
  return readdirSync(SOURCE_ROOT, { recursive: true, withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name),
    )
    .map((entry) => join(entry.parentPath, entry.name));
}

// Comments may name the banned forms to explain them.
function codeOf(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

function filesMatching(pattern: RegExp): string[] {
  return sourceFiles()
    .filter((file) => pattern.test(codeOf(file)))
    .map((file) => relative(SOURCE_ROOT, file));
}

describe('PostgREST selects of the web app', () => {
  it('finds the source files', () => {
    expect(sourceFiles().length).toBeGreaterThan(100);
  });

  it('recognises the embed that broke the trips page', () => {
    expect('groups(id, guides:guides!group_guides(id))').toMatch(JOIN_TABLE_HINT);
    expect('group_guides(guide:guides(id))').not.toMatch(JOIN_TABLE_HINT);
    // Card #680: the guides of a room embed through room_guide_assignments, never guides!room_guide_assignments.
    expect('room_availability(guides:guides!room_guide_assignments(id))').toMatch(JOIN_TABLE_HINT);
    expect('guide_assignments:room_guide_assignments(id, guide:guides(id))').not.toMatch(
      JOIN_TABLE_HINT,
    );
  });

  it('never embed many-to-many through a join table', () => {
    expect(filesMatching(JOIN_TABLE_HINT)).toEqual([]);
  });

  it('read the newest public schema, never a pinned app contract', () => {
    expect(filesMatching(CONTRACT_PIN)).toEqual([]);
  });

  it('never read the legacy groups.guide_id column', () => {
    expect(filesMatching(LEGACY_GROUP_GUIDE)).toEqual([]);
  });
});
