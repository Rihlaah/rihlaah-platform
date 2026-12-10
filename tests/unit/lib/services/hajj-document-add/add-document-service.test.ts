/* eslint-disable no-magic-numbers -- pixel sizes of the fixture photos */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

import { fakeJpeg, fakePdf, fakePng } from '../../hajj-photo/fixtures';

import type { HajjDocumentState } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #683: an organiser adds a MISSING pasfoto or passport copy of the main booker. The checks run
// in a fixed order, every refusal stops before anything is stored, and the column is only set while
// it is still empty; a lost race removes the object it just uploaded.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  consumeSharedRateLimit: vi.fn(),
  getHajjRegistrationDetail: vi.fn(),
  uploadHajjDraftDocument: vi.fn(),
  removeHajjDraftFiles: vi.fn(),
  ensureRegistrationDraft: vi.fn(),
  claimMainBookerDocument: vi.fn(),
  readMainBookerDocumentPath: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/helpers/shared-rate-limit', () => ({
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/services/hajj-dashboard/hajj-dashboard-service', () => ({
  getHajjRegistrationDetail: mocks.getHajjRegistrationDetail,
}));
vi.mock('@/lib/services/hajj-registration/draft-upload-service', () => ({
  uploadHajjDraftDocument: mocks.uploadHajjDraftDocument,
  isWithinUploadSize: (_kind: string, size: number) => size > 0 && size <= 1024 * 1024,
}));
vi.mock('@/lib/repositories/hajj-registration-repository', () => ({
  removeHajjDraftFiles: mocks.removeHajjDraftFiles,
}));
vi.mock('@/lib/services/hajj-document-add/add-document-store', () => ({
  ensureRegistrationDraft: mocks.ensureRegistrationDraft,
  claimMainBookerDocument: mocks.claimMainBookerDocument,
  readMainBookerDocumentPath: mocks.readMainBookerDocumentPath,
}));

const { addHajjRegistrationDocument } =
  await import('@/lib/services/hajj-document-add/add-document-service');

const REGISTRATION_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const DRAFT_ID = '0b9f2d4e-5a6b-4c7d-8e9f-001122334455';
const ORG_ID = 'org-1';
const USER_ID = 'auth-user-1';
const STORED_PATH = `drafts/hajj/${DRAFT_ID}/0/pasfoto_1765000000000.png`;
const PASSPORT_PATH = `drafts/hajj/${DRAFT_ID}/0/passport_1765000000000.jpg`;

// A copy on a plain ArrayBuffer, as File accepts.
function bytes(source: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(source);
}

function pngFile() {
  return new File([bytes(fakePng(480, 640, 2000))], 'mijn-foto.png', { type: 'image/png' });
}

function form(entries: Record<string, string | File>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    data.append(key, value);
  }
  return data;
}

function detail(documents: { photo: HajjDocumentState; passport: HajjDocumentState } | null) {
  return {
    id: REGISTRATION_ID,
    mainBooker: documents ? { firstName: 'Aisha', documents } : null,
  };
}

function request(formData: FormData | null = form({ kind: 'photo', file: pngFile() })) {
  return {
    authHeader: 'Bearer token',
    organizationId: ORG_ID,
    registrationId: REGISTRATION_ID,
    readForm: vi.fn(async () => formData),
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ userId: USER_ID, organizationId: ORG_ID });
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.getHajjRegistrationDetail.mockResolvedValue(
    detail({ photo: 'addable', passport: 'addable' }),
  );
  mocks.ensureRegistrationDraft.mockResolvedValue(DRAFT_ID);
  mocks.uploadHajjDraftDocument.mockResolvedValue({ ok: true, path: STORED_PATH });
  mocks.claimMainBookerDocument.mockResolvedValue(true);
  mocks.readMainBookerDocumentPath.mockResolvedValue('drafts/hajj/x/0/pasfoto_1.png');
  mocks.removeHajjDraftFiles.mockResolvedValue(undefined);
});

function expectNothingStored() {
  expect(mocks.ensureRegistrationDraft).not.toHaveBeenCalled();
  expect(mocks.uploadHajjDraftDocument).not.toHaveBeenCalled();
  expect(mocks.claimMainBookerDocument).not.toHaveBeenCalled();
}

describe('addHajjRegistrationDocument: success', () => {
  it('stores the pasfoto in the registration draft and claims the empty column', async () => {
    const outcome = await addHajjRegistrationDocument(request());

    expect(outcome).toEqual({ kind: 'added' });
    expect(mocks.ensureRegistrationDraft).toHaveBeenCalledWith(REGISTRATION_ID, ORG_ID);
    expect(mocks.uploadHajjDraftDocument).toHaveBeenCalledWith(
      expect.objectContaining({ draftId: DRAFT_ID, personKey: 0, kind: 'pasfoto' }),
    );
    expect(mocks.claimMainBookerDocument).toHaveBeenCalledWith({
      registrationId: REGISTRATION_ID,
      organizationId: ORG_ID,
      column: 'photo_path',
      path: STORED_PATH,
    });
    expect(mocks.removeHajjDraftFiles).not.toHaveBeenCalled();
  });

  it('stores a passport copy in passport_path', async () => {
    mocks.uploadHajjDraftDocument.mockResolvedValue({ ok: true, path: PASSPORT_PATH });
    const file = new File([bytes(fakeJpeg(900, 1200, 5000))], 'scan.jpg', { type: 'image/jpeg' });

    const outcome = await addHajjRegistrationDocument(request(form({ kind: 'passport', file })));

    expect(outcome).toEqual({ kind: 'added' });
    expect(mocks.uploadHajjDraftDocument).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'passport' }),
    );
    expect(mocks.claimMainBookerDocument).toHaveBeenCalledWith(
      expect.objectContaining({ column: 'passport_path', path: PASSPORT_PATH }),
    );
  });

  it('checks the registration for the organisation it authenticated', async () => {
    await addHajjRegistrationDocument(request());

    expect(mocks.getHajjRegistrationDetail).toHaveBeenCalledWith({
      authHeader: 'Bearer token',
      organizationId: ORG_ID,
      registrationId: REGISTRATION_ID,
    });
  });
});

describe('addHajjRegistrationDocument: order of checks', () => {
  it('stops at authentication (401 and 403) before anything else', async () => {
    mocks.authenticateOrganizer.mockRejectedValueOnce(new OrganizerAuthError('x'));
    await expect(addHajjRegistrationDocument(request())).rejects.toBeInstanceOf(OrganizerAuthError);
    mocks.authenticateOrganizer.mockRejectedValueOnce(new OrganizerForbiddenError('x'));
    await expect(addHajjRegistrationDocument(request())).rejects.toBeInstanceOf(
      OrganizerForbiddenError,
    );
    expect(mocks.consumeSharedRateLimit).not.toHaveBeenCalled();
    expect(mocks.getHajjRegistrationDetail).not.toHaveBeenCalled();
  });

  it('counts the budget per signed-in user and refuses with the retry time', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 120 });
    const call = request();

    expect(await addHajjRegistrationDocument(call)).toEqual({
      kind: 'rate_limited',
      retryAfterSeconds: 120,
    });
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: 'hajj-add-document', clientIp: USER_ID }),
    );
    expect(mocks.getHajjRegistrationDetail).not.toHaveBeenCalled();
    expect(call.readForm).not.toHaveBeenCalled();
  });

  it('answers not found for an unknown, foreign or module-off registration before reading the file', async () => {
    mocks.getHajjRegistrationDetail.mockRejectedValue(new OrganizerNotFoundError('x'));
    const call = request();

    await expect(addHajjRegistrationDocument(call)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(call.readForm).not.toHaveBeenCalled();
    expectNothingStored();
  });

  it('answers not found when the registration has no main booker', async () => {
    mocks.getHajjRegistrationDetail.mockResolvedValue(detail(null));

    await expect(addHajjRegistrationDocument(request())).rejects.toBeInstanceOf(
      OrganizerNotFoundError,
    );
    expectNothingStored();
  });

  it.each([
    ['no form', null],
    ['an unknown kind', form({ kind: 'visa', file: pngFile() })],
    ['no file', form({ kind: 'photo' })],
    ['a text instead of a file', form({ kind: 'photo', file: 'drafts/hajj/x/0/a.png' })],
  ])('refuses %s as an invalid request', async (_label, formData) => {
    expect(await addHajjRegistrationDocument(request(formData))).toEqual({
      kind: 'invalid_request',
    });
    expectNothingStored();
  });

  it('refuses a kind the season does not ask for', async () => {
    mocks.getHajjRegistrationDetail.mockResolvedValue(
      detail({ photo: 'not_requested', passport: 'addable' }),
    );

    expect(await addHajjRegistrationDocument(request())).toEqual({ kind: 'not_requested' });
    expectNothingStored();
  });

  it('never replaces a document that is already there', async () => {
    mocks.getHajjRegistrationDetail.mockResolvedValue(
      detail({ photo: 'present', passport: 'addable' }),
    );

    expect(await addHajjRegistrationDocument(request())).toEqual({ kind: 'already_present' });
    expectNothingStored();
  });

  it.each([
    ['a PDF', new File([bytes(fakePdf())], 'a.png', { type: 'image/png' })],
    ['a JPEG named .png', new File([bytes(fakeJpeg(480, 640))], 'a.png', { type: 'image/png' })],
    [
      'a PNG of the wrong size',
      new File([bytes(fakePng(600, 800))], 'a.png', { type: 'image/png' }),
    ],
    ['an empty file', new File([], 'a.png', { type: 'image/png' })],
    ['a file over 1 MB', new File([bytes(fakePng(480, 640, 1024 * 1024 + 1))], 'a.png')],
  ])('refuses %s by its content before a draft is made', async (_label, file) => {
    const outcome = await addHajjRegistrationDocument(request(form({ kind: 'photo', file })));

    expect(outcome).toMatchObject({ kind: 'invalid_file' });
    expect((outcome as { message: string }).message).toMatch(/\S/);
    expectNothingStored();
  });
});

describe('addHajjRegistrationDocument: storing', () => {
  it('answers not found when the draft folder cannot be ensured for this organisation', async () => {
    mocks.ensureRegistrationDraft.mockResolvedValue(null);

    await expect(addHajjRegistrationDocument(request())).rejects.toBeInstanceOf(
      OrganizerNotFoundError,
    );
    expect(mocks.uploadHajjDraftDocument).not.toHaveBeenCalled();
  });

  it('reports a storage failure without claiming the column', async () => {
    mocks.uploadHajjDraftDocument.mockResolvedValue({ ok: false, reason: 'storage' });

    expect(await addHajjRegistrationDocument(request())).toEqual({ kind: 'storage_failed' });
    expect(mocks.claimMainBookerDocument).not.toHaveBeenCalled();
  });

  it('passes a refusal of the shared validator on', async () => {
    mocks.uploadHajjDraftDocument.mockResolvedValue({
      ok: false,
      reason: 'invalid_file',
      message: 'Het bestand is groter dan 1 MB.',
    });

    expect(await addHajjRegistrationDocument(request())).toEqual({
      kind: 'invalid_file',
      message: 'Het bestand is groter dan 1 MB.',
    });
  });

  it('removes its own upload and answers lost_race when another organiser won', async () => {
    mocks.claimMainBookerDocument.mockResolvedValue(false);

    expect(await addHajjRegistrationDocument(request())).toEqual({ kind: 'lost_race' });
    expect(mocks.removeHajjDraftFiles).toHaveBeenCalledWith([STORED_PATH]);
  });

  it('keeps the object when the winner points at the same path', async () => {
    mocks.claimMainBookerDocument.mockResolvedValue(false);
    mocks.readMainBookerDocumentPath.mockResolvedValue(STORED_PATH);

    expect(await addHajjRegistrationDocument(request())).toEqual({ kind: 'lost_race' });
    expect(mocks.removeHajjDraftFiles).not.toHaveBeenCalled();
  });

  it('keeps the object when the current column cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.claimMainBookerDocument.mockResolvedValue(false);
    mocks.readMainBookerDocumentPath.mockRejectedValue(new Error('down'));

    expect(await addHajjRegistrationDocument(request())).toEqual({ kind: 'lost_race' });
    expect(mocks.removeHajjDraftFiles).not.toHaveBeenCalled();
  });

  it('removes its upload and rethrows when the claim itself fails', async () => {
    mocks.claimMainBookerDocument.mockRejectedValue(new Error('db down'));
    mocks.readMainBookerDocumentPath.mockResolvedValue(null);

    await expect(addHajjRegistrationDocument(request())).rejects.toThrow('db down');
    expect(mocks.removeHajjDraftFiles).toHaveBeenCalledWith([STORED_PATH]);
  });

  it('never logs the stored path', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warnings = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    mocks.claimMainBookerDocument.mockResolvedValue(false);
    mocks.readMainBookerDocumentPath.mockRejectedValue(new Error('down'));

    await addHajjRegistrationDocument(request());

    const logged = JSON.stringify([...errors.mock.calls, ...warnings.mock.calls]);
    expect(logged).not.toContain('drafts/');
    expect(logged).not.toContain(DRAFT_ID);
  });
});
