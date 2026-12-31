import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #860: the organiser's potentials. Every read and write names the organisation of the
// sign-in; a row that is not its own, or already a registration, is "not found".

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjSeasonRows: vi.fn(),
  listHajjDraftFiles: vi.fn(),
  removeHajjDraftFiles: vi.fn(),
  repository: {
    countPotentials: vi.fn(),
    convertPotentialRow: vi.fn(),
    deletePotentialComment: vi.fn(),
    deletePotentialRow: vi.fn(),
    fetchCommentAuthorName: vi.fn(),
    fetchPotentialComments: vi.fn(),
    fetchPotentialRow: vi.fn(),
    fetchPotentialSeason: vi.fn(),
    insertPotentialComment: vi.fn(),
    listPotentialRows: vi.fn(),
    updatePotentialRow: vi.fn(),
  },
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: () => 'user-client' }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
  fetchHajjSeasonRows: mocks.fetchHajjSeasonRows,
}));
vi.mock('@/lib/repositories/hajj-potential-repository', () => mocks.repository);
vi.mock('@/lib/repositories/hajj-registration-repository', () => ({
  listHajjDraftFiles: mocks.listHajjDraftFiles,
  removeHajjDraftFiles: mocks.removeHajjDraftFiles,
}));

const list = await import('@/app/api/organizer/hajj/potentials/route');
const one = await import('@/app/api/organizer/hajj/potentials/[id]/route');
const comments = await import('@/app/api/organizer/hajj/potentials/[id]/comments/route');
const comment = await import('@/app/api/organizer/hajj/potentials/[id]/comments/[commentId]/route');
const conversion = await import('@/app/api/organizer/hajj/potentials/[id]/registration/route');

const ID = '22222222-2222-4222-8222-222222222222';
const COMMENT_ID = '33333333-3333-4333-8333-333333333333';
const DRAFT = '44444444-4444-4444-8444-444444444444';
const PASSPORT = `drafts/hajj/${DRAFT}/0/passport_2.jpg`;

const SEASON = {
  id: 's1',
  slug: 'hadj-2027',
  label: 'Hadj 2027',
  expected_start_date: '2027-05-01',
  max_persons: 4,
  passport_copy_requirement: 'required',
  photo_requirement: 'required',
  features: {},
  content: {},
};

const FIELDS = {
  first_name: 'Anass',
  last_name: 'B',
  gender: 'male',
  email: 'a@example.com',
  phone: '0612345678',
  passport_number: 'NX1234567',
};

const ROW = {
  id: ID,
  season_id: 's1',
  status: 'new',
  typed: FIELDS,
  corrections: { first_name: 'Anas' },
  draft_id: DRAFT,
  photo_path: null,
  passport_path: PASSPORT,
  created_at: '2026-12-01T10:00:00Z',
  customer_updated_at: null,
  last_activity_at: '2026-12-02T10:00:00Z',
};

function request(method: string, body?: unknown, query = ''): NextRequest {
  return new NextRequest(`https://platform.test/api/organizer/hajj/potentials${query}`, {
    method,
    headers: { authorization: 'Bearer token' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const context = { params: Promise.resolve({ id: ID, commentId: COMMENT_ID }) };
const KEY = { potentialId: ID, organizationId: 'org-1' };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ userId: 'u', organizationId: 'org-1' });
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchHajjSeasonRows.mockResolvedValue([
    { id: 's1', slug: 'hadj-2027', label: 'Hadj 2027', expected_start_date: '2027-05-01' },
  ]);
  mocks.repository.fetchPotentialRow.mockResolvedValue(ROW);
  mocks.repository.fetchPotentialSeason.mockResolvedValue(SEASON);
  mocks.repository.fetchPotentialComments.mockResolvedValue([]);
  mocks.repository.updatePotentialRow.mockResolvedValue(true);
  mocks.repository.deletePotentialRow.mockResolvedValue(true);
  mocks.repository.deletePotentialComment.mockResolvedValue(true);
  mocks.repository.countPotentials.mockResolvedValue([
    { status: 'new', total: '2' },
    { status: 'handled', total: 1 },
  ]);
  mocks.repository.listPotentialRows.mockResolvedValue([
    {
      potential_id: ID,
      status: 'new',
      fields: { first_name: 'anass' },
      has_photo: false,
      has_passport_copy: true,
      comment_count: '2',
      created_at: 'c',
      last_activity_at: 'l',
      total_count: '3',
    },
  ]);
});

describe('GET potentials', () => {
  it('lists the season with counts and how much is filled in', async () => {
    const response = await list.GET(request('GET', undefined, '?q=%20an%20&status=new&page=2'));

    const body = await response.json();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(body.counts).toEqual({ all: 3, new: 2, incomplete: 0, handled: 1 });
    expect(body.total).toBe(3);
    expect(body.rows[0]).toMatchObject({
      name: 'anass',
      filled: 1,
      needed: 5,
      commentCount: 2,
      hasPassportCopy: true,
    });
    expect(mocks.repository.listPotentialRows).toHaveBeenCalledWith('user-client', {
      seasonId: 's1',
      search: 'an',
      status: 'new',
      limit: 50,
      offset: 50,
    });
  });

  it('answers 404 with the module off', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    expect((await list.GET(request('GET'))).status).toBe(404);
    expect(mocks.repository.listPotentialRows).not.toHaveBeenCalled();
  });

  it('answers 404 for a season of another organisation', async () => {
    expect((await list.GET(request('GET', undefined, '?season=theirs'))).status).toBe(404);
  });
});

describe('one potential', () => {
  it('reads it without any path or draft id', async () => {
    const response = await one.GET(request('GET'), context);

    const text = JSON.stringify(await response.json());
    expect(text).not.toContain('drafts/');
    expect(text).not.toContain(DRAFT);
    expect(mocks.repository.fetchPotentialRow).toHaveBeenCalledWith('user-client', KEY);
  });

  it.each([
    ['GET', () => one.GET(request('GET'), context)],
    ['PATCH', () => one.PATCH(request('PATCH', { status: 'handled' }), context)],
    ['DELETE', () => one.DELETE(request('DELETE'), context)],
    ['comment', () => comments.POST(request('POST', { body: 'x' }), context)],
    ['comment removal', () => comment.DELETE(request('DELETE'), context)],
    ['conversion', () => conversion.POST(request('POST'), context)],
  ])('answers 404 to %s for one that is not theirs', async (_label, call) => {
    mocks.repository.fetchPotentialRow.mockResolvedValue(null);

    expect((await call()).status).toBe(404);
    expect(mocks.repository.updatePotentialRow).not.toHaveBeenCalled();
    expect(mocks.repository.deletePotentialRow).not.toHaveBeenCalled();
    expect(mocks.repository.insertPotentialComment).not.toHaveBeenCalled();
    expect(mocks.repository.convertPotentialRow).not.toHaveBeenCalled();
  });

  it('adds the corrections to the earlier ones', async () => {
    const response = await one.PATCH(
      request('PATCH', { status: 'incomplete', corrections: { last_name: '' } }),
      context,
    );

    expect(response.status).toBe(200);
    expect(mocks.repository.updatePotentialRow).toHaveBeenCalledWith('user-client', KEY, {
      status: 'incomplete',
      corrections: { first_name: 'Anas', last_name: '' },
    });
  });

  it.each([{}, { status: 'gone' }, { corrections: { token_hash: 'x' } }])(
    'refuses %j',
    async (body) => {
      expect((await one.PATCH(request('PATCH', body), context)).status).toBe(422);
      expect(mocks.repository.updatePotentialRow).not.toHaveBeenCalled();
    },
  );

  it('answers 404 when the save or the delete touches nothing', async () => {
    mocks.repository.updatePotentialRow.mockResolvedValue(false);
    mocks.repository.deletePotentialRow.mockResolvedValue(false);

    expect((await one.PATCH(request('PATCH', { status: 'new' }), context)).status).toBe(404);
    expect((await one.DELETE(request('DELETE'), context)).status).toBe(404);
  });

  it('says that the module is off to a write', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    const response = await one.DELETE(request('DELETE'), context);

    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe('HAJJ_MODULE_DISABLED');
  });
});

describe('comments', () => {
  it('stores the trimmed text with the name of the signed-in user', async () => {
    mocks.repository.fetchCommentAuthorName.mockResolvedValue('Sara K');
    mocks.repository.insertPotentialComment.mockResolvedValue({
      id: COMMENT_ID,
      author_name: 'Sara K',
      body: 'Gebeld',
      created_at: 'c',
    });

    const response = await comments.POST(request('POST', { body: '  Gebeld  ' }), context);

    expect(await response.json()).toEqual({
      id: COMMENT_ID,
      authorName: 'Sara K',
      body: 'Gebeld',
      createdAt: 'c',
    });
    expect(mocks.repository.insertPotentialComment).toHaveBeenCalledWith('user-client', {
      ...KEY,
      authorName: 'Sara K',
      body: 'Gebeld',
    });
  });

  it.each(['', '   ', 'x'.repeat(2001)])('refuses a text of the wrong length', async (body) => {
    expect((await comments.POST(request('POST', { body }), context)).status).toBe(422);
    expect(mocks.repository.insertPotentialComment).not.toHaveBeenCalled();
  });

  it('answers 404 when there is no such comment', async () => {
    mocks.repository.deletePotentialComment.mockResolvedValue(false);

    expect((await comment.DELETE(request('DELETE'), context)).status).toBe(404);
  });
});

describe('POST registration', () => {
  beforeEach(() => {
    mocks.repository.convertPotentialRow.mockResolvedValue({
      ok: true,
      registration: { registration_id: 'reg-1', registration_number: 'HAJ-1' },
    });
    mocks.listHajjDraftFiles.mockResolvedValue([PASSPORT, `drafts/hajj/${DRAFT}/0/passport_1.jpg`]);
  });

  it('moves the merged fields as a manual registration and removes replaced uploads', async () => {
    const response = await conversion.POST(request('POST'), context);

    expect(await response.json()).toEqual({ id: 'reg-1', registrationNumber: 'HAJ-1' });
    const [{ payload, ...key }] = mocks.repository.convertPotentialRow.mock.calls[0];
    expect(key).toEqual(KEY);
    expect(payload).toMatchObject({
      source: 'manual',
      companion_count: 0,
      consent_at: expect.any(String),
      contact: { first_name: 'Anas', phone: '+31612345678' },
      persons: [{ first_name: 'Anas', passport_path: PASSPORT, photo_path: null }],
    });
    expect(mocks.removeHajjDraftFiles).toHaveBeenCalledWith([
      `drafts/hajj/${DRAFT}/0/passport_1.jpg`,
    ]);
  });

  it('moves a potential without a passport number', async () => {
    const { passport_number: _number, ...typed } = ROW.typed;
    mocks.repository.fetchPotentialRow.mockResolvedValue({ ...ROW, typed });

    expect((await conversion.POST(request('POST'), context)).status).toBe(200);
    const [{ payload }] = mocks.repository.convertPotentialRow.mock.calls[0];
    expect(payload.persons[0].passport_number).toBeNull();
  });

  it('names what is missing and moves nothing', async () => {
    mocks.repository.fetchPotentialRow.mockResolvedValue({
      ...ROW,
      typed: { first_name: 'a' },
      corrections: {},
    });

    const response = await conversion.POST(request('POST'), context);

    expect(response.status).toBe(422);
    const { fields } = await response.json();
    expect(fields).toEqual(expect.arrayContaining(['last_name', 'email']));
    expect(fields).not.toContain('passport_number');
    expect(mocks.repository.convertPotentialRow).not.toHaveBeenCalled();
  });

  it('names a used passport number', async () => {
    mocks.repository.convertPotentialRow.mockResolvedValue({
      ok: false,
      errorMessage: 'DUPLICATE_PASSPORT',
      details: '{"sort_order": 0, "passport_number": "NX1234567"}',
    });

    const response = await conversion.POST(request('POST'), context);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: 'DUPLICATE_PASSPORT',
      fields: ['passport_number'],
    });
    expect(mocks.removeHajjDraftFiles).not.toHaveBeenCalled();
  });

  it('answers 404 when it was moved in the meantime', async () => {
    mocks.repository.convertPotentialRow.mockResolvedValue({
      ok: false,
      errorMessage: 'POTENTIAL_NOT_FOUND',
      details: null,
    });

    expect((await conversion.POST(request('POST'), context)).status).toBe(404);
  });
});
