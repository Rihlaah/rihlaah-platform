import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #770: the organiser adds a registration by hand, also outside the registration window. The
// season is read as the signed-in organiser before anything is created.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjSeasonRows: vi.fn(),
  createHajjRegistration: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
  fetchHajjSeasonRows: mocks.fetchHajjSeasonRows,
}));
vi.mock('@/lib/repositories/hajj-registration-repository', () => ({
  createHajjRegistration: mocks.createHajjRegistration,
}));

const { POST } = await import('@/app/api/organizer/hajj/registrations/route');

const BODY = {
  season: 'hadj-2027',
  firstName: ' Aisha ',
  lastName: 'Jansen',
  gender: 'female',
  email: 'aisha@example.com',
  phone: '0612345678',
  passportNumber: 'nx 123 4567',
};

function request(body: unknown = BODY): NextRequest {
  return new NextRequest('https://platform.test/api/organizer/hajj/registrations', {
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ userId: 'u', organizationId: 'org-1' });
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchHajjSeasonRows.mockResolvedValue([{ id: 'season-1', slug: 'hadj-2027' }]);
  mocks.createHajjRegistration.mockResolvedValue({
    ok: true,
    registration: { registration_id: 'reg-9', registration_number: 'HAJ-9' },
  });
});

describe('POST registrations', () => {
  it('creates a manual registration of the main applicant alone', async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: 'reg-9', registrationNumber: 'HAJ-9' });
    const [{ seasonId, draftId, payload }] = mocks.createHajjRegistration.mock.calls[0];
    expect({ seasonId, draftId }).toEqual({ seasonId: 'season-1', draftId: null });
    expect(payload).toEqual({
      source: 'manual',
      consent_at: expect.any(String),
      companion_count: 0,
      contact: {
        first_name: 'Aisha',
        last_name: 'Jansen',
        email: 'aisha@example.com',
        phone: '+31612345678',
      },
      persons: [
        {
          sort_order: 0,
          person_type: 'adult',
          relationship: 'self',
          is_main_applicant: true,
          first_name: 'Aisha',
          last_name: 'Jansen',
          gender: 'female',
          passport_number: 'NX1234567',
          email: 'aisha@example.com',
          phone: '+31612345678',
        },
      ],
    });
  });

  it.each(['firstName', 'lastName', 'gender', 'email', 'phone', 'passportNumber'])(
    'refuses a missing %s and names it',
    async (field) => {
      const response = await POST(request({ ...BODY, [field]: '' }));

      expect(response.status).toBe(422);
      expect((await response.json()).fields).toEqual([field]);
      expect(mocks.createHajjRegistration).not.toHaveBeenCalled();
    },
  );

  it('refuses a phone number that is too long', async () => {
    const response = await POST(request({ ...BODY, phone: '6 4587 18828' }));

    expect(response.status).toBe(422);
    expect((await response.json()).fields).toEqual(['phone']);
  });

  it('creates nothing for a season the organiser cannot read', async () => {
    mocks.fetchHajjSeasonRows.mockResolvedValue([]);

    expect((await POST(request())).status).toBe(404);
    expect(mocks.createHajjRegistration).not.toHaveBeenCalled();
  });

  it.each([
    [
      'with the number',
      '{"sort_order": 0, "passport_number": "NX1234567"}',
      'Het paspoortnummer NX1234567 van Aisha Jansen is al gebruikt voor dit seizoen. Controleer het nummer.',
    ],
    [
      'for two adds at the same moment',
      null,
      'Dit paspoortnummer staat al op een andere aanmelding van dit seizoen.',
    ],
  ])('names the passport field, %s', async (_label, details, error) => {
    mocks.createHajjRegistration.mockResolvedValue({
      ok: false,
      errorMessage: 'DUPLICATE_PASSPORT',
      details,
    });

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      code: 'DUPLICATE_PASSPORT',
      error,
      fields: ['passportNumber'],
    });
  });

  it('never passes an unknown database error on', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.createHajjRegistration.mockResolvedValue({ ok: false, errorMessage: 'relation "x"' });

    const response = await POST(request());

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('relation');
  });

  it('says that the module is off', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe('HAJJ_MODULE_DISABLED');
  });
});
