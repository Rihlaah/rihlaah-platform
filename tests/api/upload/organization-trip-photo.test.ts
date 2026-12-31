// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

// The default cover and gallery photos of an organisation: each one gets its own
// name, and nothing is saved or deleted until the organizer saves the settings.

const storage = vi.hoisted(() => ({ uploads: [] as string[], otherCalls: 0 }));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    storage: {
      from: () => ({
        upload: async (path: string) => {
          storage.uploads.push(path);
          return { error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
        remove: async () => {
          storage.otherCalls += 1;
          return { error: null };
        },
      }),
    },
    from: () => {
      storage.otherCalls += 1;
      throw new Error('no table is read or written');
    },
  }),
}));

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return { ...actual, assertOrgMembership: assertOrgMembershipMock };
});

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { POST } = await import('@/app/api/upload/organization-header-image/route');

const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4];

async function upload(kind: string) {
  const formData = new FormData();
  formData.append(
    'file',
    new File([new Uint8Array(PNG_BYTES)], 'photo.png', { type: 'image/png' }),
  );
  formData.append('organizationId', 'org-1');
  formData.append('kind', kind);
  return POST(
    new NextRequest('https://app.rihlaah.test/api/upload/organization-header-image', {
      method: 'POST',
      body: formData,
    }),
  );
}

beforeEach(() => {
  storage.uploads = [];
  storage.otherCalls = 0;
  assertOrgMembershipMock.mockReset();
});

describe('POST /api/upload/organization-header-image with a kind', () => {
  it.each([
    ['cover', /^header-images\/org-1_cover_[0-9a-f-]{36}\.png$/],
    ['gallery', /^gallery-images\/org-1_gallery_[0-9a-f-]{36}\.png$/],
  ])('stores each %s photo under its own name and leaves the rest alone', async (kind, name) => {
    const first = await upload(kind);
    const second = await upload(kind);

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(storage.uploads).toHaveLength(2);
    expect(storage.uploads[0]).toMatch(name);
    expect(storage.uploads[1]).not.toBe(storage.uploads[0]);
    expect((await first.json()).url).toBe(`https://cdn.test/${storage.uploads[0]}`);
    expect(storage.otherCalls).toBe(0);
  });

  it('refuses an unknown kind', async () => {
    expect((await upload('banner')).status).toBe(400);
    expect(storage.uploads).toEqual([]);
  });

  it('refuses someone outside the organisation', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Geen toegang', 403));
    expect((await upload('cover')).status).toBe(403);
    expect(storage.uploads).toEqual([]);
  });
});
