import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Stub Resend key BEFORE the route handler module loads (route → service →
// email sender → Resend client construction).
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
process.env.ADMIN_SECRET = 'unit-admin-secret';

const sendPaymentLinkEmailMock = vi.fn();

vi.mock('@/lib/services/internal/internal-payment-link-service', () => ({
  sendPaymentLinkEmail: sendPaymentLinkEmailMock,
}));

const validBody = {
  bookingId: 'b-1',
  paymentAmount: 100,
  paymentLink: 'https://preview.test/pay/x',
  organizationId: 'o-1',
};

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/internal/send-payment-link-email', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sendPaymentLinkEmailMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/internal/send-payment-link-email', () => {
  it('returns 401 when x-admin-secret is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-payment-link-email/route');
    const res = await POST(makeRequest(validBody));

    expect(res.status).toBe(401);
    expect(sendPaymentLinkEmailMock).not.toHaveBeenCalled();
  });

  it('returns 401 when x-admin-secret does not match', async () => {
    const { POST } = await import('@/app/api/internal/send-payment-link-email/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'nope' }));

    expect(res.status).toBe(401);
    expect(sendPaymentLinkEmailMock).not.toHaveBeenCalled();
  });

  it('returns 400 when a required field is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-payment-link-email/route');
    const res = await POST(
      makeRequest(
        { bookingId: 'b-1', paymentAmount: 0, paymentLink: '', organizationId: '' },
        { 'x-admin-secret': 'unit-admin-secret' },
      ),
    );

    expect(res.status).toBe(400);
    expect(sendPaymentLinkEmailMock).not.toHaveBeenCalled();
  });

  it('delegates to sendPaymentLinkEmail and returns 200 on success', async () => {
    sendPaymentLinkEmailMock.mockResolvedValue({
      success: true,
      message: 'Payment link email sent successfully',
    });

    const { POST } = await import('@/app/api/internal/send-payment-link-email/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ success: true });

    expect(sendPaymentLinkEmailMock).toHaveBeenCalledWith({
      bookingId: 'b-1',
      paymentAmount: 100,
      paymentLink: 'https://preview.test/pay/x',
      organizationId: 'o-1',
    });
  });

  it('returns 404 when the service throws InternalNotFoundError', async () => {
    const { InternalNotFoundError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendPaymentLinkEmailMock.mockRejectedValue(new InternalNotFoundError('Booking not found'));

    const { POST } = await import('@/app/api/internal/send-payment-link-email/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
  });
});
