import { roomPlacesFor } from '@/lib/services/booking/pricing/person-type-lookup';

import { buildRoomOffer, type RoomOffer } from './complete-profile-rooms';
import {
  fetchBookingRoomInventory,
  fetchTokenWithBooking,
  isTokenExpired,
  resolveBookingPersonTypes,
} from './completion-booking';
import { fetchCompletionTokenScope } from './completion-token-scope';

import type { CompletionBooking, CompletionPilgrim } from './completion-booking';
import type { CompletionTokenScope } from './completion-token-scope';
import type { BookedRoom, RoomChoice } from '@/lib/types/booked-room';
import type { PersonTypeConfig } from '@/lib/types/person-type';

// Card #865: which booked rooms a completion link offers. Persons outside a
// partial link keep their places.

function takesAPlace(person: CompletionPilgrim, personTypes: PersonTypeConfig[]): boolean {
  return roomPlacesFor(personTypes, String(person.person_type_label ?? '')) > 0;
}

function outsidersOf(
  booking: CompletionBooking,
  scope: CompletionTokenScope,
  personTypes: PersonTypeConfig[],
): RoomChoice[] {
  if (!scope.isPartial) {
    return [];
  }
  const inLink = new Set(scope.bookingPilgrimIds);
  return (booking.booking_pilgrims ?? [])
    .filter((person) => !inLink.has(person.id) && takesAPlace(person, personTypes))
    .filter((person) => person.preferred_roomtype)
    .map((person) => ({
      roomType: person.preferred_roomtype as string,
      roomNumber: person.preferred_room_number ?? null,
    }));
}

interface RoomOfferSources {
  /** The whole booking, before it is narrowed to the persons of the link. */
  booking: CompletionBooking;
  scope: CompletionTokenScope;
  personTypes: PersonTypeConfig[];
  rooms: BookedRoom[];
}

export function roomOfferOf({ booking, scope, personTypes, rooms }: RoomOfferSources): RoomOffer {
  return buildRoomOffer({
    rooms,
    roomSelection: booking.room_selection,
    outsiders: outsidersOf(booking, scope, personTypes),
  });
}

/** The rooms of a link as they are now; null for a link that opens nothing. */
export async function loadRoomOfferOfToken(token: string): Promise<RoomOffer | null> {
  const found = await fetchTokenWithBooking(token);
  if (!found || found.token.used_at || isTokenExpired(found.token)) {
    return null;
  }
  const [scope, personTypes, rooms] = await Promise.all([
    fetchCompletionTokenScope(token),
    resolveBookingPersonTypes(found.booking),
    fetchBookingRoomInventory(found.booking.id),
  ]);
  return roomOfferOf({ booking: found.booking, scope, personTypes, rooms });
}
