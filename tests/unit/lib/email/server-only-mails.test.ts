import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, it } from 'vitest';

// `'use server'` turns every export of a file into an endpoint anyone may call. A mail function
// takes its recipient, link and sender name from the caller, so it must never be one.

const MAIL_FOLDER = path.resolve('src/lib/email');
const SERVER_ACTION_MARKER = /^\s*['"]use server['"]/m;

const mailFiles = readdirSync(MAIL_FOLDER, { recursive: true, encoding: 'utf8' }).filter((file) =>
  /\.tsx?$/.test(file),
);
const sourceOf = (file: string) => readFileSync(path.join(MAIL_FOLDER, file), 'utf8');

it('finds the mail files', () => {
  expect(mailFiles).toContain('account-activation.ts');
});

it('has no mail function that can be called from outside', () => {
  expect(mailFiles.filter((file) => SERVER_ACTION_MARKER.test(sourceOf(file)))).toEqual([]);
});
