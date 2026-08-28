import { expect, test } from '@playwright/test';

import { callRoute, cookieHeader, loginAs, ORG_A, ORG_A_ORGANIZER } from './helpers/cross-org';

test.describe('cross-org positive control', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, ORG_A_ORGANIZER);
  });

  test('get /api/trips/{tripId}/dashboard is allowed for its own org', async ({
    page,
    request,
  }) => {
    const cookie = await cookieHeader(page);
    const status = await callRoute(
      request,
      { method: 'get', path: `/api/trips/${ORG_A.tripId}/dashboard` },
      cookie,
    );
    expect(status, `own trip dashboard should be allowed, got ${status}`).toBe(200);
  });

  test('get /api/organisaties/{organizationId} is allowed for its own org', async ({
    page,
    request,
  }) => {
    const cookie = await cookieHeader(page);
    const status = await callRoute(
      request,
      { method: 'get', path: `/api/organisaties/${ORG_A.organizationId}` },
      cookie,
    );
    expect(status, `own organization should be allowed, got ${status}`).toBe(200);
  });
});
