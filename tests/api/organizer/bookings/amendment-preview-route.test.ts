import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const authenticateOrganizer = vi.fn();
const previewAmendment = vi.fn();

vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: (...args: unknown[]) => authenticateOrganizer(...args),
}));

vi.mock('@/lib/services/booking/amendment/amendment-preview', () => ({
  previewAmendment: (...args: unknown[]) => previewAmendment(...args),
}));

const BOOKING_ID = '00000000-0000-4000-8000-000000000004';
const ORG_ID = '00000000-0000-4000-8000-000000000003';

function post(body: unknown, headers: Record<string, string> = {}, bookingId = BOOKING_ID) {
  const req = new NextRequest(
    `https://preview.test/api/organizer/bookings/${bookingId}/amendments/preview`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    },
  );
  return { req, ctx: { params: Promise.resolve({ bookingId }) } };
}

async function callRoute(body: unknown, headers?: Record<string, string>, bookingId?: string) {
  const { POST } =
    await import('@/app/api/organizer/bookings/[bookingId]/amendments/preview/route');
  const { req, ctx } = post(body, headers, bookingId);
  return POST(req, ctx);
}

const AUTH = { authorization: 'Bearer token', 'x-organization-id': ORG_ID };

describe('POST /api/organizer/bookings/[bookingId]/amendments/preview', () => {
  beforeEach(() => {
    authenticateOrganizer.mockReset();
    previewAmendment.mockReset();
  });

  it('answers 400 for an invalid body before authenticating', async () => {
    const res = await callRoute({ add: 'nope' }, AUTH);
    expect(res.status).toBe(400);
    expect(authenticateOrganizer).not.toHaveBeenCalled();
  });

  it('answers 400 for a body that is not JSON', async () => {
    const res = await callRoute('{not json', AUTH);
    expect(res.status).toBe(400);
  });

  it('answers 400 for a booking id that is not a uuid', async () => {
    const res = await callRoute({ expected_version: 1 }, AUTH, 'abc');
    expect(res.status).toBe(400);
  });

  it('answers 401 when the organizer guard refuses the token', async () => {
    const { OrganizerAuthError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    authenticateOrganizer.mockRejectedValue(new OrganizerAuthError('No authorization token found'));
    const res = await callRoute({ expected_version: 1 });
    expect(res.status).toBe(401);
    expect(previewAmendment).not.toHaveBeenCalled();
  });

  it('answers 403 for a forbidden organizer', async () => {
    const { OrganizerForbiddenError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    authenticateOrganizer.mockRejectedValue(new OrganizerForbiddenError('Platform access denied'));
    const res = await callRoute({ expected_version: 1 }, AUTH);
    expect(res.status).toBe(403);
  });

  it('previews for the organizer’s own organization', async () => {
    authenticateOrganizer.mockResolvedValue({ organizationId: ORG_ID });
    previewAmendment.mockResolvedValue({ new_total: 5240, errors: [] });
    const res = await callRoute({ expected_version: 7 }, AUTH);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ new_total: 5240, errors: [] });
    expect(authenticateOrganizer).toHaveBeenCalledWith('Bearer token', ORG_ID);
    expect(previewAmendment).toHaveBeenCalledWith(
      expect.objectContaining({ bookingId: BOOKING_ID, organizationId: ORG_ID }),
    );
  });

  it.each([
    ['TRIP_DEPARTED', 409],
    ['TRIP_ARCHIVED', 409],
    ['BOOKING_CANCELLED', 409],
    ['BOOKING_NOT_FOUND', 404],
  ] as const)('answers %s with { code, error }', async (code, status) => {
    const { AmendmentRefusalError } =
      await import('@/lib/services/booking/amendment/amendment-errors');
    authenticateOrganizer.mockResolvedValue({ organizationId: ORG_ID });
    previewAmendment.mockRejectedValue(new AmendmentRefusalError(code));
    const res = await callRoute({ expected_version: 7 }, AUTH);
    expect(res.status).toBe(status);
    const body = await res.json();
    expect(body.code).toBe(code);
    expect(typeof body.error).toBe('string');
  });

  it('answers a generic 500 without leaking the error', async () => {
    authenticateOrganizer.mockResolvedValue({ organizationId: ORG_ID });
    previewAmendment.mockRejectedValue(new Error('relation bookings secret detail'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await callRoute({ expected_version: 7 }, AUTH);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret detail');
    errorSpy.mockRestore();
  });
});
