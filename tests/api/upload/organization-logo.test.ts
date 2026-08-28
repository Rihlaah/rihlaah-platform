// @vitest-environment node
// NextRequest's multipart formData() parser (undici) rejects jsdom's File/
// FormData polyfills at a webidl brand check, so this suite runs under the
// Node environment where those globals are undici's own classes.
import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async () => {
  const actual = await vi.importActual<typeof TripAuthGuard>('@/lib/services/trip/trip-auth-guard');
  return {
    ...actual,
    assertOrgMembership: assertOrgMembershipMock,
  };
});

const uploadOrganizationLogoMock = vi.fn();
vi.mock('@/lib/services/upload/upload-organization-service', () => ({
  uploadOrganizationLogo: (...args: unknown[]) => uploadOrganizationLogoMock(...args),
}));

const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
const { POST } = await import('@/app/api/upload/organization-logo/route');

function buildRequest(organizationId: string): NextRequest {
  const formData = new FormData();
  formData.append('organizationId', organizationId);
  formData.append('file', new File(['content'], 'logo.png', { type: 'image/png' }));
  return new NextRequest('https://preview.test/api/upload/organization-logo', {
    method: 'POST',
    body: formData,
  });
}

beforeEach(() => {
  assertOrgMembershipMock.mockReset();
  uploadOrganizationLogoMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/upload/organization-logo', () => {
  it('rejects an organizer uploading a logo into another org (403) with no storage write', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Forbidden', 403));

    const response = await POST(buildRequest('org-victim'));
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(403);
    expect(body.error).toBe('Forbidden');
    expect(assertOrgMembershipMock).toHaveBeenCalledWith('org-victim');
    expect(uploadOrganizationLogoMock).not.toHaveBeenCalled();
  });

  it('rejects an unauthenticated caller (401)', async () => {
    assertOrgMembershipMock.mockRejectedValue(new OrgAccessError('Unauthorized', 401));

    const response = await POST(buildRequest('org-1'));

    expect(response.status).toBe(401);
    expect(uploadOrganizationLogoMock).not.toHaveBeenCalled();
  });
});
