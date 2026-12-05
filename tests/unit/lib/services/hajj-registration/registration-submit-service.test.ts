import { beforeEach, describe, expect, it, vi } from 'vitest';

import { hashDraftToken } from '@/lib/services/hajj-registration/draft-token';
import { hajjRegistrationSchema } from '@/lib/validations/hajj-registration.schema';

import {
  HAJJ_DRAFT_ID,
  HAJJ_DRAFT_TOKEN,
  hajjFamilyPayload,
} from '../../../../stubs/hajj-registration-payload';

// Card #683: the submit service against a mocked repository. The RPC does not check the draft
// token or expiry, so this service must.

const repository = vi.hoisted(() => ({
  createHajjRegistration: vi.fn(),
  listHajjDraftFiles: vi.fn(),
  removeHajjDraftFiles: vi.fn(),
  findHajjDraft: vi.fn(),
  isHajjDraftUsed: vi.fn(),
  insertHajjDraft: vi.fn(),
}));
vi.mock('@/lib/repositories/hajj-registration-repository', () => repository);

const { submitHajjRegistration } =
  await import('@/lib/services/hajj-registration/registration-submit-service');

const SEASON = { id: 'season-1', expected_start_date: '2027-05-01', min_age: null } as never;
const OTHER_TOKEN = 'b'.repeat(HAJJ_DRAFT_TOKEN.length);
const NOW = new Date('2026-12-05T12:00:00Z');

function registration(overrides: Record<string, unknown> = {}) {
  return hajjRegistrationSchema.parse(hajjFamilyPayload(overrides));
}

function draftRow(overrides: Record<string, unknown> = {}) {
  return {
    id: HAJJ_DRAFT_ID,
    season_id: 'season-1',
    token_hash: hashDraftToken(HAJJ_DRAFT_TOKEN),
    expires_at: '2026-12-06T00:00:00Z',
    ...overrides,
  };
}

function submit(overrides: Record<string, unknown> = {}) {
  return submitHajjRegistration({
    season: SEASON,
    registration: registration(overrides),
    now: NOW,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  repository.findHajjDraft.mockResolvedValue(draftRow());
  repository.isHajjDraftUsed.mockResolvedValue(false);
  repository.listHajjDraftFiles.mockResolvedValue([]);
  repository.removeHajjDraftFiles.mockResolvedValue(undefined);
  repository.createHajjRegistration.mockResolvedValue({
    ok: true,
    registration: { registration_id: 'reg-1', registration_number: 'HAJ-2027-0001' },
  });
});

describe('submitHajjRegistration', () => {
  it('stores the family and removes replaced uploads of the draft', async () => {
    const kept = registration().persons.flatMap((person) => [
      person.passport_path,
      person.photo_path,
    ]);
    const replaced = `drafts/hajj/${HAJJ_DRAFT_ID}/0/pasfoto_1.png`;
    repository.listHajjDraftFiles.mockResolvedValue([...kept, replaced]);

    const outcome = await submit();

    expect(outcome).toMatchObject({ kind: 'created', registrationNumber: 'HAJ-2027-0001' });
    const call = repository.createHajjRegistration.mock.calls[0][0];
    expect(call).toMatchObject({ seasonId: 'season-1', draftId: HAJJ_DRAFT_ID });
    expect(call.payload.persons[3]).toMatchObject({ person_type: 'baby', email: null });
    expect(call.payload.consent_at).toBe(NOW.toISOString());
    expect(repository.removeHajjDraftFiles).toHaveBeenCalledWith([replaced]);
  });

  it.each([
    ['a wrong token', { token_hash: hashDraftToken(OTHER_TOKEN) }],
    ['an expired draft', { expires_at: '2026-12-05T11:59:59Z' }],
    ['a draft of another season', { season_id: 'season-2' }],
  ])('refuses %s as DRAFT_EXPIRED without calling the RPC', async (_label, row) => {
    repository.findHajjDraft.mockResolvedValue(draftRow(row));
    expect(await submit()).toEqual({ kind: 'draft_expired' });
    expect(repository.createHajjRegistration).not.toHaveBeenCalled();
  });

  it('refuses a path outside the caller’s own draft', async () => {
    const payload = hajjFamilyPayload();
    payload.persons[1] = {
      ...payload.persons[1],
      photo_path: 'drafts/hajj/11111111-2222-4333-8444-555555555555/1/pasfoto_1.png',
    };
    const outcome = await submitHajjRegistration({
      season: SEASON,
      registration: hajjRegistrationSchema.parse(payload),
      now: NOW,
    });
    expect(outcome).toEqual({ kind: 'invalid' });
    expect(repository.createHajjRegistration).not.toHaveBeenCalled();
  });

  it('needs no draft when nothing was uploaded', async () => {
    const payload = hajjFamilyPayload({ draft_id: null, draft_token: null });
    payload.persons = payload.persons.map((person) => ({
      ...person,
      passport_path: null,
      photo_path: null,
    }));
    await submitHajjRegistration({
      season: SEASON,
      registration: hajjRegistrationSchema.parse(payload),
      now: NOW,
    });
    expect(repository.createHajjRegistration.mock.calls[0][0].draftId).toBeNull();
    expect(repository.findHajjDraft).not.toHaveBeenCalled();
  });

  it.each([
    ['DUPLICATE_PASSPORT', 'duplicate'],
    ['DUPLICATE_NUSUK_EMAIL', 'duplicate'],
    ['DRAFT_NOT_FOUND', 'draft_expired'],
    ['something else', 'failed'],
  ])('maps the RPC error %s to %s', async (errorMessage, kind) => {
    repository.createHajjRegistration.mockResolvedValue({ ok: false, errorMessage });
    expect(await submit()).toEqual({ kind });
  });
});
