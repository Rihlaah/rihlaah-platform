import type { BookingPilgrim } from './booking-types';

export function findMainBooker(
  pilgrims: BookingPilgrim[] | null | undefined,
): BookingPilgrim | undefined {
  return pilgrims?.find((pilgrim) => pilgrim.type === 'main');
}

// `null` = no first name: the mail writes the stand-in in the recipient's language.
export function formatCustomerName(pilgrim: BookingPilgrim): string | null {
  if (pilgrim.first_name && pilgrim.last_name) {
    return `${pilgrim.first_name} ${pilgrim.last_name}`;
  }
  return pilgrim.first_name || null;
}
