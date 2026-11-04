import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PilgrimFutureTrip } from '@/lib/repositories/passport/pilgrim-trip-repository';

// ── Module boundaries ────────────────────────────────────────────────────────

interface PilgrimRow {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  organization_id: string;
  passport_expiry_date: string | null;
}

let pilgrimRow: PilgrimRow | null = null;

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: (table: string) => {
      if (table !== 'pilgrims') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: pilgrimRow, error: null }),
          }),
        }),
      };
    },
  })),
}));

const listTripsForPilgrimMock = vi.fn<(pilgrimId: string) => Promise<PilgrimFutureTrip[]>>();
vi.mock('@/lib/repositories/passport/pilgrim-trip-repository', () => ({
  listTripsForPilgrim: (pilgrimId: string) => listTripsForPilgrimMock(pilgrimId),
}));

const findMainBookerContactForPilgrimMock = vi.fn();
vi.mock('@/lib/repositories/passport/main-booker-repository', () => ({
  findMainBookerContactForPilgrim: (input: unknown) => findMainBookerContactForPilgrimMock(input),
}));

const generatePassportUpdateTokenMock = vi.fn();
const revokePassportUpdateTokenMock = vi.fn();
const revokePassportUpdateTokensForPilgrimMock = vi.fn();
vi.mock('@/lib/repositories/passport/passport-update-token-repository', () => ({
  generatePassportUpdateToken: (input: unknown) => generatePassportUpdateTokenMock(input),
  revokePassportUpdateToken: (id: string) => revokePassportUpdateTokenMock(id),
  revokePassportUpdateTokensForPilgrim: (pilgrimId: string) =>
    revokePassportUpdateTokensForPilgrimMock(pilgrimId),
}));

const getOrganizationBrandingMock = vi.fn();
vi.mock('@/lib/actions/branding', () => ({
  getOrganizationBranding: (organizationId: string) => getOrganizationBrandingMock(organizationId),
}));

const sendBrandedPassportExpiryAlertMock = vi.fn();
vi.mock('@/lib/email/passport-expiry', () => ({
  sendBrandedPassportExpiryAlert: (params: unknown) => sendBrandedPassportExpiryAlertMock(params),
}));

// ── Fixtures ─────────────────────────────────────────────────────────────────

const PILGRIM_ID = 'pilgrim-1';
const SITE_URL = 'https://test.app.rihlaah.com';
const TOKEN = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a59687';
const BRANDING = { companyName: 'Test Org' };
const MAIN_BOOKER = { email: 'booker@example.test', name: 'Bilal Booker' };

function buildTrip(overrides: Partial<PilgrimFutureTrip> = {}): PilgrimFutureTrip {
  return {
    id: 'trip-1',
    trip_name: 'Umrah 2030',
    start_date: '2030-01-01',
    end_date: '2030-01-10',
    status: 'active',
    organization_id: 'org-1',
    ...overrides,
  };
}

function buildPilgrim(overrides: Partial<PilgrimRow> = {}): PilgrimRow {
  return {
    id: PILGRIM_ID,
    first_name: 'Ahmed',
    last_name: 'Al-Hassan',
    email: 'pilgrim@example.test',
    organization_id: 'org-1',
    passport_expiry_date: '2030-02-01',
    ...overrides,
  };
}

async function importService() {
  return import('@/lib/services/pilgrim/passport-update-link-service');
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', SITE_URL);
  pilgrimRow = buildPilgrim();
  listTripsForPilgrimMock.mockReset();
  listTripsForPilgrimMock.mockResolvedValue([buildTrip()]);
  findMainBookerContactForPilgrimMock.mockReset();
  findMainBookerContactForPilgrimMock.mockResolvedValue(null);
  generatePassportUpdateTokenMock.mockReset();
  generatePassportUpdateTokenMock.mockResolvedValue({
    id: 'token-row-1',
    pilgrimId: PILGRIM_ID,
    tripId: 'trip-1',
    token: TOKEN,
    expiresAt: '2030-01-01T00:00:00.000Z',
    isNew: true,
  });
  revokePassportUpdateTokenMock.mockReset();
  revokePassportUpdateTokensForPilgrimMock.mockReset();
  getOrganizationBrandingMock.mockReset();
  getOrganizationBrandingMock.mockResolvedValue({ success: true, branding: BRANDING });
  sendBrandedPassportExpiryAlertMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe('buildPassportUpdateLink', () => {
  it('builds the self-service URL from NEXT_PUBLIC_SITE_URL', async () => {
    const { buildPassportUpdateLink } = await importService();

    expect(buildPassportUpdateLink(TOKEN)).toBe(
      `${SITE_URL}/pelgrim/update-passport?token=${TOKEN}`,
    );
  });

  it('falls back to the production host when NEXT_PUBLIC_SITE_URL is unset', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    const { buildPassportUpdateLink } = await importService();

    expect(buildPassportUpdateLink(TOKEN)).toBe(
      `https://app.rihlaah.com/pelgrim/update-passport?token=${TOKEN}`,
    );
  });
});

describe('sendPassportUpdateLink', () => {
  it('returns pilgrim_not_found without generating a token', async () => {
    pilgrimRow = null;
    const { sendPassportUpdateLink } = await importService();

    const outcome = await sendPassportUpdateLink({ pilgrimId: PILGRIM_ID });

    expect(outcome).toEqual({ sent: false, reason: 'pilgrim_not_found' });
    expect(generatePassportUpdateTokenMock).not.toHaveBeenCalled();
  });

  it('generates nothing when no future trip has an insufficient passport', async () => {
    pilgrimRow = buildPilgrim({ passport_expiry_date: '2031-01-01' });
    const { sendPassportUpdateLink } = await importService();

    const outcome = await sendPassportUpdateLink({ pilgrimId: PILGRIM_ID });

    expect(outcome).toEqual({ sent: false, reason: 'no_insufficient_trips' });
    expect(generatePassportUpdateTokenMock).not.toHaveBeenCalled();
    expect(sendBrandedPassportExpiryAlertMock).not.toHaveBeenCalled();
  });

  it('reports active_token_exists and sends no email when an active token is reused', async () => {
    generatePassportUpdateTokenMock.mockResolvedValue({
      id: 'token-row-1',
      pilgrimId: PILGRIM_ID,
      tripId: 'trip-1',
      token: TOKEN,
      expiresAt: '2030-01-01T00:00:00.000Z',
      isNew: false,
    });
    const { sendPassportUpdateLink } = await importService();

    const outcome = await sendPassportUpdateLink({
      pilgrimId: PILGRIM_ID,
      reuseActiveToken: true,
    });

    expect(generatePassportUpdateTokenMock).toHaveBeenCalledWith({
      pilgrimId: PILGRIM_ID,
      tripId: 'trip-1',
      reuseActive: true,
    });
    expect(outcome).toEqual({ sent: false, reason: 'active_token_exists' });
    expect(sendBrandedPassportExpiryAlertMock).not.toHaveBeenCalled();
  });

  it('revokes the fresh token when no recipient email can be found', async () => {
    pilgrimRow = buildPilgrim({ email: '   ' });
    findMainBookerContactForPilgrimMock.mockResolvedValue(null);
    const { sendPassportUpdateLink } = await importService();

    const outcome = await sendPassportUpdateLink({ pilgrimId: PILGRIM_ID });

    expect(outcome).toEqual({ sent: false, reason: 'no_recipient_email' });
    expect(revokePassportUpdateTokenMock).toHaveBeenCalledWith('token-row-1');
    expect(sendBrandedPassportExpiryAlertMock).not.toHaveBeenCalled();
  });

  it('falls back to the main booker email when the pilgrim has none', async () => {
    pilgrimRow = buildPilgrim({ email: null });
    findMainBookerContactForPilgrimMock.mockResolvedValue(MAIN_BOOKER);
    const { sendPassportUpdateLink } = await importService();

    const outcome = await sendPassportUpdateLink({ pilgrimId: PILGRIM_ID, tripId: 'trip-1' });

    expect(findMainBookerContactForPilgrimMock).toHaveBeenCalledWith({
      pilgrimId: PILGRIM_ID,
      tripId: 'trip-1',
    });
    expect(outcome).toEqual({
      sent: true,
      tokenId: 'token-row-1',
      recipient: 'booker@example.test',
    });
    expect(revokePassportUpdateTokenMock).not.toHaveBeenCalled();
  });

  it('writes to the main booker about the dependent with a pilgrim-scoped token', async () => {
    pilgrimRow = buildPilgrim({ email: null, first_name: 'Aisha', last_name: 'Junior' });
    findMainBookerContactForPilgrimMock.mockResolvedValue(MAIN_BOOKER);
    const { sendPassportUpdateLink } = await importService();

    await sendPassportUpdateLink({ pilgrimId: PILGRIM_ID, tripId: 'trip-1' });

    expect(generatePassportUpdateTokenMock).toHaveBeenCalledWith(
      expect.objectContaining({ pilgrimId: PILGRIM_ID, tripId: 'trip-1' }),
    );
    const params = sendBrandedPassportExpiryAlertMock.mock.calls[0]![0];
    expect(params.to).toBe('booker@example.test');
    expect(params.pilgrimName).toBe('Aisha Junior');
    expect(params.mainBookerName).toBe('Bilal Booker');
    expect(params.passportExpiryDate).toBe('1 februari 2030');
    expect(params.requiredExpiryDate).toBe('10 juli 2030');
  });

  it('marks no main booker when the pilgrim has an own email', async () => {
    const { sendPassportUpdateLink } = await importService();

    await sendPassportUpdateLink({ pilgrimId: PILGRIM_ID });

    expect(sendBrandedPassportExpiryAlertMock.mock.calls[0]![0].mainBookerName).toBeNull();
    expect(findMainBookerContactForPilgrimMock).not.toHaveBeenCalled();
  });

  it('resends a dependent link to the main booker after revoking the old tokens', async () => {
    pilgrimRow = buildPilgrim({ email: null });
    findMainBookerContactForPilgrimMock.mockResolvedValue(MAIN_BOOKER);
    const { resendPassportUpdateLink } = await importService();

    const outcome = await resendPassportUpdateLink(PILGRIM_ID);

    expect(revokePassportUpdateTokensForPilgrimMock).toHaveBeenCalledWith(PILGRIM_ID);
    expect(outcome).toEqual({
      sent: true,
      tokenId: 'token-row-1',
      recipient: 'booker@example.test',
    });
    expect(sendBrandedPassportExpiryAlertMock.mock.calls[0]![0].mainBookerName).toBe(
      'Bilal Booker',
    );
  });

  it('sends the branded email with the tokenised link and the reminder variant', async () => {
    const { sendPassportUpdateLink } = await importService();

    const outcome = await sendPassportUpdateLink({
      pilgrimId: PILGRIM_ID,
      tripId: 'trip-1',
      variant: 'reminder',
    });

    expect(outcome).toEqual({
      sent: true,
      tokenId: 'token-row-1',
      recipient: 'pilgrim@example.test',
    });
    expect(getOrganizationBrandingMock).toHaveBeenCalledWith('org-1');

    const params = sendBrandedPassportExpiryAlertMock.mock.calls[0]![0];
    expect(params.to).toBe('pilgrim@example.test');
    expect(params.pilgrimName).toBe('Ahmed Al-Hassan');
    expect(params.tripName).toBe('Umrah 2030');
    expect(params.branding).toBe(BRANDING);
    expect(params.organizationId).toBe('org-1');
    expect(params.variant).toBe('reminder');
    expect(params.updateLink).toBe(`${SITE_URL}/pelgrim/update-passport?token=${TOKEN}`);
    expect(params.requiredExpiryDate).toBe('10 juli 2030');
  });

  it('uses the requested trip as the context trip when it is among the failing trips', async () => {
    listTripsForPilgrimMock.mockResolvedValue([
      buildTrip(),
      buildTrip({
        id: 'trip-2',
        trip_name: 'Hajj 2030',
        start_date: '2030-06-01',
        end_date: '2030-06-20',
      }),
    ]);
    const { sendPassportUpdateLink } = await importService();

    await sendPassportUpdateLink({ pilgrimId: PILGRIM_ID, tripId: 'trip-2' });

    expect(generatePassportUpdateTokenMock).toHaveBeenCalledWith({
      pilgrimId: PILGRIM_ID,
      tripId: 'trip-2',
      reuseActive: false,
    });
    expect(sendBrandedPassportExpiryAlertMock.mock.calls[0]![0].tripName).toBe('Hajj 2030');
  });

  it('falls back to the earliest failing trip when the requested trip is not failing', async () => {
    listTripsForPilgrimMock.mockResolvedValue([
      buildTrip({ id: 'trip-2', start_date: '2030-06-01', end_date: '2030-06-20' }),
      buildTrip(),
    ]);
    const { sendPassportUpdateLink } = await importService();

    await sendPassportUpdateLink({ pilgrimId: PILGRIM_ID, tripId: 'trip-unknown' });

    expect(generatePassportUpdateTokenMock).toHaveBeenCalledWith({
      pilgrimId: PILGRIM_ID,
      tripId: 'trip-1',
      reuseActive: false,
    });
  });

  it('renders a dash when the pilgrim has no passport expiry date at all', async () => {
    pilgrimRow = buildPilgrim({ passport_expiry_date: null });
    const { sendPassportUpdateLink } = await importService();

    await sendPassportUpdateLink({ pilgrimId: PILGRIM_ID });

    expect(sendBrandedPassportExpiryAlertMock.mock.calls[0]![0].passportExpiryDate).toBe('-');
  });
});

describe('resendPassportUpdateLink', () => {
  it('revokes every existing token before issuing a fresh one', async () => {
    const { resendPassportUpdateLink } = await importService();

    const outcome = await resendPassportUpdateLink(PILGRIM_ID);

    expect(revokePassportUpdateTokensForPilgrimMock).toHaveBeenCalledWith(PILGRIM_ID);
    const revokeOrder = revokePassportUpdateTokensForPilgrimMock.mock.invocationCallOrder[0]!;
    const generateOrder = generatePassportUpdateTokenMock.mock.invocationCallOrder[0]!;
    expect(revokeOrder).toBeLessThan(generateOrder);
    expect(generatePassportUpdateTokenMock).toHaveBeenCalledWith({
      pilgrimId: PILGRIM_ID,
      tripId: 'trip-1',
      reuseActive: false,
    });
    expect(outcome).toEqual({
      sent: true,
      tokenId: 'token-row-1',
      recipient: 'pilgrim@example.test',
    });
  });
});
