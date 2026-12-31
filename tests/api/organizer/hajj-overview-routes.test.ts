import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { HajjOverviewRejectedError } from '@/lib/services/hajj-overview-editor/overview-editor-errors';
import { HajjPackagePermissionError } from '@/lib/services/hajj-packages/hajj-package-errors';
import {
  OrganizerAuthError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

// The organiser's API for the overview of one package: uncached, one message per field, and no
// word about what went wrong inside.

const SEASON_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const PACKAGE_ID = '1a2b3c4d-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const URL = `https://platform.test/api/organizer/hajj/seasons/${SEASON_ID}/packages/${PACKAGE_ID}/overview`;
const CONTEXT = { params: Promise.resolve({ id: SEASON_ID, packageId: PACKAGE_ID }) };
const CALLER = { authHeader: 'Bearer token', organizationId: 'org-1' };
const TARGET = { ...CALLER, seasonId: SEASON_ID, packageId: PACKAGE_ID };
const OVERVIEW = { startDate: null, endDate: null, stays: [], flights: [] };

const mocks = vi.hoisted(() => ({
  getHajjPackageOverview: vi.fn(),
  saveHajjPackageOverview: vi.fn(),
}));

vi.mock('@/lib/services/hajj-overview-editor/overview-editor-service', () => mocks);

const { GET: read, PUT: save } =
  await import('@/app/api/organizer/hajj/seasons/[id]/packages/[packageId]/overview/route');

function request(method = 'GET', body?: unknown): NextRequest {
  return new NextRequest(URL, {
    method,
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => vi.resetAllMocks());

describe('GET the overview of a package', () => {
  it('returns it uncached, for the organisation of the session', async () => {
    mocks.getHajjPackageOverview.mockResolvedValue(OVERVIEW);

    const response = await read(request(), CONTEXT);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ overview: OVERVIEW });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.getHajjPackageOverview).toHaveBeenCalledWith(TARGET);
  });

  it.each([
    [new OrganizerAuthError('x'), 401],
    [new OrganizerNotFoundError('x'), 404],
  ])('answers %s with %i', async (failure, status) => {
    mocks.getHajjPackageOverview.mockRejectedValue(failure);

    expect((await read(request(), CONTEXT)).status).toBe(status);
  });
});

describe('PUT the overview of a package', () => {
  const body = { startDate: '2027-05-05', stays: [], flights: [] };

  it('passes the whole form on and answers with what is stored', async () => {
    mocks.saveHajjPackageOverview.mockResolvedValue(OVERVIEW);

    const response = await save(request('PUT', body), CONTEXT);

    expect(await response.json()).toEqual({ overview: OVERVIEW });
    expect(mocks.saveHajjPackageOverview).toHaveBeenCalledWith({
      ...TARGET,
      input: body,
      translate: expect.any(Function),
    });
  });

  it('names every wrong field by its path', async () => {
    const schema = z.object({
      flights: z.array(z.object({ note: z.string({ message: 'Te lang' }) })),
    });
    mocks.saveHajjPackageOverview.mockRejectedValue(
      schema.safeParse({ flights: [{ note: 1 }] }).error,
    );

    const response = await save(request('PUT', body), CONTEXT);

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: 'Controleer de gemarkeerde velden.',
      fields: { 'flights.0.note': ['Te lang'] },
    });
  });

  it('says which list a refusal of the database is about', async () => {
    mocks.saveHajjPackageOverview.mockRejectedValue(
      new HajjOverviewRejectedError('ACCOMMODATION_NOT_FOUND'),
    );

    const response = await save(request('PUT', body), CONTEXT);
    const answer = await response.json();

    expect(response.status).toBe(422);
    expect(answer.error).toContain('hotel');
    expect(answer.fields).toEqual({ stays: [answer.error] });
  });

  it('answers 403 when the database does not allow the change', async () => {
    mocks.saveHajjPackageOverview.mockRejectedValue(new HajjPackagePermissionError());

    expect((await save(request('PUT', body), CONTEXT)).status).toBe(403);
  });

  it('does not tell what went wrong inside', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.saveHajjPackageOverview.mockRejectedValue(
      new Error('function rpc_save_hajj_package_overview does not exist'),
    );

    const response = await save(request('PUT', body), CONTEXT);

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('rpc_');
  });
});
