// @vitest-environment jsdom
import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Browser Supabase client fake ─────────────────────────────────────────────
// useResolveAlert() toggles org_alerts.is_resolved through the browser client.

interface UpdateCall {
  payload: Record<string, unknown>;
  alertId: string;
}

const updateCalls: UpdateCall[] = [];

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table !== 'org_alerts') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        update: (payload: Record<string, unknown>) => ({
          eq: (_column: string, alertId: string) => {
            updateCalls.push({ payload, alertId });
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
  },
}));

function renderResolveAlertHook() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  }
  return import('@/hooks/queries/useAlerts').then(({ useResolveAlert }) =>
    renderHook(() => useResolveAlert(), { wrapper }),
  );
}

beforeEach(() => {
  updateCalls.length = 0;
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-NOTIF-03: org-alert resolve/reopen toggle', () => {
  it('resolving an open alert sets is_resolved, resolved_at and resolved_by', async () => {
    const { result } = await renderResolveAlertHook();

    result.current.mutate({ alertId: 'alert-1', currentStatus: false, userId: 'user-1' });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(updateCalls).toHaveLength(1);
    const [call] = updateCalls;
    expect(call.alertId).toBe('alert-1');
    expect(call.payload.is_resolved).toBe(true);
    expect(call.payload.resolved_by).toBe('user-1');
    expect(typeof call.payload.resolved_at).toBe('string');
  });

  it('reopening a resolved alert clears resolved_at and resolved_by', async () => {
    const { result } = await renderResolveAlertHook();

    result.current.mutate({ alertId: 'alert-2', currentStatus: true, userId: 'user-1' });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(updateCalls).toHaveLength(1);
    const [call] = updateCalls;
    expect(call.payload).toEqual({
      is_resolved: false,
      resolved_at: null,
      resolved_by: null,
    });
  });
});
