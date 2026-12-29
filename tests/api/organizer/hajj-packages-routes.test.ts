import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';

import {
  HajjPackageInUseError,
  HajjPackagePermissionError,
  HajjPackageTripError,
} from '@/lib/services/hajj-packages/hajj-package-errors';
import {
  OrganizerAuthError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';
import { createHajjPackageInputSchema } from '@/lib/validations/hajj-package.schema';

// Card #765: the organiser's package API. No response is cached, the organisation only ever comes
// from the headers of the session, and every failure has its own status and message.

const SEASON_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const PACKAGE_ID = '1a2b3c4d-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const mocks = vi.hoisted(() => ({
  listHajjPackages: vi.fn(),
  createHajjPackage: vi.fn(),
  updateHajjPackage: vi.fn(),
  deleteHajjPackage: vi.fn(),
}));

vi.mock('@/lib/services/hajj-packages/hajj-package-service', () => mocks);

const { GET: list, POST: create } =
  await import('@/app/api/organizer/hajj/seasons/[id]/packages/route');
const { PATCH: update, DELETE: remove } =
  await import('@/app/api/organizer/hajj/seasons/[id]/packages/[packageId]/route');

const BODY = { name: 'Comfort', organization_id: 'someone-elses-org' };
const SEASON = { params: Promise.resolve({ id: SEASON_ID }) };
const PACKAGE = { params: Promise.resolve({ id: SEASON_ID, packageId: PACKAGE_ID }) };
const CALLER = { authHeader: 'Bearer token', organizationId: 'org-1' };

function request(method = 'GET', body?: unknown): NextRequest {
  return new NextRequest(`https://platform.test/api/organizer/hajj/seasons/${SEASON_ID}/packages`, {
    method,
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET packages of a season', () => {
  it('returns the packages and the Hajj trips, uncached', async () => {
    mocks.listHajjPackages.mockResolvedValue({ packages: [{ id: PACKAGE_ID }], trips: [] });

    const response = await list(request(), SEASON);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ packages: [{ id: PACKAGE_ID }], trips: [] });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.listHajjPackages).toHaveBeenCalledWith({ ...CALLER, seasonId: SEASON_ID });
  });

  it.each([
    [new OrganizerAuthError('x'), 401],
    [new OrganizerNotFoundError('x'), 404],
  ])('answers %s with %i', async (failure, status) => {
    mocks.listHajjPackages.mockRejectedValue(failure);

    expect((await list(request(), SEASON)).status).toBe(status);
  });

  it('does not tell what went wrong inside', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.listHajjPackages.mockRejectedValue(new Error('relation "hajj_packages" does not exist'));

    const response = await list(request(), SEASON);

    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('hajj_packages');
  });
});

describe('POST a package', () => {
  it('creates it and answers 201', async () => {
    mocks.createHajjPackage.mockResolvedValue({ id: PACKAGE_ID });

    const response = await create(request('POST', BODY), SEASON);

    expect(response.status).toBe(HTTP_CREATED);
    expect(await response.json()).toEqual({ package: { id: PACKAGE_ID } });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.createHajjPackage).toHaveBeenCalledWith({
      ...CALLER,
      seasonId: SEASON_ID,
      input: BODY,
      translate: expect.any(Function),
    });
  });

  it('answers 422 with the message of each wrong field', async () => {
    mocks.createHajjPackage.mockImplementation(({ input, translate }) =>
      createHajjPackageInputSchema(translate).parse(input),
    );

    const response = await create(
      request('POST', { name: '', roomTypes: [], sortOrder: '0' }),
      SEASON,
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: 'Controleer de gemarkeerde velden.',
      fields: {
        name: ['Vul een naam in van maximaal 100 tekens.'],
        roomTypes: ['Kies minimaal één kamertype.'],
      },
    });
  });

  it('marks the trip field when the trip is no Hajj trip', async () => {
    mocks.createHajjPackage.mockRejectedValue(new HajjPackageTripError());

    const response = await create(request('POST', BODY), SEASON);

    const message = 'Deze reis is geen hadj-reis van uw organisatie. Kies een andere reis.';
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: message, fields: { tripId: [message] } });
  });

  it('answers 403 when the write is refused', async () => {
    mocks.createHajjPackage.mockRejectedValue(new HajjPackagePermissionError());

    const response = await create(request('POST', BODY), SEASON);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: 'U heeft geen rechten om pakketten te wijzigen.',
    });
  });

  it('hands an unreadable body to the service, which refuses it', async () => {
    mocks.createHajjPackage.mockRejectedValue(new ZodError([]));

    const response = await create(request('POST'), SEASON);

    expect(response.status).toBe(422);
    expect(mocks.createHajjPackage.mock.calls[0][0].input).toBeNull();
  });
});

describe('PATCH a package', () => {
  it('passes the season, the package and the body on', async () => {
    mocks.updateHajjPackage.mockResolvedValue({ id: PACKAGE_ID, isActive: false });

    const response = await update(request('PATCH', { isActive: false }), PACKAGE);

    expect(await response.json()).toEqual({ package: { id: PACKAGE_ID, isActive: false } });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.updateHajjPackage).toHaveBeenCalledWith({
      ...CALLER,
      seasonId: SEASON_ID,
      packageId: PACKAGE_ID,
      input: { isActive: false },
      translate: expect.any(Function),
    });
  });

  it('answers 404 for a package of another season', async () => {
    mocks.updateHajjPackage.mockRejectedValue(new OrganizerNotFoundError('x'));

    expect((await update(request('PATCH', BODY), PACKAGE)).status).toBe(404);
  });
});

describe('DELETE a package', () => {
  it('answers 204 without a body', async () => {
    mocks.deleteHajjPackage.mockResolvedValue(undefined);

    const response = await remove(request('DELETE'), PACKAGE);

    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(await response.text()).toBe('');
    expect(mocks.deleteHajjPackage).toHaveBeenCalledWith({
      ...CALLER,
      seasonId: SEASON_ID,
      packageId: PACKAGE_ID,
    });
  });

  it('answers 409 when registrations reference the package', async () => {
    mocks.deleteHajjPackage.mockRejectedValue(new HajjPackageInUseError());

    const response = await remove(request('DELETE'), PACKAGE);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error:
        'Dit pakket kan niet worden verwijderd, omdat er aanmeldingen voor zijn. Deactiveer het pakket.',
    });
  });
});
