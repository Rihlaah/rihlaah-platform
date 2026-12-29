/* eslint-disable no-magic-numbers -- pixel sizes of the fixture photos */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

import { fakeJpeg, fakePdf, fakePng } from '../../hajj-photo/fixtures';

// Card #683/#770: until a registration is converted an organiser adds or replaces the pasfoto and
// passport copy of every person, and the Nusuk confirmation. The checks run in a fixed order and
// every refusal stops before anything is stored.

const mocks = vi.hoisted(() => ({
  openHajjOrganizerSession: vi.fn(),
  readHajjRegistration: vi.fn(),
  consumeSharedRateLimit: vi.fn(),
  uploadHajjDraftDocument: vi.fn(),
  uploadDocument: vi.fn(),
  removeHajjDraftFiles: vi.fn(),
  ensureRegistrationDraft: vi.fn(),
  setPersonDocument: vi.fn(),
  setNusukConfirmation: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/hajj-registration-actions/open-registration', () => ({
  openHajjOrganizerSession: mocks.openHajjOrganizerSession,
  readHajjRegistration: mocks.readHajjRegistration,
}));
vi.mock('@/lib/helpers/shared-rate-limit', () => ({
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/services/hajj-registration/draft-upload-service', () => ({
  uploadHajjDraftDocument: mocks.uploadHajjDraftDocument,
  isWithinUploadSize: (_kind: string, size: number) => size > 0 && size <= 1024 * 1024,
}));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  uploadDocument: mocks.uploadDocument,
}));
vi.mock('@/lib/repositories/hajj-registration-repository', () => ({
  removeHajjDraftFiles: mocks.removeHajjDraftFiles,
  HAJJ_DOCUMENTS_BUCKET: 'pilgrim-documents',
}));
vi.mock('@/lib/services/hajj-document-add/add-document-store', () => ({
  ensureRegistrationDraft: mocks.ensureRegistrationDraft,
  setPersonDocument: mocks.setPersonDocument,
  setNusukConfirmation: mocks.setNusukConfirmation,
}));

const { addHajjRegistrationDocument } =
  await import('@/lib/services/hajj-document-add/add-document-service');

const REGISTRATION_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const DRAFT_ID = '0b9f2d4e-5a6b-4c7d-8e9f-001122334455';
const MAIN_ID = '11111111-1111-4111-8111-111111111111';
const COMPANION_ID = '22222222-2222-4222-8222-222222222222';
const ORG_ID = 'org-1';
const USER_ID = 'auth-user-1';
const STORED_PATH = `drafts/hajj/${DRAFT_ID}/0/pasfoto_1765000000000.png`;

function bytes(source: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(source);
}

function pngFile() {
  return new File([bytes(fakePng(480, 640, 2000))], 'mijn-foto.png', { type: 'image/png' });
}

function pdfFile(name = 'bevestiging.pdf') {
  return new File([bytes(fakePdf())], name, { type: 'application/pdf' });
}

function form(entries: Record<string, string | File>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    data.append(key, value);
  }
  return data;
}

function registration(status = 'new') {
  return {
    id: REGISTRATION_ID,
    status,
    persons: [
      { id: MAIN_ID, sort_order: 0, is_main_applicant: true },
      { id: COMPANION_ID, sort_order: 1, is_main_applicant: false },
    ],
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
  mocks.openHajjOrganizerSession.mockResolvedValue({ organizationId: ORG_ID, userId: USER_ID });
  mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.readHajjRegistration.mockResolvedValue(registration());
  mocks.ensureRegistrationDraft.mockResolvedValue(DRAFT_ID);
  mocks.uploadHajjDraftDocument.mockResolvedValue({ ok: true, path: STORED_PATH });
  mocks.setPersonDocument.mockResolvedValue(true);
  mocks.setNusukConfirmation.mockResolvedValue(true);
  mocks.uploadDocument.mockResolvedValue(undefined);
  mocks.removeHajjDraftFiles.mockResolvedValue(undefined);
});

function expectNothingStored() {
  expect(mocks.ensureRegistrationDraft).not.toHaveBeenCalled();
  expect(mocks.uploadHajjDraftDocument).not.toHaveBeenCalled();
  expect(mocks.uploadDocument).not.toHaveBeenCalled();
  expect(mocks.setPersonDocument).not.toHaveBeenCalled();
  expect(mocks.setNusukConfirmation).not.toHaveBeenCalled();
}

describe('addHajjRegistrationDocument: a person', () => {
  it('stores the pasfoto of the main applicant when no person is named', async () => {
    await expect(addHajjRegistrationDocument(request())).resolves.toEqual({ kind: 'added' });

    expect(mocks.uploadHajjDraftDocument).toHaveBeenCalledWith(
      expect.objectContaining({ draftId: DRAFT_ID, personKey: 0, kind: 'pasfoto' }),
    );
    expect(mocks.setPersonDocument).toHaveBeenCalledWith({
      registrationId: REGISTRATION_ID,
      organizationId: ORG_ID,
      personId: MAIN_ID,
      column: 'photo_path',
      path: STORED_PATH,
    });
  });

  it("stores a companion's passport copy in their own folder", async () => {
    const file = new File([bytes(fakeJpeg(900, 1200, 5000))], 'scan.jpg', { type: 'image/jpeg' });

    await addHajjRegistrationDocument(
      request(form({ kind: 'passport', person_id: COMPANION_ID, file })),
    );

    expect(mocks.uploadHajjDraftDocument).toHaveBeenCalledWith(
      expect.objectContaining({ personKey: 1, kind: 'passport' }),
    );
    expect(mocks.setPersonDocument).toHaveBeenCalledWith(
      expect.objectContaining({ personId: COMPANION_ID, column: 'passport_path' }),
    );
  });

  it('answers not found for a person of another registration', async () => {
    const other = '33333333-3333-4333-8333-333333333333';

    await expect(
      addHajjRegistrationDocument(
        request(form({ kind: 'photo', person_id: other, file: pngFile() })),
      ),
    ).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expectNothingStored();
  });

  it('removes its upload when the person disappeared meanwhile', async () => {
    mocks.setPersonDocument.mockResolvedValue(false);

    await expect(addHajjRegistrationDocument(request())).rejects.toBeInstanceOf(
      OrganizerNotFoundError,
    );
    expect(mocks.removeHajjDraftFiles).toHaveBeenCalledWith([STORED_PATH]);
  });
});

describe('addHajjRegistrationDocument: the Nusuk confirmation', () => {
  it.each([
    ['a PDF', pdfFile(), 'pdf', 'application/pdf'],
    ['a JPG', new File([bytes(fakeJpeg(900, 1200, 5000))], 'x'), 'jpg', 'image/jpeg'],
    ['a PNG', new File([bytes(fakePng(600, 800, 5000))], 'x'), 'png', 'image/png'],
  ])('stores %s with the type of its content', async (_label, file, extension, mimeType) => {
    await expect(
      addHajjRegistrationDocument(request(form({ kind: 'nusuk_confirmation', file }))),
    ).resolves.toEqual({ kind: 'added' });

    const [{ bucket, path, file: stored }] = mocks.uploadDocument.mock.calls[0];
    expect(bucket).toBe('pilgrim-documents');
    expect(path).toMatch(
      new RegExp(`^drafts/hajj/${DRAFT_ID}/nusuk/bevestiging_\\d+\\.${extension}$`),
    );
    expect(stored.type).toBe(mimeType);
    expect(mocks.setNusukConfirmation).toHaveBeenCalledWith({
      registrationId: REGISTRATION_ID,
      organizationId: ORG_ID,
      path,
    });
    expect(mocks.setPersonDocument).not.toHaveBeenCalled();
  });

  it.each([
    ['another type', new File(['plain text'], 'a.pdf', { type: 'application/pdf' })],
    ['an empty file', new File([], 'a.pdf')],
    ['a file over 4 MiB', new File([bytes(fakePdf()), new Uint8Array(4 * 1024 * 1024)], 'a.pdf')],
  ])('refuses %s before a draft is made', async (_label, file) => {
    const outcome = await addHajjRegistrationDocument(
      request(form({ kind: 'nusuk_confirmation', file })),
    );

    expect(outcome).toMatchObject({ kind: 'invalid_file' });
    expectNothingStored();
  });

  it('reports a storage failure without setting the column', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.uploadDocument.mockRejectedValue(new Error('down'));

    await expect(
      addHajjRegistrationDocument(request(form({ kind: 'nusuk_confirmation', file: pdfFile() }))),
    ).resolves.toEqual({ kind: 'storage_failed' });
    expect(mocks.setNusukConfirmation).not.toHaveBeenCalled();
  });

  it('removes its upload and says converted when the registration was converted meanwhile', async () => {
    mocks.setNusukConfirmation.mockResolvedValue(false);

    await expect(
      addHajjRegistrationDocument(request(form({ kind: 'nusuk_confirmation', file: pdfFile() }))),
    ).rejects.toMatchObject({ code: 'REGISTRATION_CONVERTED' });
    expect(mocks.removeHajjDraftFiles).toHaveBeenCalledTimes(1);
  });
});

describe('addHajjRegistrationDocument: order of checks', () => {
  it('stops at authentication (401 and 403) before anything else', async () => {
    mocks.openHajjOrganizerSession.mockRejectedValueOnce(new OrganizerAuthError('x'));
    await expect(addHajjRegistrationDocument(request())).rejects.toBeInstanceOf(OrganizerAuthError);
    mocks.openHajjOrganizerSession.mockRejectedValueOnce(new OrganizerForbiddenError('x'));
    await expect(addHajjRegistrationDocument(request())).rejects.toBeInstanceOf(
      OrganizerForbiddenError,
    );
    expect(mocks.consumeSharedRateLimit).not.toHaveBeenCalled();
    expect(mocks.readHajjRegistration).not.toHaveBeenCalled();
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
    expect(mocks.readHajjRegistration).not.toHaveBeenCalled();
    expect(call.readForm).not.toHaveBeenCalled();
  });

  it('reads the registration as the organiser before the file', async () => {
    mocks.readHajjRegistration.mockRejectedValue(new OrganizerNotFoundError('x'));
    const call = request();

    await expect(addHajjRegistrationDocument(call)).rejects.toBeInstanceOf(OrganizerNotFoundError);
    expect(call.readForm).not.toHaveBeenCalled();
    expectNothingStored();
  });

  it('refuses a converted registration', async () => {
    mocks.readHajjRegistration.mockResolvedValue(registration('converted'));

    await expect(addHajjRegistrationDocument(request())).rejects.toMatchObject({
      code: 'REGISTRATION_CONVERTED',
    });
    expectNothingStored();
  });

  it.each([
    ['no form', null],
    ['an unknown kind', form({ kind: 'visa', file: pngFile() })],
    ['no file', form({ kind: 'photo' })],
    ['a text instead of a file', form({ kind: 'photo', file: 'drafts/hajj/x/0/a.png' })],
    ['a person id that is no uuid', form({ kind: 'photo', person_id: '1', file: pngFile() })],
  ])('refuses %s as an invalid request', async (_label, formData) => {
    expect(await addHajjRegistrationDocument(request(formData))).toEqual({
      kind: 'invalid_request',
    });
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
  ])('refuses %s as a pasfoto before a draft is made', async (_label, file) => {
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

  it('reports a storage failure without setting the column', async () => {
    mocks.uploadHajjDraftDocument.mockResolvedValue({ ok: false, reason: 'storage' });

    expect(await addHajjRegistrationDocument(request())).toEqual({ kind: 'storage_failed' });
    expect(mocks.setPersonDocument).not.toHaveBeenCalled();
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

  it('removes its upload and rethrows when setting the column fails', async () => {
    mocks.setPersonDocument.mockRejectedValue(new Error('db down'));

    await expect(addHajjRegistrationDocument(request())).rejects.toThrow('db down');
    expect(mocks.removeHajjDraftFiles).toHaveBeenCalledWith([STORED_PATH]);
  });
});
