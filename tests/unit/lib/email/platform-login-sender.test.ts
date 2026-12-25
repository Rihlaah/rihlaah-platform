import { render } from '@react-email/render';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { loadGoldenSenders, SENDER_LOAD_TIMEOUT_MS } from '../../emails/golden/golden-cases';

// Card #819 (sender rule): an account mail to a platform login (organizer, marketer) comes from
// Rihlaah's domain, in Rihlaah's style and links the platform, also when the company has its own
// sender. Everyone else keeps the company's sender.

const mocks = vi.hoisted(() => ({
  rihlaahSend: vi.fn(),
  ownSend: vi.fn(),
  getSender: vi.fn(),
}));

vi.mock('resend', () => ({
  Resend: vi.fn(function () {
    return { emails: { send: mocks.ownSend } };
  }),
}));
vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: mocks.rihlaahSend } },
  withLoadTestSuppression: (emails: unknown) => emails,
  logEmailToDB: vi.fn(),
}));
vi.mock('@/lib/email/organization-sender', () => ({ getOrganizationSender: mocks.getSender }));
vi.mock('@/lib/repositories/hajj-season-repository', () => ({
  findHajjOrganizationSettings: async () => null,
}));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: async () => 'nl',
}));

const OWN_SENDER = { apiKey: 're_own', fromAddress: 'info@alnoor.nl', fromName: 'Al Noor' };
const BRANDING = {
  logoUrl: 'https://alnoor.test/logo.png',
  headerBackgroundColor: '#1F4E79',
  buttonColor: '#123456',
  companyName: 'Al Noor Reizen',
  companyEmail: 'info@alnoor.nl',
  companyPhone: '',
};
const LINK = 'https://app.rihlaah.test/activeren?token=abc';
const RECIPIENT = { to: 'sara@example.test', firstName: 'Sara', organizationId: 'org-1' };

type Extra = { platformLogin?: boolean };

const SENDERS = {
  activation: async (extra: Extra) => {
    const { sendBrandedActivationEmail } = await import('@/lib/email/account-activation');
    return sendBrandedActivationEmail({
      ...RECIPIENT,
      tripName: 'Umrah 2027',
      activationLink: LINK,
      branding: BRANDING,
      isOrganizer: false,
      ...extra,
    });
  },
  'guide activation': async (extra: Extra) => {
    const { sendBrandedGuideActivationEmail } = await import('@/lib/email/guide-activation');
    return sendBrandedGuideActivationEmail({
      ...RECIPIENT,
      activationLink: LINK,
      branding: BRANDING,
      ...extra,
    });
  },
  'guide added': async (extra: Extra) => {
    const { sendBrandedGuideAddedEmail } = await import('@/lib/email/guide-added');
    return sendBrandedGuideAddedEmail({
      ...RECIPIENT,
      organizationName: 'Al Noor Reizen',
      branding: BRANDING,
      ...extra,
    });
  },
  'activation reminder': async (extra: Extra) => {
    const { sendBrandedActivationReminder } = await import('@/lib/email/activation-reminder');
    return sendBrandedActivationReminder({
      ...RECIPIENT,
      tripName: 'Umrah 2027',
      loginLink: 'https://app.rihlaah.test/login',
      daysUntilTrip: 2,
      branding: BRANDING,
      ...extra,
    });
  },
};

const CASES = [
  ['activation', LINK],
  ['guide activation', LINK],
  ['guide added', 'https://app.rihlaah.test/login'],
  ['activation reminder', 'https://app.rihlaah.test/login'],
] as const;

beforeAll(loadGoldenSenders, SENDER_LOAD_TIMEOUT_MS);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSender.mockResolvedValue(OWN_SENDER);
  mocks.rihlaahSend.mockResolvedValue({ data: { id: 'r' }, error: null });
  mocks.ownSend.mockResolvedValue({ data: { id: 'o' }, error: null });
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.test');
});

afterEach(() => vi.unstubAllEnvs());

describe.each(CASES)('the %s mail', (name, link) => {
  it('goes to a platform login from Rihlaah, in its style, with a platform link', async () => {
    await SENDERS[name]({ platformLogin: true });

    expect(mocks.ownSend).not.toHaveBeenCalled();
    const payload = mocks.rihlaahSend.mock.calls[0][0];
    expect(payload.from).toBe('Rihlaah <account@mail.rihlaah.com>');
    expect(payload.replyTo).toBe('info@rihlaah.com');
    const html = await render(payload.react);
    expect(html).toContain(link);
    expect(html).not.toContain('alnoor.test/logo.png');
    expect(html).not.toContain('#123456');
  });

  it("keeps the company's own sender for everyone else", async () => {
    await SENDERS[name]({});

    expect(mocks.rihlaahSend).not.toHaveBeenCalled();
    expect(mocks.ownSend.mock.calls[0][0].from).toBe('Al Noor <info@alnoor.nl>');
  });

  it('names a company without its own sender on the account address', async () => {
    mocks.getSender.mockResolvedValue(null);

    await SENDERS[name]({});

    expect(mocks.rihlaahSend.mock.calls[0][0].from).toBe(
      'Al Noor Reizen <account@mail.rihlaah.com>',
    );
  });
});
