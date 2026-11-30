// @vitest-environment jsdom
import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveSubmitError } from '@/app/dashboard/organisator/reizen/nieuw/submit-error';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: () => Promise.resolve({ data: { session: { access_token: 'token' } } }) },
  },
}));

const FRIENDLY =
  'De reis kon niet worden aangemaakt. Probeer het opnieuw. Blijft het misgaan, neem dan contact op met support.';
const VARIABLES = { organizationId: 'org-1', formData: {} as never };

async function submitAndReadBannerText(): Promise<string> {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  const { useCreateTrip } = await import('@/hooks/queries/useTrips');
  const { result } = renderHook(() => useCreateTrip(), { wrapper });
  result.current.mutate(VARIABLES);
  await waitFor(() => expect(result.current.isError).toBe(true));
  return resolveSubmitError((result.current.error as Error).message);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('card #662: the new-trip wizard banner when POST /api/trips fails', () => {
  it('shows the friendly text for a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await submitAndReadBannerText()).toBe(FRIENDLY);
  });

  it('shows the friendly text for a non-JSON error response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<html>502</html>', { status: 502 })),
    );
    expect(await submitAndReadBannerText()).toBe(FRIENDLY);
  });

  it('shows the friendly text for an old "Internal server error" body', async () => {
    const body = JSON.stringify({ error: 'Internal server error' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 500 })));
    expect(await submitAndReadBannerText()).toBe(FRIENDLY);
  });

  it('shows the duplicate-name sentence from a 409', async () => {
    const error = 'Er bestaat al een reis met deze naam. Kies een andere naam.';
    const body = JSON.stringify({ error });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 409 })));
    expect(await submitAndReadBannerText()).toBe(error);
  });
});
