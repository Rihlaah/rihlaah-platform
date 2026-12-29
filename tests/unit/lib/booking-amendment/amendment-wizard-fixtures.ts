/* eslint-disable no-magic-numbers -- test-plan amounts and ids are the fixtures */
import {
  initialWizardState,
  type WizardAction,
  wizardReducer,
  type WizardState,
} from '@/lib/booking-amendment/amendment-wizard-state';

import type { WizardContext } from '@/lib/booking-amendment/amendment-wizard-persons';
import type {
  AmendmentOptionExtra,
  AmendmentOptionPerson,
  AmendmentOptions,
} from '@/lib/services/booking/amendment/amendment-options';

// Testplan "Boeking wijzigen" (Deel 1): the same room types and extras on T1 and T2.

export function uuid(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

export const TRIP1 = uuid(1);
export const TRIP2 = uuid(2);
export const ROOMS = {
  t1: { four: uuid(11), three: uuid(12), two: uuid(13), one: uuid(14) },
  t2: { four: uuid(21), three: uuid(22), two: uuid(23), one: uuid(24) },
};
export const BAGGAGE = 'BAGGAGE23';
export const TRANSFER = 'TRANSFER';

type RoomIds = typeof ROOMS.t1;

function roomTypes(ids: RoomIds) {
  return [
    { id: ids.four, room_type: '4-persoonskamer', price_per_person: 1200 },
    { id: ids.three, room_type: '3-persoonskamer', price_per_person: 1350 },
    { id: ids.two, room_type: '2-persoonskamer', price_per_person: 1600 },
    { id: ids.one, room_type: '1-persoonskamer', price_per_person: 2000 },
  ];
}

function trip(id: string) {
  return id === TRIP1
    ? { id, name: 'Testreis wijzigen', start_date: '2027-01-29', end_date: '2027-02-12' }
    : { id, name: 'Testreis vertrek', start_date: '2026-12-30', end_date: '2027-01-13' };
}

export function person(
  n: number,
  name: [string, string],
  overrides: Partial<AmendmentOptionPerson> = {},
): AmendmentOptionPerson {
  return {
    booking_pilgrim_id: uuid(100 + n),
    first_name: name[0],
    last_name: name[1],
    email: null,
    type: 'additional',
    person_type_label: 'Volwassenen',
    room_places: 1,
    room_type_count_id: ROOMS.t1.two,
    room_type: '2-persoonskamer',
    room_unit_price: 1500,
    ...overrides,
  };
}

export function baggage(owner: string | null, quantity: number): AmendmentOptionExtra {
  return {
    booking_pilgrim_id: owner,
    extra_code: BAGGAGE,
    name: 'Extra bagage 23 kg',
    price_type: 'per_person',
    quantity,
  };
}

export function options(input: {
  persons: AmendmentOptionPerson[];
  extras?: AmendmentOptionExtra[];
  discountCode?: string | null;
  offerTrip?: string;
  bookingStatus?: string;
}): AmendmentOptions {
  const offerTrip = input.offerTrip ?? TRIP1;
  return {
    version: 7,
    booking_status: input.bookingStatus ?? 'confirmed',
    current_trip: trip(TRIP1),
    offer_trip: trip(offerTrip),
    trips: [trip(TRIP2)],
    room_types: roomTypes(offerTrip === TRIP1 ? ROOMS.t1 : ROOMS.t2),
    extras: [
      { code: BAGGAGE, name: 'Extra bagage 23 kg', price_type: 'per_person', unit_price: 90 },
      { code: TRANSFER, name: 'Luchthaventransfer', price_type: 'per_booking', unit_price: 100 },
    ],
    person_types: [
      { name: 'Volwassenen', label: 'Volwassene', room_places: 1 },
      { name: "Baby's", label: 'Baby', room_places: 0 },
    ],
    persons: input.persons,
    extras_held: input.extras ?? [],
    discount_code: input.discountCode ?? null,
    room_type_suggestions: [],
  };
}

export function context(base: AmendmentOptions, target: AmendmentOptions | null = null) {
  return { version: 7, base, target } satisfies WizardContext;
}

export function run(...actions: WizardAction[]): WizardState {
  return actions.reduce(wizardReducer, initialWizardState());
}

export function adult(
  name: [string, string],
  gender: 'male' | 'female',
  dateOfBirth: string,
  email = '',
) {
  return {
    first_name: name[0],
    last_name: name[1],
    gender,
    date_of_birth: dateOfBirth,
    email,
    person_type_label: 'Volwassenen',
  };
}

/** The request with everything empty, as the builder emits it. */
export const EMPTY_REQUEST = {
  expected_version: 7,
  trip_change: null,
  add: [],
  remove: [],
  replace: [],
  main_booker: null,
  room_changes: [],
  extras_changes: [],
  discount: { action: 'keep', code: null },
};
