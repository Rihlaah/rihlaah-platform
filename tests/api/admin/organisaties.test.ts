import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizationBusinessRuleError } from '@/lib/services/organization/organization-errors';

const createServiceMock = vi.fn();
vi.mock('@/lib/services/organization/organization-create-service', () => ({
  createOrganizationWithOrganizersAndUsers: (...args: unknown[]) => createServiceMock(...args),
}));

const getUserMock = vi.fn();
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: getUserMock },
  }),
}));

const maybeSingleMock = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: maybeSingleMock }),
      }),
    }),
  }),
}));

const validOrganization = {
  company_name: 'Reizen BV',
  address: 'Straat 1',
  email: 'info@reizen.test',
  postal_code: '1000AA',
  phone: '010',
  city: 'Rotterdam',
  mobile: '06',
  status: 'active',
  contactFirstName: 'A',
  contactLastName: 'B',
  contactMobile: '06',
  contactEmail: '',
  iban: 'NL00',
  vatNumber: 'NL1',
  billingEmail: '',
  cocNumber: '123',
  subscription_plan: '',
};

let ipCounter = 0;

function makeRequest(body: unknown): NextRequest {
  ipCounter += 1;
  return new NextRequest('https://preview.test/api/admin/organisaties', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': `10.0.0.${ipCounter}`,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  createServiceMock.mockReset();
  getUserMock.mockReset();
  maybeSingleMock.mockReset();
  getUserMock.mockResolvedValue({ data: { user: { id: 'auth-1' } } });
  maybeSingleMock.mockResolvedValue({ data: { id: 'db-user-1', role: ['admin'] }, error: null });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/admin/organisaties', () => {
  it('returns 403 when the caller is not an admin', async () => {
    maybeSingleMock.mockResolvedValueOnce({
      data: { id: 'db-user-1', role: ['organizer'] },
      error: null,
    });

    const { POST } = await import('@/app/api/admin/organisaties/route');
    const res = await POST(makeRequest({ organization: validOrganization, organizers: [] }));

    expect(res.status).toBe(403);
    expect(createServiceMock).not.toHaveBeenCalled();
  });

  it('returns 400 when the organization payload is invalid', async () => {
    const { POST } = await import('@/app/api/admin/organisaties/route');
    const res = await POST(
      makeRequest({ organization: { ...validOrganization, company_name: '' }, organizers: [] }),
    );

    expect(res.status).toBe(400);
    expect(createServiceMock).not.toHaveBeenCalled();
  });

  it('creates an organization with zero organizers and returns safe fields', async () => {
    createServiceMock.mockResolvedValue({
      organization: { id: 'org-1' },
      organizers: [],
      users: [],
      subscription: null,
    });

    const { POST } = await import('@/app/api/admin/organisaties/route');
    const res = await POST(makeRequest({ organization: validOrganization, organizers: [] }));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ organizationId: 'org-1', organizersCreated: 0, usersCreated: 0 });
    expect(createServiceMock).toHaveBeenCalledWith(
      expect.objectContaining({ createdBy: 'db-user-1', organizers: [] }),
    );
  });

  it('derives created_by from the session and ignores any created_by in the body', async () => {
    createServiceMock.mockResolvedValue({
      organization: { id: 'org-1' },
      organizers: [],
      users: [],
      subscription: null,
    });

    const { POST } = await import('@/app/api/admin/organisaties/route');
    await POST(
      makeRequest({
        organization: { ...validOrganization, created_by: 'attacker-supplied' },
        organizers: [],
        created_by: 'attacker-supplied',
      }),
    );

    const passed = createServiceMock.mock.calls[0]![0] as {
      createdBy: string | null;
      organization: Record<string, unknown>;
    };
    expect(passed.createdBy).toBe('db-user-1');
    expect(passed.organization).not.toHaveProperty('created_by');
  });

  it('returns 422 with the curated message for business-rule rejections', async () => {
    createServiceMock.mockRejectedValue(
      new OrganizationBusinessRuleError(
        'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.',
      ),
    );

    const { POST } = await import('@/app/api/admin/organisaties/route');
    const res = await POST(makeRequest({ organization: validOrganization, organizers: [] }));

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe(
      'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.',
    );
  });

  it('returns a generic Dutch 500 when the service throws', async () => {
    createServiceMock.mockRejectedValue(new Error('internal detail that must not leak'));

    const { POST } = await import('@/app/api/admin/organisaties/route');
    const res = await POST(makeRequest({ organization: validOrganization, organizers: [] }));

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('Er is een fout opgetreden bij het opslaan van de organisatie.');
    expect(JSON.stringify(body)).not.toContain('internal detail');
  });
});
