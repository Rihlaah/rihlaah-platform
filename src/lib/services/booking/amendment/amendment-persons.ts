import { allocateBookedRooms } from './amendment-booked-rooms';
import { newPersonKey, type PricingContext } from './amendment-context';
import { findPersonType, personDisplayName } from './amendment-person-types';

import type { AmendmentAdd, AmendmentReplace } from './amendment-request.schema';
import type {
  AmendmentIssue,
  AmendmentPerson,
  BookingPersonRow,
  PersonRoom,
} from './amendment-types';

// A booking_pilgrims row without a label was priced as an adult (booking-line-builder).
const DEFAULT_PERSON_TYPE_NAME = 'Volwassenen';
const DEFAULT_ROOM_PLACES = 1;

export interface PersonsResult {
  persons: AmendmentPerson[];
  removed: AmendmentPerson[];
  mainBookerKey: string | null;
  errors: AmendmentIssue[];
}

function labelOf(row: BookingPersonRow): string {
  return row.person_type_label || DEFAULT_PERSON_TYPE_NAME;
}

function existingPerson(
  row: BookingPersonRow,
  context: PricingContext,
  oldRoom: PersonRoom | null,
): AmendmentPerson {
  const config = context.tripChanged ? context.offer.personTypes : context.booking.personTypes;
  const personType = findPersonType(config, labelOf(row));
  return {
    key: row.id,
    bookingPilgrimId: row.id,
    clientRef: null,
    name: personDisplayName(row.first_name, row.last_name),
    email: row.email,
    pilgrimId: row.pilgrim_id,
    personTypeName: personType?.name ?? labelOf(row),
    bookingPersonTypes: !context.tripChanged,
    roomPlaces: personType?.room_places ?? DEFAULT_ROOM_PLACES,
    oldRoom,
    room: null,
  };
}

function addedPerson(add: AmendmentAdd, context: PricingContext): AmendmentPerson {
  const personType = findPersonType(context.offer.personTypes, add.person_type_label);
  return {
    key: newPersonKey(add.client_ref),
    bookingPilgrimId: null,
    clientRef: add.client_ref,
    name: personDisplayName(add.first_name, add.last_name),
    email: add.email ?? null,
    pilgrimId: null,
    personTypeName: personType?.name ?? add.person_type_label,
    bookingPersonTypes: false,
    roomPlaces: personType?.room_places ?? DEFAULT_ROOM_PLACES,
    oldRoom: null,
    room: null,
  };
}

function applyReplacement(person: AmendmentPerson, replace: AmendmentReplace): AmendmentPerson {
  return {
    ...person,
    name: personDisplayName(replace.first_name, replace.last_name),
    email: replace.email ?? null,
  };
}

function unknownTypeNames(context: PricingContext): string[] {
  const config = context.offer.personTypes;
  const adds = context.request.add.filter((add) => !findPersonType(config, add.person_type_label));
  const existing = context.tripChanged
    ? context.booking.persons.filter((row) => !findPersonType(config, labelOf(row)))
    : [];
  return [
    ...adds.map((add) => personDisplayName(add.first_name, add.last_name)),
    ...existing.map((row) => personDisplayName(row.first_name, row.last_name)),
  ];
}

function duplicatesIn(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

function referenceErrors(context: PricingContext): AmendmentIssue[] {
  const existingIds = new Set(context.booking.persons.map((row) => row.id));
  const referenced = [
    ...context.request.remove.map((item) => item.booking_pilgrim_id),
    ...context.request.replace.map((item) => item.booking_pilgrim_id),
  ];
  const errors: AmendmentIssue[] = [];
  if (referenced.some((id) => !existingIds.has(id))) {
    errors.push({ code: 'PERSON_NOT_IN_BOOKING' });
  }
  const clientRefs = context.request.add.map((add) => add.client_ref);
  if (duplicatesIn(referenced).length > 0 || duplicatesIn(clientRefs).length > 0) {
    errors.push({ code: 'DUPLICATE_PERSON_CHANGE' });
  }
  return errors;
}

function personErrors(context: PricingContext): AmendmentIssue[] {
  const unknownTypes = unknownTypeNames(context);
  const typeErrors =
    unknownTypes.length > 0 ? [{ code: 'PERSON_TYPE_UNKNOWN', persons: unknownTypes }] : [];
  return [...referenceErrors(context), ...typeErrors];
}

function resolveMainBookerKey(context: PricingContext): string | null {
  const requested = context.request.main_booker;
  if (requested) {
    const isExisting = context.booking.persons.some((row) => row.id === requested);
    return isExisting ? requested : newPersonKey(requested);
  }
  return context.booking.persons.find((row) => row.type === 'main')?.id ?? null;
}

/** Step 2a: the persons after add / remove / replace, in booking order. */
export function buildAmendmentPersons(context: PricingContext): PersonsResult {
  const bookedRooms = allocateBookedRooms(context.booking);
  const removedIds = new Set(context.request.remove.map((item) => item.booking_pilgrim_id));
  const replacements = new Map(
    context.request.replace.map((item) => [item.booking_pilgrim_id, item] as const),
  );
  const existing = context.booking.persons.map((row) =>
    existingPerson(row, context, bookedRooms.get(row.id) ?? null),
  );
  const remaining = existing
    .filter((person) => !removedIds.has(person.key))
    .map((person) => {
      const replace = replacements.get(person.key);
      return replace ? applyReplacement(person, replace) : person;
    });
  return {
    persons: [...remaining, ...context.request.add.map((add) => addedPerson(add, context))],
    removed: existing.filter((person) => removedIds.has(person.key)),
    mainBookerKey: resolveMainBookerKey(context),
    errors: personErrors(context),
  };
}
