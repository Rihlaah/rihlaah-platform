import { render } from '@react-email/render';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { withApiHost } from '@/lib/email/image-host';

import { loadGoldenSenders, SENDER_LOAD_TIMEOUT_MS } from './golden/golden-cases';

import type { AppOfLogin } from '@/lib/types/app-of-login';

// Card #819: the mails of a login of a company's own app name that app, show only its store links
// and load their pictures from its own API host. Rihlaah logins: dutch-golden.test.ts.

const sendMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: sendMock } },
  logEmailToDB: vi.fn(),
}));
vi.mock('@/lib/repositories/hajj-season-repository', () => ({
  findHajjOrganizationSettings: async () => null,
}));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: async () => 'nl',
}));

const ANDROID = 'https://play.google.com/store/apps/details?id=nl.demotravel.app';
const IOS = 'https://apps.apple.com/nl/app/demo-travel/id1';
const LINK = 'https://www.demotravel.nl/account/activeren?token=abc';
const ASSETS = 'https://xyz.supabase.co/storage/v1/object/public/email-assets';
const LOGO = 'https://xyz.supabase.co/storage/v1/object/public/organization-logos/o/logo.png';

const APP: AppOfLogin = {
  appId: 'demotravel',
  appName: 'Demo Travel',
  accountPagesUrl: 'https://www.demotravel.nl/account',
  androidStoreUrl: ANDROID,
  iosStoreUrl: IOS,
  linkScheme: 'nl.demotravel.app',
  apiHost: 'api.demotravel.nl',
};
const WITHOUT_STORES: AppOfLogin = {
  ...APP,
  androidStoreUrl: null,
  iosStoreUrl: null,
  apiHost: null,
};

const BRANDING = {
  logoUrl: LOGO,
  headerBackgroundColor: '#1F4E79',
  buttonColor: '#F4B201',
  companyName: 'Demo Travel Reizen',
  companyEmail: 'info@demotravel.nl',
  companyPhone: '',
};

async function sentMail(send: () => Promise<unknown>) {
  sendMock.mockReset().mockResolvedValue({ data: { id: 'mail-1' }, error: null });
  await send();
  const payload = sendMock.mock.calls[0][0] as {
    subject: string;
    from: string;
    react: React.ReactElement;
  };
  const html = (await render(payload.react)).replace(/<!-- -->/g, '');
  return { subject: payload.subject, from: payload.from, html };
}

function activation(app: AppOfLogin, extra: Record<string, unknown> = {}) {
  return sentMail(async () => {
    const { sendBrandedActivationEmail } = await import('@/lib/email/account-activation');
    return sendBrandedActivationEmail({
      to: 'samira@example.test',
      firstName: 'Samira',
      activationLink: LINK,
      branding: BRANDING,
      organizationId: 'org-1',
      isOrganizer: false,
      app,
      ...extra,
    });
  });
}

function guideActivation(app: AppOfLogin) {
  return sentMail(async () => {
    const { sendBrandedGuideActivationEmail } = await import('@/lib/email/guide-activation');
    return sendBrandedGuideActivationEmail({
      to: 'yusuf@example.test',
      firstName: 'Yusuf',
      activationLink: LINK,
      branding: BRANDING,
      organizationId: 'org-1',
      app,
    });
  });
}

function guideAdded(app: AppOfLogin) {
  return sentMail(async () => {
    const { sendBrandedGuideAddedEmail } = await import('@/lib/email/guide-added');
    return sendBrandedGuideAddedEmail({
      to: 'yusuf@example.test',
      firstName: 'Yusuf',
      organizationName: 'Demo Travel Reizen',
      branding: BRANDING,
      organizationId: 'org-1',
      app,
    });
  });
}

function reminder(app: AppOfLogin) {
  return sentMail(async () => {
    const { sendBrandedActivationReminder } = await import('@/lib/email/activation-reminder');
    return sendBrandedActivationReminder({
      to: 'samira@example.test',
      firstName: 'Samira',
      tripName: 'Umrah 2027',
      loginLink: 'nl.demotravel.app://reset-callback/',
      daysUntilTrip: 5,
      branding: BRANDING,
      organizationId: 'org-1',
      app,
    });
  });
}

const MAILS = [
  ['activation', (app: AppOfLogin) => activation(app)],
  ['activation with a trip', (app: AppOfLogin) => activation(app, { tripName: 'Umrah 2027' })],
  ['guide activation', guideActivation],
  ['guide added', guideAdded],
  ['activation reminder', reminder],
] as const;

beforeAll(loadGoldenSenders, SENDER_LOAD_TIMEOUT_MS);

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.test');
  vi.stubEnv('EMAIL_ASSETS_BASE_URL', ASSETS);
});

afterEach(() => vi.unstubAllEnvs());

describe.each(MAILS)('the %s mail of an app login', (_name, mail) => {
  it('never names, shows or links Rihlaah', async () => {
    for (const app of [APP, WITHOUT_STORES]) {
      const { subject, html } = await mail(app);
      const visible = html.replace(/(account|bookings)@mail\.rihlaah\.com/g, '');

      expect(subject).not.toContain('Rihlaah');
      expect(visible).not.toMatch(/Rihlaah app|com\.rihlaah|rihlaah\/id|r-logo|-qr\.png/);
      expect(visible).not.toContain('app.rihlaah');
    }
  });

  it('loads its pictures from the API host of the app', async () => {
    const { html } = await mail(APP);

    expect(html).not.toContain('supabase.co');
    expect(html).toContain('https://api.demotravel.nl/storage/v1/object/public/');
  });
});

describe('store links of an app', () => {
  it('shows a badge per link and the name of the app', async () => {
    const { subject, html } = await activation(APP);

    expect(subject).toBe('Activeer je Demo Travel account');
    expect(html).toContain(IOS);
    expect(html).toContain(ANDROID);
    expect(html).toContain('Download de Demo Travel app');
    expect(html).toContain('app-store-badge.png');
    expect(html).toContain('google-play-badge.png');
  });

  it('shows only the badge it has a link for', async () => {
    const { html } = await activation({ ...APP, iosStoreUrl: null });

    expect(html).not.toContain('app-store-badge.png');
    expect(html).toContain('google-play-badge.png');
  });

  it('drops the block, and the words about its buttons, without any link', async () => {
    const { html } = await activation(WITHOUT_STORES);

    expect(html).not.toContain('badge.png');
    expect(html).not.toContain('knoppen hieronder');
    expect(html).toContain('Demo Travel app');
  });
});

describe('an app login is never a platform organizer', () => {
  it('writes the app activation even when nobody said who the reader is', async () => {
    const { html } = await guideActivation(APP);

    expect(html).not.toContain('toegang hebt tot het platform');
    expect(html).toContain('Demo Travel Reizen');
  });

  it('opens the app from the guide-added mail, not the platform', async () => {
    const { html } = await guideAdded(APP);

    expect(html).toContain('href="nl.demotravel.app://reset-callback/"');
    expect(html).not.toContain('/login');
  });
});

describe('withApiHost', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://xyz.supabase.co');
    vi.stubEnv('EMAIL_ASSETS_BASE_URL', 'https://assets.rihlaah.test/storage/v1/object/public/e');
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    [LOGO, 'https://api.demotravel.nl/storage/v1/object/public/organization-logos/o/logo.png'],
    ['https://api.rihlaah.com/storage/v1/a.png', 'https://api.demotravel.nl/storage/v1/a.png'],
    ['https://cdn.example.com/storage/v1/a.png', 'https://cdn.example.com/storage/v1/a.png'],
    // Only this project's pictures: another project's would be a broken link on our API host.
    ['https://other.supabase.co/storage/v1/a.png', 'https://other.supabase.co/storage/v1/a.png'],
    ['https://assets.rihlaah.test/storage/v1/a.png', 'https://api.demotravel.nl/storage/v1/a.png'],
    ['https://xyz.supabase.co/functions/v1/a', 'https://xyz.supabase.co/functions/v1/a'],
    ['', ''],
  ])('%s becomes %s', (url, expected) => {
    expect(withApiHost(url, 'api.demotravel.nl')).toBe(expected);
  });

  it('leaves everything alone without an API host', () => {
    expect(withApiHost(LOGO, null)).toBe(LOGO);
  });
});

// Card #819: the whole mail as it is today, so that a change to it is seen.
describe.each([
  ['with-stores', APP],
  ['without-stores', WITHOUT_STORES],
])('golden mails of an app login %s', (variant, app) => {
  it.each(MAILS)('%s', async (name, mail) => {
    const { subject, from, html } = await mail(app);
    const file = `./golden/app/${name.replaceAll(' ', '-')}-${variant}.snap`;

    await expect(`${from}\n${subject}\n${html}\n`).toMatchFileSnapshot(file);
  });
});
