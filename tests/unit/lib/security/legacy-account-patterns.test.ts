import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

// Card #587 guard: logins are found and created only by the backend function
// provision-account (src/lib/auth/provision-account.ts). These patterns are
// the old account-takeover and fixed-password paths; none may come back.

const SOURCE_ROOT = path.resolve(__dirname, '../../../../src');
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx']);
const PASSWORD_CONTEXT_RADIUS = 3;

function listSourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const fullPath = path.join(directory, entry);
    if (statSync(fullPath).isDirectory()) {
      return listSourceFiles(fullPath);
    }
    return SOURCE_EXTENSIONS.has(path.extname(fullPath)) ? [fullPath] : [];
  });
}

const sources = listSourceFiles(SOURCE_ROOT).map((file) => ({
  file: path.relative(SOURCE_ROOT, file),
  lines: readFileSync(file, 'utf8').split('\n'),
}));

function filesMatching(pattern: RegExp): string[] {
  return sources
    .filter(({ lines }) => lines.some((line) => pattern.test(line)))
    .map(({ file }) => file);
}

function nearPassword(lines: string[], index: number): boolean {
  const from = Math.max(0, index - PASSWORD_CONTEXT_RADIUS);
  const window = lines.slice(from, index + PASSWORD_CONTEXT_RADIUS + 1).join('\n');
  return /password|wachtwoord|\bTemp\$?\{?/i.test(window);
}

describe('card #587: legacy account creation patterns stay out of src/', () => {
  it('scans the source tree', () => {
    expect(sources.length).toBeGreaterThan(100);
  });

  it.each([
    ['the fixed password TempPassword123!', /TempPassword123!/],
    ['auth.admin.createUser', /auth\.admin\.createUser\b/],
    ['auth.admin.listUsers', /auth\.admin\.listUsers\b/],
    ["generateLink({ type: 'magiclink' })", /type:\s*['"]magiclink['"]/],
    ['the removed /api/auth/create-user route', /\/api\/auth\/create-user/],
    ['the removed /api/auth/delete-user route', /\/api\/auth\/delete-user/],
    ['the removed /api/auth/forgot-password route', /\/api\/auth\/forgot-password/],
    ['a GoTrue recovery link generateLink', /\bgenerateLink\b/],
    ['a browser-side auth.updateUser(', /auth\.updateUser\(/],
    ['a browser-side auth.signUp(', /auth\.signUp\(/],
    ['a direct signInWithPassword( (sign in goes through auth-sign-in)', /signInWithPassword\(/],
  ])('finds no %s', (_label, pattern) => {
    expect(filesMatching(pattern)).toEqual([]);
  });

  it('finds no Math.random in a password context', () => {
    const offenders = sources.flatMap(({ file, lines }) =>
      lines
        .map((line, index) => ({ line, index }))
        .filter(({ line, index }) => line.includes('Math.random') && nearPassword(lines, index))
        .map(({ index }) => `${file}:${index + 1}`),
    );

    expect(offenders).toEqual([]);
  });
});
