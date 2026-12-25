/* eslint-disable no-magic-numbers -- byte-level fixtures */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { uploadHajjPackageDocument } from '@/lib/services/hajj-package/package-upload';

import {
  convertedRegistration,
  fakePackageDb,
  MAIN_PERSON_ID,
  openRegistration,
  PACKAGE_DRAFT_ID,
  PACKAGE_ORG_ID,
  PACKAGE_REGISTRATION_ID,
  PACKAGE_TOKEN,
} from '../../../../stubs/hajj-package';
import { fakeJpeg, fakePdf, fakePng } from '../../hajj-photo/fixtures';

// Card #768: one file of a customer. It is checked by content and size before anything is stored,
// stored encrypted in the registration's own folder, and answered with a reference without that folder.

const mocks = vi.hoisted(() => ({ db: null as unknown, uploadDocument: vi.fn() }));

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => mocks.db }));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  uploadDocument: mocks.uploadDocument,
}));

let db: ReturnType<typeof fakePackageDb>;
let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.resetAllMocks();
  db = fakePackageDb();
  mocks.db = db.client;
  mocks.uploadDocument.mockResolvedValue({ path: 'ignored' });
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(Date, 'now').mockReturnValue(1765000000000);
});

afterEach(() => {
  vi.restoreAllMocks();
});

type Kind = 'passport' | 'pasfoto' | 'nusuk_confirmation';

function upload(kind: Kind, bytes: Uint8Array, scope?: { organizationId: string }) {
  const file = new File([new Uint8Array(bytes)], 'from-the-phone', { type: 'text/html' });
  return uploadHajjPackageDocument(
    { token: PACKAGE_TOKEN, person_key: MAIN_PERSON_ID, kind, file },
    scope,
  );
}

const PNG_CONFIRMATION = fakePng(800, 600, 500);

describe('uploadHajjPackageDocument', () => {
  it.each([
    ['passport', fakeJpeg(1200, 800, 500), 'passport_1765000000000.jpg', 'image/jpeg'],
    ['pasfoto', fakePng(480, 640, 500), 'pasfoto_1765000000000.png', 'image/png'],
    ['nusuk_confirmation', fakePdf(), 'nusuk_confirmation_1765000000000.pdf', 'application/pdf'],
    [
      'nusuk_confirmation',
      fakeJpeg(3000, 2000),
      'nusuk_confirmation_1765000000000.jpg',
      'image/jpeg',
    ],
    ['nusuk_confirmation', PNG_CONFIRMATION, 'nusuk_confirmation_1765000000000.png', 'image/png'],
  ] as const)(
    'stores a %s encrypted in the registration’s folder',
    async (kind, bytes, ...rest) => {
      const [fileName, mimeType] = rest;
      const outcome = await upload(kind, bytes);
      expect(outcome).toEqual({ ok: true, value: { path: `${MAIN_PERSON_ID}/${fileName}` } });
      const [stored] = mocks.uploadDocument.mock.calls[0];
      expect(stored.bucket).toBe('pilgrim-documents');
      expect(stored.path).toBe(`drafts/hajj/${PACKAGE_DRAFT_ID}/${MAIN_PERSON_ID}/${fileName}`);
      expect(stored.file.type).toBe(mimeType);
      expect(db.callsOf('rpc_ensure_hajj_registration_draft')).toEqual([
        { p_registration_id: PACKAGE_REGISTRATION_ID, p_organization_id: PACKAGE_ORG_ID },
      ]);
    },
  );

  it.each([
    ['passport', fakePdf()],
    ['passport', fakePng(480, 640)],
    ['passport', fakeJpeg(1300, 800)],
    ['pasfoto', fakePng(481, 640)],
    ['pasfoto', fakeJpeg(480, 640)],
    ['pasfoto', fakePng(480, 640, 1024 * 1024 + 1)],
    ['passport', new Uint8Array()],
  ] as const)('refuses a %s Nusuk would refuse, before storing', async (kind, bytes) => {
    const outcome = await upload(kind, bytes);
    expect(outcome).toMatchObject({
      ok: false,
      refusal: { code: 'INVALID', reason: 'fileInvalid', field: 'file' },
    });
    expect(!outcome.ok && outcome.refusal.nusukMessage).toEqual(expect.any(String));
    expect(mocks.uploadDocument).not.toHaveBeenCalled();
  });

  it.each([
    ['text', new TextEncoder().encode('<html>'), 'confirmationType'],
    ['an empty file', new Uint8Array(), 'confirmationType'],
    ['more than 4 MB', fakeJpeg(100, 100, 4 * 1024 * 1024 + 1), 'confirmationSize'],
  ])('refuses %s as a Nusuk confirmation', async (_what, bytes, reason) => {
    const outcome = await upload('nusuk_confirmation', bytes);
    expect(outcome).toEqual({ ok: false, refusal: { code: 'INVALID', reason, field: 'file' } });
    expect(mocks.uploadDocument).not.toHaveBeenCalled();
  });

  it('stores nothing for a converted registration, an unknown token or another organization', async () => {
    const bytes = fakePdf();
    expect(await upload('nusuk_confirmation', bytes, { organizationId: 'x' })).toMatchObject({
      refusal: { code: 'NOT_FOUND' },
    });
    db.answer('rpc_get_hajj_registration_by_token', { data: convertedRegistration() });
    expect(await upload('nusuk_confirmation', bytes)).toMatchObject({
      refusal: { code: 'REGISTRATION_CONVERTED' },
    });
    db.refuse('rpc_get_hajj_registration_by_token', 'TOKEN_INVALID');
    expect(await upload('nusuk_confirmation', bytes)).toMatchObject({
      refusal: { code: 'NOT_FOUND' },
    });
    expect(mocks.uploadDocument).not.toHaveBeenCalled();
    expect(db.callsOf('rpc_ensure_hajj_registration_draft')).toEqual([]);
  });

  it('reports a failed storage without a path or token', async () => {
    mocks.uploadDocument.mockRejectedValue(new Error('storage down'));
    const outcome = await upload('nusuk_confirmation', fakePdf());
    expect(outcome).toEqual({ ok: false, refusal: { code: 'INTERNAL', reason: 'uploadFailed' } });
    expect(logged).toHaveBeenCalled();
  });

  it('answers NOT_FOUND when the folder can no longer be made', async () => {
    db.refuse('rpc_ensure_hajj_registration_draft', 'REGISTRATION_NOT_FOUND', 'P0002');
    db.answer('rpc_get_hajj_registration_by_token', { data: openRegistration() });
    expect(await upload('nusuk_confirmation', fakePdf())).toMatchObject({
      refusal: { code: 'NOT_FOUND' },
    });
  });
});
