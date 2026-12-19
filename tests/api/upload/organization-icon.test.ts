// @vitest-environment node
// Same Node environment as organization-logo.test.ts (undici multipart parser).
import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return { ...actual, assertOrgMembership: assertOrgMembershipMock };
});

const uploadOrganizationIconMock = vi.fn();
vi.mock('@/lib/services/upload/upload-organization-service', () => ({
  uploadOrganizationIcon: (...args: unknown[]) => uploadOrganizationIconMock(...args),
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { POST } = await import('@/app/api/upload/organization-icon/route');

function buildRequest(organizationId: string): NextRequest {
  const formData = new FormData();
  formData.append('organizationId', organizationId);
  formData.append('file', new File(['content'], 'icon.png', { type: 'image/png' }));
  return new NextRequest('https://preview.test/api/upload/organization-icon', {
    method: 'POST',
    body: formData,
  });
}

beforeEach(() => {
  assertOrgMembershipMock.mockReset();
  uploadOrganizationIconMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/upload/organization-icon', () => {
  it('rejects an organizer uploading an icon into another org (403) with no storage write', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const response = await POST(buildRequest('org-victim'));

    expect(response.status).toBe(403);
    expect(uploadOrganizationIconMock).not.toHaveBeenCalled();
  });

  it('returns the public url of the stored icon', async () => {
    assertOrgMembershipMock.mockResolvedValue(undefined);
    uploadOrganizationIconMock.mockResolvedValue({
      publicUrl: 'https://cdn/icons/a.png',
      fileName: 'a.png',
    });

    const response = await POST(buildRequest('org-1'));
    const body = (await response.json()) as { url?: string };

    expect(response.status).toBe(200);
    expect(body.url).toBe('https://cdn/icons/a.png');
    expect(uploadOrganizationIconMock).toHaveBeenCalledWith(
      expect.objectContaining({ organizationId: 'org-1' }),
    );
  });
});
