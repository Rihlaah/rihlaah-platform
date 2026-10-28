import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
process.env.ADMIN_SECRET = 'unit-admin-secret';

const sendCancellationMock = vi.fn();

vi.mock('@/lib/services/booking/cancellation-email-service', () => ({
  sendBookingCancellationEmail: sendCancellationMock,
}));

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/internal/send-booking-cancellation', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const authHeaders = { 'x-admin-secret': 'unit-admin-secret' };

beforeEach(() => {
  sendCancellationMock.mockReset();
});

describe('POST /api/internal/send-booking-cancellation', () => {
  it('returns 401 without the admin secret', async () => {
    const { POST } = await import('@/app/api/internal/send-booking-cancellation/route');
    const res = await POST(makeRequest({ bookingId: 'b-1' }));
    expect(res.status).toBe(401);
    expect(sendCancellationMock).not.toHaveBeenCalled();
  });

  it('returns 400 without a bookingId', async () => {
    const { POST } = await import('@/app/api/internal/send-booking-cancellation/route');
    const res = await POST(makeRequest({}, authHeaders));
    expect(res.status).toBe(400);
  });

  it('sends the mail with sanitized refund details', async () => {
    sendCancellationMock.mockResolvedValue({ success: true, message: 'ok' });
    const { POST } = await import('@/app/api/internal/send-booking-cancellation/route');
    const res = await POST(
      makeRequest(
        { bookingId: 'b-1', refundDetails: { total: 50, stripe: 'x', cash: 50, pending: 'yes' } },
        authHeaders,
      ),
    );
    expect(res.status).toBe(200);
    expect(sendCancellationMock).toHaveBeenCalledWith({
      bookingId: 'b-1',
      refundDetails: { total: 50, stripe: 0, cash: 50, pending: false },
    });
  });

  it('returns 500 when the mail could not be sent', async () => {
    sendCancellationMock.mockResolvedValue({ success: false, message: 'nope' });
    const { POST } = await import('@/app/api/internal/send-booking-cancellation/route');
    const res = await POST(makeRequest({ bookingId: 'b-1' }, authHeaders));
    expect(res.status).toBe(500);
  });
});
