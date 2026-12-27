// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { seasonPrivacyUrl } from '@/lib/services/hajj/season-privacy-url';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../../api/sites/fake-site-db';

// Card #838: which privacy statement the Hajj page of a season without its own links to.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

const ORG = 'org-1';
const APP_URL = 'https://reizen.test/privacy';

function seedApp(overrides: Record<string, unknown> = {}, appId: string | null = 'demotravel') {
  mocks.db = createFakeDb({
    organizations: [{ id: ORG, client_app_id: appId }],
    client_apps: [{ id: 'demotravel', status: 'active', privacy_url: APP_URL, ...overrides }],
  });
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  seedApp();
});

describe('seasonPrivacyUrl', () => {
  it('keeps the address of the season', async () => {
    const own = 'https://example.test/privacy';
    expect(await seasonPrivacyUrl(ORG, own)).toBe(own);
    expect(mocks.db!.selects).toEqual([]);
  });

  it.each([null, ' '])("uses the active app's statement for %o", async (empty) => {
    expect(await seasonPrivacyUrl(ORG, empty)).toBe(APP_URL);
  });

  it.each([
    ['has no app', () => seedApp({}, null)],
    ['has a draft app', () => seedApp({ status: 'draft' })],
    ['has a disabled app', () => seedApp({ status: 'disabled' })],
    ['has an app without a statement', () => seedApp({ privacy_url: null })],
    ['cannot be read', () => mocks.db!.failing.add('organizations')],
  ])('answers null when the company %s', async (_case, arrange) => {
    arrange();
    expect(await seasonPrivacyUrl(ORG, null)).toBeNull();
  });
});
