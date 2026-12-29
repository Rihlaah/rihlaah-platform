// @vitest-environment jsdom
import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #756: the dashboard shows a Rihlaah address only while Rihlaah hosts the pages. The state
// is 'loading' until the server has answered, and 'on' whenever the answer cannot be read: an
// address then shows, as it did before this card.

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  fetch: vi.fn(),
  organizationId: { value: 'org-1' as string | null },
}));

vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { getSession: mocks.getSession } },
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => mocks.organizationId.value,
}));

function answer(body: unknown, status = 200) {
  mocks.fetch.mockResolvedValue({ ok: status === 200, status, json: async () => body });
}

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

async function renderState() {
  const { usePublicPagesState } = await import('@/hooks/queries/usePublicPagesState');
  return renderHook(() => usePublicPagesState(), { wrapper: createWrapper() });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mocks.fetch);
  mocks.organizationId.value = 'org-1';
  mocks.getSession.mockResolvedValue({ data: { session: { access_token: 'token' } } });
});

describe('usePublicPagesState', () => {
  it('is loading until the server answers, then off when the pages are off', async () => {
    answer({ publicPagesOff: true });

    const { result } = await renderState();

    expect(result.current).toBe('loading');
    await waitFor(() => expect(result.current).toBe('off'));
  });

  it('is on when Rihlaah hosts the pages', async () => {
    answer({ publicPagesOff: false });

    const { result } = await renderState();

    await waitFor(() => expect(result.current).toBe('on'));
  });

  it('asks the organiser route with the session and the chosen organization, uncached', async () => {
    answer({ publicPagesOff: false });

    const { result } = await renderState();

    await waitFor(() => expect(result.current).toBe('on'));
    expect(mocks.fetch).toHaveBeenCalledWith(
      '/api/organizer/public-pages',
      expect.objectContaining({
        headers: { Authorization: 'Bearer token', 'X-Organization-Id': 'org-1' },
        cache: 'no-store',
      }),
    );
  });

  it('is on when the server refuses, so an address still shows', async () => {
    answer({ error: 'nope' }, 500);

    const { result } = await renderState();

    await waitFor(() => expect(result.current).toBe('on'));
  });

  it('is on when there is no session', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });

    const { result } = await renderState();

    await waitFor(() => expect(result.current).toBe('on'));
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
