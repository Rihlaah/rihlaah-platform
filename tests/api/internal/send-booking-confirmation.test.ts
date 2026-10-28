import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.ADMIN_SECRET = process.env.ADMIN_SECRET || 'unit-admin-secret';

const sendBookingConfirmationMock = vi.fn();

vi.mock('@/lib/services/internal/internal-booking-confirmation-service', () => ({
  sendBookingConfirmation: sendBookingConfirmationMock,
}));

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/internal/send-booking-confirmation', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const validBody = { bookingId: 'b-1', token: 'tok-1', organizationId: 'org-1' };

beforeEach(() => {
  sendBookingConfirmationMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-EMAIL-05: POST /api/internal/send-booking-confirmation auth guard', () => {
  it('returns 401 when x-admin-secret is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-booking-confirmation/route');

    const res = await POST(makeRequest(validBody));

    expect(res.status).toBe(401);
    expect(sendBookingConfirmationMock).not.toHaveBeenCalled();
  });

  it('returns 401 when x-admin-secret does not match', async () => {
    const { POST } = await import('@/app/api/internal/send-booking-confirmation/route');

    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'wrong-secret' }));

    expect(res.status).toBe(401);
    expect(sendBookingConfirmationMock).not.toHaveBeenCalled();
  });

  it('returns 400 with a valid secret but a missing bookingId', async () => {
    const { POST } = await import('@/app/api/internal/send-booking-confirmation/route');

    const res = await POST(
      makeRequest(
        { token: 'tok-1', organizationId: 'org-1' },
        { 'x-admin-secret': 'unit-admin-secret' },
      ),
    );

    expect(res.status).toBe(400);
    expect(sendBookingConfirmationMock).not.toHaveBeenCalled();
  });

  it('delegates to sendBookingConfirmation and returns 200 on success', async () => {
    sendBookingConfirmationMock.mockResolvedValue({ email: 'pilgrim@example.com' });

    const { POST } = await import('@/app/api/internal/send-booking-confirmation/route');

    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ success: true, email: 'pilgrim@example.com' });
    expect(sendBookingConfirmationMock).toHaveBeenCalledWith(expect.objectContaining(validBody));
  });
});
