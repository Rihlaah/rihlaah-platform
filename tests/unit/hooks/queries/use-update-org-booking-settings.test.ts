import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: () => Promise.resolve({ data: { session: { access_token: 'token' } } }) },
  },
}));

const ORGANIZATION_ID = 'org-1';
const SAVED_WELCOME_TEXT = 'Welkom bij onze reizen';

let storedSettings: Record<string, unknown>;
let settingsReads = 0;

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200 });
}

function fakeSettingsEndpoint(_url: string, init?: RequestInit): Promise<Response> {
  if (init?.method === 'POST') {
    storedSettings = { ...storedSettings, ...JSON.parse(init.body as string) };
    return Promise.resolve(jsonResponse({ data: storedSettings }));
  }
  settingsReads += 1;
  const snapshot = { ...storedSettings };
  return new Promise((resolve) => setTimeout(() => resolve(jsonResponse({ data: snapshot })), 20));
}

async function renderSettingsHooks() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  const { useOrgBookingSettings, useUpdateOrgBookingSettings } =
    await import('@/hooks/queries/useSettings');
  return renderHook(
    () => ({
      query: useOrgBookingSettings(ORGANIZATION_ID),
      update: useUpdateOrgBookingSettings(ORGANIZATION_ID),
    }),
    { wrapper },
  );
}

describe('saving org booking settings', () => {
  beforeEach(() => {
    storedSettings = { welcome_text: null };
    settingsReads = 0;
    vi.stubGlobal('fetch', vi.fn(fakeSettingsEndpoint));
  });

  it('resolves only after the saved settings are read back, so the next edit starts from them', async () => {
    const { result } = await renderSettingsHooks();
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));

    await result.current.update.mutateAsync({ welcome_text: SAVED_WELCOME_TEXT });

    expect(settingsReads).toBe(2);
    expect(result.current.query.data).toMatchObject({ welcome_text: SAVED_WELCOME_TEXT });
  });
});
