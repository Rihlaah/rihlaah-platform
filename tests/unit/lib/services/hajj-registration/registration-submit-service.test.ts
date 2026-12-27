import { beforeEach, describe, expect, it, vi } from 'vitest';

import { hashDraftToken } from '@/lib/services/hajj-registration/draft-token';
import { hajjRegistrationSchema } from '@/lib/validations/hajj-registration-dutch';

import {
  HAJJ_DRAFT_ID,
  HAJJ_DRAFT_TOKEN,
  hajjShortPayload,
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

const SEASON = { id: 'season-1' } as never;
const OTHER_TOKEN = 'b'.repeat(HAJJ_DRAFT_TOKEN.length);
const NOW = new Date('2026-12-05T12:00:00Z');

function registration(overrides: Record<string, unknown> = {}) {
  return hajjRegistrationSchema.parse(hajjShortPayload(overrides));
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
  it('stores the main booker as contact and only person, with the co-traveller count', async () => {
    const outcome = await submit();

    expect(outcome).toEqual({
      kind: 'created',
      registrationId: 'reg-1',
      registrationNumber: 'HAJ-2027-0001',
    });
    const call = repository.createHajjRegistration.mock.calls[0][0];
    expect(call).toMatchObject({ seasonId: 'season-1', draftId: HAJJ_DRAFT_ID });
    expect(call.payload).toEqual({
      source: 'public',
      contact: {
        first_name: 'Ahmed',
        last_name: 'Testboeker',
        email: 'hoofd@example.com',
        phone: '0612345678',
      },
      persons: [
        {
          sort_order: 0,
          person_type: 'adult',
          relationship: 'self',
          is_main_applicant: true,
          first_name: 'Ahmed',
          last_name: 'Testboeker',
          gender: 'male',
          email: 'hoofd@example.com',
          phone: '0612345678',
          passport_number: 'NX0011234',
          passport_path: `drafts/hajj/${HAJJ_DRAFT_ID}/0/passport_1700000000000.jpg`,
          photo_path: `drafts/hajj/${HAJJ_DRAFT_ID}/0/pasfoto_1700000000000.png`,
        },
      ],
      companion_count: 2,
      consent_at: NOW.toISOString(),
    });
  });

  it('removes replaced uploads of the draft', async () => {
    const replaced = `drafts/hajj/${HAJJ_DRAFT_ID}/0/pasfoto_1.png`;
    const kept = [
      `drafts/hajj/${HAJJ_DRAFT_ID}/0/passport_1700000000000.jpg`,
      `drafts/hajj/${HAJJ_DRAFT_ID}/0/pasfoto_1700000000000.png`,
    ];
    repository.listHajjDraftFiles.mockResolvedValue([...kept, replaced]);
    await submit();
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

  it.each([
    ['another draft', 'drafts/hajj/11111111-2222-4333-8444-555555555555/0/pasfoto_1.png'],
    ['a co-traveller folder', `drafts/hajj/${HAJJ_DRAFT_ID}/1/pasfoto_1.png`],
  ])('refuses a photo path of %s and asks for that photo again', async (_label, photoPath) => {
    expect(await submit({ photo_path: photoPath })).toEqual({
      kind: 'invalid',
      fields: { photo_path: 'Voeg je pasfoto opnieuw toe.' },
    });
    expect(repository.createHajjRegistration).not.toHaveBeenCalled();
  });

  it('names only the photo that sits in another draft (two uploads made two drafts)', async () => {
    const otherDraftPassport = 'drafts/hajj/11111111-2222-4333-8444-555555555555/0/passport_1.jpg';
    expect(await submit({ passport_path: otherDraftPassport })).toEqual({
      kind: 'invalid',
      fields: { passport_path: 'Voeg de foto van je paspoort opnieuw toe.' },
    });
  });

  it('needs no draft when nothing was uploaded', async () => {
    await submit({ draft_id: null, draft_token: null, passport_path: null, photo_path: null });
    expect(repository.createHajjRegistration.mock.calls[0][0].draftId).toBeNull();
    expect(repository.findHajjDraft).not.toHaveBeenCalled();
  });

  it('says whose passport number is used already', async () => {
    repository.createHajjRegistration.mockResolvedValue({
      ok: false,
      errorMessage: 'DUPLICATE_PASSPORT',
    });
    expect(
      await submit({ first_name: 'Aisha', last_name: 'Jansen', passport_number: 'NX1234567' }),
    ).toEqual({
      kind: 'duplicate',
      passport: { number: 'NX1234567', name: 'Aisha Jansen' },
    });
  });

  it.each([
    ['DUPLICATE_NUSUK_EMAIL', 'duplicate'],
    ['DRAFT_NOT_FOUND', 'draft_expired'],
    ['something else', 'failed'],
  ])('maps the RPC error %s to %s', async (errorMessage, kind) => {
    repository.createHajjRegistration.mockResolvedValue({ ok: false, errorMessage });
    expect(await submit()).toEqual({ kind });
  });
});
