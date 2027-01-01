import { personsWithUnfitRoom, roomFields } from '@/lib/services/booking/complete-profile-rooms';
import { roomPlacesFor } from '@/lib/services/booking/pricing/person-type-lookup';

import type { BookingPilgrim, PilgrimFormData } from './CompleteProfilePilgrimCard';
import type { PersonRoomChoice, RoomOffer } from '@/lib/services/booking/complete-profile-rooms';
import type { PersonTypeConfig } from '@/lib/types/person-type';

// Card #865: the form side of the room question; the rules are in complete-profile-rooms.

export interface RoomQuestion {
  offer: RoomOffer;
  /** Persons with a bed, in card order: only they choose a room. */
  bedPilgrimIds: string[];
}

/** A person type with `room_places === 0` (e.g. a baby) shares the main booker's room. */
export function isRoomlessPilgrim(
  pilgrim: BookingPilgrim,
  personTypes: PersonTypeConfig[],
): boolean {
  return roomPlacesFor(personTypes, pilgrim.person_type_label ?? '') === 0;
}

export function roomChoiceOf(data: PilgrimFormData | undefined) {
  return { roomType: data?.assignedRoom ?? '', roomNumber: data?.assignedRoomNumber ?? null };
}

export function roomChoicesOf(
  formData: Record<string, PilgrimFormData>,
  bedPilgrimIds: string[],
): PersonRoomChoice[] {
  return bedPilgrimIds.map((personId) => ({ personId, ...roomChoiceOf(formData[personId]) }));
}

/** The room keys a person sends; none for a person without a bed or without booked rooms. */
export function roomPayload(question: RoomQuestion, personId: string, data: PilgrimFormData) {
  if (question.offer.rooms.length === 0 || !question.bedPilgrimIds.includes(personId)) {
    return {};
  }
  return roomFields(question.offer, roomChoiceOf(data));
}

/** Clears the choice of a room that is gone or full by now, so another one is asked. */
export function withoutUnfitRooms(
  question: RoomQuestion,
  formData: Record<string, PilgrimFormData>,
): Record<string, PilgrimFormData> {
  const next = { ...formData };
  const choices = roomChoicesOf(formData, question.bedPilgrimIds);
  for (const personId of personsWithUnfitRoom(question.offer, choices)) {
    next[personId] = { ...next[personId], assignedRoom: '', assignedRoomNumber: null };
  }
  return next;
}
