import { roomPlacesFor } from '@/lib/services/booking/pricing/person-type-lookup';

import type { CompletionTokenScope } from './completion-token-scope';
import type { PersonTypeConfig } from '@/lib/types/person-type';

/**
 * Card #647: narrows the complete-profile page to the persons a partial
 * completion token may fill in. A full token (or an older backend without the
 * view RPC) leaves the booking exactly as it was.
 */

interface ScopablePilgrim {
  id: string;
  type: string;
  person_type_label?: unknown;
  preferred_roomtype: string | null;
}

interface ScopableRoom {
  room_type?: string;
  room_type_label?: string;
  quantity?: number;
  [key: string]: unknown;
}

interface ScopableBooking<Pilgrim extends ScopablePilgrim> {
  booking_pilgrims: Pilgrim[] | null;
  room_selection: ScopableRoom[] | null;
}

function roomLabelOf(room: ScopableRoom): string {
  return room.room_type_label || room.room_type || 'Kamer';
}

function isRoomless(pilgrim: ScopablePilgrim, personTypes: PersonTypeConfig[]): boolean {
  return roomPlacesFor(personTypes, String(pilgrim.person_type_label ?? '')) === 0;
}

/** Rooms already taken by persons who are not in the link stay out of the choice list. */
export function reduceRoomSelection(
  rooms: ScopableRoom[] | null,
  takenLabels: string[],
): ScopableRoom[] | null {
  if (!rooms) {
    return rooms;
  }
  const taken = [...takenLabels];
  return rooms
    .map((room) => {
      const used = taken.filter((label) => label === roomLabelOf(room)).length;
      return { ...room, quantity: Math.max(0, (room.quantity || 1) - used) };
    })
    .filter((room) => room.quantity > 0);
}

export function scopeBookingToToken<
  Pilgrim extends ScopablePilgrim,
  B extends ScopableBooking<Pilgrim>,
>(
  booking: B,
  scope: CompletionTokenScope,
  personTypes: PersonTypeConfig[],
): B & { main_booker_context: Pilgrim | null } {
  const all = booking.booking_pilgrims ?? [];
  const allowed = new Set(scope.bookingPilgrimIds);
  const inScope = all.filter((pilgrim) => allowed.has(pilgrim.id));
  const others = all.filter((pilgrim) => !allowed.has(pilgrim.id));
  const takenLabels = others
    .filter((pilgrim) => !isRoomless(pilgrim, personTypes) && pilgrim.preferred_roomtype)
    .map((pilgrim) => pilgrim.preferred_roomtype as string);
  return {
    ...booking,
    booking_pilgrims: inScope,
    room_selection: reduceRoomSelection(booking.room_selection, takenLabels),
    main_booker_context: inScope.some((pilgrim) => pilgrim.type === 'main')
      ? null
      : (others.find((pilgrim) => pilgrim.type === 'main') ?? null),
  };
}
