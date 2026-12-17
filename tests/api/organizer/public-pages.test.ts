import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerAuthError,
  OrganizerForbiddenError,
} from '@/lib/services/organizer/organizer-service-errors';

// Card #756: the organiser dashboard asks one thing: does Rihlaah host public pages for my
// organization? The answer is one boolean for the organization of the session, never cached, and
// carries nothing about the websites behind it.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  arePublicPagesOff: vi.fn(),
}));

vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: mocks.arePublicPagesOff,
}));

const { GET } = await import('@/app/api/organizer/public-pages/route');

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_INTERNAL_SERVER_ERROR = 500;

function callRoute() {
  return GET(
    new NextRequest('https://app.rihlaah.test/api/organizer/public-pages', {
      headers: { authorization: 'Bearer token', 'x-organization-id': 'org-selected' },
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ organizationId: 'org-1' });
  mocks.arePublicPagesOff.mockResolvedValue(false);
});

describe('GET /api/organizer/public-pages', () => {
  it('answers true, uncached, when the public pages are off for the organization', async () => {
    mocks.arePublicPagesOff.mockResolvedValue(true);

    const response = await callRoute();

    expect(response.status).toBe(HTTP_OK);
    expect(await response.json()).toEqual({ publicPagesOff: true });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('answers false when Rihlaah hosts the public pages', async () => {
    const response = await callRoute();

    expect(await response.json()).toEqual({ publicPagesOff: false });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('asks for the organization of the session, as chosen in the header', async () => {
    await callRoute();

    expect(mocks.authenticateOrganizer).toHaveBeenCalledWith('Bearer token', 'org-selected');
    expect(mocks.arePublicPagesOff).toHaveBeenCalledWith('org-1');
  });

  it('answers 401 without a session and 403 for an account without access', async () => {
    mocks.authenticateOrganizer.mockRejectedValueOnce(new OrganizerAuthError('x'));
    expect((await callRoute()).status).toBe(HTTP_UNAUTHORIZED);

    mocks.authenticateOrganizer.mockRejectedValueOnce(new OrganizerForbiddenError('x'));
    expect((await callRoute()).status).toBe(HTTP_FORBIDDEN);
    expect(mocks.arePublicPagesOff).not.toHaveBeenCalled();
  });

  it('answers a generic 500, uncached, without the cause', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.arePublicPagesOff.mockRejectedValue(new Error('connection string leaked'));

    const response = await callRoute();

    expect(response.status).toBe(HTTP_INTERNAL_SERVER_ERROR);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(JSON.stringify(await response.json())).not.toContain('leaked');
  });
});
