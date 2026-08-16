import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendOrganizerActivationMock = vi.fn();
vi.mock('@/lib/services/auth/organizer-activation-service', () => ({
  sendOrganizerActivation: (...args: unknown[]) => sendOrganizerActivationMock(...args),
}));

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('https://preview.test/api/auth/send-organizer-activation', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  sendOrganizerActivationMock.mockReset();
});

describe('TC-ONBOARD-003: POST /api/auth/send-organizer-activation', () => {
  it('sends the activation email and returns 200 with success:true', async () => {
    sendOrganizerActivationMock.mockResolvedValue({ success: true });

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(
      makeRequest({ email: 'ahmed@testreisbureau.nl', firstName: 'Ahmed' }),
    );
    const body = (await response.json()) as { success: boolean; message: string };

    expect(response.status).toBe(200);
    expect(body).toEqual({ success: true, message: 'Activation email sent successfully' });
    expect(sendOrganizerActivationMock).toHaveBeenCalledWith('ahmed@testreisbureau.nl', 'Ahmed');
  });

  it('returns 400 when the email is missing', async () => {
    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(makeRequest({ firstName: 'Ahmed' }));
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(400);
    expect(body.error).toBe('Email is required');
    expect(sendOrganizerActivationMock).not.toHaveBeenCalled();
  });

  it('returns 500 with the service error when link generation fails', async () => {
    sendOrganizerActivationMock.mockResolvedValue({
      success: false,
      error: 'Failed to generate activation link',
    });

    const { POST } = await import('@/app/api/auth/send-organizer-activation/route');
    const response = await POST(makeRequest({ email: 'ahmed@testreisbureau.nl' }));
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(500);
    expect(body.error).toBe('Failed to generate activation link');
  });
});
