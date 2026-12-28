import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Stub Resend key BEFORE the route handler module loads (route → service →
// completion service → email sender → Resend client construction).
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
process.env.ADMIN_SECRET = 'unit-admin-secret';

const sendPilgrimActivationMock = vi.fn();

vi.mock('@/lib/services/internal/internal-pilgrim-activation-service', () => ({
  sendPilgrimActivation: sendPilgrimActivationMock,
}));

const validBody = {
  bookingId: 'b-1',
  organizationId: 'o-1',
};

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/internal/send-pilgrim-activation', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sendPilgrimActivationMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/internal/send-pilgrim-activation', () => {
  it('returns 401 when x-admin-secret is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-pilgrim-activation/route');
    const res = await POST(makeRequest(validBody));

    expect(res.status).toBe(401);
    expect(sendPilgrimActivationMock).not.toHaveBeenCalled();
  });

  it('returns 401 when x-admin-secret is wrong', async () => {
    const { POST } = await import('@/app/api/internal/send-pilgrim-activation/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'wrong-secret' }));

    expect(res.status).toBe(401);
    expect(sendPilgrimActivationMock).not.toHaveBeenCalled();
  });

  it('returns 400 when bookingId is missing', async () => {
    const { InternalValidationError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendPilgrimActivationMock.mockRejectedValue(
      new InternalValidationError('bookingId and organizationId are required'),
    );

    const { POST } = await import('@/app/api/internal/send-pilgrim-activation/route');
    const res = await POST(
      makeRequest(
        { ...validBody, bookingId: undefined },
        { 'x-admin-secret': 'unit-admin-secret' },
      ),
    );

    expect(res.status).toBe(400);
  });

  it('returns 404 when the booking does not belong to the organization', async () => {
    const { InternalNotFoundError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendPilgrimActivationMock.mockRejectedValue(new InternalNotFoundError('Booking not found'));

    const { POST } = await import('@/app/api/internal/send-pilgrim-activation/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
  });

  it('delegates to sendPilgrimActivation and returns 200 with counts on success', async () => {
    sendPilgrimActivationMock.mockResolvedValue({ success: true, activated: 2, skipped: 1 });

    const { POST } = await import('@/app/api/internal/send-pilgrim-activation/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(sendPilgrimActivationMock).toHaveBeenCalledWith(validBody);
    expect(body).toEqual({
      success: true,
      activated: 2,
      skipped: 1,
      message: 'Activation emails sent: 2, skipped: 1',
    });
  });

  it('returns a generic message (no .details leak) when the service throws InternalEmailError', async () => {
    const { InternalEmailError } = await import('@/lib/services/internal/internal-service-errors');
    sendPilgrimActivationMock.mockRejectedValue(
      new InternalEmailError('Failed to send email', { hint: 'raw provider detail' }),
    );

    const { POST } = await import('@/app/api/internal/send-pilgrim-activation/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({ error: 'Failed to send email' });
    expect(body).not.toHaveProperty('details');
  });
});

// -----------------------------------------------------------
// Organization cross-check (exercises the real service, not the mock)
// -----------------------------------------------------------

function makeQueryResult(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
    single: () => Promise.resolve(result),
  };
  return chain;
}

const statusOf = (pilgrimId: string, userId: string, reason: string) => ({
  pilgrimId,
  userId,
  status: 'no_access',
  reason,
  accessFrom: null,
});

async function loadRealRoute(bookingLookup: { data: unknown; error: unknown }) {
  vi.resetModules();
  vi.doUnmock('@/lib/services/internal/internal-pilgrim-activation-service');
  vi.doMock('@/lib/supabase/admin', () => ({
    getSupabaseAdmin: () => ({
      from: () => makeQueryResult(bookingLookup),
    }),
  }));
  return import('@/app/api/internal/send-pilgrim-activation/route');
}

describe('POST /api/internal/send-pilgrim-activation (organization cross-check)', () => {
  afterEach(async () => {
    vi.doMock('@/lib/services/internal/internal-pilgrim-activation-service', () => ({
      sendPilgrimActivation: sendPilgrimActivationMock,
    }));
    vi.resetModules();
  });

  it('returns 404 and does not activate pilgrims when the booking belongs to a different organization', async () => {
    const startAccessForBookingMock = vi.fn();
    vi.doMock('@/lib/services/booking/booking-completion-service', () => ({
      startAccessForBooking: startAccessForBookingMock,
    }));

    const { POST } = await loadRealRoute({ data: null, error: { message: 'no rows' } });
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
    expect(startAccessForBookingMock).not.toHaveBeenCalled();
  });

  it('returns 200 and activates pilgrims when the booking belongs to the caller organization', async () => {
    const startAccessForBookingMock = vi.fn().mockResolvedValue({
      statuses: [
        statusOf('p-1', 'user-1', 'mail_pending'),
        // On the login of p-1: one account, one mail.
        statusOf('p-2', 'user-1', 'mail_pending'),
        statusOf('p-3', 'user-3', 'mail_pending'),
        statusOf('p-4', 'user-4', 'deposit_open'),
      ],
      withoutAccountPages: new Set(['p-3']),
    });
    vi.doMock('@/lib/services/booking/booking-completion-service', () => ({
      startAccessForBooking: startAccessForBookingMock,
    }));

    const { POST } = await loadRealRoute({ data: { id: validBody.bookingId }, error: null });
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(startAccessForBookingMock).toHaveBeenCalledWith({
      bookingId: validBody.bookingId,
      organizationId: validBody.organizationId,
    });
    expect(body).toEqual({
      success: true,
      activated: 1,
      skipped: 1,
      accountPagesMissing: 1,
      pilgrims: [
        { pilgrimId: 'p-1', status: 'no_access', reason: 'mail_pending', accessFrom: null },
        { pilgrimId: 'p-2', status: 'no_access', reason: 'mail_pending', accessFrom: null },
        { pilgrimId: 'p-3', status: 'no_access', reason: 'mail_pending', accessFrom: null },
        { pilgrimId: 'p-4', status: 'no_access', reason: 'deposit_open', accessFrom: null },
      ],
      message: 'Activation emails sent: 1, skipped: 1',
    });
  });
});
