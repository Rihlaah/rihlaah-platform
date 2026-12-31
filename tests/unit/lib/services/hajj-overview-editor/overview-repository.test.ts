import { describe, expect, it, vi } from 'vitest';

import { saveOverview } from '@/lib/repositories/hajj-package-overview-repository';
import { HajjPackageRepositoryError } from '@/lib/services/hajj-packages/hajj-package-errors';

import type { SupabaseClient } from '@supabase/supabase-js';

// The one call that replaces the overview of a package.

const PAYLOAD = { p_start_date: null, p_end_date: null, p_stays: [], p_flights: [] };

function clientAnswering(error: { code: string; message: string } | null) {
  const rpc = vi.fn().mockResolvedValue({ data: null, error });
  return { rpc, client: { rpc } as unknown as SupabaseClient };
}

describe('saveOverview', () => {
  it('calls the save RPC with the package and the whole overview', async () => {
    const { rpc, client } = clientAnswering(null);

    await saveOverview(client, 'package-1', PAYLOAD);

    expect(rpc).toHaveBeenCalledWith('rpc_save_hajj_package_overview', {
      p_package_id: 'package-1',
      ...PAYLOAD,
    });
  });

  it('keeps the SQLSTATE and the message of the database', async () => {
    const { client } = clientAnswering({ code: 'P0001', message: 'TOO_MANY_STAYS' });

    const failure = await saveOverview(client, 'package-1', PAYLOAD).catch((error) => error);

    expect(failure).toBeInstanceOf(HajjPackageRepositoryError);
    expect(failure).toMatchObject({ code: 'P0001', message: 'TOO_MANY_STAYS' });
  });
});
