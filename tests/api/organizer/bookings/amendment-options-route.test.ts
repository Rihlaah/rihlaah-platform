import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const authenticateOrganizer = vi.fn();
const loadAmendmentOptions = vi.fn();

vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: (...args: unknown[]) => authenticateOrganizer(...args),
}));

vi.mock('@/lib/services/booking/amendment/amendment-options', () => ({
  loadAmendmentOptions: (...args: unknown[]) => loadAmendmentOptions(...args),
}));

const BOOKING_ID = '00000000-0000-4000-8000-000000000004';
const ORG_ID = '00000000-0000-4000-8000-000000000003';
const TRIP_ID = '00000000-0000-4000-8000-000000000002';
const AUTH = { authorization: 'Bearer token', 'x-organization-id': ORG_ID };

async function callRoute(query = '', bookingId = BOOKING_ID) {
  const { GET } = await import('@/app/api/organizer/bookings/[bookingId]/amendments/options/route');
  const req = new NextRequest(
    `https://options.test/api/organizer/bookings/${bookingId}/amendments/options${query}`,
    { method: 'GET', headers: AUTH },
  );
  return GET(req, { params: Promise.resolve({ bookingId }) });
}

describe('GET /api/organizer/bookings/[bookingId]/amendments/options', () => {
  beforeEach(() => {
    authenticateOrganizer.mockReset().mockResolvedValue({ organizationId: ORG_ID });
    loadAmendmentOptions.mockReset().mockResolvedValue({ version: 3 });
  });

  it('answers 400 for a booking id or trip id that is not a uuid, before auth', async () => {
    expect((await callRoute('', 'abc')).status).toBe(400);
    expect((await callRoute('?trip_id=nope')).status).toBe(400);
    expect(authenticateOrganizer).not.toHaveBeenCalled();
  });

  it('answers 401 when the organizer guard refuses', async () => {
    const { OrganizerAuthError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    authenticateOrganizer.mockRejectedValue(new OrganizerAuthError('No authorization token found'));
    expect((await callRoute()).status).toBe(401);
    expect(loadAmendmentOptions).not.toHaveBeenCalled();
  });

  it('loads the options for the organizer’s organization and the asked trip', async () => {
    const res = await callRoute(`?trip_id=${TRIP_ID}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ version: 3 });
    expect(authenticateOrganizer).toHaveBeenCalledWith('Bearer token', ORG_ID);
    expect(loadAmendmentOptions).toHaveBeenCalledWith({
      bookingId: BOOKING_ID,
      organizationId: ORG_ID,
      tripId: TRIP_ID,
    });
  });

  it('passes refusals as { code, error }', async () => {
    const { AmendmentRefusalError } =
      await import('@/lib/services/booking/amendment/amendment-errors');
    loadAmendmentOptions.mockRejectedValue(new AmendmentRefusalError('TRIP_DEPARTED'));
    const res = await callRoute();
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      code: 'TRIP_DEPARTED',
      error: 'De reis is vertrokken; boekingen kunnen niet meer gewijzigd worden.',
    });
  });

  it('hides unexpected errors behind a generic 500', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loadAmendmentOptions.mockRejectedValue(new Error('db secret detail'));
    const res = await callRoute();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });
});
