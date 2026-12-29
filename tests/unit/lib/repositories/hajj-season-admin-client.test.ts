import { afterEach, describe, expect, it, vi } from 'vitest';

import { requestHajjSeasons } from '@/lib/repositories/hajj-season-admin-client';

// Card #765: the season API client also deletes; a 204 carries no body to read.

vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } },
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => 'org-1',
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestHajjSeasons', () => {
  it('deletes with the session and accepts an empty answer', async () => {
    const fetched = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetched);

    await expect(requestHajjSeasons('/api/x', { method: 'DELETE' })).resolves.toBeUndefined();

    expect(fetched).toHaveBeenCalledWith('/api/x', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer t', 'X-Organization-Id': 'org-1' },
      body: undefined,
      cache: 'no-store',
    });
  });
});
