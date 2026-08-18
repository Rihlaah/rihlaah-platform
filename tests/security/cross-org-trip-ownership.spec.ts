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
  { method: 'get', path: `/api/trips/${ORG_A.tripId}/dashboard` },
  { method: 'get', path: `/api/trips/${ORG_A.tripId}/groups` },
  { method: 'get', path: `/api/trips/${ORG_A.tripId}/medical-needs` },
  { method: 'get', path: `/api/trips/${ORG_A.tripId}/room-occupancy` },
  { method: 'get', path: `/api/trips/${ORG_A.tripId}/schedule` },
  {
    method: 'post',
    path: `/api/trips/${ORG_A.tripId}/schedule`,
    body: { name: 'x', date: '2026-01-01' },
  },
  { method: 'post', path: `/api/trips/${ORG_A.tripId}/reconcile-pilgrims` },
  { method: 'post', path: `/api/trips/${ORG_A.tripId}/refresh-groups` },
  {
    method: 'put',
    path: `/api/trips/${ORG_A.tripId}/schedule/${ORG_A.activityId}`,
    body: { name: 'x' },
  },
  { method: 'delete', path: `/api/trips/${ORG_A.tripId}/schedule/${ORG_A.activityId}` },
];

test.describe('cross-org trip-ownership guard', () => {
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

  test('post /api/upload/trip-header-image is denied for a foreign org', async ({
    page,
    request,
  }) => {
    const cookie = await cookieHeader(page);
    const route: GuardedRoute = {
      method: 'post',
      path: '/api/upload/trip-header-image',
      form: {
        tripId: ORG_A.tripId,
        file: { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('fake-png-bytes') },
      },
    };
    const status = await callRoute(request, route, cookie);
    expect(DENIED_STATUSES, `post /api/upload/trip-header-image got ${status}`).toContain(status);
  });
});
