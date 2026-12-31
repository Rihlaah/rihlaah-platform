import { NextResponse } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { hashDraftToken } from '@/lib/services/hajj-registration/draft-token';

import type { HajjPotentialRequest } from '@/lib/services/hajj-potential-capture/potential-request';

// Card #860: what the server stores of a half-filled Hajj form.

const mocks = vi.hoisted(() => ({
  hajjPotentialExists: vi.fn(),
  saveHajjPotential: vi.fn(),
  eraseHajjPotential: vi.fn(),
  isUsableHajjDraft: vi.fn(),
}));

vi.mock('@/lib/repositories/hajj-potential-capture-repository', () => mocks);
vi.mock('@/lib/services/hajj-registration/draft-service', () => ({
  isUsableHajjDraft: mocks.isUsableHajjDraft,
}));

const { answerHajjPotential } =
  await import('@/lib/services/hajj-potential-capture/potential-request');

const TOKEN_BYTES = 24;
const STATUS = { done: 204, invalid: 400, notFound: 404, closed: 422, tooMany: 429 };
const TOKEN = 'a1'.repeat(TOKEN_BYTES);
const KEY = { seasonId: 'season-1', tokenHash: hashDraftToken(TOKEN) };
const DRAFT_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const PHOTO = `drafts/hajj/${DRAFT_ID}/0/pasfoto_1.png`;
const DRAFT = { draft_id: DRAFT_ID, draft_token: 'b2'.repeat(TOKEN_BYTES), photo_path: PHOTO };
const refuseNewEntry = vi.fn<() => Promise<NextResponse | null>>();

function send(body: unknown, registrationState = 'open') {
  return answerHajjPotential({
    gate: { season: { id: 'season-1' }, registrationState },
    body,
    language: { translator: async () => (key: string) => key },
    refuseNewEntry,
  } as unknown as HajjPotentialRequest);
}

const save = (overrides: Record<string, unknown> = {}) => ({
  token: TOKEN,
  revision: 7,
  fields: { first_name: 'Anass' },
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.hajjPotentialExists.mockResolvedValue(false);
  mocks.saveHajjPotential.mockResolvedValue('saved');
  mocks.isUsableHajjDraft.mockResolvedValue(true);
  refuseNewEntry.mockResolvedValue(null);
});

describe('saving', () => {
  it('stores the typed fields under the hash of the token', async () => {
    const response = await send(save({ organization_id: 'evil' }));
    expect(response.status).toBe(STATUS.done);
    expect(await response.text()).toBe('');
    expect(mocks.saveHajjPotential).toHaveBeenCalledExactlyOnceWith({
      ...KEY,
      revision: 7,
      typed: { first_name: 'Anass' },
      documents: null,
    });
  });

  it('counts only a new entry against the limit for new entries', async () => {
    await send(save());
    expect(refuseNewEntry).toHaveBeenCalledOnce();
    mocks.hajjPotentialExists.mockResolvedValue(true);
    await send(save());
    expect(refuseNewEntry).toHaveBeenCalledOnce();
  });

  it('stores nothing when there are too many new entries', async () => {
    refuseNewEntry.mockResolvedValue(new NextResponse(null, { status: 429 }));
    expect((await send(save())).status).toBe(STATUS.tooMany);
    expect(mocks.saveHajjPotential).not.toHaveBeenCalled();
  });

  it('answers 404 when the season is gone', async () => {
    mocks.saveHajjPotential.mockResolvedValue('season_not_found');
    expect((await send(save())).status).toBe(STATUS.notFound);
  });

  it('answers 422 CLOSED outside the registration window', async () => {
    const response = await send(save(), 'closed');
    expect(response.status).toBe(STATUS.closed);
    expect(await response.json()).toMatchObject({ code: 'CLOSED' });
    expect(mocks.saveHajjPotential).not.toHaveBeenCalled();
  });

  it('answers 400 for a body it cannot read', async () => {
    expect((await send(null)).status).toBe(STATUS.invalid);
    expect((await send(save({ token: 'x' }))).status).toBe(STATUS.invalid);
  });

  it('answers a filled honeypot like any save, also in a closed season', async () => {
    expect((await send(save({ website: 'spam' }), 'closed')).status).toBe(STATUS.done);
    expect(mocks.saveHajjPotential).not.toHaveBeenCalled();
    expect(mocks.eraseHajjPotential).not.toHaveBeenCalled();
  });
});

describe('photos', () => {
  const documents = { draft_id: DRAFT_ID, photo_path: PHOTO, passport_path: null };

  it('stores the paths of a draft the visitor holds', async () => {
    await send(save(DRAFT));
    expect(mocks.isUsableHajjDraft).toHaveBeenCalledWith({
      seasonId: 'season-1',
      draftId: DRAFT_ID,
      token: DRAFT.draft_token,
    });
    expect(mocks.saveHajjPotential).toHaveBeenCalledWith(expect.objectContaining({ documents }));
  });

  it.each([
    ['no draft token', { ...DRAFT, draft_token: undefined }, true],
    ['a draft that expired', DRAFT, false],
    ['a path of another draft', { ...DRAFT, photo_path: 'drafts/hajj/x/0/pasfoto_1.png' }, true],
    [
      'a passport as a pasfoto',
      { ...DRAFT, photo_path: PHOTO.replace('pasfoto', 'passport') },
      true,
    ],
  ])('saves the text and leaves the stored photos for %s', async (_label, draft, isUsable) => {
    mocks.isUsableHajjDraft.mockResolvedValue(isUsable);
    expect((await send(save(draft))).status).toBe(STATUS.done);
    expect(mocks.saveHajjPotential).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ typed: { first_name: 'Anass' }, documents: null }),
    );
  });

  it('saves the text when the database refuses the draft after all', async () => {
    mocks.saveHajjPotential.mockResolvedValueOnce('invalid_documents');
    expect((await send(save(DRAFT))).status).toBe(STATUS.done);
    expect(mocks.saveHajjPotential.mock.calls.map(([input]) => input.documents)).toEqual([
      documents,
      null,
    ]);
  });

  it('makes no empty entry for only a photo it cannot verify', async () => {
    mocks.isUsableHajjDraft.mockResolvedValue(false);
    expect((await send(save({ ...DRAFT, fields: {} }))).status).toBe(STATUS.done);
    expect(mocks.saveHajjPotential).not.toHaveBeenCalled();
    expect(mocks.eraseHajjPotential).not.toHaveBeenCalled();
  });
});

describe('erasing', () => {
  it.each([
    ['an erase', { token: TOKEN, erase: true }],
    ['an empty form', save({ fields: {} })],
    [
      'only default values',
      save({ fields: { registered_for: 'self', companion_count: 0, consent: false } }),
    ],
  ])('removes the entry for %s, also after the season closed', async (_label, body) => {
    expect((await send(body, 'closed')).status).toBe(STATUS.done);
    expect(mocks.eraseHajjPotential).toHaveBeenCalledExactlyOnceWith(KEY);
    expect(mocks.saveHajjPotential).not.toHaveBeenCalled();
  });
});
