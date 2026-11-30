import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Stub Resend + admin secret BEFORE the route handler module loads (route ->
// service -> email sender -> Resend client construction).
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
process.env.ADMIN_SECRET = 'unit-admin-secret';

const sendPaymentReminderMock = vi.fn();

vi.mock('@/lib/services/internal/internal-payment-reminder-service', () => ({
  sendPaymentReminder: sendPaymentReminderMock,
}));

const validBody = {
  bookingId: 'b-1',
  customerEmail: 'test@test.com',
  customerName: 'Test Klant',
  bookingNumber: 'BK-0001',
  tripName: 'Umrah Reis',
  startDate: '2026-09-01',
  outstandingBalance: 500,
  organizationId: 'org-1',
};

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/internal/send-payment-reminder', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sendPaymentReminderMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

// TC-PAY-06: missing or wrong x-admin-secret both return 401, and the
// reminder service is never invoked.
describe('POST /api/internal/send-payment-reminder', () => {
  it('returns 401 with "Unauthorized: Invalid admin secret" when the header is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-payment-reminder/route');
    const res = await POST(makeRequest(validBody));

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('Unauthorized: Invalid admin secret');
    expect(sendPaymentReminderMock).not.toHaveBeenCalled();
  });

  it('returns 401 when x-admin-secret does not match', async () => {
    const { POST } = await import('@/app/api/internal/send-payment-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'wrong' }));

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('Unauthorized: Invalid admin secret');
    expect(sendPaymentReminderMock).not.toHaveBeenCalled();
  });

  it('returns 400 when bookingId is missing', async () => {
    const { InternalValidationError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendPaymentReminderMock.mockRejectedValue(
      new InternalValidationError('bookingId, customerEmail, ... are required'),
    );

    const { POST } = await import('@/app/api/internal/send-payment-reminder/route');
    const res = await POST(
      makeRequest(
        { ...validBody, bookingId: undefined },
        { 'x-admin-secret': 'unit-admin-secret' },
      ),
    );

    expect(res.status).toBe(400);
  });

  it('delegates to sendPaymentReminder and returns 200 on a correct admin secret', async () => {
    sendPaymentReminderMock.mockResolvedValue({ success: true, email: validBody.customerEmail });

    const { POST } = await import('@/app/api/internal/send-payment-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(sendPaymentReminderMock).toHaveBeenCalledTimes(1);
    expect(sendPaymentReminderMock).toHaveBeenCalledWith(validBody);
  });

  it('returns 404 when the service throws InternalNotFoundError', async () => {
    const { InternalNotFoundError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendPaymentReminderMock.mockRejectedValue(new InternalNotFoundError('Booking not found'));

    const { POST } = await import('@/app/api/internal/send-payment-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
  });

  it('returns a generic message (no .details leak) when the service throws InternalEmailError', async () => {
    const { InternalEmailError } = await import('@/lib/services/internal/internal-service-errors');
    sendPaymentReminderMock.mockRejectedValue(
      new InternalEmailError('Failed to send email', { hint: 'raw provider detail' }),
    );

    const { POST } = await import('@/app/api/internal/send-payment-reminder/route');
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

function buildAdminMock(overrides: Record<string, { data: unknown; error: unknown }>) {
  return {
    getSupabaseAdmin: () => ({
      from: (table: string) => makeQueryResult(overrides[table] ?? { data: null, error: null }),
    }),
  };
}

const RESOLVED_PAYMENT_LINK = 'https://preview.test/pay/pay-uuid-42';

// `paymentLink` is explicit (no default) because passing `undefined` to a
// defaulted parameter would silently restore the resolved link.
async function loadRealRoute(
  overrides: Record<string, { data: unknown; error: unknown }>,
  paymentLink: string | undefined,
) {
  vi.resetModules();
  vi.doUnmock('@/lib/services/internal/internal-payment-reminder-service');
  vi.doMock('@/lib/supabase/admin', () => buildAdminMock(overrides));
  vi.doMock('@/lib/services/branding/branding-service', () => ({
    getOrganizationBranding: async () => ({ success: true, branding: {} }),
  }));
  vi.doMock('@/lib/services/booking/payment-reminder-service', () => ({
    resolvePaymentLink: async () => paymentLink,
  }));
  return import('@/app/api/internal/send-payment-reminder/route');
}

// A booking whose organization can take an online payment (card #608).
const ONLINE_BOOKING = {
  id: 'b-1',
  payment_provider: 'ideal',
  organization: { stripe_account_id: 'acct_1', stripe_charges_enabled: true },
};

describe('POST /api/internal/send-payment-reminder (organization cross-check)', () => {
  afterEach(async () => {
    vi.doMock('@/lib/services/internal/internal-payment-reminder-service', () => ({
      sendPaymentReminder: sendPaymentReminderMock,
    }));
    vi.resetModules();
  });

  it('returns 404 and does not invoke the email service when the booking belongs to a different organization', async () => {
    const sendEmailMock = vi.fn();
    vi.doMock('@/lib/email', () => ({ sendBrandedPaymentReminder: sendEmailMock }));

    const { POST } = await loadRealRoute(
      { bookings: { data: null, error: { message: 'no rows' } } },
      RESOLVED_PAYMENT_LINK,
    );
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('returns 200 and invokes the email service when the booking belongs to the caller organization', async () => {
    const sendEmailMock = vi.fn().mockResolvedValue({ success: true });
    vi.doMock('@/lib/email', () => ({ sendBrandedPaymentReminder: sendEmailMock }));

    const { POST } = await loadRealRoute(
      { bookings: { data: ONLINE_BOOKING, error: null } },
      RESOLVED_PAYMENT_LINK,
    );
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(200);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.calls[0]![0].paymentLink).toBe(RESOLVED_PAYMENT_LINK);
  });

  it('returns 500 and sends no email when the payment link cannot be resolved', async () => {
    const sendEmailMock = vi.fn().mockResolvedValue({ success: true });
    vi.doMock('@/lib/email', () => ({ sendBrandedPaymentReminder: sendEmailMock }));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { POST } = await loadRealRoute(
      { bookings: { data: ONLINE_BOOKING, error: null } },
      undefined,
    );
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to resolve payment link' });
    expect(sendEmailMock).not.toHaveBeenCalled();

    consoleSpy.mockRestore();
  });
});
