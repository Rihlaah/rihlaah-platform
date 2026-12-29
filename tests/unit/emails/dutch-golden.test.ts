import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { render } from '@react-email/render';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { GOLDEN_CASES, loadGoldenSenders, SENDER_LOAD_TIMEOUT_MS } from './golden/golden-cases';

// Card #703: the Dutch e-mails are exactly what they were before translation.
//
// The files in ./golden/dutch (`<case>.html.snap` = what the template renders,
// `<case>.subject.snap` = the subject) were generated from the UNCHANGED
// templates and senders of origin/develop:
//
//   git archive origin/develop src tests tsconfig.json vitest.config.ts package.json | tar -x -C <dir>
//   (link node_modules, copy this file and ./golden/golden-cases.ts into <dir>/tests/unit/emails)
//   WRITE_DUTCH_GOLDEN=<dir>/tests/unit/emails/golden/dutch pnpm vitest run tests/unit/emails/dutch-golden.test.ts
//
// The Hajj cases were written again for card #764, which gave those mails new texts.
//
// The "Geen spam" line in the footer was added to the captured files afterwards; nothing else was.
//
// Two differences are normalised, and only these:
//  - React puts `<!-- -->` between two text nodes in the server output. A
//    translated sentence is one text node, so the marker disappears. It is
//    invisible and does not change what a mail client shows.
//  - `<html lang>`: react-email defaults to "en", so every Dutch mail said
//    lang="en". The mails now say their real language (nl, en, ar).

const sendMock = vi.hoisted(() => vi.fn());
const GOLDEN_DIRECTORY = path.resolve(__dirname, 'golden/dutch');
const WRITE_TARGET = process.env.WRITE_DUTCH_GOLDEN;

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: sendMock } },
  logEmailToDB: vi.fn(),
}));
// No look of its own (the Celebrity one speaks with "je": hajj-mail-voice.test.ts).
vi.mock('@/lib/repositories/hajj-season-repository', () => ({
  findHajjOrganizationSettings: async () => null,
}));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: async () => 'nl',
}));

const FIXED_NOW = new Date('2026-12-14T10:00:00Z');

export function normalizeGoldenHtml(html: string): string {
  return html
    .replace(/<!-- -->/g, '')
    .replace(/^(<!DOCTYPE[^>]*><html dir="ltr" lang=")(?:en|nl)(")/, '$1nl$2');
}

const CONTEXT_LENGTH = 160;

function firstDifference(actual: string, expected: string): string {
  let index = 0;
  while (index < actual.length && actual[index] === expected[index]) {
    index += 1;
  }
  const start = Math.max(0, index - CONTEXT_LENGTH / 2);
  return [
    `first difference at character ${index}:`,
    `  now:    ${actual.slice(start, start + CONTEXT_LENGTH)}`,
    `  golden: ${expected.slice(start, start + CONTEXT_LENGTH)}`,
  ].join('\n');
}

async function capturedMail(send: () => Promise<unknown>) {
  sendMock.mockReset().mockResolvedValue({ data: { id: 'mail-1' }, error: null });
  await send();
  const payload = sendMock.mock.calls[0]?.[0] as {
    subject: string;
    html?: string;
    react?: React.ReactElement;
  };
  const html = payload.html ?? (await render(payload.react as React.ReactElement));
  return { subject: payload.subject, html };
}

beforeAll(loadGoldenSenders, SENDER_LOAD_TIMEOUT_MS);

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.test');
  vi.stubEnv('EMAIL_ASSETS_BASE_URL', 'https://assets.rihlaah.test/email-assets');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('Dutch e-mails stay as they were', () => {
  it.each(GOLDEN_CASES)('$name', async ({ name, send }) => {
    const { subject, html } = await capturedMail(send);

    if (WRITE_TARGET) {
      mkdirSync(WRITE_TARGET, { recursive: true });
      writeFileSync(path.join(WRITE_TARGET, `${name}.subject.snap`), subject);
      writeFileSync(path.join(WRITE_TARGET, `${name}.html.snap`), html);
      return;
    }

    const goldenSubject = readFileSync(path.join(GOLDEN_DIRECTORY, `${name}.subject.snap`), 'utf8');
    const goldenHtml = readFileSync(path.join(GOLDEN_DIRECTORY, `${name}.html.snap`), 'utf8');
    expect(subject).toBe(goldenSubject);
    const actual = normalizeGoldenHtml(html);
    const expected = normalizeGoldenHtml(goldenHtml);
    expect(actual === expected ? 'identical' : firstDifference(actual, expected)).toBe('identical');
  });
});
