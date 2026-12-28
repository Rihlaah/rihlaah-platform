import { beforeEach, describe, expect, it, vi } from 'vitest';

import { privateLinkCookieName, privateLinkHandle } from '@/lib/private-link/link-cookie';
import { COMPLETE_PROFILE_LINK, PASSPORT_UPDATE_LINK } from '@/lib/private-link/private-link-pages';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../api/sites/fake-site-db';

import { generateMetadata as completeProfileMetadata } from '@/app/booking/complete-profile/page';
import { generateMetadata as updatePassportMetadata } from '@/app/pelgrim/update-passport/page';

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  cookies: new Map<string, string>(),
  fetchTokenWithBooking: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mocks.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
  }),
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/services/booking/completion-booking', () => ({
  fetchTokenWithBooking: mocks.fetchTokenWithBooking,
}));

const TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687';
const PRIVATE = { robots: { index: false, follow: false }, referrer: 'no-referrer' };

beforeEach(() => {
  mocks.cookies.clear();
  mocks.fetchTokenWithBooking.mockResolvedValue({ booking: { organization_id: 'org-1' } });
  mocks.db = createFakeDb({
    organizations: [{ id: 'org-1', company_name: 'Demo Travel' }],
    passport_update_tokens: [{ token: TOKEN, pilgrims: { organization_id: 'org-1' } }],
  });
});

// The pages behind a mailed link show or take passport details.
describe.each([
  ['the profile completion page', completeProfileMetadata, COMPLETE_PROFILE_LINK],
  ['the passport update page', updatePassportMetadata, PASSPORT_UPDATE_LINK],
])('%s', (_name, generateMetadata, page) => {
  const handle = privateLinkHandle(TOKEN);

  it('is never indexed, sends no referrer and keeps the default title without a link', async () => {
    expect(await generateMetadata({ searchParams: Promise.resolve({}) })).toEqual(PRIVATE);
  });

  it('has the name of the company of the link in its title (card #838)', async () => {
    mocks.cookies.set(privateLinkCookieName(page, handle), TOKEN);
    expect(await generateMetadata({ searchParams: Promise.resolve({ link: handle }) })).toEqual({
      ...PRIVATE,
      title: 'Demo Travel',
    });
  });
});
