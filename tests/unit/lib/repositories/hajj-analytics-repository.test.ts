import { describe, expect, it, vi } from 'vitest';

import {
  fetchHajjAnalyticsSeasonSource,
  fetchHajjAnalyticsSummary,
} from '@/lib/repositories/hajj-analytics-repository';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #687: the analytics reads run as the signed-in user (RLS decides) and name the organisation.

const FROM = new Date('2026-12-01T00:00:00Z');
const TO = new Date('2026-12-08T00:00:00Z');

function rpcClient(result: { data: unknown; error: { message: string } | null }) {
  const rpc = vi.fn(async () => result);
  return { client: { rpc } as unknown as SupabaseClient, rpc };
}

describe('fetchHajjAnalyticsSummary', () => {
  it('calls the summary function with the season and the ISO bounds', async () => {
    const { client, rpc } = rpcClient({ data: { visitors: 3 }, error: null });

    const summary = await fetchHajjAnalyticsSummary(client, { seasonId: 's1', from: FROM, to: TO });

    expect(rpc).toHaveBeenCalledWith('rpc_hajj_analytics_summary', {
      p_season_id: 's1',
      p_from: '2026-12-01T00:00:00.000Z',
      p_to: '2026-12-08T00:00:00.000Z',
    });
    expect(summary).toEqual({ visitors: 3 });
  });

  it('returns null when the caller cannot see the season', async () => {
    const { client } = rpcClient({ data: null, error: null });

    expect(
      await fetchHajjAnalyticsSummary(client, { seasonId: 's1', from: FROM, to: TO }),
    ).toBeNull();
  });

  it('throws a generic error when the database refuses', async () => {
    const { client } = rpcClient({ data: null, error: { message: 'boom' } });

    await expect(
      fetchHajjAnalyticsSummary(client, { seasonId: 's1', from: FROM, to: TO }),
    ).rejects.toThrow('Hajj analytics: reading the summary failed: boom');
  });
});

function tableClient(rows: Record<string, unknown>) {
  const calls: { table: string; eq: unknown[][] }[] = [];
  const from = vi.fn((table: string) => {
    const call = { table, eq: [] as unknown[][] };
    calls.push(call);
    const builder = {
      select: () => builder,
      eq: (...args: unknown[]) => {
        call.eq.push(args);
        return builder;
      },
      maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
    };
    return builder;
  });
  return { client: { from } as unknown as SupabaseClient, calls };
}

describe('fetchHajjAnalyticsSeasonSource', () => {
  it('reads the organisation, its template and the season, each naming the organisation', async () => {
    const { client, calls } = tableClient({
      organizations: { id: 'org-1', slug: 'x' },
      organization_booking_settings: { checkout_template: 'celebrity-hajj' },
      hajj_seasons: { id: 's1', created_at: '2026-11-01T00:00:00Z', label: 'Hadj' },
    });

    const source = await fetchHajjAnalyticsSeasonSource(client, 'org-1', 's1');

    expect(source?.settings?.checkout_template).toBe('celebrity-hajj');
    expect(source?.seasonCreatedAt).toBe('2026-11-01T00:00:00Z');
    expect(source?.season).not.toHaveProperty('created_at');
    expect(calls.find((call) => call.table === 'hajj_seasons')?.eq).toEqual([
      ['organization_id', 'org-1'],
      ['id', 's1'],
    ]);
  });

  it('returns null when the season is not visible', async () => {
    const { client } = tableClient({ organizations: { id: 'org-1' } });

    expect(await fetchHajjAnalyticsSeasonSource(client, 'org-1', 's1')).toBeNull();
  });
});
