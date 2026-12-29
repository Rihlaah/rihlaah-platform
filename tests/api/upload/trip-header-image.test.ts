// @vitest-environment node
// NextRequest's multipart formData() parser (undici) rejects jsdom's File/
// FormData polyfills at a webidl brand check, so this suite runs under the
// Node environment where those globals are undici's own classes.
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

// Card #757: a trip can hold several cover photos and gallery photos. The
// route stores each one under its own name (no photo deletes another one) after
// the same ownership check and file validation as the single cover. Without a
// `kind` it keeps its old behaviour: one cover that replaces the previous one.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const storage = vi.hoisted(() => ({
  uploads: [] as { bucket: string; path: string; contentType: string }[],
  removed: [] as string[][],
  modalConfigOverride: null as Record<string, unknown> | null,
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, _bytes: Buffer, options: { contentType: string }) => {
          storage.uploads.push({ bucket, path, contentType: options.contentType });
          return { error: null };
        },
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://cdn.test/storage/v1/object/public/${bucket}/${path}` },
        }),
        remove: async (paths: string[]) => {
          storage.removed.push(paths);
          return { error: null };
        },
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: storage.modalConfigOverride
              ? { modal_config_override: storage.modalConfigOverride }
              : null,
          }),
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
const { POST } = await import('@/app/api/upload/trip-header-image/route');

const TRIP_ID = 'trip-1';
const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4];
const FIVE_MB = 5 * 1024 * 1024;

function pngFile(name = 'photo.png'): File {
  return new File([new Uint8Array(PNG_BYTES)], name, { type: 'image/png' });
}

interface UploadFields {
  file?: File | null;
  tripId?: string | null;
  kind?: string | null;
}

function requestWith({ file = pngFile(), tripId = TRIP_ID, kind }: UploadFields): NextRequest {
  const formData = new FormData();
  if (file) {
    formData.append('file', file);
  }
  if (tripId) {
    formData.append('tripId', tripId);
  }
  if (kind) {
    formData.append('kind', kind);
  }
  return new NextRequest('https://app.rihlaah.test/api/upload/trip-header-image', {
    method: 'POST',
    body: formData,
  });
}

async function upload(fields: UploadFields) {
  const response = await POST(requestWith(fields));
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

beforeEach(() => {
  storage.uploads = [];
  storage.removed = [];
  storage.modalConfigOverride = null;
  assertTripOwnershipMock.mockReset();
  assertTripOwnershipMock.mockResolvedValue({ id: 'user-1' });
});

describe('a cover photo (kind=cover)', () => {
  it('is stored under trip-header-images with its own name and answers its URL', async () => {
    const { status, body } = await upload({ kind: 'cover' });

    expect(status).toBe(200);
    expect(storage.uploads).toHaveLength(1);
    expect(storage.uploads[0]).toMatchObject({
      bucket: 'organization-logos',
      contentType: 'image/png',
    });
    expect(storage.uploads[0].path).toMatch(
      new RegExp(`^trip-header-images/${TRIP_ID}_cover_[0-9a-f-]{36}\\.png$`),
    );
    expect(body.success).toBe(true);
    expect(body.url).toBe(
      `https://cdn.test/storage/v1/object/public/organization-logos/${storage.uploads[0].path}`,
    );
    expect(body.fileName).toBe(storage.uploads[0].path.split('/').pop());
  });

  it('never deletes the cover photos that are already there', async () => {
    storage.modalConfigOverride = {
      header_image_url:
        'https://cdn.test/storage/v1/object/public/organization-logos/trip-header-images/old.png',
      header_image_urls: ['trip-header-images/old.png'],
    };

    await upload({ kind: 'cover' });

    expect(storage.removed).toEqual([]);
  });

  it('gives two photos uploaded at the same moment two different names', async () => {
    await Promise.all([upload({ kind: 'cover' }), upload({ kind: 'cover' })]);

    const paths = storage.uploads.map((stored) => stored.path);
    expect(new Set(paths).size).toBe(2);
  });

  it('takes the extension from the checked type, not from the file name', async () => {
    const file = new File([new Uint8Array(PNG_BYTES)], 'x.png/../../evil', { type: 'image/png' });

    await upload({ kind: 'cover', file });

    expect(storage.uploads[0].path).toMatch(/\.png$/);
    expect(storage.uploads[0].path).not.toContain('..');
  });
});

describe('a gallery photo (kind=gallery)', () => {
  it('is stored under trip-gallery-images with its own name and answers its URL', async () => {
    const { status, body } = await upload({ kind: 'gallery' });

    expect(status).toBe(200);
    expect(storage.uploads[0].path).toMatch(
      new RegExp(`^trip-gallery-images/${TRIP_ID}_gallery_[0-9a-f-]{36}\\.png$`),
    );
    expect(body.url).toBe(
      `https://cdn.test/storage/v1/object/public/organization-logos/${storage.uploads[0].path}`,
    );
    expect(storage.removed).toEqual([]);
  });
});

describe('without a kind (the old single cover)', () => {
  it('replaces the previous cover: deletes it and stores the new one under trip-header-images', async () => {
    storage.modalConfigOverride = {
      header_image_url:
        'https://cdn.test/storage/v1/object/public/organization-logos/trip-header-images/old.png',
    };

    const { status } = await upload({});

    expect(status).toBe(200);
    expect(storage.removed).toEqual([['trip-header-images/old.png']]);
    expect(storage.uploads).toHaveLength(1);
    expect(storage.uploads[0].path).toMatch(
      new RegExp(`^trip-header-images/${TRIP_ID}_header_\\d+\\.png$`),
    );
  });
});

describe('ownership', () => {
  it.each([['cover'], ['gallery'], [undefined]])(
    'answers 404 and stores nothing for a trip of another organisation (kind=%s)',
    async (kind) => {
      assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

      const { status } = await upload({ kind });

      expect(status).toBe(404);
      expect(assertTripOwnershipMock).toHaveBeenCalledWith(TRIP_ID);
      expect(storage.uploads).toEqual([]);
      expect(storage.removed).toEqual([]);
    },
  );
});

describe('refusals', () => {
  it.each([['cover'], ['gallery']])('refuses a missing file (kind=%s)', async (kind) => {
    const { status } = await upload({ kind, file: null });

    expect(status).toBe(400);
    expect(storage.uploads).toEqual([]);
  });

  it.each([['cover'], ['gallery']])('refuses a missing trip id (kind=%s)', async (kind) => {
    const { status } = await upload({ kind, tripId: null });

    expect(status).toBe(400);
    expect(assertTripOwnershipMock).not.toHaveBeenCalled();
    expect(storage.uploads).toEqual([]);
  });

  it('refuses an unknown kind and stores nothing', async () => {
    const { status } = await upload({ kind: 'banner' });

    expect(status).toBe(400);
    expect(storage.uploads).toEqual([]);
    expect(storage.removed).toEqual([]);
  });

  it.each([['cover'], ['gallery']])('refuses an SVG (kind=%s)', async (kind) => {
    const svg = new File(['<svg onload="alert(1)"></svg>'], 'a.svg', { type: 'image/svg+xml' });

    const { status, body } = await upload({ kind, file: svg });

    expect(status).toBe(400);
    expect(body.error).toBe('Alleen JPEG, PNG en WebP bestanden zijn toegestaan');
    expect(storage.uploads).toEqual([]);
  });

  it.each([['cover'], ['gallery']])('refuses an empty file (kind=%s)', async (kind) => {
    const { status } = await upload({ kind, file: new File([], 'a.png', { type: 'image/png' }) });

    expect(status).toBe(400);
    expect(storage.uploads).toEqual([]);
  });

  it.each([['cover'], ['gallery']])('refuses a file over 5 MB (kind=%s)', async (kind) => {
    const big = new File([new Uint8Array(FIVE_MB + 1).fill(1)], 'a.png', { type: 'image/png' });

    const { status, body } = await upload({ kind, file: big });

    expect(status).toBe(400);
    expect(body.error).toBe('Bestand is te groot. Maximum grootte is 5MB');
    expect(storage.uploads).toEqual([]);
  });

  it.each([['cover'], ['gallery']])(
    'refuses a file whose bytes are not an image (kind=%s)',
    async (kind) => {
      const fake = new File(['not an image at all'], 'a.png', { type: 'image/png' });

      const { status } = await upload({ kind, file: fake });

      expect(status).toBe(400);
      expect(storage.uploads).toEqual([]);
    },
  );
});
