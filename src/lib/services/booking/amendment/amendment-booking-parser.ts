import { resolvePersonTypes } from '@/lib/types/person-type';

import { parseDiscountSnapshot } from './discount-snapshot';

import type {
  AmendmentBooking,
  BookingPersonRow,
  ExtrasSelectionLine,
  PersonExtraRow,
  RoomSelectionLine,
  TripOffer,
} from './amendment-types';

type Row = Record<string, unknown>;

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toNullableNumber(value: unknown): number | null {
  return value === null || value === undefined || value === '' ? null : toNumber(value);
}

function toText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function rowsOf(raw: unknown): Row[] {
  return Array.isArray(raw)
    ? raw.filter((item): item is Row => typeof item === 'object' && item !== null)
    : [];
}

export function parseRoomSelection(raw: unknown): RoomSelectionLine[] {
  return rowsOf(raw).map((line) => {
    const quantity = toNumber(line.quantity);
    return {
      room_type_count_id: toText(line.room_type_count_id),
      room_type: toText(line.room_type) || toText(line.room_type_label),
      room_type_label: toText(line.room_type_label) || toText(line.room_type),
      quantity,
      occupancy: toNumber(line.occupancy) || quantity,
      unit_price_per_person: toNumber(line.unit_price_per_person),
    };
  });
}

export function parseExtrasSelection(raw: unknown): ExtrasSelectionLine[] {
  return rowsOf(raw).map((line) => {
    const code = toText(line.extra_code) || toText(line.code) || toText(line.name);
    return {
      extra_code: code,
      name: toText(line.name) || toText(line.extra_name) || code,
      unit_price: toNumber(line.unit_price),
      price_type: toText(line.price_type) || 'per_person',
      quantity: toNumber(line.quantity),
      total_price: toNumber(line.total_price),
      // Card #795: kept only when the booking recorded it.
      ...(line.max_per_person !== undefined && {
        max_per_person: line.max_per_person === null ? null : toNumber(line.max_per_person),
      }),
      // Card #804: an upgrade line keeps its hotel.
      ...(toText(line.category) && { category: toText(line.category) }),
      ...(toText(line.trip_accommodation_id) && {
        trip_accommodation_id: toText(line.trip_accommodation_id),
      }),
    };
  });
}

export function parsePersonExtras(raw: unknown): PersonExtraRow[] {
  return rowsOf(raw).map((row) => ({
    booking_pilgrim_id: toText(row.booking_pilgrim_id),
    extra_code: toText(row.extra_code),
    quantity: toNumber(row.quantity),
    // Column added by backend ticket 12 (B16); absent or NULL = the line price.
    unit_price: toNullableNumber(row.unit_price),
  }));
}

export interface BookingParts {
  booking: Row;
  persons: BookingPersonRow[];
  personExtras: PersonExtraRow[];
  currentTrip: TripOffer;
  discountCode: string | null;
  assignedPilgrimIds: string[];
}

/** The booking row as the pricer reads it (step 1). Missing new columns read as 0/null. */
export function toAmendmentBooking(parts: BookingParts): AmendmentBooking {
  const { booking } = parts;
  const snapshot = booking.person_types_snapshot;
  const discountSnapshot = parseDiscountSnapshot(booking.discount_snapshot);
  return {
    id: toText(booking.id),
    organizationId: toText(booking.organization_id),
    tripId: toText(booking.trip_id),
    version: toNumber(booking.version),
    totalAmount: toNumber(booking.total_amount),
    depositAmount: toNullableNumber(booking.deposit_amount),
    discountAmount: toNumber(booking.discount_amount),
    discountCode: discountSnapshot?.code ?? parts.discountCode,
    discountSnapshot,
    amendmentFeesAmount: toNumber(booking.amendment_fees_amount),
    roomSelection: parseRoomSelection(booking.room_selection),
    extrasSelection: parseExtrasSelection(booking.extras_selection),
    personTypes:
      snapshot === null || snapshot === undefined
        ? parts.currentTrip.personTypes
        : resolvePersonTypes(snapshot, null),
    persons: parts.persons,
    personExtras: parts.personExtras,
    assignedPilgrimIds: parts.assignedPilgrimIds,
  };
}
