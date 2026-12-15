import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const TRIP_ID = 'trip-uuid-1';
const EDGE_FUNCTION_URL =
  'https://test-project.supabase.co/functions/v1/update-pilgrim-status?forceFunctionRegion=eu-central-1';

const assertTripOwnershipMock = vi.fn();

// Card #703: the answer follows the language of the request; these cases run in Dutch.
const requestLocaleMock = vi.hoisted(() => vi.fn(async () => 'nl'));
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: requestLocaleMock,
}));

vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertTripOwnership: assertTripOwnershipMock,
  };
});

const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
const { POST } = await import('@/app/api/trips/[tripId]/reconcile-pilgrims/route');

function buildRequest(): NextRequest {
  return new NextRequest(`https://preview.test/api/trips/${TRIP_ID}/reconcile-pilgrims`, {
    method: 'POST',
  });
}

function buildContext() {
  return { params: Promise.resolve({ tripId: TRIP_ID }) };
}

function stubFetchOk(): ReturnType<typeof vi.fn<typeof fetch>> {
  const spy = vi.fn<typeof fetch>(
    async () =>
      new Response(
        JSON.stringify({ success: true, mode: 'trip', trip_id: TRIP_ID, started: true }),
        { status: 202 },
      ),
  );
  vi.stubGlobal('fetch', spy);
  return spy;
}

function stubFetchStatus(status: number): void {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async () => new Response('', { status })),
  );
}

function mockAuthenticatedOrganizer(): void {
  assertTripOwnershipMock.mockResolvedValue({
    authUserId: 'auth-1',
    dbUserId: 'db-1',
    role: ['organizer'],
    organizationId: 'org-1',
  });
}

beforeEach(() => {
  assertTripOwnershipMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('POST /api/trips/[tripId]/reconcile-pilgrims', () => {
  it('returns 404 when the caller is not authenticated', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const response = await POST(buildRequest(), buildContext());

    expect(response.status).toBe(404);
  });

  it('returns 404 when the caller is an organizer of a different organization', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const response = await POST(buildRequest(), buildContext());
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(404);
    expect(body.error).toBe('Not found');
  });

  it('calls the Edge Function with the trip-scoped contract and returns 202 on success', async () => {
    mockAuthenticatedOrganizer();
    const fetchSpy = stubFetchOk();

    const response = await POST(buildRequest(), buildContext());
    const body = (await response.json()) as { success?: boolean };

    expect(response.status).toBe(202);
    expect(body).toEqual({ success: true });
    expect(fetchSpy).toHaveBeenCalledWith(EDGE_FUNCTION_URL, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-service-role-key',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trip_id: TRIP_ID }),
    });
  });

  it('returns a generic Dutch error and never leaks details when the Edge Function call fails', async () => {
    mockAuthenticatedOrganizer();
    stubFetchStatus(500);

    const response = await POST(buildRequest(), buildContext());
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(500);
    expect(body.error).toBe('Er is een fout opgetreden bij het bijwerken van de pelgrimstatus.');
    expect(body.error).not.toMatch(/HTTP|Edge Function|500|stack/i);
  });

  it('returns a generic Dutch error when the fetch call itself throws', async () => {
    mockAuthenticatedOrganizer();
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => {
        throw new Error('network down');
      }),
    );

    const response = await POST(buildRequest(), buildContext());
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(500);
    expect(body.error).toBe('Er is een fout opgetreden bij het bijwerken van de pelgrimstatus.');
  });
});
