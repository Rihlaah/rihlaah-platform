// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PRIVATE_LINK_METADATA,
  privateLinkMetadata,
} from '@/lib/private-link/private-link-metadata';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../api/sites/fake-site-db';

// Card #838: the browser tab of a page behind a mailed link names the company of the link.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));

beforeEach(() => {
  mocks.db = createFakeDb({ organizations: [{ id: 'org-1', company_name: 'Demo Travel' }] });
});

describe('privateLinkMetadata', () => {
  it('names the company, and keeps the page private', async () => {
    expect(await privateLinkMetadata(async () => 'org-1')).toEqual({
      ...PRIVATE_LINK_METADATA,
      title: 'Demo Travel',
    });
  });

  it.each([
    ['the link is unknown', async () => null],
    ['the company has no name', async () => 'org-2'],
    ['the link cannot be read', () => Promise.reject(new Error('read failed'))],
  ])('keeps the default title when %s', async (_case, organizationOfLink) => {
    expect(await privateLinkMetadata(organizationOfLink)).toEqual(PRIVATE_LINK_METADATA);
  });
});
