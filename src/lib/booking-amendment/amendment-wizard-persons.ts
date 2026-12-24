import { dutchText } from '@/lib/i18n/dutch-text';

import { extraKey, type WizardState } from './amendment-wizard-state';

import type {
  AmendmentOptionPerson,
  AmendmentOptions,
} from '@/lib/services/booking/amendment/amendment-options';

/**
 * Card #646: the persons of the booking as the wizard sees them after its
 * changes, and what each of them holds (room type, extras quantities).
 */

export interface WizardContext {
  version: number;
  /** Options of the booking's current trip (persons, extras, trips). */
  base: AmendmentOptions;
  /** Options of the chosen target trip; null while loading or without trip change. */
  target: AmendmentOptions | null;
  /** Name shown for a person without a first and last name; Dutch when the screen gives none. */
  unknownName?: string;
}

// Card #703: the Dutch default comes from the catalog; the wizard passes its own language's label.
export const UNKNOWN_PERSON_NAME = dutchText('bookings.amend')('unknownName');

export interface WizardPerson {
  key: string;
  bookingPilgrimId: string | null;
  clientRef: string | null;
  name: string;
  email: string | null;
  roomPlaces: number;
  isNew: boolean;
}

const DEFAULT_ROOM_PLACES = 1;

/** The trip offer the steps show: the target trip on a trip change, else the current one. */
export function activeOffer(state: WizardState, context: WizardContext): AmendmentOptions {
  return state.tripId && context.target ? context.target : context.base;
}

export function fullName(
  first: string | null,
  last: string | null,
  unknownName: string = UNKNOWN_PERSON_NAME,
): string {
  return [first, last].filter(Boolean).join(' ').trim() || unknownName;
}

export function mainBookerId(base: AmendmentOptions): string | null {
  return base.persons.find((person) => person.type === 'main')?.booking_pilgrim_id ?? null;
}

/** The main booker is removed or replaced: the wizard needs a new main booker. */
export function mainBookerMustChange(state: WizardState, base: AmendmentOptions): boolean {
  const id = mainBookerId(base);
  return Boolean(id && (state.removed[id] || state.replaced[id]));
}

function existingPerson(
  state: WizardState,
  person: AmendmentOptionPerson,
  unknownName?: string,
): WizardPerson {
  const replacement = state.replaced[person.booking_pilgrim_id];
  const source = replacement ?? person;
  return {
    key: person.booking_pilgrim_id,
    bookingPilgrimId: person.booking_pilgrim_id,
    clientRef: null,
    name: fullName(source.first_name, source.last_name, unknownName),
    email: source.email?.trim() || null,
    roomPlaces: person.room_places,
    isNew: false,
  };
}

function addedRoomPlaces(label: string, offer: AmendmentOptions): number {
  const type = offer.person_types.find((item) => item.name === label || item.label === label);
  return type?.room_places ?? DEFAULT_ROOM_PLACES;
}

/** Persons after the change, in booking order, added persons last. */
export function remainingPersons(state: WizardState, context: WizardContext): WizardPerson[] {
  const offer = activeOffer(state, context);
  const existing = context.base.persons
    .filter((person) => !state.removed[person.booking_pilgrim_id])
    .map((person) => existingPerson(state, person, context.unknownName));
  const added = state.added.map((person) => ({
    key: person.client_ref,
    bookingPilgrimId: null,
    clientRef: person.client_ref,
    name: fullName(person.first_name, person.last_name, context.unknownName),
    email: person.email.trim() || null,
    roomPlaces: addedRoomPlaces(person.person_type_label, offer),
    isNew: true,
  }));
  return [...existing, ...added];
}

/** Room type the person holds after the change (null = still to choose). */
export function effectiveRoom(
  state: WizardState,
  context: WizardContext,
  person: WizardPerson,
): string | null {
  const chosen = state.rooms[person.key];
  if (chosen || person.isNew || state.tripId) {
    return chosen ?? null;
  }
  const booked = context.base.persons.find((item) => item.booking_pilgrim_id === person.key);
  return booked?.room_type_count_id ?? null;
}

/**
 * #650: the price per person to show for `roomTypeId`. An existing person who keeps
 * their booked room type (same trip) keeps the booking-time price; everyone else
 * sees the current price. The server prices it the same way (amendment-rooms.ts).
 */
export function roomPriceFor(
  { state, context, person }: { state: WizardState; context: WizardContext; person: WizardPerson },
  roomType: { id: string; price_per_person: number },
): number {
  const booked = context.base.persons.find((item) => item.booking_pilgrim_id === person.key);
  const keepsBookedRoom =
    !person.isNew && !state.tripId && booked?.room_type_count_id === roomType.id;
  if (keepsBookedRoom && booked?.room_unit_price != null) {
    return booked.room_unit_price;
  }
  return Number(roomType.price_per_person) || 0;
}

function heldQuantity(base: AmendmentOptions, ownerKey: string | null, code: string): number {
  return base.extras_held
    .filter((item) => item.booking_pilgrim_id === ownerKey && item.extra_code === code)
    .reduce((total, item) => total + item.quantity, 0);
}

/**
 * Card #795: the maximum per person of an extra, as the server prices it: what
 * the booking recorded for an extra it holds, else the trip's maximum today.
 */
export function extraMaxPerPerson(
  state: WizardState,
  context: WizardContext,
  code: string,
): number | null | undefined {
  const held = state.tripId
    ? []
    : context.base.extras_held.filter((item) => item.extra_code === code);
  if (held.length > 0) {
    return held.find((item) => item.max_per_person !== undefined)?.max_per_person;
  }
  return activeOffer(state, context).extras.find((extra) => extra.code === code)?.max_per_person;
}

/** What the owner holds before the organizer edits it: booked + extras moved onto it. */
export function baselineExtraQuantity(
  state: WizardState,
  base: AmendmentOptions,
  owner: { ownerKey: string | null; code: string },
): number {
  const moved = Object.entries(state.removed)
    .filter(([, choice]) => choice.extras === 'reassign' && choice.reassign_to === owner.ownerKey)
    .reduce((total, [id]) => total + heldQuantity(base, id, owner.code), 0);
  return heldQuantity(base, owner.ownerKey, owner.code) + (owner.ownerKey ? moved : 0);
}

export function effectiveExtraQuantity(
  state: WizardState,
  base: AmendmentOptions,
  owner: { ownerKey: string | null; code: string },
): number {
  const chosen = state.extras[extraKey(owner.ownerKey, owner.code)];
  return chosen ?? baselineExtraQuantity(state, base, owner);
}
