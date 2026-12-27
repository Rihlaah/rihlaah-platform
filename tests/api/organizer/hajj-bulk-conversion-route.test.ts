import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjConversionIncompleteError } from '@/lib/services/hajj-conversion/conversion-errors';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';

// Card #772: "Omzetten" on the list. One registration after the other, each read as the signed-in
// organiser; one that fails never stops the others. What does not fit in the request's time comes
// back to be sent again.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjActionRegistration: vi.fn(),
  convertOpenedHajjRegistration: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
}));
vi.mock('@/lib/repositories/hajj-dashboard-action-repository', () => ({
  fetchHajjActionRegistration: mocks.fetchHajjActionRegistration,
}));
vi.mock('@/lib/services/hajj-conversion/convert-service', () => ({
  convertOpenedHajjRegistration: mocks.convertOpenedHajjRegistration,
}));

const { POST } = await import('@/app/api/organizer/hajj/registrations/convert/route');

const idOf = (number: number) => `7d0f3c1e-1b2a-4c3d-8e9f-${String(number).padStart(12, '0')}`;
const RESULT = { trip: { id: 'trip-1' }, persons: [], documents: [], mail: 'sent' };

function request(body: unknown): NextRequest {
  return new NextRequest('https://platform.test/api/organizer/hajj/registrations/convert', {
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authenticateOrganizer.mockResolvedValue({ userId: 'auth-1', organizationId: 'org-1' });
  mocks.createBearerUserClient.mockReturnValue({});
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchHajjActionRegistration.mockImplementation((_client, { registrationId }) =>
    Promise.resolve({ id: registrationId, registration_number: `HJ-${registrationId.slice(-1)}` }),
  );
  mocks.convertOpenedHajjRegistration.mockResolvedValue(RESULT);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe('POST bulk conversion', () => {
  it('converts each registration the organiser can read, once', async () => {
    const response = await POST(request({ ids: [idOf(1), idOf(2), idOf(1)] }));

    expect(response.status).toBe(200);
    expect(mocks.convertOpenedHajjRegistration).toHaveBeenCalledTimes(2);
    expect(mocks.convertOpenedHajjRegistration).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        userId: 'auth-1',
        registration: { id: idOf(1), registration_number: 'HJ-1' },
      }),
    );
    expect(await response.json()).toEqual({
      results: [
        { id: idOf(1), registrationNumber: 'HJ-1', outcome: 'converted', result: RESULT },
        { id: idOf(2), registrationNumber: 'HJ-2', outcome: 'converted', result: RESULT },
      ],
      remaining: [],
    });
  });

  it('goes on after a registration that fails', async () => {
    const missing = [
      {
        code: 'ADDRESS_MISSING',
        field: null,
        personId: null,
        personName: null,
        sortOrder: null,
        expiryDate: null,
      },
    ];
    mocks.convertOpenedHajjRegistration
      .mockRejectedValueOnce(new HajjConversionIncompleteError(missing))
      .mockRejectedValueOnce(new HajjRegistrationActionError('ALREADY_CONVERTED'))
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue(RESULT);
    mocks.fetchHajjActionRegistration.mockResolvedValueOnce(null);

    const ids = [idOf(1), idOf(2), idOf(3), idOf(4), idOf(5)];
    const { results } = await (await POST(request({ ids }))).json();

    expect(results).toEqual([
      {
        id: idOf(1),
        registrationNumber: null,
        outcome: 'refused',
        message: 'Deze aanmelding is niet gevonden.',
      },
      { id: idOf(2), registrationNumber: 'HJ-2', outcome: 'incomplete', missing },
      {
        id: idOf(3),
        registrationNumber: 'HJ-3',
        outcome: 'refused',
        message: 'Deze aanmelding is al omgezet naar een reis.',
      },
      {
        id: idOf(4),
        registrationNumber: 'HJ-4',
        outcome: 'refused',
        message: 'Het omzetten is niet gelukt. Open de aanmelding om te zien of zij al is omgezet.',
      },
      { id: idOf(5), registrationNumber: 'HJ-5', outcome: 'converted', result: RESULT },
    ]);
  });

  it('stops before the time limit and gives the rest back', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    mocks.convertOpenedHajjRegistration.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 30_000);
      return RESULT;
    });

    const body = await (await POST(request({ ids: [idOf(1), idOf(2), idOf(3)] }))).json();

    expect(body.results).toHaveLength(2);
    expect(body.remaining).toEqual([idOf(3)]);
  });

  it.each([
    ['no list', {}],
    ['an empty list', { ids: [] }],
    ['more than 50', { ids: Array.from({ length: 51 }, (_, index) => idOf(index)) }],
  ])('answers 422 for %s', async (_label, body) => {
    const response = await POST(request(body));

    expect(response.status).toBe(422);
    expect(mocks.convertOpenedHajjRegistration).not.toHaveBeenCalled();
  });

  it('answers 409 while the module is off', async () => {
    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);

    const response = await POST(request({ ids: [idOf(1)] }));

    expect(response.status).toBe(409);
    expect(mocks.convertOpenedHajjRegistration).not.toHaveBeenCalled();
  });
});
