import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Stub Resend key BEFORE the route handler module loads (route → service →
// email sender → Resend client construction).
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
process.env.ADMIN_SECRET = 'unit-admin-secret';

const sendPaymentReceiptMock = vi.fn();

vi.mock('@/lib/services/internal/internal-payment-receipt-service', () => ({
  sendPaymentReceipt: sendPaymentReceiptMock,
}));

const validBody = {
  bookingId: 'b-1',
  paymentAmount: 100,
  paymentMethod: 'ideal',
  organizationId: 'o-1',
};

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/internal/send-payment-receipt', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sendPaymentReceiptMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/internal/send-payment-receipt', () => {
  it('returns 401 when x-admin-secret is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-payment-receipt/route');
    const res = await POST(makeRequest(validBody));

    expect(res.status).toBe(401);
    expect(sendPaymentReceiptMock).not.toHaveBeenCalled();
  });

  it('returns 400 when a required field is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-payment-receipt/route');
    const res = await POST(
      makeRequest(
        { bookingId: 'b-1', paymentAmount: 0, paymentMethod: '', organizationId: '' },
        { 'x-admin-secret': 'unit-admin-secret' },
      ),
    );

    expect(res.status).toBe(400);
    expect(sendPaymentReceiptMock).not.toHaveBeenCalled();
  });

  it('delegates to sendPaymentReceipt and returns 200 on success', async () => {
    sendPaymentReceiptMock.mockResolvedValue({
      success: true,
      message: 'Payment receipt email sent successfully',
    });

    const { POST } = await import('@/app/api/internal/send-payment-receipt/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(200);
    expect(sendPaymentReceiptMock).toHaveBeenCalledWith(validBody);
  });

  it('returns 404 when the service throws InternalNotFoundError', async () => {
    const { InternalNotFoundError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendPaymentReceiptMock.mockRejectedValue(new InternalNotFoundError('Booking not found'));

    const { POST } = await import('@/app/api/internal/send-payment-receipt/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
  });

  it('returns a generic message (no .details leak) when the service throws InternalEmailError', async () => {
    const { InternalEmailError } = await import('@/lib/services/internal/internal-service-errors');
    sendPaymentReceiptMock.mockRejectedValue(
      new InternalEmailError('Failed to send email', { hint: 'raw provider detail' }),
    );

    const { POST } = await import('@/app/api/internal/send-payment-receipt/route');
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
    in: () => Promise.resolve(result),
    single: () => Promise.resolve(result),
    maybeSingle: () => Promise.resolve(result),
  };
  return chain;
}

function buildAdminMock(overrides: Record<string, { data: unknown; error: unknown }>) {
  return {
    getSupabaseAdmin: () => ({
      from: (table: string) => makeQueryResult(overrides[table] ?? { data: null, error: null }),
    }),
  };
}

const bookingRow = {
  id: 'b-1',
  booking_number: 'BK-1',
  total_amount: 0,
  trip: { id: 't-1', trip_name: 'Test Trip' },
};
const bookerRow = { email: 'booker@example.com', first_name: 'Anass', last_name: 'Rihl' };

async function loadRealRoute(overrides: Record<string, { data: unknown; error: unknown }>) {
  vi.resetModules();
  vi.doUnmock('@/lib/services/internal/internal-payment-receipt-service');
  vi.doMock('@/lib/supabase/admin', () => buildAdminMock(overrides));
  vi.doMock('@/lib/services/branding/branding-service', () => ({
    getOrganizationBranding: async () => ({ success: true, branding: {} }),
  }));
  return import('@/app/api/internal/send-payment-receipt/route');
}

describe('POST /api/internal/send-payment-receipt (organization cross-check)', () => {
  afterEach(async () => {
    vi.doMock('@/lib/services/internal/internal-payment-receipt-service', () => ({
      sendPaymentReceipt: sendPaymentReceiptMock,
    }));
    vi.resetModules();
  });

  it('returns 404 and does not invoke the email service when the booking belongs to a different organization', async () => {
    const sendEmailMock = vi.fn();
    vi.doMock('@/lib/email', () => ({ sendBrandedPaymentReceipt: sendEmailMock }));

    const { POST } = await loadRealRoute({
      bookings: { data: null, error: { message: 'no rows' } },
    });
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('returns 200 and invokes the email service when the booking belongs to the caller organization', async () => {
    const sendEmailMock = vi.fn().mockResolvedValue({ success: true });
    vi.doMock('@/lib/email', () => ({ sendBrandedPaymentReceipt: sendEmailMock }));

    const { POST } = await loadRealRoute({
      bookings: { data: bookingRow, error: null },
      booking_payments: { data: [], error: null },
      booking_pilgrims: { data: bookerRow, error: null },
    });
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(200);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
  });
});
