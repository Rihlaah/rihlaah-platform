import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type { SendPassportUpdateLinkOutcome } from '@/lib/services/pilgrim/passport-update-link-service';
import type * as TripAuthGuard from '@/lib/services/trip/trip-auth-guard';

// ── Module boundaries ────────────────────────────────────────────────────────

const fetchPilgrimMock = vi.fn();
const resendPassportUpdateLinkMock =
  vi.fn<(pilgrimId: string) => Promise<SendPassportUpdateLinkOutcome>>();
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  fetchPilgrim: (pilgrimId: string) => fetchPilgrimMock(pilgrimId),
  resendPassportUpdateLink: (pilgrimId: string) => resendPassportUpdateLinkMock(pilgrimId),
}));

// Mocks only `assertOrgMembership`; the real (unmocked) `OrgAccessError` class
// is re-exported so the `instanceof` checks below stay valid.
const assertOrgMembershipMock = vi.fn();
vi.mock('@/lib/services/trip/trip-auth-guard', async (importOriginal) => {
  const actual = await importOriginal<typeof TripAuthGuard>();
  return {
    ...actual,
    assertOrgMembership: (organizationId: string) => assertOrgMembershipMock(organizationId),
  };
});

// ── Fixtures ─────────────────────────────────────────────────────────────────

const PILGRIM_ID = 'pilgrim-1';
const ORGANIZATION_ID = 'org-1';
const FORBIDDEN_STATUS = 403;

function buildPilgrim(overrides: Partial<{ organization_id: string }> = {}) {
  return {
    id: PILGRIM_ID,
    first_name: 'Ahmed',
    last_name: 'Al-Hassan',
    email: 'pilgrim@example.test',
    organization_id: ORGANIZATION_ID,
    passport_expiry_date: '2030-02-01',
    ...overrides,
  };
}

async function importService() {
  return import('@/lib/services/pilgrim/passport-update-resend-service');
}

beforeEach(() => {
  fetchPilgrimMock.mockReset();
  fetchPilgrimMock.mockResolvedValue(buildPilgrim());
  resendPassportUpdateLinkMock.mockReset();
  resendPassportUpdateLinkMock.mockResolvedValue({
    sent: true,
    tokenId: 'token-row-1',
    recipient: 'pilgrim@example.test',
  });
  assertOrgMembershipMock.mockReset();
  assertOrgMembershipMock.mockResolvedValue({
    authUserId: 'auth-1',
    dbUserId: 'user-1',
    role: ['organizer'],
    organizationId: ORGANIZATION_ID,
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe('resendPassportUpdateLinkForOrganizer', () => {
  it('returns a not-found message when the pilgrim does not exist', async () => {
    fetchPilgrimMock.mockResolvedValue(null);
    const { resendPassportUpdateLinkForOrganizer } = await importService();

    const result = await resendPassportUpdateLinkForOrganizer(PILGRIM_ID);

    expect(result).toEqual({ success: false, message: 'Pelgrim niet gevonden.' });
    expect(assertOrgMembershipMock).not.toHaveBeenCalled();
    expect(resendPassportUpdateLinkMock).not.toHaveBeenCalled();
  });

  it("guards with the pilgrim's organization and lets OrgAccessError propagate", async () => {
    const guardError = new OrgAccessError('Forbidden', FORBIDDEN_STATUS);
    assertOrgMembershipMock.mockRejectedValue(guardError);
    const { resendPassportUpdateLinkForOrganizer } = await importService();

    await expect(resendPassportUpdateLinkForOrganizer(PILGRIM_ID)).rejects.toBe(guardError);

    expect(assertOrgMembershipMock).toHaveBeenCalledWith(ORGANIZATION_ID);
    expect(resendPassportUpdateLinkMock).not.toHaveBeenCalled();
  });

  it('maps a successful send to a success message with the recipient', async () => {
    const { resendPassportUpdateLinkForOrganizer } = await importService();

    const result = await resendPassportUpdateLinkForOrganizer(PILGRIM_ID);

    expect(result).toEqual({
      success: true,
      message: 'Er is een nieuwe link verstuurd naar pilgrim@example.test.',
    });
  });

  it.each([
    ['no_recipient_email', 'Geen e-mailadres bekend voor deze pelgrim of de hoofdboeker.'],
    [
      'no_insufficient_trips',
      'Het paspoort voldoet voor alle toekomstige reizen; er is geen link nodig.',
    ],
    ['pilgrim_not_found', 'Pelgrim niet gevonden.'],
    ['active_token_exists', 'Er is al een actieve link; wacht tot deze is gebruikt of verlopen.'],
  ] as const)('maps skip reason %s to its Dutch message', async (reason, message) => {
    resendPassportUpdateLinkMock.mockResolvedValue({ sent: false, reason });
    const { resendPassportUpdateLinkForOrganizer } = await importService();

    const result = await resendPassportUpdateLinkForOrganizer(PILGRIM_ID);

    expect(result).toEqual({ success: false, message });
  });

  it('logs and returns a generic message on an unexpected error', async () => {
    resendPassportUpdateLinkMock.mockRejectedValue(new Error('boom'));
    const { resendPassportUpdateLinkForOrganizer } = await importService();

    const result = await resendPassportUpdateLinkForOrganizer(PILGRIM_ID);

    expect(result).toEqual({
      success: false,
      message: 'Versturen is mislukt. Probeer het later opnieuw.',
    });
    expect(console.error).toHaveBeenCalledWith(
      '[passport-update-resend] failed:',
      expect.any(Error),
    );
  });
});
