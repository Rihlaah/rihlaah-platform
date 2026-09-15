// @vitest-environment node
// NextRequest's multipart formData() parser (undici) rejects jsdom's File/
// FormData polyfills at a webidl brand check, so this suite runs under the
// Node environment where those globals are undici's own classes.
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Card #250: status mapping of the public passport-update endpoint. The
 * service is mocked — this suite only asserts validation and the code → status
 * translation.
 */

const submitPassportUpdateMock = vi.fn();
vi.mock('@/lib/services/pilgrim/passport-update-submit-service', () => ({
  submitPassportUpdate: (input: unknown) => submitPassportUpdateMock(input),
}));

const { POST } = await import('@/app/api/public/passport-update/route');

const VALID_TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687';
const ENDPOINT = 'https://app.test/api/public/passport-update';

const FAILING_TRIPS = [
  {
    trip_id: 'trip-1',
    trip_name: 'Umrah maart',
    end_date: '2026-03-20',
    required_until: '2026-09-20',
  },
];

interface RequestFields {
  token?: string;
  passportNumber?: string;
  passportExpiryDate?: string;
  file?: File | null;
}

function buildRequest(fields: RequestFields = {}): NextRequest {
  const formData = new FormData();
  formData.append('token', fields.token ?? VALID_TOKEN);
  formData.append('passport_number', fields.passportNumber ?? 'NL1234567');
  formData.append('passport_expiry_date', fields.passportExpiryDate ?? '2032-01-31');
  const file =
    fields.file === undefined
      ? new File(['bytes'], 'paspoort.pdf', { type: 'application/pdf' })
      : fields.file;
  if (file) {
    formData.append('file', file);
  }
  return new NextRequest(ENDPOINT, { method: 'POST', body: formData });
}

async function postAndRead(fields: RequestFields = {}) {
  const response = await POST(buildRequest(fields));
  const body = (await response.json()) as Record<string, unknown>;
  return { status: response.status, body };
}

beforeEach(() => {
  submitPassportUpdateMock.mockReset();
});

describe('POST /api/public/passport-update validation', () => {
  it('rejects a token that is not 48 hex characters (400) and never calls the service', async () => {
    const { status, body } = await postAndRead({ token: 'not-a-token' });

    expect(status).toBe(400);
    expect(body.error).toBe('Invalid request data');
    expect(body.details).toBeDefined();
    expect(submitPassportUpdateMock).not.toHaveBeenCalled();
  });

  it('rejects a missing file (400)', async () => {
    const { status } = await postAndRead({ file: null });

    expect(status).toBe(400);
    expect(submitPassportUpdateMock).not.toHaveBeenCalled();
  });

  it('rejects a disallowed file type (400)', async () => {
    const { status } = await postAndRead({
      file: new File(['<svg />'], 'paspoort.svg', { type: 'image/svg+xml' }),
    });

    expect(status).toBe(400);
    expect(submitPassportUpdateMock).not.toHaveBeenCalled();
  });

  it('rejects a malformed expiry date (400)', async () => {
    const { status } = await postAndRead({ passportExpiryDate: '31-01-2032' });

    expect(status).toBe(400);
    expect(submitPassportUpdateMock).not.toHaveBeenCalled();
  });
});

describe('POST /api/public/passport-update status mapping', () => {
  it('returns 200 with { ok: true } on success', async () => {
    submitPassportUpdateMock.mockResolvedValue({ ok: true, tripsChecked: 2, alertsResolved: 1 });

    const { status, body } = await postAndRead();

    expect(status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(submitPassportUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        token: VALID_TOKEN,
        passportNumber: 'NL1234567',
        passportExpiryDate: '2032-01-31',
      }),
    );
  });

  it('returns 422 with the failing trips for PASSPORT_STILL_INSUFFICIENT', async () => {
    submitPassportUpdateMock.mockResolvedValue({
      ok: false,
      code: 'PASSPORT_STILL_INSUFFICIENT',
      failingTrips: FAILING_TRIPS,
      newLinkSent: true,
    });

    const { status, body } = await postAndRead();

    expect(status).toBe(422);
    expect(body).toEqual({
      error: 'PASSPORT_STILL_INSUFFICIENT',
      failingTrips: FAILING_TRIPS,
      newLinkSent: true,
    });
  });

  it('returns 404 for TOKEN_NOT_FOUND', async () => {
    submitPassportUpdateMock.mockResolvedValue({ ok: false, code: 'TOKEN_NOT_FOUND' });

    const { status, body } = await postAndRead();

    expect(status).toBe(404);
    expect(body).toEqual({ error: 'TOKEN_NOT_FOUND' });
  });

  it.each(['TOKEN_REVOKED', 'TOKEN_ALREADY_USED', 'TOKEN_EXPIRED'])(
    'returns 410 for %s',
    async (code) => {
      submitPassportUpdateMock.mockResolvedValue({ ok: false, code });

      const { status, body } = await postAndRead();

      expect(status).toBe(410);
      expect(body).toEqual({ error: code });
    },
  );

  it('returns 400 for PASSPORT_NUMBER_REQUIRED', async () => {
    submitPassportUpdateMock.mockResolvedValue({ ok: false, code: 'PASSPORT_NUMBER_REQUIRED' });

    const { status, body } = await postAndRead();

    expect(status).toBe(400);
    expect(body).toEqual({ error: 'PASSPORT_NUMBER_REQUIRED' });
  });

  it('returns a generic 500 for UNKNOWN without leaking internals', async () => {
    submitPassportUpdateMock.mockResolvedValue({ ok: false, code: 'UNKNOWN' });

    const { status, body } = await postAndRead();

    expect(status).toBe(500);
    expect(body).toEqual({ error: 'Internal server error' });
  });

  it('returns a generic 500 when the service throws', async () => {
    submitPassportUpdateMock.mockRejectedValue(new Error('supabase exploded'));

    const { status, body } = await postAndRead();

    expect(status).toBe(500);
    expect(body).toEqual({ error: 'Internal server error' });
  });
});
