import { readFileSync } from 'node:fs';
import path from 'node:path';

import { render } from '@react-email/render';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  GOLDEN_CASES,
  loadGoldenSenders,
  ORGANIZATION_ID,
  SENDER_LOAD_TIMEOUT_MS,
} from '../../emails/golden/golden-cases';

// Card #703: every sender writes its mail in the language of its recipient:
// it asks the recipient-locale repository for this recipient in this
// organisation, renders subject and body in that language, and stores the
// language in mail_logs.locale. The repository itself (chosen language ->
// last resolved -> organisation default -> English, and what happens when the
// lookup fails) is tested in recipient-locale-repository.test.ts.

const sendMock = vi.hoisted(() => vi.fn());
const logMock = vi.hoisted(() => vi.fn());
const localeMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: sendMock } },
  logEmailToDB: logMock,
}));
// No look of its own (the Celebrity one speaks with "je": hajj-mail-voice.test.ts).
vi.mock('@/lib/repositories/hajj-season-repository', () => ({
  findHajjOrganizationSettings: async () => null,
}));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: localeMock,
}));

// The payment receipt is logged by its service (internal-payment-receipt-service);
// the legacy booking confirmation never logged.
const NOT_LOGGED_BY_SENDER = [
  'account-activation-legacy',
  'payment-receipt',
  'booking-confirmation-legacy',
  'invoice-legacy',
];

function expectedLoggedLocales(name: string, locale: string): string[] {
  return NOT_LOGGED_BY_SENDER.some((prefix) => name.startsWith(prefix)) ? [] : [locale];
}

function loggedLocales(): string[] {
  return [...new Set(logMock.mock.calls.map(([entry]) => entry.locale as string))];
}

const GOLDEN_DIRECTORY = path.resolve(__dirname, '../../emails/golden/dutch');

function dutchSubject(name: string): string {
  return readFileSync(path.join(GOLDEN_DIRECTORY, `${name}.subject.snap`), 'utf8');
}

async function capture(send: () => Promise<unknown>) {
  sendMock.mockReset().mockResolvedValue({ data: { id: 'mail-1' }, error: null });
  logMock.mockReset();
  await send();
  const payload = sendMock.mock.calls[0][0] as {
    subject: string;
    html?: string;
    react?: React.ReactElement;
    to: string[];
  };
  return { payload, html: payload.html ?? (await render(payload.react as React.ReactElement)) };
}

beforeAll(loadGoldenSenders, SENDER_LOAD_TIMEOUT_MS);

beforeEach(() => {
  localeMock.mockReset();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
});

describe.each(GOLDEN_CASES)('sender of $name', ({ name, send }) => {
  it('asks the language of this recipient in this organisation', async () => {
    localeMock.mockResolvedValue('nl');

    const { payload } = await capture(send);

    expect(localeMock).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: ORGANIZATION_ID, email: payload.to[0] }),
    );
  });

  it('writes an English recipient an English mail and logs the language', async () => {
    localeMock.mockResolvedValue('en');

    const { payload, html } = await capture(send);

    expect(html).toContain('lang="en"');
    expect(html).not.toContain('dir="rtl"');
    expect(payload.subject).not.toBe(dutchSubject(name));
    expect(loggedLocales()).toEqual(expectedLoggedLocales(name, 'en'));
  });

  it('writes an Arabic recipient an Arabic right-to-left mail and logs the language', async () => {
    localeMock.mockResolvedValue('ar');

    const { payload, html } = await capture(send);

    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
    expect(payload.subject).not.toBe(dutchSubject(name));
    expect(loggedLocales()).toEqual(expectedLoggedLocales(name, 'ar'));
  });

  it('keeps the Dutch mail for a Dutch recipient and logs nl', async () => {
    localeMock.mockResolvedValue('nl');

    const { payload } = await capture(send);

    expect(payload.subject).toBe(dutchSubject(name));
    expect(loggedLocales()).toEqual(expectedLoggedLocales(name, 'nl'));
  });
});
