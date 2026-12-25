import { afterEach, describe, expect, it, vi } from 'vitest';

import { tripService } from '@/lib/database';

// Card #766: every screen of a trip reads it through these two, so a Hajj trip of an organisation
// with the module off is read-only on all of them.

const HAJJ_TRIP = {
  id: 'trip-1',
  organization_id: 'org-1',
  type: 'hajj',
  status: 'planned',
  end_date: '2099-05-21',
};

vi.mock('@/lib/supabase/client', () => {
  const rows: Record<string, unknown> = {
    trips: {
      id: 'trip-1',
      organization_id: 'org-1',
      type: 'hajj',
      status: 'planned',
      end_date: '2099-05-21',
    },
    organizations: { hajj_enabled: false },
  };
  return {
    supabase: {
      from: (table: string) => {
        const builder: Record<string, unknown> = {};
        builder.select = () => builder;
        builder.eq = () => builder;
        builder.single = async () => ({ data: rows[table], error: null });
        builder.maybeSingle = builder.single;
        return builder;
      },
      auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
    },
  };
});

const READ_ONLY = { status: 'archived', hajj_read_only: true };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('tripService reads of a Hajj trip with the module off', () => {
  it('gives it read-only by id', async () => {
    await expect(tripService.getById('trip-1')).resolves.toMatchObject(READ_ONLY);
  });

  it('gives it read-only with all details', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(HAJJ_TRIP)));

    await expect(tripService.getWithDetails('trip-1')).resolves.toMatchObject(READ_ONLY);
  });
});
