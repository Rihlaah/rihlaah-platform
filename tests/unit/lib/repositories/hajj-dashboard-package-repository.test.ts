import { describe, expect, it, vi } from 'vitest';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #769: who a package mail goes to. The mail names the season with the month of its expected
// start, as the season page does, so both reads ask for that date.

const mocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ from: mocks.from }) }));

const { fetchHajjReminderRecipient, listNewHajjRegistrations } =
  await import('@/lib/repositories/hajj-dashboard-package-repository');

const SEASON_COLUMNS = 'season:hajj_seasons(slug, label, expected_start_date)';

/** A query builder that answers with nothing, however it ends. */
function emptyClient() {
  const answer = { data: null, error: null };
  const builder: Record<string, unknown> = {
    then: (resolve: (value: typeof answer) => unknown) => resolve(answer),
    maybeSingle: async () => answer,
  };
  for (const method of ['from', 'select', 'eq', 'order', 'limit', 'gt']) {
    builder[method] = vi.fn(() => builder);
  }
  return builder as unknown as SupabaseClient & { select: ReturnType<typeof vi.fn> };
}

describe('the reads of the package mail', () => {
  it('include the start date of the season in the list of new registrations', async () => {
    const client = emptyClient();

    await listNewHajjRegistrations(client, {
      organizationId: 'org-1',
      seasonId: 'season-1',
      after: null,
      limit: 1,
    });

    expect(client.select.mock.calls[0]?.[0]).toContain(SEASON_COLUMNS);
  });

  it('include it for a reminder', async () => {
    const client = emptyClient();
    mocks.from.mockReturnValue(client);

    await fetchHajjReminderRecipient({ registrationId: 'reg-1', organizationId: 'org-1' });

    expect(client.select.mock.calls[0]?.[0]).toContain(SEASON_COLUMNS);
  });
});
