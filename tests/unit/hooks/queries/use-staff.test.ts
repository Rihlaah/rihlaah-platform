// @vitest-environment jsdom
import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useStaff } from '@/hooks/queries/useStaff';

// Card #869: guides and staff pilgrims of one organization in one list.

const tables = vi.hoisted(() => ({
  answers: {} as Record<string, { data: unknown; error: unknown }>,
  filters: [] as [string, string, unknown][],
}));

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          tables.filters.push([table, column, value]);
          return query;
        },
        then: (resolve: (answer: unknown) => unknown) =>
          Promise.resolve(tables.answers[table]).then(resolve),
      };
      return query;
    },
  },
}));

const PERSON = { last_name: 'Test', email: 'a@example.com', mobile: '', profile_photo_url: null };
const GROUP = {
  group_name: 'Blue',
  trip_id: 't1',
  trip: { trip_name: 'Umrah', status: 'planned' },
};

async function renderStaff() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
  const { result } = renderHook(() => useStaff('org-1'), { wrapper });
  await waitFor(() => expect(result.current.isPending).toBe(false));
  return result.current;
}

beforeEach(() => {
  tables.filters.length = 0;
  tables.answers = {
    guides: {
      data: [{ ...PERSON, id: 'g1', first_name: 'Gids', group_id: null, group_guides: [] }],
      error: null,
    },
    pilgrims: {
      data: [{ ...PERSON, id: 'p1', first_name: 'Pel', group_pilgrims: [{ group: GROUP }] }],
      error: null,
    },
  };
});

describe('useStaff', () => {
  it('lists guides and staff pilgrims with their role and active group', async () => {
    const { data } = await renderStaff();

    expect(data.map(({ id, staff_role: role }) => [id, role])).toEqual([
      ['g1', 'guide'],
      ['p1', 'pilgrim'],
    ]);
    expect(data[1].activeGroupInfo).toEqual({ trip_name: 'Umrah', group_name: 'Blue' });
  });

  it('reads only the staff pilgrims of the organization', async () => {
    await renderStaff();

    expect(tables.filters).toContainEqual(['pilgrims', 'organization_id', 'org-1']);
    expect(tables.filters).toContainEqual(['pilgrims', 'is_staff', true]);
  });

  it('reports an error when the pilgrims cannot be read', async () => {
    tables.answers.pilgrims = { data: null, error: { message: 'permission denied' } };

    const { error } = await renderStaff();

    expect(error).toEqual({ message: 'permission denied' });
  });
});
