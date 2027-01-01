import { z } from 'zod';

import { reportRepositoryError } from '@/lib/observability/report-error';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/utils/uuid';

import { roomAccessRefusal } from './room-access-guard';

import type { Translate } from '@/lib/i18n/translate';
import type { LinkableBooking } from '@/lib/types/room-links';

/**
 * Card #867: which bookings and rooms stay together on the room list, written by
 * the RPCs with the organizer's own session: the database decides who may change
 * which booking.
 */

const REFUSAL_CODES = [
  'FORBIDDEN',
  'TRIP_ARCHIVED',
  'BOOKING_NOT_FOUND',
  'LINK_SAME_BOOKING',
  'LINK_DIFFERENT_TRIP',
  'LINK_BOOKING_CANCELLED',
  'PERSON_NOT_IN_BOOKING',
] as const;

export type RoomLinkRefusalCode = (typeof REFUSAL_CODES)[number] | 'INTERNAL';

export interface RoomLinkRefusal {
  ok: false;
  code: RoomLinkRefusalCode;
  error: string;
}

export type RoomLinkResult = { ok: true } | RoomLinkRefusal;
export type LinkableSearchResult = { ok: true; bookings: LinkableBooking[] } | RoomLinkRefusal;

const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 100;

const id = z.string().refine(isUuid);
const linkSchema = z.object({ bookingId: id, otherBookingId: id });
const flagSchema = z.object({
  bookingId: id,
  bookingPilgrimIds: z.array(id).min(1),
  unlinked: z.boolean(),
});
const querySchema = z.string().trim().min(MIN_QUERY_LENGTH).max(MAX_QUERY_LENGTH);

interface Translated {
  /** Namespace bookings.detail.roomLinks.errors, in the language of the request. */
  translate: Translate;
}

interface RpcAnswer {
  data: unknown;
  code: RoomLinkRefusalCode | null;
}

function refusal(code: RoomLinkRefusalCode, translate: Translate): RoomLinkRefusal {
  return { ok: false, code, error: translate(code) };
}

async function callRpc(name: string, args: Record<string, unknown>): Promise<RpcAnswer> {
  const userClient = await createSupabaseServerClient();
  const { data, error } = await userClient.rpc(name, args);
  if (!error) {
    return { data, code: null };
  }
  reportRepositoryError(`room-links.${name}`, error);
  const code = REFUSAL_CODES.find((known) => error.message?.includes(known)) ?? 'INTERNAL';
  return { data: null, code };
}

/** Calls the RPC only for a caller the platform lets act on the booking in `p_booking_id`. */
async function callGuardedRpc(
  name: string,
  args: { p_booking_id: string } & Record<string, unknown>,
): Promise<RpcAnswer> {
  const code = await roomAccessRefusal(args.p_booking_id);
  return code ? { data: null, code } : callRpc(name, args);
}

async function write(
  name: string,
  args: { p_booking_id: string } & Record<string, unknown>,
  translate: Translate,
): Promise<RoomLinkResult> {
  const { code } = await callGuardedRpc(name, args);
  return code ? refusal(code, translate) : { ok: true };
}

export async function linkBookings({
  translate,
  ...input
}: Translated & z.input<typeof linkSchema>): Promise<RoomLinkResult> {
  const parsed = linkSchema.safeParse(input);
  if (!parsed.success) {
    return refusal('BOOKING_NOT_FOUND', translate);
  }
  const { bookingId, otherBookingId } = parsed.data;
  const args = { p_booking_id: bookingId, p_other_booking_id: otherBookingId };
  return write('rpc_link_bookings', args, translate);
}

export async function unlinkBooking({
  bookingId,
  translate,
}: Translated & { bookingId: string }): Promise<RoomLinkResult> {
  if (!isUuid(bookingId)) {
    return refusal('BOOKING_NOT_FOUND', translate);
  }
  return write('rpc_unlink_booking', { p_booking_id: bookingId }, translate);
}

export async function setRoomUnlinked({
  translate,
  ...input
}: Translated & z.input<typeof flagSchema>): Promise<RoomLinkResult> {
  const parsed = flagSchema.safeParse(input);
  if (!parsed.success) {
    return refusal('PERSON_NOT_IN_BOOKING', translate);
  }
  const { bookingId, bookingPilgrimIds, unlinked } = parsed.data;
  const args = {
    p_booking_id: bookingId,
    p_booking_pilgrim_ids: bookingPilgrimIds,
    p_unlinked: unlinked,
  };
  return write('rpc_set_room_unlinked', args, translate);
}

export async function searchLinkableBookings({
  bookingId,
  query,
  translate,
}: Translated & { bookingId: string; query: string }): Promise<LinkableSearchResult> {
  if (!isUuid(bookingId)) {
    return refusal('BOOKING_NOT_FOUND', translate);
  }
  const term = querySchema.safeParse(query);
  if (!term.success) {
    return { ok: true, bookings: [] };
  }
  const args = { p_booking_id: bookingId, p_query: term.data };
  const { data, code } = await callGuardedRpc('rpc_search_linkable_bookings', args);
  return code
    ? refusal(code, translate)
    : { ok: true, bookings: (data ?? []) as LinkableBooking[] };
}
