import { describe, expect, it, vi } from 'vitest';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

// getSupabaseAdmin must never be reached: validation rejects the SVG before
// any storage/DB call, so a throwing stub here also guards the call order.
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    throw new Error('getSupabaseAdmin should not be called when validation rejects the file');
  },
}));

const { uploadOrganizationLogo, uploadOrganizationHeaderImage } =
  await import('@/lib/services/upload/upload-organization-service');
const { uploadTripHeaderImage, uploadRoomTypeImage, uploadExtraImage } =
  await import('@/lib/services/upload/upload-trip-service');

const SVG_REJECTED_MESSAGE = 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan';

function svgFile(): File {
  return new File(['<svg onload="alert(1)"></svg>'], 'logo.svg', { type: 'image/svg+xml' });
}

describe('public organization-logos bucket uploads no longer accept image/svg+xml', () => {
  it('organization-logo rejects SVG', async () => {
    await expect(
      uploadOrganizationLogo({ organizationId: 'org-1', file: svgFile() }),
    ).rejects.toThrow(SVG_REJECTED_MESSAGE);
  });

  it('organization-header-image rejects SVG', async () => {
    await expect(
      uploadOrganizationHeaderImage({ organizationId: 'org-1', file: svgFile() }),
    ).rejects.toThrow(SVG_REJECTED_MESSAGE);
  });

  it('trip-header-image rejects SVG', async () => {
    await expect(uploadTripHeaderImage({ tripId: 'trip-1', file: svgFile() })).rejects.toThrow(
      SVG_REJECTED_MESSAGE,
    );
  });

  it('room-type-image rejects SVG', async () => {
    await expect(
      uploadRoomTypeImage({
        organizationId: 'org-1',
        roomTypeName: 'Suite',
        tripId: null,
        file: svgFile(),
      }),
    ).rejects.toThrow(SVG_REJECTED_MESSAGE);
  });

  it('extra-image rejects SVG', async () => {
    await expect(
      uploadExtraImage({
        organizationId: 'org-1',
        extraName: 'Lunch',
        tripId: null,
        file: svgFile(),
      }),
    ).rejects.toThrow(SVG_REJECTED_MESSAGE);
  });
});
