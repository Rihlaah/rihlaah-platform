// @vitest-environment node
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

// Card #757: after the organizer saved the trip settings, the cover and gallery
// photos that were removed from the lists are deleted from storage. The route
// deletes a photo only when it is a cover or gallery photo of this trip and the
// saved settings no longer use it. Anything else is skipped, not an error.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const state = vi.hoisted(() => ({
  removed: [] as { bucket: string; paths: string[] }[],
  settingsReads: 0,
  modalConfigOverride: null as unknown,
  settingsError: false,
  removeError: false,
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    storage: {
      from: (bucket: string) => ({
        remove: async (paths: string[]) => {
          state.removed.push({ bucket, paths });
          return { error: state.removeError ? { message: 'storage down' } : null };
        },
      }),
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            state.settingsReads += 1;
            if (table !== 'trip_booking_settings') {
              throw new Error(`unexpected table ${table}`);
            }
            return state.settingsError
              ? { data: null, error: { message: 'db down' } }
              : { data: { modal_config_override: state.modalConfigOverride }, error: null };
          },
        }),
      }),
    }),
  }),
}));

const assertTripOwnershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return { ...actual, assertTripOwnership: assertTripOwnershipMock };
});

const { TripNotFoundOrForbidden } = await import('@/lib/services/trip/trip-auth-guard');
const { POST } = await import('@/app/api/upload/trip-photo/cleanup/route');

const TRIP_ID = '0a1b2c3d-0000-4000-8000-000000000001';
const OTHER_TRIP_ID = '0a1b2c3d-0000-4000-8000-000000000002';
const BUCKET = 'organization-logos';
const PUBLIC = `https://test-project.supabase.co/storage/v1/object/public/${BUCKET}`;

const COVER = `trip-header-images/${TRIP_ID}_cover_11111111-1111-4111-8111-111111111111.png`;
const COVER_2 = `trip-header-images/${TRIP_ID}_cover_22222222-2222-4222-8222-222222222222.jpg`;
const GALLERY = `trip-gallery-images/${TRIP_ID}_gallery_33333333-3333-4333-8333-333333333333.webp`;
const LEGACY_COVER = `trip-header-images/${TRIP_ID}_header_1797000000000.png`;

const publicUrl = (path: string) => `${PUBLIC}/${path}`;

function request(body: unknown): NextRequest {
  return new NextRequest('https://app.rihlaah.test/api/upload/trip-photo/cleanup', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

async function cleanup(urls: string[], tripId: string | undefined = TRIP_ID) {
  const response = await POST(request({ tripId, urls }));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

function removedPaths(): string[] {
  return state.removed.flatMap((call) => call.paths);
}

beforeEach(() => {
  state.removed = [];
  state.settingsReads = 0;
  state.modalConfigOverride = null;
  state.settingsError = false;
  state.removeError = false;
  assertTripOwnershipMock.mockReset();
  assertTripOwnershipMock.mockResolvedValue({ id: 'user-1' });
});

describe('a photo the organizer removed and saved', () => {
  it('is deleted from storage, cover and gallery photos in one call', async () => {
    state.modalConfigOverride = { header_image_urls: [COVER_2], header_image_url: COVER_2 };

    const { status, body } = await cleanup([publicUrl(COVER), publicUrl(GALLERY)]);

    expect(status).toBe(200);
    expect(body).toEqual({ success: true, deleted: 2, skipped: 0 });
    expect(assertTripOwnershipMock).toHaveBeenCalledWith(TRIP_ID);
    expect(state.removed).toEqual([{ bucket: BUCKET, paths: [COVER, GALLERY] }]);
  });

  it('is deleted when it is an older single cover photo of the trip', async () => {
    const { body } = await cleanup([publicUrl(LEGACY_COVER)]);

    expect(body).toMatchObject({ deleted: 1 });
    expect(removedPaths()).toEqual([LEGACY_COVER]);
  });

  it('is deleted once, however often it is named', async () => {
    await cleanup([publicUrl(COVER), publicUrl(COVER)]);

    expect(removedPaths()).toEqual([COVER]);
  });

  it('is deleted when the trip has no settings left that name any photo', async () => {
    state.modalConfigOverride = null;

    const { body } = await cleanup([publicUrl(COVER)]);

    expect(body).toMatchObject({ deleted: 1 });
  });
});

describe('a photo that is still used', () => {
  it.each([
    ['the cover list', { header_image_urls: [COVER] }],
    ['the old single cover field', { header_image_url: COVER }],
    ['the gallery list', { gallery_image_urls: [COVER] }],
  ])('is kept when it is in %s of the saved settings', async (_label, config) => {
    state.modalConfigOverride = config;

    const { status, body } = await cleanup([publicUrl(COVER)]);

    expect(status).toBe(200);
    expect(body).toEqual({ success: true, deleted: 0, skipped: 1 });
    expect(state.removed).toEqual([]);
  });

  it('is kept when another address of the same file is the one in the settings', async () => {
    state.modalConfigOverride = { header_image_urls: [publicUrl(COVER)] };

    const { body } = await cleanup([
      `https://other.example/storage/v1/object/public/${BUCKET}/${COVER}`,
    ]);

    expect(body).toMatchObject({ deleted: 0, skipped: 1 });
    expect(state.removed).toEqual([]);
  });

  it('deletes the others of the same request', async () => {
    state.modalConfigOverride = { gallery_image_urls: [publicUrl(GALLERY)] };

    const { body } = await cleanup([publicUrl(COVER), publicUrl(GALLERY)]);

    expect(body).toEqual({ success: true, deleted: 1, skipped: 1 });
    expect(removedPaths()).toEqual([COVER]);
  });
});

describe('a url that is not a photo of this trip', () => {
  it('skips the photo of another trip', async () => {
    const other = `trip-header-images/${OTHER_TRIP_ID}_cover_11111111-1111-4111-8111-111111111111.png`;

    const { status, body } = await cleanup([publicUrl(other)]);

    expect(status).toBe(200);
    expect(body).toEqual({ success: true, deleted: 0, skipped: 1 });
    expect(state.removed).toEqual([]);
  });

  it.each([
    ['another folder of the bucket', `room-type-images/${TRIP_ID}_cover_x.png`],
    ['the extra images folder', `extra-images/trip_${TRIP_ID}_extra_Lunch_1.png`],
    ['a folder one level deeper', `trip-header-images/sub/${TRIP_ID}_cover_x.png`],
    [
      'a path that climbs out of the folder',
      `trip-header-images/../room-type-images/${TRIP_ID}_cover_x.png`,
    ],
    ['a name that is not a trip photo name', `trip-header-images/${TRIP_ID}_logo.png`],
    ['a name without extension', `trip-header-images/${TRIP_ID}_cover_abc`],
    ['a gallery name in the cover folder', `trip-gallery-images/${TRIP_ID}_cover_abc.png`],
  ])('skips %s', async (_label, path) => {
    const { body } = await cleanup([publicUrl(path)]);

    expect(body).toEqual({ success: true, deleted: 0, skipped: 1 });
    expect(state.removed).toEqual([]);
  });

  it('skips a file of another bucket', async () => {
    const url = `https://test-project.supabase.co/storage/v1/object/public/pilgrim-documents/${COVER}`;

    const { body } = await cleanup([url]);

    expect(body).toMatchObject({ deleted: 0, skipped: 1 });
    expect(state.removed).toEqual([]);
  });

  it.each([[''], ['not a url'], ['trip-header-images'], [`${COVER}`]])(
    'skips the value %j',
    async (value) => {
      const { status, body } = await cleanup([value]);

      expect(status).toBe(200);
      expect(body).toMatchObject({ deleted: 0 });
      expect(state.removed).toEqual([]);
    },
  );
});

describe('access and input', () => {
  it('answers 404 and touches nothing for a trip of another organisation', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const { status } = await cleanup([publicUrl(COVER)]);

    expect(status).toBe(404);
    expect(state.settingsReads).toBe(0);
    expect(state.removed).toEqual([]);
  });

  it.each([
    ['a missing trip id', { urls: [] }],
    ['urls that are not a list', { tripId: TRIP_ID, urls: 'x' }],
    ['urls that are not texts', { tripId: TRIP_ID, urls: [1] }],
    ['too many urls', { tripId: TRIP_ID, urls: Array.from({ length: 101 }, () => 'u') }],
    ['no body at all', 'not json'],
  ])('answers 400 for %s', async (_label, body) => {
    const response = await POST(request(body));

    expect(response.status).toBe(400);
    expect(assertTripOwnershipMock).not.toHaveBeenCalled();
    expect(state.removed).toEqual([]);
  });

  it('does nothing for an empty list', async () => {
    const { status, body } = await cleanup([]);

    expect(status).toBe(200);
    expect(body).toEqual({ success: true, deleted: 0, skipped: 0 });
    expect(state.removed).toEqual([]);
  });
});

describe('failures', () => {
  it('deletes nothing when the saved settings cannot be read', async () => {
    state.settingsError = true;

    const { status, body } = await cleanup([publicUrl(COVER)]);

    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('db down');
    expect(state.removed).toEqual([]);
  });

  it('answers a generic 500 when storage refuses the delete', async () => {
    state.removeError = true;

    const { status, body } = await cleanup([publicUrl(COVER)]);

    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('storage down');
  });
});
