// @vitest-environment node
// NextRequest's multipart formData() parser (undici) rejects jsdom's File/
// FormData polyfills at a webidl brand check, so this suite runs under the
// Node environment where those globals are undici's own classes.
import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

// Card #787: an accommodation image (of one accommodation of a trip, or the
// organisation's default in the booking settings) is stored like a trip cover
// photo: same bucket, same checks, its own name, nothing deleted. The URL is only
// saved when the organizer saves the section.

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const storage = vi.hoisted(() => ({
  uploads: [] as { bucket: string; path: string; contentType: string }[],
  removed: [] as string[][],
  tableWrites: 0,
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
    from: () => {
      storage.tableWrites += 1;
      throw new Error('the route must not touch a table');
    },
  }),
}));

const assertTripOwnershipMock = vi.fn();
const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertTripOwnership: assertTripOwnershipMock,
    assertOrgMembership: assertOrgMembershipMock,
  };
});

const { OrgAccessError, TripNotFoundOrForbidden } =
  await import('@/lib/services/trip/trip-auth-guard');
const { POST } = await import('@/app/api/upload/accommodation-image/route');

const TRIP_ID = 'trip-1';
const ORGANIZATION_ID = 'org-1';
const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4];
const FIVE_MB = 5 * 1024 * 1024;
const PUBLIC_PREFIX = 'https://cdn.test/storage/v1/object/public/organization-logos/';

function pngFile(name = 'hotel.png'): File {
  return new File([new Uint8Array(PNG_BYTES)], name, { type: 'image/png' });
}

interface UploadFields {
  file?: File | null;
  tripId?: string | null;
  organizationId?: string | null;
}

function requestWith({ file = pngFile(), tripId, organizationId }: UploadFields): NextRequest {
  const formData = new FormData();
  if (file) {
    formData.append('file', file);
  }
  if (tripId) {
    formData.append('tripId', tripId);
  }
  if (organizationId) {
    formData.append('organizationId', organizationId);
  }
  return new NextRequest('https://app.rihlaah.test/api/upload/accommodation-image', {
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
  storage.tableWrites = 0;
  assertTripOwnershipMock.mockReset();
  assertTripOwnershipMock.mockResolvedValue({ id: 'user-1' });
  assertOrgMembershipMock.mockReset();
  assertOrgMembershipMock.mockResolvedValue({ id: 'user-1' });
});

describe('an image of one accommodation (tripId)', () => {
  it('is stored under accommodation-images with its own name and answers its URL', async () => {
    const { status, body } = await upload({ tripId: TRIP_ID });

    expect(status).toBe(200);
    expect(assertTripOwnershipMock).toHaveBeenCalledWith(TRIP_ID);
    expect(storage.uploads).toHaveLength(1);
    expect(storage.uploads[0]).toMatchObject({
      bucket: 'organization-logos',
      contentType: 'image/png',
    });
    expect(storage.uploads[0].path).toMatch(
      new RegExp(`^accommodation-images/trip_${TRIP_ID}_[0-9a-f-]{36}\\.png$`),
    );
    expect(body).toMatchObject({
      success: true,
      url: `${PUBLIC_PREFIX}${storage.uploads[0].path}`,
    });
    expect(storage.removed).toEqual([]);
    expect(storage.tableWrites).toBe(0);
  });

  it('answers 404 and stores nothing for a trip of another organisation', async () => {
    assertTripOwnershipMock.mockRejectedValue(new TripNotFoundOrForbidden());

    const { status } = await upload({ tripId: TRIP_ID });

    expect(status).toBe(404);
    expect(storage.uploads).toEqual([]);
  });
});

describe('the default image of the organisation (organizationId)', () => {
  it('is stored under accommodation-images as the default and answers its URL', async () => {
    const { status, body } = await upload({ organizationId: ORGANIZATION_ID });

    expect(status).toBe(200);
    expect(assertOrgMembershipMock).toHaveBeenCalledWith(ORGANIZATION_ID);
    expect(storage.uploads[0].path).toMatch(
      new RegExp(`^accommodation-images/org_${ORGANIZATION_ID}_default_[0-9a-f-]{36}\\.png$`),
    );
    expect(body.url).toBe(`${PUBLIC_PREFIX}${storage.uploads[0].path}`);
    expect(storage.tableWrites).toBe(0);
  });

  it('answers the guard status and stores nothing for another organisation', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Geen toegang', 403));

    const { status, body } = await upload({ organizationId: ORGANIZATION_ID });

    expect(status).toBe(403);
    expect(body.error).toBe('Geen toegang');
    expect(storage.uploads).toEqual([]);
  });
});

describe('refusals', () => {
  it('refuses a missing file', async () => {
    const { status } = await upload({ tripId: TRIP_ID, file: null });

    expect(status).toBe(400);
    expect(storage.uploads).toEqual([]);
  });

  it('refuses a request without a trip and without an organisation', async () => {
    const { status } = await upload({});

    expect(status).toBe(400);
    expect(assertTripOwnershipMock).not.toHaveBeenCalled();
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(storage.uploads).toEqual([]);
  });

  it('refuses a request with both a trip and an organisation', async () => {
    const { status } = await upload({ tripId: TRIP_ID, organizationId: ORGANIZATION_ID });

    expect(status).toBe(400);
    expect(storage.uploads).toEqual([]);
  });

  it('refuses an SVG with the type message', async () => {
    const svg = new File(['<svg onload="alert(1)"></svg>'], 'a.svg', { type: 'image/svg+xml' });

    const { status, body } = await upload({ tripId: TRIP_ID, file: svg });

    expect(status).toBe(400);
    expect(body.error).toBe('Alleen JPEG, PNG en WebP bestanden zijn toegestaan');
    expect(storage.uploads).toEqual([]);
  });

  it('refuses a file over 5 MB with the size message', async () => {
    const big = new File([new Uint8Array(FIVE_MB + 1).fill(1)], 'a.png', { type: 'image/png' });

    const { status, body } = await upload({ organizationId: ORGANIZATION_ID, file: big });

    expect(status).toBe(400);
    expect(body.error).toBe('Bestand is te groot. Maximum grootte is 5MB');
    expect(storage.uploads).toEqual([]);
  });

  it('refuses a file whose bytes are not an image', async () => {
    const fake = new File(['not an image at all'], 'a.png', { type: 'image/png' });

    const { status } = await upload({ tripId: TRIP_ID, file: fake });

    expect(status).toBe(400);
    expect(storage.uploads).toEqual([]);
  });

  it('takes the extension from the checked type, not from the file name', async () => {
    const file = new File([new Uint8Array(PNG_BYTES)], 'x.png/../../evil', { type: 'image/png' });

    await upload({ tripId: TRIP_ID, file });

    expect(storage.uploads[0].path).toMatch(/\.png$/);
    expect(storage.uploads[0].path).not.toContain('..');
  });
});
