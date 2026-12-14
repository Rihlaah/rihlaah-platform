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

const BOOKING_ID = '00000000-0000-0000-0000-000000000000';

function renderBooking(bookingId: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return import('@/hooks/queries/useBookings').then(({ useBooking }) =>
    renderHook(() => useBooking(bookingId), { wrapper }),
  );
}

// useBookings pulls in the server actions + email templates graph, a cold
// transform that can exceed the 5s test timeout when every worker starts at
// once. Load it once up front so each test's `await import` is a cache hit.
beforeAll(async () => {
  await import('@/hooks/queries/useBookings');
}, 30_000);

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:9');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('useBooking error handling', () => {
  it.each([400, 404])('turns a %i answer into a BookingNotFoundError', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status }));
    const { result } = await renderBooking(BOOKING_ID);
    await waitFor(() => expect(result.current.error).not.toBeNull());
    const { BookingNotFoundError } = await import('@/hooks/queries/useBookings');
    expect(result.current.error).toBeInstanceOf(BookingNotFoundError);
  });

  it('does not call the backend for a malformed id', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { result } = await renderBooking('not-a-uuid');
    await waitFor(() => expect(result.current.error).not.toBeNull());
    const { BookingNotFoundError } = await import('@/hooks/queries/useBookings');
    expect(result.current.error).toBeInstanceOf(BookingNotFoundError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a Dutch message for other failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const { result } = await renderBooking(BOOKING_ID);
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error?.message).toBe('Boekingsgegevens laden mislukt');
  });
});

describe('useBooking organization scope', () => {
  const ORGANIZATION_ID = '11111111-1111-1111-1111-111111111111';

  afterEach(() => {
    localStorage.clear();
  });

  function requestedUrl(fetchMock: ReturnType<typeof vi.fn>): URL {
    return new URL(fetchMock.mock.calls[0][0] as string);
  }

  it("asks for the booking in the tab's selected organization", async () => {
    localStorage.setItem('current_organization_id', ORGANIZATION_ID);
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = await renderBooking(BOOKING_ID);
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(requestedUrl(fetchMock).searchParams.get('organization_id')).toBe(ORGANIZATION_ID);
  });

  it('leaves the organization to the backend when the tab has none', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = await renderBooking(BOOKING_ID);
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(requestedUrl(fetchMock).searchParams.has('organization_id')).toBe(false);
  });
});
