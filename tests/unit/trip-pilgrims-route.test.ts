import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const addPilgrimToTripMock = vi.fn();

// Card #703: the answer follows the language of the request; these cases run in Dutch.
const requestLocaleMock = vi.hoisted(() => vi.fn(async () => 'nl'));
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

vi.mock('@/lib/services/trip/trip-pilgrim-link-service', () => ({
  addPilgrimToTrip: (...args: unknown[]) => addPilgrimToTripMock(...args),
}));

const TRIP_ID = '00000000-0000-0000-0000-00000000aaaa';
const PILGRIM_ID = '00000000-0000-0000-0000-00000000bbbb';

function makeRequest(body: unknown): NextRequest {
  return new NextRequest(`https://preview.test/api/trips/${TRIP_ID}/pilgrims`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer test-token',
    },
    body: JSON.stringify(body),
  });
}

function makeParams(): { params: Promise<{ tripId: string }> } {
  return { params: Promise.resolve({ tripId: TRIP_ID }) };
}

beforeEach(() => {
  addPilgrimToTripMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/trips/[tripId]/pilgrims', () => {
  it('returns 400 with the Dutch "pilgrimId is verplicht" when pilgrimId is missing', async () => {
    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(makeRequest({ roomTypeBooked: '1-persoons' }), makeParams());
    const body = (await res.json()) as { error: string };

    expect(res.status).toBe(400);
    expect(body.error).toBe('pilgrimId is verplicht');
    expect(addPilgrimToTripMock).not.toHaveBeenCalled();
  });

  it('returns 400 when roomTypeBooked is missing', async () => {
    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(makeRequest({ pilgrimId: PILGRIM_ID }), makeParams());

    expect(res.status).toBe(400);
    expect(addPilgrimToTripMock).not.toHaveBeenCalled();
  });

  it('returns 400 when roomTypeBooked is not an allowed value', async () => {
    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(
      makeRequest({ pilgrimId: PILGRIM_ID, roomTypeBooked: '5-persoons' }),
      makeParams(),
    );

    expect(res.status).toBe(400);
    expect(addPilgrimToTripMock).not.toHaveBeenCalled();
  });

  it('accepts 1-persoons as a valid roomTypeBooked', async () => {
    addPilgrimToTripMock.mockResolvedValue({ linkData: { id: 'link-1' } });

    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(
      makeRequest({ pilgrimId: PILGRIM_ID, roomTypeBooked: '1-persoons' }),
      makeParams(),
    );

    expect(res.status).toBe(200);
    expect(addPilgrimToTripMock).toHaveBeenCalledWith(
      expect.objectContaining({ roomTypeBooked: '1-persoons' }),
    );
  });

  it('forwards a valid roomTypeBooked to the service and returns 200', async () => {
    addPilgrimToTripMock.mockResolvedValue({ linkData: { id: 'link-1' } });

    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(
      makeRequest({ pilgrimId: PILGRIM_ID, roomTypeBooked: '2-persoons' }),
      makeParams(),
    );

    expect(res.status).toBe(200);
    expect(addPilgrimToTripMock).toHaveBeenCalledWith(
      expect.objectContaining({
        tripId: TRIP_ID,
        pilgrimId: PILGRIM_ID,
        roomTypeBooked: '2-persoons',
      }),
    );
  });

  it('maps the service notFoundError (cross-org pilgrim) to 404', async () => {
    addPilgrimToTripMock.mockResolvedValue({ notFoundError: 'Pilgrim not found' });

    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(
      makeRequest({ pilgrimId: PILGRIM_ID, roomTypeBooked: '1-persoons' }),
      makeParams(),
    );

    expect(res.status).toBe(404);
  });

  it('maps a service conflictError (already linked) to 409 with its Dutch message', async () => {
    addPilgrimToTripMock.mockResolvedValue({
      conflictError: 'Pelgrim is al gekoppeld aan deze reis',
    });

    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(
      makeRequest({ pilgrimId: PILGRIM_ID, roomTypeBooked: '1-persoons' }),
      makeParams(),
    );

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Pelgrim is al gekoppeld aan deze reis' });
  });

  it('answers the conflict in the language of the request', async () => {
    addPilgrimToTripMock.mockResolvedValue({
      conflictError: 'Pelgrim is al gekoppeld aan deze reis',
    });
    requestLocaleMock.mockResolvedValueOnce('en');
    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(
      makeRequest({ pilgrimId: PILGRIM_ID, roomTypeBooked: '1-persoons' }),
      makeParams(),
    );

    expect(await res.json()).toEqual({ error: 'The pilgrim is already linked to this trip' });
  });

  it('maps the service authError to its status', async () => {
    addPilgrimToTripMock.mockResolvedValue({ authError: 'Forbidden', authStatus: 403 });

    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(
      makeRequest({ pilgrimId: PILGRIM_ID, roomTypeBooked: '1-persoons' }),
      makeParams(),
    );

    expect(res.status).toBe(403);
  });
});

describe('POST /api/trips/[tripId]/pilgrims without account pages (card #819)', () => {
  it('passes on that no activation mail went out', async () => {
    addPilgrimToTripMock.mockResolvedValue({
      linkData: { id: 'link-1' },
      accountPagesMissing: true,
    });
    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(
      makeRequest({ pilgrimId: PILGRIM_ID, roomTypeBooked: '1-persoons' }),
      makeParams(),
    );

    expect(await res.json()).toEqual({
      success: true,
      data: { id: 'link-1' },
      accountPagesMissing: true,
    });
  });
});

describe('POST /api/trips/[tripId]/pilgrims with a disabled app (card #819)', () => {
  it('answers APP_DISABLED with the reason', async () => {
    const { AppDisabledError } = await import('@/lib/auth/app-disabled');
    addPilgrimToTripMock.mockRejectedValue(new AppDisabledError());
    const { POST } = await import('@/app/api/trips/[tripId]/pilgrims/route');

    const res = await POST(
      makeRequest({ pilgrimId: PILGRIM_ID, roomTypeBooked: '1-persoons' }),
      makeParams(),
    );

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      code: 'APP_DISABLED',
      error: 'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.',
    });
  });
});
