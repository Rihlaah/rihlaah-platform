import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PassportUpdateError } from '@/lib/repositories/passport/passport-update-token-repository';
import { submitPassportUpdate } from '@/lib/services/pilgrim/passport-update-submit-service';

import type * as TokenRepository from '@/lib/repositories/passport/passport-update-token-repository';

/**
 * Card #250: the public passport-update submit service. The token is
 * classified before anything is written, the uploaded copy is removed again
 * whenever the redemption RPC refuses, and an insufficient passport earns the
 * pilgrim a replacement link.
 */

// ── Module boundaries ────────────────────────────────────────────────────────

const findPassportUpdateTokenByTokenMock = vi.fn();
const updatePilgrimPassportByTokenMock = vi.fn();

vi.mock('@/lib/repositories/passport/passport-update-token-repository', async () => {
  const actual = await vi.importActual<typeof TokenRepository>(
    '@/lib/repositories/passport/passport-update-token-repository',
  );
  return {
    ...actual,
    findPassportUpdateTokenByToken: (token: string) => findPassportUpdateTokenByTokenMock(token),
    updatePilgrimPassportByToken: (input: unknown) => updatePilgrimPassportByTokenMock(input),
  };
});

const uploadDocumentMock = vi.fn();
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  uploadDocument: (params: unknown) => uploadDocumentMock(params),
}));

const sendPassportUpdateLinkMock = vi.fn();
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  sendPassportUpdateLink: (input: unknown) => sendPassportUpdateLinkMock(input),
}));

const storageRemoveMock = vi.fn();
const storageFromMock = vi.fn(() => ({ remove: storageRemoveMock }));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ storage: { from: storageFromMock } }),
}));

// ── Fixtures ─────────────────────────────────────────────────────────────────

const TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687';
const PILGRIM_ID = 'pilgrim-1';
const TRIP_ID = 'trip-1';
const UPLOADED_PATH = 'pilgrim-1_1757700000000_paspoort_nieuw.pdf';
const UPLOADED_URL = 'https://cdn.test/pilgrim-documents/paspoort.pdf';
const HOUR_MS = 3_600_000;

const FAILING_TRIPS = [
  {
    trip_id: TRIP_ID,
    trip_name: 'Umrah maart',
    end_date: '2026-03-20',
    required_until: '2026-09-20',
  },
];

function buildTokenRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'token-1',
    pilgrim_id: PILGRIM_ID,
    trip_id: TRIP_ID,
    token: TOKEN,
    expires_at: new Date(Date.now() + HOUR_MS).toISOString(),
    used_at: null,
    revoked_at: null,
    created_at: new Date().toISOString(),
    pilgrim: {
      id: PILGRIM_ID,
      first_name: 'Amina',
      last_name: 'Booker',
      organization_id: 'org-1',
    },
    ...overrides,
  };
}

function buildFile(): File {
  return new File(['bytes'], 'paspoort nieuw.pdf', { type: 'application/pdf' });
}

function submit() {
  return submitPassportUpdate({
    token: TOKEN,
    passportNumber: 'NL1234567',
    passportExpiryDate: '2032-01-31',
    file: buildFile(),
  });
}

beforeEach(() => {
  findPassportUpdateTokenByTokenMock.mockReset();
  updatePilgrimPassportByTokenMock.mockReset();
  uploadDocumentMock.mockReset();
  sendPassportUpdateLinkMock.mockReset();
  storageRemoveMock.mockReset();
  storageFromMock.mockClear();
  uploadDocumentMock.mockResolvedValue({ path: UPLOADED_PATH, publicUrl: UPLOADED_URL });
});

afterEach(() => {
  vi.clearAllMocks();
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe('submitPassportUpdate token classification', () => {
  it('returns TOKEN_NOT_FOUND without uploading anything', async () => {
    findPassportUpdateTokenByTokenMock.mockResolvedValue(null);

    await expect(submit()).resolves.toEqual({ ok: false, code: 'TOKEN_NOT_FOUND' });
    expect(uploadDocumentMock).not.toHaveBeenCalled();
    expect(updatePilgrimPassportByTokenMock).not.toHaveBeenCalled();
  });

  it('returns TOKEN_REVOKED without uploading anything', async () => {
    findPassportUpdateTokenByTokenMock.mockResolvedValue(
      buildTokenRecord({ revoked_at: new Date().toISOString() }),
    );

    await expect(submit()).resolves.toEqual({ ok: false, code: 'TOKEN_REVOKED' });
    expect(uploadDocumentMock).not.toHaveBeenCalled();
  });

  it('returns TOKEN_ALREADY_USED without uploading anything', async () => {
    findPassportUpdateTokenByTokenMock.mockResolvedValue(
      buildTokenRecord({ used_at: new Date().toISOString() }),
    );

    await expect(submit()).resolves.toEqual({ ok: false, code: 'TOKEN_ALREADY_USED' });
    expect(uploadDocumentMock).not.toHaveBeenCalled();
  });

  it('returns TOKEN_EXPIRED without uploading anything', async () => {
    findPassportUpdateTokenByTokenMock.mockResolvedValue(
      buildTokenRecord({ expires_at: new Date(Date.now() - HOUR_MS).toISOString() }),
    );

    await expect(submit()).resolves.toEqual({ ok: false, code: 'TOKEN_EXPIRED' });
    expect(uploadDocumentMock).not.toHaveBeenCalled();
  });
});

describe('submitPassportUpdate happy path', () => {
  beforeEach(() => {
    findPassportUpdateTokenByTokenMock.mockResolvedValue(buildTokenRecord());
    updatePilgrimPassportByTokenMock.mockResolvedValue({
      pilgrimId: PILGRIM_ID,
      tripsChecked: 2,
      alertsResolved: 1,
    });
  });

  it('uploads the copy under the sanitised final-document path', async () => {
    await submit();

    const uploadArgs = uploadDocumentMock.mock.calls[0][0] as { bucket: string; path: string };
    expect(uploadArgs.bucket).toBe('pilgrim-documents');
    expect(uploadArgs.path).toMatch(/^pilgrim-1_\d+_paspoort_nieuw\.pdf$/);
  });

  it('redeems the token with the uploaded document and returns the RPC counters', async () => {
    await expect(submit()).resolves.toEqual({ ok: true, tripsChecked: 2, alertsResolved: 1 });

    expect(updatePilgrimPassportByTokenMock).toHaveBeenCalledWith({
      token: TOKEN,
      passportNumber: 'NL1234567',
      passportExpiryDate: '2032-01-31',
      documentName: 'paspoort nieuw.pdf',
      documentUrl: UPLOADED_URL,
    });
    expect(storageRemoveMock).not.toHaveBeenCalled();
  });
});

describe('submitPassportUpdate insufficient passport', () => {
  beforeEach(() => {
    findPassportUpdateTokenByTokenMock.mockResolvedValue(buildTokenRecord());
    updatePilgrimPassportByTokenMock.mockRejectedValue(
      new PassportUpdateError('PASSPORT_STILL_INSUFFICIENT', FAILING_TRIPS),
    );
  });

  it('removes the orphaned upload, resends the link and reports newLinkSent', async () => {
    sendPassportUpdateLinkMock.mockResolvedValue({
      sent: true,
      tokenId: 'token-2',
      recipient: 'amina@example.com',
    });

    await expect(submit()).resolves.toEqual({
      ok: false,
      code: 'PASSPORT_STILL_INSUFFICIENT',
      failingTrips: FAILING_TRIPS,
      newLinkSent: true,
    });

    expect(storageFromMock).toHaveBeenCalledWith('pilgrim-documents');
    expect(storageRemoveMock).toHaveBeenCalledWith([UPLOADED_PATH]);
    expect(sendPassportUpdateLinkMock).toHaveBeenCalledWith({
      pilgrimId: PILGRIM_ID,
      tripId: TRIP_ID,
      reuseActiveToken: false,
    });
  });

  it('reports newLinkSent false when the resend is skipped', async () => {
    sendPassportUpdateLinkMock.mockResolvedValue({ sent: false, reason: 'no_recipient_email' });

    const result = await submit();

    expect(result).toEqual({
      ok: false,
      code: 'PASSPORT_STILL_INSUFFICIENT',
      failingTrips: FAILING_TRIPS,
      newLinkSent: false,
    });
  });

  it('reports newLinkSent false when the resend throws', async () => {
    sendPassportUpdateLinkMock.mockRejectedValue(new Error('resend boom'));

    const result = await submit();

    expect(result).toMatchObject({ code: 'PASSPORT_STILL_INSUFFICIENT', newLinkSent: false });
  });
});

describe('submitPassportUpdate RPC failures', () => {
  beforeEach(() => {
    findPassportUpdateTokenByTokenMock.mockResolvedValue(buildTokenRecord());
  });

  it('propagates a token error from the RPC and removes the upload', async () => {
    updatePilgrimPassportByTokenMock.mockRejectedValue(
      new PassportUpdateError('TOKEN_ALREADY_USED'),
    );

    await expect(submit()).resolves.toEqual({ ok: false, code: 'TOKEN_ALREADY_USED' });
    expect(storageRemoveMock).toHaveBeenCalledWith([UPLOADED_PATH]);
    expect(sendPassportUpdateLinkMock).not.toHaveBeenCalled();
  });

  it('maps an unrecognised failure to UNKNOWN and removes the upload', async () => {
    updatePilgrimPassportByTokenMock.mockRejectedValue(new Error('network down'));

    await expect(submit()).resolves.toEqual({ ok: false, code: 'UNKNOWN' });
    expect(storageRemoveMock).toHaveBeenCalledWith([UPLOADED_PATH]);
  });
});
