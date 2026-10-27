import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrgAccessError as MockedOrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type * as TripAuthGuardModule from '@/lib/services/trip/trip-auth-guard';

const HTTP_FORBIDDEN = 403;
const HTTP_UNAUTHORIZED = 401;
const assertOrgMembershipMock = vi.fn();
const updateMock = vi.fn(() => ({ eq: () => Promise.resolve({ error: null }) }));
let pilgrimOrganizationId: string | null = 'org-b';

vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => ({
  ...(await importOriginal<typeof TripAuthGuardModule>()),
  assertOrgMembership: (organizationId: string) => assertOrgMembershipMock(organizationId),
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: pilgrimOrganizationId ? { organization_id: pilgrimOrganizationId } : null,
            error: null,
          }),
        }),
      }),
      update: updateMock,
    }),
  }),
}));

async function runUpdate() {
  const { updatePilgrimDocumentStatus } =
    await import('@/lib/services/pilgrim/document-status-service');
  return updatePilgrimDocumentStatus('pilgrim-b1', 'Complete');
}

beforeEach(() => {
  vi.clearAllMocks();
  pilgrimOrganizationId = 'org-b';
  assertOrgMembershipMock.mockResolvedValue({});
});

describe('updatePilgrimDocumentStatus access guard (card #438)', () => {
  it('updates when the caller belongs to the pilgrim organization', async () => {
    const result = await runUpdate();

    expect(assertOrgMembershipMock).toHaveBeenCalledWith('org-b');
    expect(result.success).toBe(true);
    expect(updateMock).toHaveBeenCalled();
  });

  it('refuses a caller from another organization with FORBIDDEN', async () => {
    assertOrgMembershipMock.mockRejectedValue(
      new MockedOrgAccessError('Forbidden', HTTP_FORBIDDEN),
    );

    const result = await runUpdate();

    expect(result).toMatchObject({ success: false, code: 'FORBIDDEN', message: 'Geen toegang.' });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('refuses a request without a session with SESSION_EXPIRED', async () => {
    assertOrgMembershipMock.mockRejectedValue(
      new MockedOrgAccessError('Unauthorized', HTTP_UNAUTHORIZED),
    );

    const result = await runUpdate();

    expect(result).toMatchObject({ success: false, code: 'SESSION_EXPIRED' });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('refuses an unknown pilgrim without touching the database', async () => {
    pilgrimOrganizationId = null;

    const result = await runUpdate();

    expect(result).toMatchObject({ success: false, code: 'FORBIDDEN' });
    expect(updateMock).not.toHaveBeenCalled();
  });
});
