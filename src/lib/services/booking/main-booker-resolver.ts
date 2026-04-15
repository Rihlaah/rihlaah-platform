import type { BookingPilgrim } from './booking-types';

export function findMainBooker(
  pilgrims: BookingPilgrim[] | null | undefined,
): BookingPilgrim | undefined {
  return pilgrims?.find((pilgrim) => pilgrim.type === 'main');
}

export function formatCustomerName(pilgrim: BookingPilgrim): string {
  if (pilgrim.first_name && pilgrim.last_name) {
    return `${pilgrim.first_name} ${pilgrim.last_name}`;
  }
  return pilgrim.first_name || 'Beste klant';
}
