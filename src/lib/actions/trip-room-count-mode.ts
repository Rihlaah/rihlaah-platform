'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { findTripOrganizer } from '@/lib/services/trip/find-trip-organizer';
import { isTripArchivedById } from '@/lib/services/trip/trip-archive-guard';
import {
  localizeRefusalText,
  REFUSAL_DUTCH_TEXT,
  TRIP_ARCHIVED_MESSAGE,
} from '@/lib/services/trip/trip-refusals';
import {
  changeRoomCountMode,
  tripHasRooms,
} from '@/lib/services/trip/trip-room-count-mode-service';
import { isRoomCountMode } from '@/lib/utils/room-count-mode';

import type { RoomCountMode } from '@/lib/utils/room-count-mode';

/** Card #853: the choice between "Boekingen bepalen de kamers" and numbers entered by hand. */

export type RoomCountModeResult = { ok: true } | { ok: false; error: string };

/** Nothing was written; the text is in the language of the request. */
async function refused(dutchText: string): Promise<RoomCountModeResult> {
  const translate = await getRequestTranslator('trips.refusals');
  return { ok: false, error: localizeRefusalText(dutchText, translate) };
}

/** Changes the choice of one trip, only while no hotel of the trip has rooms. */
export async function changeRoomCountModeAction(
  tripId: string,
  mode: RoomCountMode,
): Promise<RoomCountModeResult> {
  if (!isRoomCountMode(mode)) {
    return refused(REFUSAL_DUTCH_TEXT.generic);
  }
  if (!(await findTripOrganizer(tripId))) {
    return refused(REFUSAL_DUTCH_TEXT.forbidden);
  }
  if (await isTripArchivedById(tripId)) {
    return refused(TRIP_ARCHIVED_MESSAGE);
  }
  const changed = await changeRoomCountMode(tripId, mode);
  return changed ? { ok: true } : refused(REFUSAL_DUTCH_TEXT.roomCountModeLocked);
}

/** Whether the choice is locked; null when the caller does not organize the trip. */
export async function tripHasRoomsAction(tripId: string): Promise<boolean | null> {
  return (await findTripOrganizer(tripId)) ? tripHasRooms(tripId) : null;
}
