// @vitest-environment jsdom
import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: () => Promise.resolve({ data: { session: { access_token: 'token' } } }) },
  },
}));

const BASE_URL = 'http://127.0.0.1:9';
const TRIP_ID = '22222222-2222-2222-2222-222222222222';
const ORGANIZATION_ID = '11111111-1111-1111-1111-111111111111';

function parse(url: string): URLSearchParams {
  return new URL(url).searchParams;
}

// useBookings pulls in the server actions + email templates graph, a cold
// transform that can exceed the 5s test timeout when every worker starts at
// once. Load it once up front so each test's `await import` is a cache hit.
beforeAll(async () => {
  await import('@/hooks/queries/useBookings');
}, 30_000);

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', BASE_URL);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('buildBookingsListUrl', () => {
  it('sends limit and offset derived from page and page size', async () => {
    const { buildBookingsListUrl } = await import('@/hooks/queries/useBookings');
    const url = buildBookingsListUrl({
      baseUrl: BASE_URL,
      organizationId: ORGANIZATION_ID,
      search: '',
      tripId: '',
      page: 2,
      pageSize: 25,
    });
    const params = parse(url);
    expect(url).toContain('/functions/v1/organizer-bookings-list?');
    expect(params.get('limit')).toBe('25');
    expect(params.get('offset')).toBe('50');
    expect(params.get('organization_id')).toBe(ORGANIZATION_ID);
    expect(params.has('search')).toBe(false);
    expect(params.has('trip_id')).toBe(false);
  });

  it('includes trimmed search, trip and status filters', async () => {
    const { buildBookingsListUrl } = await import('@/hooks/queries/useBookings');
    const params = parse(
      buildBookingsListUrl({
        baseUrl: BASE_URL,
        organizationId: ORGANIZATION_ID,
        search: '  jansen ',
        tripId: TRIP_ID,
        bookingStatus: 'confirmed',
        paymentStatus: 'paid',
        page: 0,
        pageSize: 25,
      }),
    );
    expect(params.get('search')).toBe('jansen');
    expect(params.get('trip_id')).toBe(TRIP_ID);
    expect(params.get('booking_status')).toBe('confirmed');
    expect(params.get('payment_status')).toBe('paid');
    expect(params.get('offset')).toBe('0');
  });

  it('omits the trip filter for "all"', async () => {
    const { buildBookingsListUrl } = await import('@/hooks/queries/useBookings');
    const params = parse(
      buildBookingsListUrl({
        baseUrl: BASE_URL,
        organizationId: ORGANIZATION_ID,
        search: '',
        tripId: 'all',
        page: 0,
        pageSize: 25,
      }),
    );
    expect(params.has('trip_id')).toBe(false);
  });
});

describe('buildBookingsListUrl with a malformed trip id', () => {
  it('omits the trip filter instead of sending a non-uuid to the backend', async () => {
    const { buildBookingsListUrl } = await import('@/hooks/queries/useBookings');
    const params = parse(
      buildBookingsListUrl({
        baseUrl: BASE_URL,
        organizationId: ORGANIZATION_ID,
        search: '',
        tripId: 'not-a-uuid',
        page: 0,
        pageSize: 25,
      }),
    );
    expect(params.has('trip_id')).toBe(false);
  });
});

describe('normalizeBookingsPage', () => {
  it('uses the server total when present', async () => {
    const { normalizeBookingsPage } = await import('@/hooks/queries/useBookings');
    expect(normalizeBookingsPage({ bookings: [], total: 480 }).total).toBe(480);
  });

  it('falls back to bookings.length when an older backend omits total', async () => {
    const { normalizeBookingsPage } = await import('@/hooks/queries/useBookings');
    const bookings = [{ id: 'a' }, { id: 'b' }] as never[];
    expect(normalizeBookingsPage({ bookings })).toEqual({ bookings, total: 2 });
  });

  it('tolerates an empty payload', async () => {
    const { normalizeBookingsPage } = await import('@/hooks/queries/useBookings');
    expect(normalizeBookingsPage({})).toEqual({ bookings: [], total: 0 });
  });
});

describe('useBookings', () => {
  it('requests the page from the server and exposes bookings and total', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ bookings: [{ id: 'a' }], total: 61, limit: 25, offset: 25 }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children);
    const { useBookings } = await import('@/hooks/queries/useBookings');

    const { result } = renderHook(
      () =>
        useBookings({
          organizationId: ORGANIZATION_ID,
          search: '',
          tripId: '',
          page: 1,
          pageSize: 25,
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.data?.total).toBe(61));
    expect(parse(fetchMock.mock.calls[0][0] as string).get('offset')).toBe('25');
  });
});

describe('useBookings error', () => {
  it('shows a Dutch message instead of the raw status code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 500, statusText: 'Internal Server Error' }),
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children);
    const { useBookings } = await import('@/hooks/queries/useBookings');

    const { result } = renderHook(
      () =>
        useBookings({
          organizationId: ORGANIZATION_ID,
          search: '',
          tripId: '',
          page: 0,
          pageSize: 25,
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error?.message).toBe('Boekingen laden mislukt');
  });
});
