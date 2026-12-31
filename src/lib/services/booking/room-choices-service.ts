import { z } from 'zod';

import { reportRepositoryError } from '@/lib/observability/report-error';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/utils/uuid';

import { roomAccessRefusal } from './room-access-guard';

import type { RoomChoiceChange } from './room-choices-view';
import type { Translate } from '@/lib/i18n/translate';

/**
 * Card #865: the organizer's room choices, written by
 * `rpc_set_booking_room_choices` with their own session: the database decides
 * who may change which booking.
 */

const SET_CHOICES_RPC = 'rpc_set_booking_room_choices';
const REFUSAL_CODES = [
  'TRIP_ARCHIVED',
  'FORBIDDEN',
  'ROOM_CHOICE_FULL',
  'ROOM_CHOICE_INVALID',
] as const;

export type RoomChoicesRefusalCode = (typeof REFUSAL_CODES)[number] | 'INTERNAL';

export type SaveRoomChoicesResult =
  { ok: true } | { ok: false; code: RoomChoicesRefusalCode; error: string };

const id = z.string().refine(isUuid);
const inputSchema = z.object({
  bookingId: id,
  choices: z
    .array(
      z.object({
        booking_pilgrim_id: id,
        room_number: z.number().int().positive().nullable(),
      }),
    )
    .min(1),
});

interface SaveRoomChoicesInput {
  bookingId: string;
  choices: RoomChoiceChange[];
  /** Namespace bookings.detail.rooms.errors, in the language of the request. */
  translate: Translate;
}

function refusal(code: RoomChoicesRefusalCode, translate: Translate): SaveRoomChoicesResult {
  return { ok: false, code, error: translate(code) };
}

/** This card has no sentence for an unknown booking: like the RPC's answer, it is a general one. */
async function accessRefusal(bookingId: string): Promise<RoomChoicesRefusalCode | null> {
  const code = await roomAccessRefusal(bookingId);
  return code === 'BOOKING_NOT_FOUND' ? 'INTERNAL' : code;
}

async function writeChoices(
  bookingId: string,
  choices: RoomChoiceChange[],
): Promise<RoomChoicesRefusalCode | null> {
  const userClient = await createSupabaseServerClient();
  const { error } = await userClient.rpc(SET_CHOICES_RPC, {
    p_booking_id: bookingId,
    p_choices: choices,
  });
  if (!error) {
    return null;
  }
  reportRepositoryError('booking-room-choices.write', error);
  return REFUSAL_CODES.find((code) => error.message?.includes(code)) ?? 'INTERNAL';
}

export async function saveRoomChoices({
  bookingId,
  choices,
  translate,
}: SaveRoomChoicesInput): Promise<SaveRoomChoicesResult> {
  const input = inputSchema.safeParse({ bookingId, choices });
  if (!input.success) {
    return refusal('ROOM_CHOICE_INVALID', translate);
  }
  const code =
    (await accessRefusal(input.data.bookingId)) ??
    (await writeChoices(input.data.bookingId, input.data.choices));
  return code ? refusal(code, translate) : { ok: true };
}
