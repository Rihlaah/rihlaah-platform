import { roomPlacesFor } from './person-type-lookup';

import type { PersonTypeConfig } from '@/lib/types/person-type';

/** Number of travelers whose person type occupies a room place (`pilgrims_count`). */
export function countRoomPersons(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
): number {
  return Object.entries(travelers).reduce((total, [name, count]) => {
    return roomPlacesFor(personTypes, name) > 0 ? total + count : total;
  }, 0);
}

/** Total booked room places (`Σ count × room_places`), must equal `Σ` room quantities. */
export function countBookedPlaces(
  travelers: Record<string, number>,
  personTypes: PersonTypeConfig[],
): number {
  return Object.entries(travelers).reduce((total, [name, count]) => {
    return total + count * roomPlacesFor(personTypes, name);
  }, 0);
}
