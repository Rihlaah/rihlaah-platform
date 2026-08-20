import { expect, test } from '@playwright/test';

import { callRoute, DENIED_STATUSES, ORG_A } from './helpers/cross-org';

import type { GuardedRoute } from './helpers/cross-org';

const ROUTES: GuardedRoute[] = [
  { method: 'patch', path: `/api/pilgrims/${ORG_A.pilgrimId}`, body: { first_name: 'x' } },
  { method: 'get', path: `/api/trips/${ORG_A.tripId}/dashboard` },
  { method: 'get', path: `/api/accommodations/${ORG_A.accommodationId}/room-assignments` },
  { method: 'post', path: '/api/auth/create-user', body: { email: 'x@example.com' } },
  { method: 'post', path: '/api/auth/send-organizer-activation', body: {} },
  { method: 'delete', path: '/api/auth/delete-user', body: { userId: ORG_A.organizerUserId } },
];

test.describe('cross-org unauthenticated access', () => {
  for (const route of ROUTES) {
    test(`${route.method} ${route.path} is denied with no session`, async ({ request }) => {
      const status = await callRoute(request, route, '');
      expect(DENIED_STATUSES, `${route.method} ${route.path} got ${status}`).toContain(status);
    });
  }

  test('post /api/upload/note-attachment is denied with no session', async ({ request }) => {
    const route: GuardedRoute = {
      method: 'post',
      path: '/api/upload/note-attachment',
      form: {
        file: { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') },
      },
    };
    const status = await callRoute(request, route, '');
    expect(DENIED_STATUSES, `post /api/upload/note-attachment got ${status}`).toContain(status);
  });
});
