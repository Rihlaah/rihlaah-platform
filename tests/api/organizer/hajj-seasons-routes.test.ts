import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HajjSeasonConflictError,
  HajjSeasonPermissionError,
  HajjSeasonStateError,
} from '@/lib/services/hajj-seasons/hajj-season-errors';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';
import { hajjSeasonInputSchema } from '@/lib/validations/hajj-season.schema';

// Card #683: the organiser's season API. No response is cached, the organisation only ever comes
// from the headers of the session, and every failure has its own status and a Dutch message.

const SEASON_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const HTTP_CREATED = 201;

const mocks = vi.hoisted(() => ({
  listHajjSeasons: vi.fn(),
  getHajjSeason: vi.fn(),
  createHajjSeason: vi.fn(),
  updateHajjSeason: vi.fn(),
  publishHajjSeason: vi.fn(),
  unpublishHajjSeason: vi.fn(),
}));
const actions = vi.hoisted(() => ({ deleteHajjSeason: vi.fn(), mailHajjPricesKnown: vi.fn() }));

vi.mock('@/lib/services/hajj-seasons/hajj-season-service', () => mocks);
vi.mock('@/lib/services/hajj-seasons/hajj-season-delete-service', () => ({
  deleteHajjSeason: actions.deleteHajjSeason,
}));
vi.mock('@/lib/services/hajj-seasons/hajj-price-mail-service', () => ({
  mailHajjPricesKnown: actions.mailHajjPricesKnown,
}));

const { GET: getList, POST: create } = await import('@/app/api/organizer/hajj/seasons/route');
const {
  GET: getOne,
  PATCH: update,
  DELETE: remove,
} = await import('@/app/api/organizer/hajj/seasons/[id]/route');
const { POST: mailPrices } = await import('@/app/api/organizer/hajj/seasons/[id]/price-mail/route');
const { POST: publish } = await import('@/app/api/organizer/hajj/seasons/[id]/publish/route');
const { POST: unpublish } = await import('@/app/api/organizer/hajj/seasons/[id]/unpublish/route');

const BODY = { label: 'Hadj 2027', organization_id: 'someone-elses-org' };
const IDENTITY = { params: Promise.resolve({ id: SEASON_ID }) };

function request(path: string, method = 'GET', body?: unknown): NextRequest {
  return new NextRequest(`https://platform.test${path}`, {
    method,
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/organizer/hajj/seasons', () => {
  it('returns the seasons, uncached, for the organisation of the headers', async () => {
    mocks.listHajjSeasons.mockResolvedValue([{ id: SEASON_ID }]);

    const response = await getList(request('/api/organizer/hajj/seasons'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ seasons: [{ id: SEASON_ID }] });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(mocks.listHajjSeasons).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
    });
  });

  it('answers 401 without a session, 403 for a forbidden account and 404 without the module', async () => {
    mocks.listHajjSeasons.mockRejectedValueOnce(new OrganizerAuthError('x'));
    expect((await getList(request('/api/organizer/hajj/seasons'))).status).toBe(401);

    mocks.listHajjSeasons.mockRejectedValueOnce(new OrganizerForbiddenError('x'));
    expect((await getList(request('/api/organizer/hajj/seasons'))).status).toBe(403);

    mocks.listHajjSeasons.mockRejectedValueOnce(new OrganizerNotFoundError('x'));
    expect((await getList(request('/api/organizer/hajj/seasons'))).status).toBe(404);
  });
});

describe('POST /api/organizer/hajj/seasons', () => {
  it('passes the body to the service as input and answers 201', async () => {
    mocks.createHajjSeason.mockResolvedValue({ id: SEASON_ID });

    const response = await create(request('/api/organizer/hajj/seasons', 'POST', BODY));

    expect(response.status).toBe(HTTP_CREATED);
    expect(await response.json()).toEqual({ season: { id: SEASON_ID } });
    expect(mocks.createHajjSeason).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      input: BODY,
      translate: expect.any(Function),
    });
  });

  it('answers 422 with the Dutch message per field when the input is wrong', async () => {
    mocks.createHajjSeason.mockImplementation(async () => hajjSeasonInputSchema.parse({}));

    const response = await create(request('/api/organizer/hajj/seasons', 'POST', {}));

    expect(response.status).toBe(422);
    const body = await response.json();
    expect(body.fields.label).toEqual(['Vul de naam van het seizoen in.']);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('answers 422 on the field of a unique violation', async () => {
    mocks.createHajjSeason.mockRejectedValue(
      new HajjSeasonConflictError(
        'hijriYear',
        'Deze organisatie heeft al een seizoen voor dit Hijri-jaar.',
      ),
    );

    const response = await create(request('/api/organizer/hajj/seasons', 'POST', BODY));

    expect(response.status).toBe(422);
    expect((await response.json()).fields).toEqual({
      hijriYear: ['Deze organisatie heeft al een seizoen voor dit Hijri-jaar.'],
    });
  });

  it('answers 403 with a Dutch message when RLS refuses the write', async () => {
    mocks.createHajjSeason.mockRejectedValue(new HajjSeasonPermissionError());

    const response = await create(request('/api/organizer/hajj/seasons', 'POST', BODY));

    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe('U heeft geen rechten om seizoenen te wijzigen.');
  });

  it('treats a body that is not JSON as invalid input, not as a crash', async () => {
    mocks.createHajjSeason.mockImplementation(async ({ input }: { input: unknown }) =>
      hajjSeasonInputSchema.parse(input),
    );
    const broken = new NextRequest('https://platform.test/api/organizer/hajj/seasons', {
      method: 'POST',
      headers: { authorization: 'Bearer token' },
      body: '{not json',
    });

    expect((await create(broken)).status).toBe(422);
  });
});

describe('/api/organizer/hajj/seasons/[id]', () => {
  it('GET returns one season and 404 for an unknown one', async () => {
    mocks.getHajjSeason.mockResolvedValueOnce({ id: SEASON_ID });
    const found = await getOne(request(`/api/organizer/hajj/seasons/${SEASON_ID}`), IDENTITY);
    expect(await found.json()).toEqual({ season: { id: SEASON_ID } });
    expect(mocks.getHajjSeason).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      seasonId: SEASON_ID,
    });

    mocks.getHajjSeason.mockRejectedValueOnce(new OrganizerNotFoundError('x'));
    const missing = await getOne(request(`/api/organizer/hajj/seasons/${SEASON_ID}`), IDENTITY);
    expect(missing.status).toBe(404);
  });

  it('PATCH updates with the body as input and maps the failures', async () => {
    mocks.updateHajjSeason.mockResolvedValueOnce({ id: SEASON_ID });
    const ok = await update(
      request(`/api/organizer/hajj/seasons/${SEASON_ID}`, 'PATCH', BODY),
      IDENTITY,
    );
    expect(ok.status).toBe(200);
    expect(mocks.updateHajjSeason).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      seasonId: SEASON_ID,
      input: BODY,
      translate: expect.any(Function),
    });

    mocks.updateHajjSeason.mockRejectedValueOnce(new HajjSeasonPermissionError());
    const refused = await update(
      request(`/api/organizer/hajj/seasons/${SEASON_ID}`, 'PATCH', BODY),
      IDENTITY,
    );
    expect(refused.status).toBe(403);

    mocks.updateHajjSeason.mockRejectedValueOnce(new OrganizerNotFoundError('x'));
    const missing = await update(
      request(`/api/organizer/hajj/seasons/${SEASON_ID}`, 'PATCH', BODY),
      IDENTITY,
    );
    expect(missing.status).toBe(404);
  });
});

describe('publish and unpublish', () => {
  it('change the status through the service', async () => {
    mocks.publishHajjSeason.mockResolvedValue({ id: SEASON_ID, status: 'published' });
    mocks.unpublishHajjSeason.mockResolvedValue({ id: SEASON_ID, status: 'draft' });

    const published = await publish(
      request(`/api/organizer/hajj/seasons/${SEASON_ID}/publish`, 'POST'),
      IDENTITY,
    );
    const withdrawn = await unpublish(
      request(`/api/organizer/hajj/seasons/${SEASON_ID}/unpublish`, 'POST'),
      IDENTITY,
    );

    expect((await published.json()).season.status).toBe('published');
    expect((await withdrawn.json()).season.status).toBe('draft');
    expect(mocks.publishHajjSeason).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      seasonId: SEASON_ID,
    });
  });

  it('answers 403 for an admin and 409 for a season that cannot change status', async () => {
    mocks.publishHajjSeason.mockRejectedValueOnce(new HajjSeasonPermissionError());
    expect(
      (await publish(request(`/api/organizer/hajj/seasons/${SEASON_ID}/publish`, 'POST'), IDENTITY))
        .status,
    ).toBe(403);

    mocks.unpublishHajjSeason.mockRejectedValueOnce(new HajjSeasonStateError());
    expect(
      (
        await unpublish(
          request(`/api/organizer/hajj/seasons/${SEASON_ID}/unpublish`, 'POST'),
          IDENTITY,
        )
      ).status,
    ).toBe(409);
  });
});

// Card #764.
describe('deleting a season and mailing the prices', () => {
  const CALLER = { authHeader: 'Bearer token', organizationId: 'org-1', seasonId: SEASON_ID };
  const PATH = `/api/organizer/hajj/seasons/${SEASON_ID}`;

  it('DELETE deletes the season of the organisation of the headers', async () => {
    const response = await remove(request(PATH, 'DELETE'), IDENTITY);

    expect(await response.json()).toEqual({ deleted: true });
    expect(actions.deleteHajjSeason).toHaveBeenCalledWith(CALLER);
  });

  it('POST price-mail tells what was sent', async () => {
    const result = { sent: 2, failed: 0, waiting: 0 };
    actions.mailHajjPricesKnown.mockResolvedValue(result);

    const response = await mailPrices(request(`${PATH}/price-mail`, 'POST'), IDENTITY);

    expect(await response.json()).toEqual(result);
    expect(actions.mailHajjPricesKnown).toHaveBeenCalledWith(CALLER);
  });

  it.each([
    [new HajjSeasonStateError(), 409],
    [new HajjSeasonPermissionError(), 403],
    [new OrganizerNotFoundError('x'), 404],
  ])('answers %s with %i', async (error, status) => {
    actions.deleteHajjSeason.mockRejectedValue(error);
    actions.mailHajjPricesKnown.mockRejectedValue(error);

    expect((await remove(request(PATH, 'DELETE'), IDENTITY)).status).toBe(status);
    expect((await mailPrices(request(PATH, 'POST'), IDENTITY)).status).toBe(status);
  });
});
