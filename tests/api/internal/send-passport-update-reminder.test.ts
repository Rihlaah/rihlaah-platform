import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.ADMIN_SECRET = 'unit-admin-secret';

const sendPassportUpdateReminderMock = vi.fn();

vi.mock('@/lib/services/internal/internal-passport-reminder-service', () => ({
  sendPassportUpdateReminder: sendPassportUpdateReminderMock,
}));

const validBody = {
  tokenId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  pilgrimId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  tripId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  token: 'tok-abc123',
  reminderType: '48h',
  expiresAt: '2099-01-01T00:00:00.000Z',
  organizationId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  updateLink: 'https://app.rihlaah.com/pelgrim/update-passport?token=tok-abc123',
};

function makeRequest(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://preview.test/api/internal/send-passport-update-reminder', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sendPassportUpdateReminderMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/internal/send-passport-update-reminder', () => {
  it('returns 401 when x-admin-secret is missing', async () => {
    const { POST } = await import('@/app/api/internal/send-passport-update-reminder/route');
    const res = await POST(makeRequest(validBody));

    expect(res.status).toBe(401);
    expect(sendPassportUpdateReminderMock).not.toHaveBeenCalled();
  });

  it('returns 401 when x-admin-secret is wrong', async () => {
    const { POST } = await import('@/app/api/internal/send-passport-update-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'wrong-secret' }));

    expect(res.status).toBe(401);
    expect(sendPassportUpdateReminderMock).not.toHaveBeenCalled();
  });

  it('delegates to sendPassportUpdateReminder and returns 200 with a "sent" passthrough', async () => {
    sendPassportUpdateReminderMock.mockResolvedValue({ status: 'sent' });

    const { POST } = await import('@/app/api/internal/send-passport-update-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({ status: 'sent' });
    expect(sendPassportUpdateReminderMock).toHaveBeenCalledWith(validBody);
  });

  it('returns 200 with a "skipped" passthrough', async () => {
    sendPassportUpdateReminderMock.mockResolvedValue({
      status: 'skipped',
      reason: 'token_not_live',
    });

    const { POST } = await import('@/app/api/internal/send-passport-update-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({ status: 'skipped', reason: 'token_not_live' });
  });

  it('returns 400 when the service throws InternalValidationError', async () => {
    const { InternalValidationError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendPassportUpdateReminderMock.mockRejectedValue(new InternalValidationError('Token mismatch'));

    const { POST } = await import('@/app/api/internal/send-passport-update-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toEqual({ error: 'Token mismatch' });
  });

  it('returns 404 when the service throws InternalNotFoundError', async () => {
    const { InternalNotFoundError } =
      await import('@/lib/services/internal/internal-service-errors');
    sendPassportUpdateReminderMock.mockRejectedValue(
      new InternalNotFoundError('Passport update token not found'),
    );

    const { POST } = await import('@/app/api/internal/send-passport-update-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(404);
  });

  it('returns a generic message (no .details leak) when the service throws InternalEmailError', async () => {
    const { InternalEmailError } = await import('@/lib/services/internal/internal-service-errors');
    sendPassportUpdateReminderMock.mockRejectedValue(
      new InternalEmailError('Failed to send passport update reminder email', {
        hint: 'raw provider detail',
      }),
    );

    const { POST } = await import('@/app/api/internal/send-passport-update-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toEqual({ error: 'Failed to send email' });
    expect(body).not.toHaveProperty('details');
  });

  it('returns 500 for an unexpected error', async () => {
    sendPassportUpdateReminderMock.mockRejectedValue(new Error('boom'));

    const { POST } = await import('@/app/api/internal/send-passport-update-reminder/route');
    const res = await POST(makeRequest(validBody, { 'x-admin-secret': 'unit-admin-secret' }));

    expect(res.status).toBe(500);
  });
});
