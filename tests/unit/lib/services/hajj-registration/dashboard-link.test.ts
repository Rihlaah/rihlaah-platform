import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildHajjMailLinks } from '@/lib/services/hajj-registration/public-links';

vi.mock('server-only', () => ({}));

// Card #683: the organisation mail and alert link to the registration page of the dashboard.

const REGISTRATION_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const APP_URL = 'https://app.rihlaah.com';
const DASHBOARD_PATH = `/dashboard/organisator/hadj/registraties/${REGISTRATION_ID}`;

describe('buildHajjMailLinks', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', APP_URL);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('links the mail and the alert to the dashboard page of the registration', () => {
    const links = buildHajjMailLinks({
      headers: new Headers(),
      orgSlug: 'org',
      seasonSlug: 'hadj-mei-2027',
      registrationId: REGISTRATION_ID,
    });

    expect(links.dashboardPath).toBe(DASHBOARD_PATH);
    expect(links.dashboardUrl).toBe(`${APP_URL}${DASHBOARD_PATH}`);
    expect(links.seasonUrl).toContain('hadj-mei-2027');
  });

  it('puts the dashboard link on the app host, never on a host from the request', () => {
    const links = buildHajjMailLinks({
      headers: new Headers({ host: 'evil.example' }),
      orgSlug: 'org',
      seasonSlug: 'hadj-mei-2027',
      registrationId: REGISTRATION_ID,
    });

    expect(links.dashboardUrl).toBe(`${APP_URL}${DASHBOARD_PATH}`);
  });
});
