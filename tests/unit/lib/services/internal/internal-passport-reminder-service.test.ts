import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PassportUpdateTokenWithPilgrim } from '@/lib/repositories/passport/passport-update-token-repository';
import type { PilgrimFutureTrip } from '@/lib/repositories/passport/pilgrim-trip-repository';
import type { PilgrimRecord } from '@/lib/services/pilgrim/passport-update-link-service';

// ── Module boundaries ────────────────────────────────────────────────────────

const findPassportUpdateTokenByIdMock = vi.fn();
const classifyPassportUpdateTokenMock = vi.fn();
const revokePassportUpdateTokenMock = vi.fn();
vi.mock('@/lib/repositories/passport/passport-update-token-repository', () => ({
  findPassportUpdateTokenById: (id: string) => findPassportUpdateTokenByIdMock(id),
  classifyPassportUpdateToken: (record: unknown) => classifyPassportUpdateTokenMock(record),
  revokePassportUpdateToken: (id: string) => revokePassportUpdateTokenMock(id),
}));

const listTripsForPilgrimMock = vi.fn();
vi.mock('@/lib/repositories/passport/pilgrim-trip-repository', () => ({
  listTripsForPilgrim: (pilgrimId: string) => listTripsForPilgrimMock(pilgrimId),
}));

const fetchPilgrimMock = vi.fn();
const pickContextTripMock = vi.fn();
const resolveRecipientContactMock = vi.fn();
const sendPassportUpdateEmailMock = vi.fn();
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  fetchPilgrim: (pilgrimId: string) => fetchPilgrimMock(pilgrimId),
  pickContextTrip: (trips: unknown, tripId: unknown) => pickContextTripMock(trips, tripId),
  resolveRecipientContact: (pilgrim: unknown, tripId: unknown) =>
    resolveRecipientContactMock(pilgrim, tripId),
  sendPassportUpdateEmail: (params: unknown) => sendPassportUpdateEmailMock(params),
}));

// ── Fixtures ─────────────────────────────────────────────────────────────────

const TOKEN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PILGRIM_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TRIP_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ORGANIZATION_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const TOKEN = 'tok-abc123';

function buildValidBody(overrides: Record<string, unknown> = {}) {
  return {
    tokenId: TOKEN_ID,
    pilgrimId: PILGRIM_ID,
    tripId: TRIP_ID,
    token: TOKEN,
    reminderType: '48h',
    expiresAt: '2099-01-01T00:00:00.000Z',
    organizationId: ORGANIZATION_ID,
    updateLink: 'https://app.rihlaah.com/pelgrim/update-passport?token=tok-abc123',
    ...overrides,
  };
}

function buildRecord(
  overrides: Partial<PassportUpdateTokenWithPilgrim> = {},
): PassportUpdateTokenWithPilgrim {
  return {
    id: 'token-row-1',
    pilgrim_id: PILGRIM_ID,
    trip_id: TRIP_ID,
    token: TOKEN,
    expires_at: '2099-01-01T00:00:00.000Z',
    used_at: null,
    revoked_at: null,
    created_at: '2026-01-01T00:00:00.000Z',
    pilgrim: {
      id: PILGRIM_ID,
      first_name: 'Ahmed',
      last_name: 'Al-Hassan',
      organization_id: ORGANIZATION_ID,
    },
    ...overrides,
  };
}

const PILGRIM: PilgrimRecord = {
  id: PILGRIM_ID,
  first_name: 'Ahmed',
  last_name: 'Al-Hassan',
  email: 'pilgrim@example.test',
  organization_id: ORGANIZATION_ID,
  passport_expiry_date: null,
};

const TRIP: PilgrimFutureTrip = {
  id: TRIP_ID,
  trip_name: 'Umrah 2099',
  start_date: '2099-01-01',
  end_date: '2099-01-10',
  status: 'active',
  organization_id: ORGANIZATION_ID,
};

async function importService() {
  return import('@/lib/services/internal/internal-passport-reminder-service');
}

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MILLISECONDS_PER_SECOND = 1000;
const MILLISECONDS_PER_MINUTE = MILLISECONDS_PER_SECOND * SECONDS_PER_MINUTE;
const MILLISECONDS_PER_HOUR = MILLISECONDS_PER_MINUTE * MINUTES_PER_HOUR;
const HOURS_JUST_UNDER_DAYS_THRESHOLD = 47;
const MINUTES_ROUNDING_UP_TO_TWO_HOURS = 90;
const MINUTES_UNDER_ONE_HOUR = 30;

beforeEach(() => {
  findPassportUpdateTokenByIdMock.mockReset();
  findPassportUpdateTokenByIdMock.mockResolvedValue(buildRecord());
  classifyPassportUpdateTokenMock.mockReset();
  classifyPassportUpdateTokenMock.mockReturnValue('live');
  revokePassportUpdateTokenMock.mockReset();
  revokePassportUpdateTokenMock.mockResolvedValue(undefined);

  listTripsForPilgrimMock.mockReset();
  listTripsForPilgrimMock.mockResolvedValue([TRIP]);

  fetchPilgrimMock.mockReset();
  fetchPilgrimMock.mockResolvedValue(PILGRIM);
  pickContextTripMock.mockReset();
  pickContextTripMock.mockReturnValue(TRIP);
  resolveRecipientContactMock.mockReset();
  resolveRecipientContactMock.mockResolvedValue({
    email: 'recipient@example.test',
    mainBookerName: null,
  });
  sendPassportUpdateEmailMock.mockReset();
  sendPassportUpdateEmailMock.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe('sendPassportUpdateReminder', () => {
  it('throws InternalValidationError when the body fails schema validation', async () => {
    const { InternalValidationError } =
      await import('@/lib/services/internal/internal-service-errors');
    const { sendPassportUpdateReminder } = await importService();

    await expect(sendPassportUpdateReminder({})).rejects.toBeInstanceOf(InternalValidationError);
    expect(findPassportUpdateTokenByIdMock).not.toHaveBeenCalled();
  });

  it('throws InternalNotFoundError when the token cannot be found', async () => {
    findPassportUpdateTokenByIdMock.mockResolvedValue(null);
    const { InternalNotFoundError } =
      await import('@/lib/services/internal/internal-service-errors');
    const { sendPassportUpdateReminder } = await importService();

    await expect(sendPassportUpdateReminder(buildValidBody())).rejects.toBeInstanceOf(
      InternalNotFoundError,
    );
  });

  it('throws InternalValidationError("Token mismatch") when the stored token differs', async () => {
    findPassportUpdateTokenByIdMock.mockResolvedValue(buildRecord({ token: 'other-token' }));
    const { sendPassportUpdateReminder } = await importService();

    await expect(sendPassportUpdateReminder(buildValidBody())).rejects.toMatchObject({
      name: 'InternalValidationError',
      message: 'Token mismatch',
    });
  });

  it('throws InternalValidationError("Token mismatch") when the stored pilgrimId differs', async () => {
    findPassportUpdateTokenByIdMock.mockResolvedValue(buildRecord({ pilgrim_id: 'other-pilgrim' }));
    const { sendPassportUpdateReminder } = await importService();

    await expect(sendPassportUpdateReminder(buildValidBody())).rejects.toMatchObject({
      name: 'InternalValidationError',
      message: 'Token mismatch',
    });
  });

  it('returns skipped/token_not_live and stops before pilgrim lookup when the token is not live', async () => {
    classifyPassportUpdateTokenMock.mockReturnValue('used');
    const { sendPassportUpdateReminder } = await importService();

    const outcome = await sendPassportUpdateReminder(buildValidBody());

    expect(outcome).toEqual({ status: 'skipped', reason: 'token_not_live' });
    expect(fetchPilgrimMock).not.toHaveBeenCalled();
  });

  it('sends the reminder without the link of the backend, and never passes that link on', async () => {
    const { sendPassportUpdateReminder } = await importService();

    const withoutLink = buildValidBody({ updateLink: undefined });
    expect(await sendPassportUpdateReminder(withoutLink)).toEqual({ status: 'sent' });
    expect(await sendPassportUpdateReminder(buildValidBody())).toEqual({ status: 'sent' });
    for (const [params] of sendPassportUpdateEmailMock.mock.calls) {
      expect(params).not.toHaveProperty('updateLink');
    }
  });

  it('revokes the token and returns skipped/passport_no_longer_insufficient when no trip needs it', async () => {
    listTripsForPilgrimMock.mockResolvedValue([]);
    const { sendPassportUpdateReminder } = await importService();

    const outcome = await sendPassportUpdateReminder(buildValidBody());

    expect(outcome).toEqual({ status: 'skipped', reason: 'passport_no_longer_insufficient' });
    expect(revokePassportUpdateTokenMock).toHaveBeenCalledWith('token-row-1');
    expect(sendPassportUpdateEmailMock).not.toHaveBeenCalled();
  });

  it('returns skipped/pilgrim_not_found without querying trips', async () => {
    fetchPilgrimMock.mockResolvedValue(null);
    const { sendPassportUpdateReminder } = await importService();

    const outcome = await sendPassportUpdateReminder(buildValidBody());

    expect(outcome).toEqual({ status: 'skipped', reason: 'pilgrim_not_found' });
    expect(listTripsForPilgrimMock).not.toHaveBeenCalled();
  });

  it('returns skipped/no_recipient_email and does not revoke or send an email', async () => {
    resolveRecipientContactMock.mockResolvedValue(null);
    const { sendPassportUpdateReminder } = await importService();

    const outcome = await sendPassportUpdateReminder(buildValidBody());

    expect(outcome).toEqual({ status: 'skipped', reason: 'no_recipient_email' });
    expect(revokePassportUpdateTokenMock).not.toHaveBeenCalled();
    expect(sendPassportUpdateEmailMock).not.toHaveBeenCalled();
  });

  it('sends the reminder email with the reminder variant, the stored token and a linkExpiresText', async () => {
    const { sendPassportUpdateReminder } = await importService();

    const outcome = await sendPassportUpdateReminder(buildValidBody());

    expect(outcome).toEqual({ status: 'sent' });
    expect(sendPassportUpdateEmailMock).toHaveBeenCalledTimes(1);

    const params = sendPassportUpdateEmailMock.mock.calls[0]![0];
    expect(params.pilgrim).toBe(PILGRIM);
    expect(params.trip).toBe(TRIP);
    expect(params.recipient).toBe('recipient@example.test');
    expect(params.token).toBe(TOKEN);
    expect(params.variant).toBe('reminder');
    expect(typeof params.linkExpiresText).toBe('string');
    expect(params.linkExpiresText.length).toBeGreaterThan(0);
    expect(params.mainBookerName).toBeNull();
  });

  it('addresses the main booker when the reminder is about a dependent', async () => {
    resolveRecipientContactMock.mockResolvedValue({
      email: 'booker@example.test',
      mainBookerName: 'Ahmed Booker',
    });
    const { sendPassportUpdateReminder } = await importService();

    await sendPassportUpdateReminder(buildValidBody());

    const params = sendPassportUpdateEmailMock.mock.calls[0]![0];
    expect(params.recipient).toBe('booker@example.test');
    expect(params.mainBookerName).toBe('Ahmed Booker');
  });

  it('resolves the recipient and the context trip using the stored trip_id', async () => {
    const { sendPassportUpdateReminder } = await importService();

    await sendPassportUpdateReminder(buildValidBody());

    expect(resolveRecipientContactMock).toHaveBeenCalledWith(PILGRIM, TRIP_ID);
    expect(pickContextTripMock).toHaveBeenCalledWith([TRIP], TRIP_ID);
  });
});

describe('describeLinkExpiry', () => {
  it('describes an expiry 7 days out in days', async () => {
    const { describeLinkExpiry } = await importService();
    const now = new Date('2026-01-01T00:00:00.000Z');
    const expiresAt = new Date('2026-01-08T00:00:00.000Z').toISOString();

    expect(describeLinkExpiry(expiresAt, now)).toBe('over 7 dagen');
  });

  it('describes an expiry 47 hours out in hours (just under the days threshold)', async () => {
    const { describeLinkExpiry } = await importService();
    const now = new Date('2026-01-01T00:00:00.000Z');
    const expiresAt = new Date(
      now.getTime() + HOURS_JUST_UNDER_DAYS_THRESHOLD * MILLISECONDS_PER_HOUR,
    ).toISOString();

    expect(describeLinkExpiry(expiresAt, now)).toBe('over 47 uur');
  });

  it('describes an expiry 90 minutes out in hours (rounded up)', async () => {
    const { describeLinkExpiry } = await importService();
    const now = new Date('2026-01-01T00:00:00.000Z');
    const expiresAt = new Date(
      now.getTime() + MINUTES_ROUNDING_UP_TO_TWO_HOURS * MILLISECONDS_PER_MINUTE,
    ).toISOString();

    expect(describeLinkExpiry(expiresAt, now)).toBe('over 2 uur');
  });

  it('describes an expiry 30 minutes out as "binnen een uur"', async () => {
    const { describeLinkExpiry } = await importService();
    const now = new Date('2026-01-01T00:00:00.000Z');
    const expiresAt = new Date(
      now.getTime() + MINUTES_UNDER_ONE_HOUR * MILLISECONDS_PER_MINUTE,
    ).toISOString();

    expect(describeLinkExpiry(expiresAt, now)).toBe('binnen een uur');
  });
});
