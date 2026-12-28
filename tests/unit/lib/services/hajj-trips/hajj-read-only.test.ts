import { beforeEach, describe, expect, it, vi } from 'vitest';

import { withHajjReadOnly } from '@/lib/services/hajj-trips/hajj-read-only';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #766: with the Hajj module off, the Hajj trips are read the way archived trips are.

const mocks = vi.hoisted(() => ({ isEnabled: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.isEnabled,
}));

const CLIENT = {} as SupabaseClient;
const HAJJ_TRIP = { organization_id: 'org-1', type: 'hajj' as const, status: 'planned' as const };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('withHajjReadOnly', () => {
  it('marks a Hajj trip archived and read-only when the module is off', async () => {
    mocks.isEnabled.mockResolvedValue(false);

    await expect(withHajjReadOnly(CLIENT, HAJJ_TRIP)).resolves.toEqual({
      ...HAJJ_TRIP,
      status: 'archived',
      hajj_read_only: true,
    });
    expect(mocks.isEnabled).toHaveBeenCalledWith(CLIENT, 'org-1');
  });

  it('leaves a Hajj trip as it is with the module on', async () => {
    mocks.isEnabled.mockResolvedValue(true);

    await expect(withHajjReadOnly(CLIENT, HAJJ_TRIP)).resolves.toBe(HAJJ_TRIP);
  });

  it('asks nothing for an Umrah trip', async () => {
    const trip = { organization_id: 'org-1', type: 'umrah' as const, status: 'planned' as const };

    await expect(withHajjReadOnly(CLIENT, trip)).resolves.toBe(trip);
    expect(mocks.isEnabled).not.toHaveBeenCalled();
  });
});
