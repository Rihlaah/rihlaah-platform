import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Stub Resend key BEFORE the route handler module loads (route → service →
// email sender → Resend client construction).
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
process.env.ADMIN_SECRET = 'unit-admin-secret';

const sendProfileReminderMock = vi.fn();

vi.mock('@/lib/services/internal/internal-profile-reminder-service', () => ({
  sendProfileReminder: sendProfileReminderMock,
}));

const validBody = {
  tokenId: 'tok-1',
  customerEmail: 'booker@example.com',
  customerName: 'Anass Rihl',
  bookingNumber: 'BK-1',
  completionLink: 'https://preview.test/booking/complete-profile?token=xyz',
  expiresInHours: 24,
  organizationId: 'o-1',
};

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/internal/send-profile-reminder', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sendProfileReminderMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/internal/send-profile-reminder', () => {
  it('returns 401 when x-admin-secret is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-profile-reminder/route');
    const res = await POST(makeRequest(validBody));

    expect(res.status).toBe(401);
    expect(sendProfileReminderMock).not.toHaveBeenCalled();
  });

  it('returns 400 when tokenId is missing', async () => {
    const { InternalValidationError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendProfileReminderMock.mockRejectedValue(
      new InternalValidationError('tokenId, customerEmail, ... are required'),
    );

    const { POST } = await import('@/app/api/internal/send-profile-reminder/route');
    const res = await POST(
      makeRequest({ ...validBody, tokenId: undefined }, { 'x-admin-secret': 'unit-admin-secret' }),
    );

    expect(res.status).toBe(400);
  });

  it('delegates to sendProfileReminder and returns 200 on success', async () => {
    sendProfileReminderMock.mockResolvedValue({
      success: true,
      email: validBody.customerEmail,
    });

    const { POST } = await import('@/app/api/internal/send-profile-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(200);
    const { completionLink: _ignored, ...forwarded } = validBody;
    expect(sendProfileReminderMock).toHaveBeenCalledWith(forwarded);
  });

  it('returns 404 when the service throws InternalNotFoundError', async () => {
    const { InternalNotFoundError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendProfileReminderMock.mockRejectedValue(new InternalNotFoundError('Booking not found'));

    const { POST } = await import('@/app/api/internal/send-profile-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
  });

  it('returns a generic message (no .details leak) when the service throws InternalEmailError', async () => {
    const { InternalEmailError } = await import('@/lib/services/internal/internal-service-errors');
    sendProfileReminderMock.mockRejectedValue(
      new InternalEmailError('Failed to send email', { hint: 'raw provider detail' }),
    );

    const { POST } = await import('@/app/api/internal/send-profile-reminder/route');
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

async function loadRealRoute(overrides: Record<string, { data: unknown; error: unknown }>) {
  vi.resetModules();
  vi.doUnmock('@/lib/services/internal/internal-profile-reminder-service');
  vi.doMock('@/lib/supabase/admin', () => buildAdminMock(overrides));
  vi.doMock('@/lib/services/branding/branding-service', () => ({
    getOrganizationBranding: async () => ({ success: true, branding: {} }),
  }));
  return import('@/app/api/internal/send-profile-reminder/route');
}

describe('POST /api/internal/send-profile-reminder (organization cross-check)', () => {
  afterEach(async () => {
    vi.doMock('@/lib/services/internal/internal-profile-reminder-service', () => ({
      sendProfileReminder: sendProfileReminderMock,
    }));
    vi.resetModules();
  });

  it('returns 404 and does not invoke the email service when the resolved booking belongs to a different organization', async () => {
    const sendEmailMock = vi.fn();
    vi.doMock('@/lib/email', () => ({ sendBrandedProfileReminder: sendEmailMock }));

    const { POST } = await loadRealRoute({
      booking_completion_tokens: { data: { booking_id: 'b-1' }, error: null },
      bookings: { data: null, error: { message: 'no rows' } },
    });
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('returns 404 and does not invoke the email service when the token cannot be resolved', async () => {
    const sendEmailMock = vi.fn();
    vi.doMock('@/lib/email', () => ({ sendBrandedProfileReminder: sendEmailMock }));

    const { POST } = await loadRealRoute({
      booking_completion_tokens: { data: null, error: { message: 'no rows' } },
    });
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('returns 200 and invokes the email service when the resolved booking belongs to the caller organization', async () => {
    const sendEmailMock = vi.fn().mockResolvedValue({ success: true });
    vi.doMock('@/lib/email', () => ({ sendBrandedProfileReminder: sendEmailMock }));

    const { POST } = await loadRealRoute({
      booking_completion_tokens: { data: { booking_id: 'b-1' }, error: null },
      bookings: { data: { id: 'b-1' }, error: null },
    });
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(200);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
  });
});
