import 'server-only';

import { BookingNotFoundError } from '@/lib/services/booking/booking-errors';
import { scopeBookingToToken } from '@/lib/services/booking/complete-profile-scope';
import {
  applySoftReset,
  type CompletionBooking,
  type CompletionPilgrim,
  fetchTokenWithBooking,
  loadBookedExtras,
  resolveBookingPersonTypes,
} from '@/lib/services/booking/completion-booking';
import { fetchCompletionSpokenLanguages } from '@/lib/services/booking/completion-spoken-languages';
import { fetchCompletionTokenScope } from '@/lib/services/booking/completion-token-scope';
import { personTypeByName, roomPlacesFor } from '@/lib/services/booking/pricing/person-type-lookup';

import type { BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';
import type { CompletionTokenScope } from '@/lib/services/booking/completion-token-scope';
import type { PersonTypeConfig } from '@/lib/types/person-type';

// The complete-profile form behind a token, read with the same services as our own page: the
// persons the link covers (main booker first), the rooms and extras left for them.

export interface CompletionForm {
  booking: CompletionBooking;
  persons: CompletionPilgrim[];
  /** Only for a link without the main booker: whose details "same as main booker" copies. */
  mainBookerElsewhere: CompletionPilgrim | null;
  personTypes: PersonTypeConfig[];
  extras: BookedExtraAssignment[];
  spokenLanguages: string[];
}

export interface CompletionRoomPlaces {
  name: string;
  places: number;
}

const UNNAMED_ROOM = 'Kamer';

function personTypeLabelOf(person: CompletionPilgrim): string {
  return String(person.person_type_label ?? '');
}

/** A person type without a room place (a baby) sleeps in the main booker's room. */
export function needsRoom(person: CompletionPilgrim, personTypes: PersonTypeConfig[]): boolean {
  return roomPlacesFor(personTypes, personTypeLabelOf(person)) > 0;
}

/** The bookable rooms by name, with the places left for the persons of the link. */
export function roomPlacesOf(booking: CompletionBooking): CompletionRoomPlaces[] {
  const places = new Map<string, number>();
  for (const room of booking.room_selection ?? []) {
    const name = room.room_type_label || room.room_type || UNNAMED_ROOM;
    places.set(name, (places.get(name) ?? 0) + (room.quantity || 1));
  }
  return [...places].map(([name, count]) => ({ name, places: count }));
}

function sortPersons(
  persons: CompletionPilgrim[],
  personTypes: PersonTypeConfig[],
): CompletionPilgrim[] {
  const rankOf = (person: CompletionPilgrim) =>
    person.type === 'main'
      ? Number.MIN_SAFE_INTEGER
      : (personTypeByName(personTypes, personTypeLabelOf(person))?.sortOrder ??
        Number.MAX_SAFE_INTEGER);
  return [...persons].sort((left, right) => rankOf(left) - rankOf(right));
}

function scopedBooking(
  booking: CompletionBooking,
  scope: CompletionTokenScope,
  personTypes: PersonTypeConfig[],
): CompletionBooking {
  // A partial link must not reset the room choices of persons who are already complete.
  return scope.isPartial
    ? scopeBookingToToken(booking, scope, personTypes)
    : applySoftReset(booking);
}

export async function loadCompletionForm(token: string): Promise<CompletionForm> {
  const found = await fetchTokenWithBooking(token);
  if (!found) {
    throw new BookingNotFoundError('Booking of the completion link not found');
  }
  const scope = await fetchCompletionTokenScope(token);
  const [personTypes, extras, spokenLanguages] = await Promise.all([
    resolveBookingPersonTypes(found.booking),
    loadBookedExtras(found.booking, token, scope),
    fetchCompletionSpokenLanguages(token),
  ]);
  const booking = scopedBooking(found.booking, scope, personTypes);
  return {
    booking,
    persons: sortPersons(booking.booking_pilgrims ?? [], personTypes),
    mainBookerElsewhere: booking.main_booker_context ?? null,
    personTypes,
    extras,
    spokenLanguages,
  };
}
