import { expect, test } from '@playwright/test';

import {
  callRoute,
  cookieHeader,
  DENIED_STATUSES,
  loginAs,
  ORG_A,
  ORG_B_ORGANIZER,
} from './helpers/cross-org';

import type { GuardedRoute } from './helpers/cross-org';

const ROUTES: GuardedRoute[] = [
  { method: 'get', path: `/api/accommodations/${ORG_A.accommodationId}/room-assignments` },
  { method: 'get', path: `/api/accommodations/${ORG_A.accommodationId}/room-availability` },
  { method: 'get', path: `/api/accommodations/${ORG_A.accommodationId}/room-type-counts` },
  { method: 'get', path: `/api/accommodations/${ORG_A.accommodationId}/unassigned-reasons` },
];

test.describe('cross-org accommodation-ownership guard', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, ORG_B_ORGANIZER);
  });

  for (const route of ROUTES) {
    test(`${route.method} ${route.path} is denied for a foreign org`, async ({ page, request }) => {
      const cookie = await cookieHeader(page);
      const status = await callRoute(request, route, cookie);
      expect(DENIED_STATUSES, `${route.method} ${route.path} got ${status}`).toContain(status);
    });
  }
});
