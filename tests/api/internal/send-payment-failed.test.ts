import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
process.env.ADMIN_SECRET = 'unit-admin-secret';

const sendPaymentFailedMailMock = vi.fn();

vi.mock('@/lib/services/internal/internal-payment-failed-service', () => ({
  sendPaymentFailedMail: sendPaymentFailedMailMock,
}));

const { POST } = await import('@/app/api/internal/send-payment-failed/route');
const { InternalNotFoundError } = await import('@/lib/services/internal/internal-service-errors');

// The exact body the Stripe webhook sends (report-backend-webhook §d).
const WEBHOOK_BODY = { bookingId: 'bk-1', paymentId: 'pay-1', organizationId: 'org-1' };

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/internal/send-payment-failed', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const AUTHORIZED = { 'x-admin-secret': 'unit-admin-secret' };

beforeEach(() => {
  sendPaymentFailedMailMock.mockReset().mockResolvedValue('sent');
});

describe('POST /api/internal/send-payment-failed (card #456)', () => {
  it('returns 401 without the admin secret', async () => {
    const res = await POST(makeRequest(WEBHOOK_BODY));
    expect(res.status).toBe(401);
    expect(sendPaymentFailedMailMock).not.toHaveBeenCalled();
  });

  it('passes the webhook body to the service', async () => {
    const res = await POST(makeRequest(WEBHOOK_BODY, AUTHORIZED));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, outcome: 'sent' });
    expect(sendPaymentFailedMailMock).toHaveBeenCalledWith(WEBHOOK_BODY);
  });

  it('accepts null paymentId and organizationId', async () => {
    const body = { bookingId: 'bk-1', paymentId: null, organizationId: null };
    const res = await POST(makeRequest(body, AUTHORIZED));
    expect(res.status).toBe(200);
    expect(sendPaymentFailedMailMock).toHaveBeenCalledWith(body);
  });

  it('answers 404 for an unknown booking', async () => {
    sendPaymentFailedMailMock.mockRejectedValue(new InternalNotFoundError('Booking not found'));
    const res = await POST(makeRequest(WEBHOOK_BODY, AUTHORIZED));
    expect(res.status).toBe(404);
  });
});
