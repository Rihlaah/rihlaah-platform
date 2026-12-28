/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import { amendmentRequestSchema } from '@/lib/services/booking/amendment/amendment-request.schema';

import type { AmendmentRequest } from '@/lib/services/booking/amendment/amendment-request.schema';
import type {
  AmendmentBooking,
  AmendmentChanges,
  BookingPersonRow,
  ExtraOffer,
  ExtrasSelectionLine,
  PersonExtraRow,
  RoomSelectionLine,
  TripOffer,
} from '@/lib/services/booking/amendment/amendment-types';
import type { PersonTypeConfig } from '@/lib/types/person-type';
import type { BookingBalance } from '@/lib/utils/booking-balance-summary';

// Testplan "Boeking wijzigen", Deel 1: rooms, extras and person types are the
// same on T1, T1-M and T2. "Current" prices are those after the price change.

export function uuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

export const IDS = {
  trip1: uuid(1),
  trip2: uuid(2),
  org: uuid(3),
  booking: uuid(4),
  t1: { four: uuid(11), three: uuid(12), two: uuid(13), one: uuid(14) },
  t2: { four: uuid(21), three: uuid(22), two: uuid(23), one: uuid(24) },
};

export const PERSON_TYPES: PersonTypeConfig[] = [
  {
    name: 'Volwassenen',
    label_singular: 'Volwassene',
    active: true,
    price_rule: { kind: 'none' },
    room_places: 1,
  },
  {
    name: "Baby's",
    label_singular: 'Baby',
    active: true,
    price_rule: { kind: 'none' },
    room_places: 0,
  },
];

export const BAGGAGE = 'BAGGAGE23';
export const TRANSFER = 'TRANSFER';

const CURRENT_EXTRAS: ExtraOffer[] = [
  { code: BAGGAGE, name: 'Extra bagage 23 kg', price_type: 'per_person', unit_price: 90 },
  { code: TRANSFER, name: 'Luchthaventransfer', price_type: 'per_booking', unit_price: 100 },
];

type RoomIds = typeof IDS.t1;

function roomTypes(ids: RoomIds) {
  return [
    { id: ids.four, room_type: '4-persoonskamer', price_per_person: 1200 },
    { id: ids.three, room_type: '3-persoonskamer', price_per_person: 1350 },
    { id: ids.two, room_type: '2-persoonskamer', price_per_person: 1600 },
    { id: ids.one, room_type: '1-persoonskamer', price_per_person: 2000 },
  ];
}

export function tripOffer(trip: 'T1' | 'T2', overrides: { extras?: ExtraOffer[] } = {}): TripOffer {
  const isT1 = trip === 'T1';
  return {
    trip: {
      id: isT1 ? IDS.trip1 : IDS.trip2,
      name: isT1 ? 'Testreis wijzigen' : 'Testreis vertrek',
      start_date: isT1 ? '2027-01-29' : '2026-12-30',
      end_date: isT1 ? '2027-02-12' : '2027-01-13',
      status: 'active',
    },
    roomTypes: roomTypes(isT1 ? IDS.t1 : IDS.t2),
    extras: overrides.extras ?? CURRENT_EXTRAS,
    personTypes: PERSON_TYPES,
  };
}

export function room(
  id: string,
  label: string,
  quantity: number,
  unitPrice: number,
): RoomSelectionLine {
  return {
    room_type_count_id: id,
    room_type: label,
    room_type_label: label,
    quantity,
    occupancy: quantity,
    unit_price_per_person: unitPrice,
  };
}

export function extraLine(
  code: string,
  quantity: number,
  unitPrice: number,
  priceType = 'per_person',
): ExtrasSelectionLine {
  return {
    extra_code: code,
    name: code === BAGGAGE ? 'Extra bagage 23 kg' : 'Luchthaventransfer',
    unit_price: unitPrice,
    price_type: priceType,
    quantity,
    total_price: priceType === 'per_booking' ? unitPrice : unitPrice * quantity,
  };
}

export function person(
  n: number,
  name: [string, string],
  options: Partial<BookingPersonRow> = {},
): BookingPersonRow {
  return {
    id: uuid(100 + n),
    type: 'additional',
    first_name: name[0],
    last_name: name[1],
    email: null,
    person_type_label: 'Volwassenen',
    preferred_roomtype: null,
    pilgrim_id: uuid(200 + n),
    ...options,
  };
}

export function personExtra(
  bookingPilgrimId: string,
  quantity: number,
  unitPrice: number | null = null,
): PersonExtraRow {
  return {
    booking_pilgrim_id: bookingPilgrimId,
    extra_code: BAGGAGE,
    quantity,
    unit_price: unitPrice,
  };
}

export function booking(overrides: Partial<AmendmentBooking>): AmendmentBooking {
  return {
    id: IDS.booking,
    organizationId: IDS.org,
    tripId: IDS.trip1,
    version: 7,
    totalAmount: 0,
    depositAmount: null,
    discountAmount: 0,
    discountCode: null,
    discountSnapshot: null,
    amendmentFeesAmount: 0,
    roomSelection: [],
    extrasSelection: [],
    personTypes: PERSON_TYPES,
    persons: [],
    personExtras: [],
    assignedPilgrimIds: [],
    ...overrides,
  };
}

export function request(body: Record<string, unknown>): AmendmentRequest {
  return amendmentRequestSchema.parse({ expected_version: 7, ...body });
}

export function changes(
  body: Record<string, unknown>,
  options: Partial<Omit<AmendmentChanges, 'request'>> = {},
): AmendmentChanges {
  return {
    request: request(body),
    currentTrip: tripOffer('T1'),
    targetTrip: null,
    discountAppliesToTargetTrip: true,
    ...options,
  };
}

export function balance(totalAmount: number, netPaid: number): BookingBalance {
  return {
    total_amount: totalAmount,
    received: netPaid,
    refunded: 0,
    refund_pending: 0,
    net_paid: netPaid,
    balance: totalAmount - netPaid,
  };
}

export function newAdult(clientRef: string, name: [string, string], email: string | null = null) {
  return {
    client_ref: clientRef,
    first_name: name[0],
    last_name: name[1],
    gender: 'male',
    date_of_birth: '2001-01-20',
    person_type_label: 'Volwassene',
    email,
  };
}
