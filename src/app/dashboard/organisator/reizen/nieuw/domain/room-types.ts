// The room types of a new trip (card #853): one price per person for the whole trip.

import { parseAmount } from '@/lib/utils/amount-input';

import type { RoomCountMode } from '@/lib/utils/trip-schedule-settings';

/** `room_type_counts.room_type`; also what a booking stores as the booked room type. */
const ROOM_TYPES = [
  { room_type: '1-persoons', places: 1 },
  { room_type: '2-persoons', places: 2 },
  { room_type: '3-persoons', places: 3 },
  { room_type: '4-persoons', places: 4 },
];

export interface RoomTypeOffer {
  room_type: string;
  places: number;
  offered: boolean;
  /** As typed; empty = the organizer sets it later on the trip page. */
  price: string;
  /** Rooms per hotel, only used when the organizer gives the numbers. */
  count: number;
}

/** A room type as it is saved with every standard hotel. */
export interface RoomTypeRow {
  room_type: string;
  places: number;
  count: number;
  /** Null = no price yet; absent on a Hajj trip, which is not sold through the booking page. */
  price_per_person?: number | null;
}

export function defaultRoomTypes(): RoomTypeOffer[] {
  return ROOM_TYPES.map((type) => ({ ...type, offered: true, price: '', count: 0 }));
}

/** Copied trips can have room types of their own, such as a family room. */
export function isStandardRoomType(offer: RoomTypeOffer): boolean {
  return ROOM_TYPES.some(
    (type) => type.room_type === offer.room_type && type.places === offer.places,
  );
}

export function offeredRoomTypes(offers: RoomTypeOffer[]): RoomTypeOffer[] {
  return offers.filter((offer) => offer.offered);
}

/** The typed price in euros; null when empty or not a price. */
export function priceOf(offer: RoomTypeOffer): number | null {
  const amount = parseAmount(offer.price.replace('€', ''));
  return amount > 0 ? amount : null;
}

/** An empty price is fine, a text that is no price is not. */
export function hasInvalidPrice(offer: RoomTypeOffer): boolean {
  return offer.offered && offer.price.trim() !== '' && priceOf(offer) === null;
}

export function lacksCount(offer: RoomTypeOffer, mode: RoomCountMode): boolean {
  return mode === 'fixed' && offer.offered && !(offer.count > 0);
}

interface RoomTypeRowsInput {
  offers: RoomTypeOffer[];
  mode: RoomCountMode;
  hasPrices: boolean;
}

export function roomTypeRowsOf({ offers, mode, hasPrices }: RoomTypeRowsInput): RoomTypeRow[] {
  return offeredRoomTypes(offers).map((offer) => ({
    room_type: offer.room_type,
    places: offer.places,
    count: mode === 'fixed' ? offer.count : 0,
    ...(hasPrices ? { price_per_person: priceOf(offer) } : {}),
  }));
}
