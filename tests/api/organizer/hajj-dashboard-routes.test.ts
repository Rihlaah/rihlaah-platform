import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

// Card #683: the organiser Hajj dashboard API. Personal data is never cached, a caller who may not
// see something gets a plain 404, and an unexpected failure never leaks its message.

const mocks = vi.hoisted(() => ({
  getHajjModuleStatus: vi.fn(),
  listHajjDashboardRegistrations: vi.fn(),
  getHajjRegistrationDetail: vi.fn(),
}));

vi.mock('@/lib/services/hajj-dashboard/hajj-dashboard-service', () => mocks);

const { GET: getModule } = await import('@/app/api/organizer/hajj/module/route');
const { GET: getList } = await import('@/app/api/organizer/hajj/registrations/route');
const { GET: getDetail } = await import('@/app/api/organizer/hajj/registrations/[id]/route');

const REGISTRATION_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';

function request(path: string): NextRequest {
  return new NextRequest(`https://platform.test${path}`, {
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-1' },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/organizer/hajj/module', () => {
  it('returns the flag of the current organisation, uncached', async () => {
    mocks.getHajjModuleStatus.mockResolvedValue({ enabled: true });

    const response = await getModule(request('/api/organizer/hajj/module'));

    expect(await response.json()).toEqual({ enabled: true });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.getHajjModuleStatus).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
    });
  });

  it('answers 401 without a session and 403 for a forbidden account', async () => {
    mocks.getHajjModuleStatus.mockRejectedValueOnce(new OrganizerAuthError('x'));
    expect((await getModule(request('/api/organizer/hajj/module'))).status).toBe(401);

    mocks.getHajjModuleStatus.mockRejectedValueOnce(new OrganizerForbiddenError('x'));
    expect((await getModule(request('/api/organizer/hajj/module'))).status).toBe(403);
  });
});

describe('GET /api/organizer/hajj/registrations', () => {
  it('passes season, search and the 1-based page to the service', async () => {
    mocks.listHajjDashboardRegistrations.mockResolvedValue({ rows: [] });

    const response = await getList(
      request('/api/organizer/hajj/registrations?season=hadj-mei-2027&q=aisha&page=2'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.listHajjDashboardRegistrations).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      seasonSlug: 'hadj-mei-2027',
      search: 'aisha',
      page: 2,
      status: null,
      packageReported: null,
      detailsState: null,
    });
  });

  it.each([
    ['no_package', 'no_package'],
    ['nonsense', null],
  ])('passes the status filter %s on as %s', async (given, passed) => {
    mocks.listHajjDashboardRegistrations.mockResolvedValue({ rows: [] });

    await getList(request(`/api/organizer/hajj/registrations?status=${given}`));

    expect(mocks.listHajjDashboardRegistrations).toHaveBeenCalledWith(
      expect.objectContaining({ status: passed }),
    );
  });

  it('defaults to no season, no search and page 1', async () => {
    mocks.listHajjDashboardRegistrations.mockResolvedValue({ rows: [] });

    await getList(request('/api/organizer/hajj/registrations'));

    expect(mocks.listHajjDashboardRegistrations).toHaveBeenCalledWith(
      expect.objectContaining({ seasonSlug: null, search: '', page: 1 }),
    );
  });

  it('answers 404 when the module is off or the season is unknown', async () => {
    mocks.listHajjDashboardRegistrations.mockRejectedValue(new OrganizerNotFoundError('x'));

    const response = await getList(request('/api/organizer/hajj/registrations'));

    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('hides the message of an unexpected failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.listHajjDashboardRegistrations.mockRejectedValue(new Error('relation secret_table'));

    const response = await getList(request('/api/organizer/hajj/registrations'));

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('secret_table');
  });
});

describe('GET /api/organizer/hajj/registrations/[id]', () => {
  const context = { params: Promise.resolve({ id: REGISTRATION_ID }) };

  it('returns the registration, uncached', async () => {
    mocks.getHajjRegistrationDetail.mockResolvedValue({ id: REGISTRATION_ID });

    const response = await getDetail(request('/x'), context);

    expect(await response.json()).toEqual({ id: REGISTRATION_ID });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.getHajjRegistrationDetail).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      registrationId: REGISTRATION_ID,
    });
  });

  it('answers 404 for a registration the caller may not see', async () => {
    mocks.getHajjRegistrationDetail.mockRejectedValue(new OrganizerNotFoundError('x'));

    expect((await getDetail(request('/x'), context)).status).toBe(404);
  });
});
