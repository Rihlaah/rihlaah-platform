import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';
process.env.ADMIN_SECRET = 'unit-admin-secret';

const sendAmendmentMock = vi.fn();
const sendRefundMock = vi.fn();
const resolvePartialRoomsMock = vi.fn();

vi.mock('@/lib/services/booking/amendment-mail-service', () => ({
  sendBookingAmendmentEmail: sendAmendmentMock,
}));
vi.mock('@/lib/services/booking/partial-room-alert-service', () => ({
  syncPartialRoomAlertsAfterAmendment: resolvePartialRoomsMock,
}));
vi.mock('@/lib/services/booking/refund-notice-service', () => ({
  sendRefundNoticeEmail: sendRefundMock,
}));

const authHeaders = { 'x-admin-secret': 'unit-admin-secret' };

function makeRequest(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`https://preview.test/api/internal/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sendAmendmentMock.mockReset();
  sendRefundMock.mockReset();
  resolvePartialRoomsMock.mockReset();
  resolvePartialRoomsMock.mockResolvedValue(undefined);
});

describe('POST /api/internal/send-booking-amendment', () => {
  const validBody = {
    bookingId: 'b-1',
    amendmentId: 'a-1',
    paymentLink: { url: 'https://pay.test/1', amount: 4295 },
    completionToken: 'tok',
    refund: { online: 0, cash: 0, retained: 0, kept: 0 },
  };

  it('returns 401 without the admin secret', async () => {
    const { POST } = await import('@/app/api/internal/send-booking-amendment/route');

    const res = await POST(makeRequest('send-booking-amendment', validBody));

    expect(res.status).toBe(401);
    expect(sendAmendmentMock).not.toHaveBeenCalled();
  });

  it('returns 401 for a wrong secret', async () => {
    const { POST } = await import('@/app/api/internal/send-booking-amendment/route');

    const res = await POST(
      makeRequest('send-booking-amendment', validBody, { 'x-admin-secret': 'nope' }),
    );

    expect(res.status).toBe(401);
  });

  it('returns 400 when the amendmentId is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-booking-amendment/route');

    const res = await POST(
      makeRequest('send-booking-amendment', { bookingId: 'b-1' }, authHeaders),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain('amendmentId');
  });

  it('returns 400 for a negative refund amount', async () => {
    const { POST } = await import('@/app/api/internal/send-booking-amendment/route');
    const body = { ...validBody, refund: { online: -5, cash: 0, retained: 0, kept: 0 } };

    const res = await POST(makeRequest('send-booking-amendment', body, authHeaders));

    expect(res.status).toBe(400);
  });

  it('passes the parsed body to the service and answers success', async () => {
    sendAmendmentMock.mockResolvedValue({ message: 'ok' });
    const { POST } = await import('@/app/api/internal/send-booking-amendment/route');

    const res = await POST(makeRequest('send-booking-amendment', validBody, authHeaders));

    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
    expect(sendAmendmentMock).toHaveBeenCalledWith(validBody);
  });

  it('#650: closes partial-room notices the amendment filled', async () => {
    sendAmendmentMock.mockResolvedValue({ message: 'ok' });
    const { POST } = await import('@/app/api/internal/send-booking-amendment/route');

    await POST(makeRequest('send-booking-amendment', validBody, authHeaders));

    expect(resolvePartialRoomsMock).toHaveBeenCalledWith('b-1');
  });

  it('#650: closes partial-room notices even when the mail fails', async () => {
    sendAmendmentMock.mockRejectedValue(new Error('resend down'));
    const { POST } = await import('@/app/api/internal/send-booking-amendment/route');

    await POST(makeRequest('send-booking-amendment', validBody, authHeaders));

    expect(resolvePartialRoomsMock).toHaveBeenCalledWith('b-1');
  });

  it('answers 404 when the amendment does not exist', async () => {
    const { InternalNotFoundError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendAmendmentMock.mockRejectedValue(new InternalNotFoundError('Wijziging niet gevonden'));
    const { POST } = await import('@/app/api/internal/send-booking-amendment/route');

    const res = await POST(makeRequest('send-booking-amendment', validBody, authHeaders));

    expect(res.status).toBe(404);
  });
});

describe('POST /api/internal/send-refund-notice', () => {
  const validBody = { bookingId: 'b-1', onlineAmount: 150, cashAmount: 50 };

  it('returns 401 without the admin secret', async () => {
    const { POST } = await import('@/app/api/internal/send-refund-notice/route');

    const res = await POST(makeRequest('send-refund-notice', validBody));

    expect(res.status).toBe(401);
    expect(sendRefundMock).not.toHaveBeenCalled();
  });

  it('returns 400 when an amount is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-refund-notice/route');

    const res = await POST(makeRequest('send-refund-notice', { bookingId: 'b-1' }, authHeaders));

    expect(res.status).toBe(400);
  });

  it('B4: forwards 150 online and 50 cash', async () => {
    sendRefundMock.mockResolvedValue({ message: 'ok' });
    const { POST } = await import('@/app/api/internal/send-refund-notice/route');

    const res = await POST(makeRequest('send-refund-notice', validBody, authHeaders));

    expect(res.status).toBe(200);
    expect(sendRefundMock).toHaveBeenCalledWith(validBody);
  });
});
