import { render } from '@react-email/render';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  GOLDEN_CASES,
  loadGoldenSenders,
  SENDER_LOAD_TIMEOUT_MS,
} from '../../emails/golden/golden-cases';

// Card #764: every Dutch Hajj mail says "je", the shared layout included, and speaks as the
// organisation itself: its name is the sender, never somebody else.

const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: mocks.send } },
  logEmailToDB: vi.fn(),
}));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: async () => 'nl',
}));

const FORMAL = /\b(?:u|uw|uzelf)\b/i;
const CASES = GOLDEN_CASES.filter(({ name }) => name.startsWith('hajj-'));

const textOf = (html: string) =>
  html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<[^>]+>/g, ' ');

beforeAll(loadGoldenSenders, SENDER_LOAD_TIMEOUT_MS);
beforeEach(() => {
  mocks.send.mockReset().mockResolvedValue({ data: { id: 'mail-1' }, error: null });
});

const HAJJ_MAIL_COUNT = 7;

describe('the voice of the Hajj mails', () => {
  it('covers every Hajj mail', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(HAJJ_MAIL_COUNT);
  });

  it.each(CASES)('$name says "je" in the subject and the whole mail', async ({ send }) => {
    await send();
    const { subject, react } = mocks.send.mock.calls[0]![0] as {
      subject: string;
      react: React.ReactElement;
    };
    const text = textOf(await render(react));
    expect(subject).not.toMatch(FORMAL);
    expect(text).toMatch(/\bje\b/i);
    expect(text).not.toMatch(FORMAL);
    expect(text).not.toMatch(/\{\w+\}/);
  });
});
