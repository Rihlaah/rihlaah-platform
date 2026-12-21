// @vitest-environment jsdom
import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// /pelgrims renders the DB order as is. Fixtures and imports create many pilgrims in
// one statement (same created_at, same last name), so the query needs a unique final
// sort key, or pages and organizers see the same rows in a different order (UC-PLAT-017).

const ORGANIZATION_ID = '11111111-1111-1111-1111-111111111111';

type OrderCall = { column: string; options: { ascending: boolean } };
const orderCalls: OrderCall[] = [];

function buildQuery() {
  const query = {
    select: () => query,
    eq: () => query,
    range: () => query,
    ilike: () => query,
    order: (column: string, options: { ascending: boolean }) => {
      orderCalls.push({ column, options });
      return query;
    },
    then: (resolve: (value: { data: unknown[]; error: null }) => unknown) =>
      resolve({ data: [], error: null }),
  };
  return query;
}

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: () => buildQuery() },
}));

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

async function loadPilgrimPage(sortField: string | null, sortDirection: 'asc' | 'desc') {
  const { usePilgrims } = await import('@/hooks/queries/usePilgrims');
  const { result } = renderHook(
    () =>
      usePilgrims({
        organizationId: ORGANIZATION_ID,
        page: 0,
        search: '',
        sortField,
        sortDirection,
      }),
    { wrapper: createWrapper() },
  );
  await waitFor(() => expect(result.current.isSuccess || result.current.isError).toBe(true));
}

beforeEach(() => {
  orderCalls.length = 0;
});

describe('usePilgrims list order', () => {
  it('orders the default list by newest first, then by id', async () => {
    await loadPilgrimPage(null, 'asc');

    expect(orderCalls).toEqual([
      { column: 'created_at', options: { ascending: false } },
      { column: 'id', options: { ascending: true } },
    ]);
  });

  it('orders a column sort by that column, then by id', async () => {
    await loadPilgrimPage('last_name', 'desc');

    expect(orderCalls).toEqual([
      { column: 'last_name', options: { ascending: false } },
      { column: 'id', options: { ascending: true } },
    ]);
  });
});
