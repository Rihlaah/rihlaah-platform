import { beforeEach, describe, expect, it, vi } from 'vitest';

const findMock = vi.fn();
vi.mock('@/lib/services/auth/organizer-activation-service', () => ({
  findOrganizersAwaitingActivation: (...args: unknown[]) => findMock(...args),
}));

const assertOrganizerSessionMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  assertOrganizerSession: (...args: unknown[]) => assertOrganizerSessionMock(...args),
}));

async function callRoute() {
  const { GET } = await import('@/app/api/organizer/organizers/awaiting-activation/route');
  return GET();
}

beforeEach(() => {
  vi.clearAllMocks();
  assertOrganizerSessionMock.mockResolvedValue({ organizationId: 'org-1' });
});

describe('GET /api/organizer/organizers/awaiting-activation', () => {
  it('lists the organizers of the caller organization that never signed in', async () => {
    findMock.mockResolvedValue(['user-2']);

    const res = await callRoute();

    expect(await res.json()).toEqual({ organizerIds: ['user-2'] });
    expect(findMock).toHaveBeenCalledWith('org-1');
  });

  it('answers 401 without a session', async () => {
    const { OrgAccessError } = await import('@/lib/services/trip/trip-auth-guard');
    assertOrganizerSessionMock.mockRejectedValue(new OrgAccessError('Unauthorized', 401));

    const res = await callRoute();

    expect(res.status).toBe(401);
    expect(findMock).not.toHaveBeenCalled();
  });
});
