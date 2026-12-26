import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendActivationReminders1DayBeforeTrip } from '@/lib/services/cron/activation-reminder-service';
import { sendGuideEmail } from '@/lib/services/guide/guide-email-handler';
import { localizeGuideMessage } from '@/lib/services/guide/guide-messages';
import { sendActivationEmail } from '@/lib/services/pilgrim/pilgrim-account-service';

// Card #819: what each caller of the activation link does for a login of a company's own app: the
// mail goes out in the app's name, and without account pages no mail goes out and staff hear why.

const mocks = vi.hoisted(() => ({
  issueById: vi.fn(),
  issueByAuthUser: vi.fn(),
  findApp: vi.fn(),
  activationMail: vi.fn(),
  guideActivationMail: vi.fn(),
  guideAddedMail: vi.fn(),
  reminderMail: vi.fn(),
  sendAlert: vi.fn(),
  rows: new Map<string, unknown>(),
}));

vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLink: mocks.issueById,
  issueActivationLinkForAuthUser: mocks.issueByAuthUser,
}));
vi.mock('@/lib/repositories/login-app-repository', () => ({ findAppOfLogin: mocks.findApp }));
vi.mock('@/lib/email', () => ({
  sendBrandedActivationEmail: mocks.activationMail,
  sendBrandedGuideActivationEmail: mocks.guideActivationMail,
  sendBrandedGuideAddedEmail: mocks.guideAddedMail,
}));
vi.mock('@/lib/email/account-activation', () => ({
  sendBrandedActivationEmail: mocks.activationMail,
}));
vi.mock('@/lib/email/activation-reminder', () => ({
  sendBrandedActivationReminder: mocks.reminderMail,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: async () => ({ branding: { companyName: 'Demo Travel Reizen' } }),
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => query(mocks.rows.get(table)) }),
}));

/** Every query on a table answers that table's rows, whatever is filtered. */
function query(data: unknown): object {
  const answer = { data: data ?? [], error: null };
  const chain: object = new Proxy(
    {},
    {
      get: (_target, property) =>
        property === 'then'
          ? (resolve: (value: unknown) => unknown) => Promise.resolve(answer).then(resolve)
          : () => chain,
    },
  );
  return chain;
}

const APP = {
  appId: 'demotravel',
  appName: 'Demo Travel',
  accountPagesUrl: 'https://www.demotravel.nl/account',
  androidStoreUrl: null,
  iosStoreUrl: null,
  linkScheme: 'nl.demotravel.app',
  apiHost: null,
};
const ISSUED = { kind: 'issued', link: 'https://x.nl/activeren?token=a', expiresAt: '', app: APP };
const MISSING = { kind: 'account_pages_missing', appId: 'demotravel' };
const GUIDE = {
  organizationId: 'org-1',
  authUserId: 'auth-1',
  email: 'yusuf@example.test',
  firstName: 'Yusuf',
  shouldSendActivation: true,
  appId: 'demotravel',
};
const PILGRIM = {
  userId: 'user-1',
  email: 'samira@example.test',
  firstName: 'Samira',
  tripName: null,
  organizationId: 'org-1',
  branding: { companyName: 'Demo Travel Reizen' } as never,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rows.clear();
  mocks.findApp.mockResolvedValue(APP);
  for (const send of [mocks.guideActivationMail, mocks.guideAddedMail, mocks.reminderMail]) {
    send.mockResolvedValue({ success: true });
  }
});

describe('the begeleider mail of an app login', () => {
  it('hands the app to the activation mail', async () => {
    mocks.issueByAuthUser.mockResolvedValue(ISSUED);

    await sendGuideEmail(GUIDE);

    expect(mocks.guideActivationMail.mock.calls[0][0]).toMatchObject({ app: APP });
  });

  it('mails nothing and tells staff why without account pages', async () => {
    mocks.issueByAuthUser.mockResolvedValue(MISSING);

    const message = await sendGuideEmail(GUIDE);

    expect(message).toContain("geen accountpagina's ingesteld voor deze app");
    expect(mocks.guideActivationMail).not.toHaveBeenCalled();
    expect(mocks.guideAddedMail).not.toHaveBeenCalled();
    const translators = { messages: (key: string) => key, profileErrors: (key: string) => key };
    expect(localizeGuideMessage(message, translators)).toBe('addedWithoutAccountPages');
  });

  it('names the app in the guide-added mail of an activated login', async () => {
    await sendGuideEmail({ ...GUIDE, shouldSendActivation: false });

    expect(mocks.findApp).toHaveBeenCalledWith('auth-1');
    expect(mocks.guideAddedMail.mock.calls[0][0]).toMatchObject({ app: APP });
  });

  it('sends no Rihlaah mail when the app cannot be read', async () => {
    mocks.findApp.mockRejectedValue(new Error('down'));

    await sendGuideEmail({ ...GUIDE, shouldSendActivation: false });

    expect(mocks.guideAddedMail).not.toHaveBeenCalled();
    expect(mocks.sendAlert).toHaveBeenCalledTimes(1);
  });

  it('asks nothing for a Rihlaah login', async () => {
    await sendGuideEmail({ ...GUIDE, appId: 'rihlaah', shouldSendActivation: false });

    expect(mocks.findApp).not.toHaveBeenCalled();
    expect(mocks.guideAddedMail.mock.calls[0][0].app).toBeUndefined();
  });
});

describe('the pilgrim activation mail of an app login', () => {
  it('hands the app to the mail', async () => {
    mocks.issueById.mockResolvedValue(ISSUED);

    await expect(sendActivationEmail(PILGRIM)).resolves.toBe('sent');
    expect(mocks.activationMail.mock.calls[0][0]).toMatchObject({ app: APP });
  });

  it('says that the app has no account pages', async () => {
    mocks.issueById.mockResolvedValue(MISSING);

    await expect(sendActivationEmail(PILGRIM)).resolves.toBe('no_account_pages');
    expect(mocks.activationMail).not.toHaveBeenCalled();
  });
});

describe('the activation reminder of an app login', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
    mocks.rows.set('users', [{ auth_user_id: 'auth-1', login_app_id: 'demotravel' }]);
    mocks.rows.set('bookings', [
      {
        id: 'booking-1',
        organization_id: 'org-1',
        trip: { trip_name: 'Umrah', start_date: '2026-12-15' },
        booking_pilgrims: [
          {
            id: 'bp-1',
            first_name: 'Samira',
            email: 'samira@example.test',
            pilgrim_id: 'p-1',
            pilgrim: { auth_user_id: 'auth-1' },
          },
        ],
      },
    ]);
  });
  afterEach(() => vi.useRealTimers());

  it('opens the own app and names it', async () => {
    await sendActivationReminders1DayBeforeTrip();

    expect(mocks.reminderMail.mock.calls[0][0]).toMatchObject({
      app: APP,
      loginLink: 'nl.demotravel.app://reset-callback/',
    });
  });
});
