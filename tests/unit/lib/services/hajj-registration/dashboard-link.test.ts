import { describe, expect, it, vi } from 'vitest';

import {
  buildHajjMailLinks,
  HAJJ_REGISTRATION_DASHBOARD_AVAILABLE,
  hajjRegistrationDashboardLinkPath,
} from '@/lib/services/hajj-registration/public-links';

vi.mock('server-only', () => ({}));

// Card #683: the organisation mail and alert link to the dashboard only when its page exists.

const REGISTRATION_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';

describe('hajjRegistrationDashboardLinkPath', () => {
  it('is null while the dashboard is not available', () => {
    expect(hajjRegistrationDashboardLinkPath(REGISTRATION_ID, false)).toBeNull();
  });

  it('is the registration path when the dashboard is available', () => {
    expect(hajjRegistrationDashboardLinkPath(REGISTRATION_ID, true)).toBe(
      `/dashboard/organisator/hadj/registraties/${REGISTRATION_ID}`,
    );
  });
});

describe('buildHajjMailLinks', () => {
  it('follows the switch: no dashboard links while it is off', () => {
    const links = buildHajjMailLinks({
      headers: new Headers(),
      orgSlug: 'org',
      seasonSlug: 'hadj-mei-2027',
      registrationId: REGISTRATION_ID,
    });

    expect(HAJJ_REGISTRATION_DASHBOARD_AVAILABLE).toBe(false);
    expect(links.dashboardUrl).toBeNull();
    expect(links.dashboardPath).toBeNull();
    expect(links.seasonUrl).toContain('hadj-mei-2027');
  });
});
