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

  it('delegates to sendPaymentReminder and returns 200 on a correct admin secret', async () => {
    sendPaymentReminderMock.mockResolvedValue({ success: true, email: validBody.customerEmail });

    const { POST } = await import('@/app/api/internal/send-payment-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(sendPaymentReminderMock).toHaveBeenCalledTimes(1);
  });
});
