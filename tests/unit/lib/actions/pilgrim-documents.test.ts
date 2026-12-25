import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getPilgrimDocuments } from '@/lib/actions/pilgrim-documents';
import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

const mocks = vi.hoisted(() => ({
  assertOrgMembership: vi.fn(),
  pilgrimOrganization: null as string | null,
  documentsRead: vi.fn(),
}));

vi.mock('@/lib/services/trip/trip-auth-guard', () => {
  class OrgAccessError extends Error {
    constructor(
      message: string,
      readonly status: number,
    ) {
      super(message);
    }
  }
  return { OrgAccessError, assertOrgMembership: mocks.assertOrgMembership };
});
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => (table === 'pilgrims' ? pilgrimsTable() : documentsTable()),
  }),
}));

function pilgrimsTable() {
  const data = mocks.pilgrimOrganization ? { organization_id: mocks.pilgrimOrganization } : null;
  return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error: null }) }) }) };
}

function documentsTable() {
  return { select: () => ({ eq: () => ({ order: mocks.documentsRead }) }) };
}

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const DOCUMENT = { id: 'doc-1', pilgrim_id: 'pilgrim-1', document_name: 'paspoort.pdf' };

beforeEach(() => {
  mocks.pilgrimOrganization = 'org-a';
  mocks.assertOrgMembership.mockReset().mockResolvedValue({});
  mocks.documentsRead.mockReset().mockResolvedValue({ data: [DOCUMENT], error: null });
});

describe('getPilgrimDocuments (card #818)', () => {
  it('gives an organizer of the company the documents', async () => {
    await expect(getPilgrimDocuments('pilgrim-1')).resolves.toEqual([DOCUMENT]);
    expect(mocks.assertOrgMembership).toHaveBeenCalledWith('org-a');
  });

  it.each([
    ['without a session', HTTP_UNAUTHORIZED],
    ['from another company', HTTP_FORBIDDEN],
  ])('refuses a caller %s before any document is read', async (_label, status) => {
    mocks.assertOrgMembership.mockRejectedValue(new OrgAccessError('refused', status));

    await expect(getPilgrimDocuments('pilgrim-1')).rejects.toThrow();
    expect(mocks.documentsRead).not.toHaveBeenCalled();
  });

  it('refuses an unknown pilgrim the same way', async () => {
    mocks.pilgrimOrganization = null;

    await expect(getPilgrimDocuments('pilgrim-x')).rejects.toThrow('Geen toegang.');
    expect(mocks.documentsRead).not.toHaveBeenCalled();
  });
});
