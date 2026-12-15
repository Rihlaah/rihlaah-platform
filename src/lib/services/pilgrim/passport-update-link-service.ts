import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedPassportExpiryAlert } from '@/lib/email/passport-expiry';
import { findMainBookerContactForPilgrim } from '@/lib/repositories/passport/main-booker-repository';
import {
  generatePassportUpdateToken,
  revokePassportUpdateToken,
  revokePassportUpdateTokensForPilgrim,
} from '@/lib/repositories/passport/passport-update-token-repository';
import { listTripsForPilgrim } from '@/lib/repositories/passport/pilgrim-trip-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import {
  findFutureTripsWithInsufficientPassport,
  formatDutchDate,
  requiredPassportExpiryDate,
} from '@/lib/utils/passport-validity';

import type { IssuedPassportUpdateToken } from '@/lib/repositories/passport/passport-update-token-repository';
import type { PilgrimFutureTrip } from '@/lib/repositories/passport/pilgrim-trip-repository';

// --- Types ---

export interface SendPassportUpdateLinkInput {
  pilgrimId: string;
  tripId?: string | null;
  reuseActiveToken?: boolean;
  variant?: 'alert' | 'reminder';
}

export type SendPassportUpdateLinkSkipReason =
  'active_token_exists' | 'no_recipient_email' | 'no_insufficient_trips' | 'pilgrim_not_found';

export type SendPassportUpdateLinkOutcome =
  | { sent: true; tokenId: string; recipient: string }
  | { sent: false; reason: SendPassportUpdateLinkSkipReason };

export interface PilgrimRecord {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  organization_id: string;
  passport_expiry_date: string | null;
}

/** mainBookerName is set when the mail goes to the main booker on the pilgrim's behalf. */
export interface PassportUpdateRecipient {
  email: string;
  mainBookerName: string | null;
}

interface SendContext {
  pilgrim: PilgrimRecord;
  trip: PilgrimFutureTrip;
  input: SendPassportUpdateLinkInput;
}

const DEFAULT_SITE_URL = 'https://app.rihlaah.com';
const PILGRIM_SELECT = 'id, first_name, last_name, email, organization_id, passport_expiry_date';

// --- Link ---

export function buildPassportUpdateLink(token: string): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL;
  return `${siteUrl}/pelgrim/update-passport?token=${token}`;
}

// --- Lookups ---

export async function fetchPilgrim(pilgrimId: string): Promise<PilgrimRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select(PILGRIM_SELECT)
    .eq('id', pilgrimId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load pilgrim: ${error.message}`);
  }
  return (data as PilgrimRecord | null) ?? null;
}

async function findInsufficientTrips(pilgrim: PilgrimRecord): Promise<PilgrimFutureTrip[]> {
  const trips = await listTripsForPilgrim(pilgrim.id);
  return findFutureTripsWithInsufficientPassport({
    trips,
    passportExpiryDate: pilgrim.passport_expiry_date,
  });
}

export function pickContextTrip(
  trips: PilgrimFutureTrip[],
  tripId?: string | null,
): PilgrimFutureTrip {
  const matching = tripId ? trips.find((trip) => trip.id === tripId) : undefined;
  return matching ?? trips[0];
}

export async function resolveRecipientContact(
  pilgrim: PilgrimRecord,
  tripId?: string | null,
): Promise<PassportUpdateRecipient | null> {
  const ownEmail = (pilgrim.email ?? '').trim();
  if (ownEmail.length > 0) {
    return { email: ownEmail, mainBookerName: null };
  }
  const mainBooker = await findMainBookerContactForPilgrim({
    pilgrimId: pilgrim.id,
    tripId: tripId ?? null,
  });
  return mainBooker ? { email: mainBooker.email, mainBookerName: mainBooker.name } : null;
}

export async function resolveRecipient(
  pilgrim: PilgrimRecord,
  tripId?: string | null,
): Promise<string | null> {
  const contact = await resolveRecipientContact(pilgrim, tripId);
  return contact?.email ?? null;
}

// --- Email ---

function buildPilgrimName(pilgrim: PilgrimRecord): string {
  return `${pilgrim.first_name ?? ''} ${pilgrim.last_name ?? ''}`.trim();
}

function formatExpiry(expiryDate: string | null): string {
  return formatDutchDate(expiryDate) || '-';
}

export async function sendPassportUpdateEmail(params: {
  pilgrim: PilgrimRecord;
  trip: PilgrimFutureTrip;
  recipient: string;
  mainBookerName?: string | null;
  token: string;
  variant: 'alert' | 'reminder';
  linkExpiresText?: string;
  /** The moment the link expires, behind `linkExpiresText`. */
  linkExpiresAt?: string;
}): Promise<void> {
  const { branding } = await getOrganizationBranding(params.pilgrim.organization_id);
  const requiredExpiryDate = requiredPassportExpiryDate(params.trip.start_date);
  await sendBrandedPassportExpiryAlert({
    to: params.recipient,
    pilgrimName: buildPilgrimName(params.pilgrim),
    mainBookerName: params.mainBookerName ?? null,
    tripName: params.trip.trip_name,
    passportExpiryDate: formatExpiry(params.pilgrim.passport_expiry_date),
    requiredExpiryDate: formatDutchDate(requiredExpiryDate),
    passportExpiryDateValue: params.pilgrim.passport_expiry_date,
    requiredExpiryDateValue: requiredExpiryDate.toISOString(),
    branding,
    organizationId: params.pilgrim.organization_id,
    updateLink: buildPassportUpdateLink(params.token),
    variant: params.variant,
    linkExpiresText: params.linkExpiresText,
    linkExpiresAtValue: params.linkExpiresAt,
  });
}

// --- Orchestration ---

async function deliverToRecipient(
  params: SendContext & { issued: IssuedPassportUpdateToken },
): Promise<SendPassportUpdateLinkOutcome> {
  const { pilgrim, trip, input, issued } = params;
  const contact = await resolveRecipientContact(pilgrim, input.tripId);
  if (!contact) {
    await revokePassportUpdateToken(issued.id);
    return { sent: false, reason: 'no_recipient_email' };
  }
  await sendPassportUpdateEmail({
    pilgrim,
    trip,
    recipient: contact.email,
    mainBookerName: contact.mainBookerName,
    token: issued.token,
    variant: input.variant ?? 'alert',
  });
  return { sent: true, tokenId: issued.id, recipient: contact.email };
}

async function issueAndSend(params: SendContext): Promise<SendPassportUpdateLinkOutcome> {
  const issued = await generatePassportUpdateToken({
    pilgrimId: params.pilgrim.id,
    tripId: params.trip.id,
    reuseActive: params.input.reuseActiveToken ?? false,
  });

  if (!issued.isNew) {
    return { sent: false, reason: 'active_token_exists' };
  }
  return deliverToRecipient({ ...params, issued });
}

export async function sendPassportUpdateLink(
  input: SendPassportUpdateLinkInput,
): Promise<SendPassportUpdateLinkOutcome> {
  const pilgrim = await fetchPilgrim(input.pilgrimId);
  if (!pilgrim) {
    return { sent: false, reason: 'pilgrim_not_found' };
  }

  const insufficientTrips = await findInsufficientTrips(pilgrim);
  if (insufficientTrips.length === 0) {
    return { sent: false, reason: 'no_insufficient_trips' };
  }

  const trip = pickContextTrip(insufficientTrips, input.tripId);
  return issueAndSend({ pilgrim, trip, input });
}

export async function resendPassportUpdateLink(
  pilgrimId: string,
): Promise<SendPassportUpdateLinkOutcome> {
  await revokePassportUpdateTokensForPilgrim(pilgrimId);
  return sendPassportUpdateLink({ pilgrimId, reuseActiveToken: false });
}
