import { readFileSync } from 'node:fs';
import path from 'node:path';

import { render } from '@react-email/render';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { INFORMAL_HAJJ_MAIL_KEYS, informalHajjMailCopyOf } from '@/lib/email/hajj-informal-copy';
import dutchEmailCatalog from '@/lib/i18n/messages/nl/email.json';

import {
  GOLDEN_CASES,
  loadGoldenSenders,
  SENDER_LOAD_TIMEOUT_MS,
} from '../../emails/golden/golden-cases';

// The customer mails of the Hajj module speak like the organisation's Hajj page: "je" for the
// Celebrity look, in Dutch only. Every other organisation keeps the "u" of the golden files.

const mocks = vi.hoisted(() => ({ send: vi.fn(), locale: vi.fn(), settings: vi.fn() }));
vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: mocks.send } },
  logEmailToDB: vi.fn(),
}));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: mocks.locale,
}));
vi.mock('@/lib/repositories/hajj-season-repository', () => ({
  findHajjOrganizationSettings: mocks.settings,
}));

const FORMAL = /\b(?:u|uw|uzelf)\b/i;
const NAMES = [
  'hajj-registration-confirmation',
  'hajj-allocation',
  'hajj-package-request',
  'hajj-package-reminder',
  'hajj-details-request',
  'hajj-details-reminder',
];
const CASES = GOLDEN_CASES.filter(({ name }) => NAMES.includes(name));
const GOLDEN_DIRECTORY = path.resolve(__dirname, '../../emails/golden/dutch');
const goldenSubject = (name: string) =>
  readFileSync(path.join(GOLDEN_DIRECTORY, `${name}.subject.snap`), 'utf8');

async function sent(send: () => Promise<unknown>) {
  mocks.send.mockReset().mockResolvedValue({ data: { id: 'mail-1' }, error: null });
  await send();
  const { subject, react } = mocks.send.mock.calls[0]![0] as {
    subject: string;
    react: React.ReactElement;
  };
  return { subject, html: await render(react) };
}

const textOf = (html: string) =>
  html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<[^>]+>/g, ' ');

beforeAll(loadGoldenSenders, SENDER_LOAD_TIMEOUT_MS);
beforeEach(() => {
  mocks.locale.mockReset().mockResolvedValue('nl');
  mocks.settings.mockReset().mockResolvedValue({ checkout_template: 'celebrity-holidays-hajj' });
});

describe.each(CASES)('the voice of $name', ({ name, send }) => {
  it('is "je" on the Celebrity look, in the subject and the whole mail', async () => {
    const { subject, html } = await sent(send);
    expect(subject).toMatch(/\bje\b/i);
    expect(subject).not.toMatch(FORMAL);
    expect(textOf(html)).toMatch(/\bje\b/i);
    expect(textOf(html)).not.toMatch(FORMAL);
    expect(textOf(html)).not.toMatch(/\{\w+\}/);
  });

  it.each([
    ['the basic look', async () => ({ checkout_template: 'basic' })],
    ['the Demo Travel look', async () => ({ checkout_template: 'demo-travel' })],
    ['no settings', async () => null],
    [
      'a failed lookup',
      async () => {
        throw new Error('offline');
      },
    ],
  ])('stays "u" for %s', async (_label, settings) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.settings.mockImplementation(settings);
    const { subject, html } = await sent(send);
    expect(subject).toBe(goldenSubject(name));
    expect(textOf(html)).toMatch(FORMAL);
    expect(textOf(html)).not.toMatch(/\b(?:je|jouw)\b/i);
  });

  it.each(['en', 'ar'] as const)('%s does not depend on the look', async (locale) => {
    mocks.locale.mockResolvedValue(locale);
    const celebrity = await sent(send);
    mocks.settings.mockResolvedValue({ checkout_template: 'basic' });
    expect(await sent(send)).toEqual(celebrity);
  });
});

describe('the "je" texts of the mails', () => {
  const catalogText = (key: string) =>
    key
      .split('.')
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown>)?.[part],
        dutchEmailCatalog,
      );
  const placeholdersOf = (text: string) =>
    [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();

  it.each(INFORMAL_HAJJ_MAIL_KEYS)('%s replaces a "u" text with the same values', (key) => {
    const formal = catalogText(key) as string;
    expect(formal).toMatch(FORMAL);
    expect(placeholdersOf(informalHajjMailCopyOf(key) ?? '')).toEqual(placeholdersOf(formal));
  });
});
