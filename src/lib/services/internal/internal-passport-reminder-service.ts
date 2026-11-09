import { z } from 'zod';

import {
  classifyPassportUpdateToken,
  findPassportUpdateTokenById,
  revokePassportUpdateToken,
} from '@/lib/repositories/passport/passport-update-token-repository';
import { listTripsForPilgrim } from '@/lib/repositories/passport/pilgrim-trip-repository';
import {
  fetchPilgrim,
  pickContextTrip,
  resolveRecipientContact,
  sendPassportUpdateEmail,
} from '@/lib/services/pilgrim/passport-update-link-service';
import { findFutureTripsWithInsufficientPassport } from '@/lib/utils/passport-validity';

import {
  InternalEmailError,
  InternalNotFoundError,
  InternalValidationError,
} from './internal-service-errors';

import type { PassportUpdateTokenWithPilgrim } from '@/lib/repositories/passport/passport-update-token-repository';
import type { PilgrimFutureTrip } from '@/lib/repositories/passport/pilgrim-trip-repository';
import type { PilgrimRecord } from '@/lib/services/pilgrim/passport-update-link-service';

// -----------------------------------------------------------
// Time-to-expiry copy
// -----------------------------------------------------------

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MILLISECONDS_PER_SECOND = 1000;
const MILLISECONDS_PER_HOUR = MILLISECONDS_PER_SECOND * SECONDS_PER_MINUTE * MINUTES_PER_HOUR;
const HOURS_PER_DAY = 24;
const DAYS_THRESHOLD_HOURS = 48;
const HOURS_THRESHOLD = 2;
const MINIMUM_DAYS_LABEL = 2;

export function describeLinkExpiry(expiresAt: string, now: Date = new Date()): string {
  const diffHours = (new Date(expiresAt).getTime() - now.getTime()) / MILLISECONDS_PER_HOUR;

  if (diffHours >= DAYS_THRESHOLD_HOURS) {
    const days = Math.max(MINIMUM_DAYS_LABEL, Math.floor(diffHours / HOURS_PER_DAY));
    return `over ${days} dagen`;
  }

  const roundedHours = Math.ceil(diffHours);
  if (roundedHours >= HOURS_THRESHOLD) {
    return `over ${roundedHours} uur`;
  }

  return 'binnen een uur';
}

// -----------------------------------------------------------
// Validation
// -----------------------------------------------------------

const PassportUpdateReminderBodySchema = z.object({
  tokenId: z.string().uuid(),
  pilgrimId: z.string().uuid(),
  tripId: z.string().uuid().nullable(),
  token: z.string().min(1),
  reminderType: z.enum(['7d', '48h', '24h']),
  expiresAt: z.string().min(1),
  organizationId: z.string().uuid(),
  updateLink: z.string().url(),
});

type PassportUpdateReminderInput = z.infer<typeof PassportUpdateReminderBodySchema>;

function parseReminderBody(body: unknown): PassportUpdateReminderInput {
  const result = PassportUpdateReminderBodySchema.safeParse(body);
  if (!result.success) {
    const message = result.error.issues.map((issue) => issue.message).join('; ');
    throw new InternalValidationError(message);
  }
  return result.data;
}

// -----------------------------------------------------------
// Token lookup
// -----------------------------------------------------------

async function findRecordOrThrow(tokenId: string): Promise<PassportUpdateTokenWithPilgrim> {
  const record = await findPassportUpdateTokenById(tokenId);
  if (!record) {
    throw new InternalNotFoundError('Passport update token not found');
  }
  return record;
}

function assertTokenMatches(
  record: PassportUpdateTokenWithPilgrim,
  input: PassportUpdateReminderInput,
): void {
  if (record.token !== input.token || record.pilgrim_id !== input.pilgrimId) {
    throw new InternalValidationError('Token mismatch');
  }
}

// -----------------------------------------------------------
// Pilgrim + trip resolution
// -----------------------------------------------------------

async function findInsufficientTrips(pilgrim: PilgrimRecord): Promise<PilgrimFutureTrip[]> {
  const trips = await listTripsForPilgrim(pilgrim.id);
  return findFutureTripsWithInsufficientPassport({
    trips,
    passportExpiryDate: pilgrim.passport_expiry_date,
  });
}

type ReminderOutcome = { status: 'sent' } | { status: 'skipped'; reason: string };

async function resolvePilgrimAndTrips(
  record: PassportUpdateTokenWithPilgrim,
): Promise<{ pilgrim: PilgrimRecord; trips: PilgrimFutureTrip[] } | ReminderOutcome> {
  const pilgrim = await fetchPilgrim(record.pilgrim_id);
  if (!pilgrim) {
    return { status: 'skipped', reason: 'pilgrim_not_found' };
  }

  const trips = await findInsufficientTrips(pilgrim);
  if (trips.length === 0) {
    await revokePassportUpdateToken(record.id);
    return { status: 'skipped', reason: 'passport_no_longer_insufficient' };
  }

  return { pilgrim, trips };
}

// -----------------------------------------------------------
// Email
// -----------------------------------------------------------

async function sendReminderEmail(params: {
  pilgrim: PilgrimRecord;
  trip: PilgrimFutureTrip;
  recipient: string;
  mainBookerName: string | null;
  token: string;
  linkExpiresText: string;
}): Promise<void> {
  try {
    await sendPassportUpdateEmail({ ...params, variant: 'reminder' });
  } catch (error) {
    throw new InternalEmailError('Failed to send passport update reminder email', error);
  }
}

async function sendReminderToRecipient(params: {
  record: PassportUpdateTokenWithPilgrim;
  pilgrim: PilgrimRecord;
  trips: PilgrimFutureTrip[];
}): Promise<ReminderOutcome> {
  const { record, pilgrim, trips } = params;
  const contact = await resolveRecipientContact(pilgrim, record.trip_id);
  if (!contact) {
    return { status: 'skipped', reason: 'no_recipient_email' };
  }

  await sendReminderEmail({
    pilgrim,
    trip: pickContextTrip(trips, record.trip_id),
    recipient: contact.email,
    mainBookerName: contact.mainBookerName,
    token: record.token,
    linkExpiresText: describeLinkExpiry(record.expires_at),
  });
  return { status: 'sent' };
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function sendPassportUpdateReminder(body: unknown): Promise<ReminderOutcome> {
  const input = parseReminderBody(body);
  const record = await findRecordOrThrow(input.tokenId);
  assertTokenMatches(record, input);

  if (classifyPassportUpdateToken(record) !== 'live') {
    return { status: 'skipped', reason: 'token_not_live' };
  }

  const resolved = await resolvePilgrimAndTrips(record);
  if ('status' in resolved) {
    return resolved;
  }

  return sendReminderToRecipient({ record, ...resolved });
}
