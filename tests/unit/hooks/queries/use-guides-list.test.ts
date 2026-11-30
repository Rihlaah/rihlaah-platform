// @vitest-environment jsdom
import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ORGANIZATION_ID = '11111111-1111-1111-1111-111111111111';

interface QueryResult {
  data: unknown;
  error: unknown;
}

const supabaseMock = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
}));

vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: supabaseMock.from },
}));

function respondWith(result: QueryResult): void {
  supabaseMock.eq.mockResolvedValue(result);
  supabaseMock.select.mockReturnValue({ eq: supabaseMock.eq });
  supabaseMock.from.mockReturnValue({ select: supabaseMock.select });
}

function guideRow(id: string, groups: unknown[]) {
  return {
    id,
    first_name: `First ${id}`,
    last_name: `Last ${id}`,
    email: `${id}@example.com`,
    mobile: '0600000000',
    profile_photo_url: null,
    group_id: null,
    group_guides: groups.map((group) => ({ group })),
  };
}

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

async function renderGuides() {
  const { useGuides } = await import('@/hooks/queries/useGuides');
  const { result } = renderHook(() => useGuides(ORGANIZATION_ID), { wrapper: createWrapper() });
  await waitFor(() => expect(result.current.isSuccess || result.current.isError).toBe(true));
  return result;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useGuides list query', () => {
  it('fetches guides with their groups in a single request', async () => {
    respondWith({ data: [guideRow('g1', []), guideRow('g2', [])], error: null });

    await renderGuides();

    expect(supabaseMock.from).toHaveBeenCalledTimes(1);
    expect(supabaseMock.from).toHaveBeenCalledWith('guides');
    const selectString = String(supabaseMock.select.mock.calls[0][0]).replace(/\s+/g, '');
    expect(selectString).toContain(
      'group_guides(group:groups(group_name,trip_id,trip:trips(trip_name,status)))',
    );
    expect(supabaseMock.eq).toHaveBeenCalledWith('organization_id', ORGANIZATION_ID);
  });

  it('picks the first group whose trip is on_trip or planned', async () => {
    respondWith({
      data: [
        guideRow('g1', [
          { group_name: 'Old', trip_id: 't0', trip: { trip_name: 'Past', status: 'completed' } },
          { group_name: 'Blue', trip_id: 't1', trip: { trip_name: 'Umrah', status: 'planned' } },
          { group_name: 'Red', trip_id: 't2', trip: { trip_name: 'Hajj', status: 'on_trip' } },
        ]),
      ],
      error: null,
    });

    const result = await renderGuides();

    expect(result.current.data?.[0].activeGroupInfo).toEqual({
      trip_name: 'Umrah',
      group_name: 'Blue',
    });
  });

  it('resolves a trip embedded as an array', async () => {
    respondWith({
      data: [
        guideRow('g1', [
          { group_name: 'Green', trip_id: 't1', trip: [{ trip_name: 'Hajj', status: 'on_trip' }] },
        ]),
      ],
      error: null,
    });

    const result = await renderGuides();

    expect(result.current.data?.[0].activeGroupInfo).toEqual({
      trip_name: 'Hajj',
      group_name: 'Green',
    });
  });

  it('returns null activeGroupInfo without an active group', async () => {
    respondWith({
      data: [
        guideRow('g1', []),
        guideRow('g2', [{ group_name: 'Orphan', trip_id: 't9', trip: null }]),
        guideRow('g3', [
          { group_name: 'Done', trip_id: 't3', trip: { trip_name: 'Past', status: 'completed' } },
        ]),
      ],
      error: null,
    });

    const result = await renderGuides();

    expect(result.current.data?.map((guide) => guide.activeGroupInfo)).toEqual([null, null, null]);
  });

  it('strips the embedded group_guides array from the returned rows', async () => {
    respondWith({ data: [guideRow('g1', [])], error: null });

    const result = await renderGuides();

    expect(result.current.data?.[0]).toEqual({
      id: 'g1',
      first_name: 'First g1',
      last_name: 'Last g1',
      email: 'g1@example.com',
      mobile: '0600000000',
      profile_photo_url: null,
      group_id: null,
      activeGroupInfo: null,
    });
    expect(result.current.data?.[0]).not.toHaveProperty('group_guides');
  });

  it('throws when the query fails', async () => {
    const queryError = { message: 'permission denied' };
    respondWith({ data: null, error: queryError });

    const result = await renderGuides();

    expect(result.current.isError).toBe(true);
    expect(result.current.error).toEqual(queryError);
  });
});
