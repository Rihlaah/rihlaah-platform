import { blendedUnitPrice, holdingQuantity } from './amendment-extra-holdings';
import { roundMoney, toCents } from './amendment-money';
import { amendmentNewTotal } from './amendment-pricer';

import type { AmendmentDiscountAction } from './amendment-request.schema';
import type {
  AmendmentPerson,
  AmendmentPricing,
  ExtraHolding,
  ExtrasSelectionLine,
  RoomSelectionLine,
} from './amendment-types';

/**
 * `p_amendment` of `public.rpc_apply_booking_amendment` (card #642 + B16/B18).
 * Prices are euros. Persons are addressed by booking_pilgrim_id, added persons
 * by client_ref.
 */
export interface AmendmentRpcExtra {
  extra_code: string;
  quantity: number;
  unit_price: number;
}

export interface AmendmentRpcAdd {
  client_ref: string;
  first_name: string;
  last_name: string;
  gender: 'male' | 'female';
  date_of_birth: string;
  person_type_label: string;
  email: string | null;
  auth_user_id: string | null;
  room_type_count_id: string | null;
  unit_price_per_person: number | null;
  extras: AmendmentRpcExtra[];
}

export interface AmendmentRpcRemove {
  booking_pilgrim_id: string;
  extras: 'drop' | 'reassign';
  reassign_to: string | null;
}

export interface AmendmentRpcReplace {
  booking_pilgrim_id: string;
  first_name: string;
  last_name: string;
  gender: 'male' | 'female';
  date_of_birth: string;
  email: string | null;
  auth_user_id: string | null;
}

export interface AmendmentRpcRoomChange {
  booking_pilgrim_id: string;
  room_type_count_id: string;
  unit_price_per_person: number;
}

/** booking_pilgrim_id null = booking-level quantity, not assigned to a person. */
export interface AmendmentRpcExtrasChange extends AmendmentRpcExtra {
  booking_pilgrim_id: string | null;
}

export interface AmendmentRpcAmounts {
  rooms_amount: number;
  persons_amount: number;
  persons_discount_amount: number;
  extras_amount: number;
  discount_amount: number;
  total_amount: number;
}

export interface AmendmentRpcPayload {
  amendment_id: string;
  booking_id: string;
  expected_version: number;
  actor_auth_user_id: string;
  trip_change: { to_trip_id: string } | null;
  add: AmendmentRpcAdd[];
  remove: AmendmentRpcRemove[];
  replace: AmendmentRpcReplace[];
  main_booker: string | null;
  room_changes: AmendmentRpcRoomChange[];
  extras_changes: AmendmentRpcExtrasChange[];
  discount: { action: AmendmentDiscountAction; code: string | null };
  retained_amount: number;
  amounts: AmendmentRpcAmounts;
  room_selection: RoomSelectionLine[];
  extras_selection: ExtrasSelectionLine[];
  travelers_selection: Record<string, number>;
}

export interface AmendmentPayloadInput {
  amendmentId: string;
  actorAuthUserId: string;
  /** Fee kept from the credit in the wizard (D1), euros; 0 when none. */
  retainedAmount: number;
  /** auth user per added (client_ref) or replacing (booking_pilgrim_id) person. */
  authUserIds: Record<string, string | null>;
}

export class AmendmentNotPriceableError extends Error {
  constructor(public readonly codes: string[]) {
    super(`Amendment cannot be applied: ${codes.join(', ') || 'discount pending'}`);
    this.name = 'AmendmentNotPriceableError';
  }
}

function toRpcExtra(holding: ExtraHolding): AmendmentRpcExtra {
  return {
    extra_code: holding.extraCode,
    quantity: holdingQuantity(holding),
    unit_price: blendedUnitPrice(holding),
  };
}

function holdingsOf(pricing: AmendmentPricing, ownerKey: string | null): ExtraHolding[] {
  return pricing.extraHoldings.filter((holding) => holding.ownerKey === ownerKey);
}

function addedRoomAndExtras(pricing: AmendmentPricing, person: AmendmentPerson | undefined) {
  if (!person) {
    return { room_type_count_id: null, unit_price_per_person: null, extras: [] };
  }
  return {
    room_type_count_id: person.room?.roomTypeCountId ?? null,
    unit_price_per_person: person.room?.unitPrice ?? null,
    extras: holdingsOf(pricing, person.key).map(toRpcExtra),
  };
}

function addedPersons(pricing: AmendmentPricing, input: AmendmentPayloadInput): AmendmentRpcAdd[] {
  return pricing.request.add.map((add) => {
    const person = pricing.persons.find((item) => item.clientRef === add.client_ref);
    return {
      client_ref: add.client_ref,
      first_name: add.first_name,
      last_name: add.last_name,
      gender: add.gender,
      date_of_birth: add.date_of_birth,
      person_type_label: person?.personTypeName ?? add.person_type_label,
      email: add.email ?? null,
      auth_user_id: input.authUserIds[add.client_ref] ?? null,
      ...addedRoomAndExtras(pricing, person),
    };
  });
}

function replacedPersons(pricing: AmendmentPricing, input: AmendmentPayloadInput) {
  return pricing.request.replace.map((replace) => ({
    booking_pilgrim_id: replace.booking_pilgrim_id,
    first_name: replace.first_name,
    last_name: replace.last_name,
    gender: replace.gender,
    date_of_birth: replace.date_of_birth,
    email: replace.email ?? null,
    auth_user_id: input.authUserIds[replace.booking_pilgrim_id] ?? null,
  }));
}

function roomMoves(person: AmendmentPerson, tripChanged: boolean): boolean {
  if (!person.room) {
    return false;
  }
  const old = person.oldRoom;
  return (
    tripChanged ||
    old?.roomTypeCountId !== person.room.roomTypeCountId ||
    toCents(old.unitPrice) !== toCents(person.room.unitPrice)
  );
}

function roomChanges(pricing: AmendmentPricing): AmendmentRpcRoomChange[] {
  return pricing.persons
    .filter((person) => person.bookingPilgrimId && roomMoves(person, pricing.newTrip !== null))
    .map((person) => ({
      booking_pilgrim_id: person.bookingPilgrimId as string,
      room_type_count_id: person.room?.roomTypeCountId as string,
      unit_price_per_person: person.room?.unitPrice as number,
    }));
}

function droppedCodes(pricing: AmendmentPricing, person: AmendmentPerson, held: string[]) {
  const before = pricing.oldExtraHoldings
    .filter((holding) => holding.ownerKey === person.key)
    .map((holding) => holding.extraCode);
  return [...new Set(before)].filter((code) => !held.includes(code));
}

function zeroEntry(bookingPilgrimId: string, code: string): AmendmentRpcExtrasChange {
  return { booking_pilgrim_id: bookingPilgrimId, extra_code: code, quantity: 0, unit_price: 0 };
}

/**
 * Final per-person state of every remaining existing person (set semantics:
 * quantity + unit price per row, B16), quantity 0 where a code goes away, and
 * the booking-level pool as `booking_pilgrim_id: null` entries.
 */
function extrasChanges(pricing: AmendmentPricing): AmendmentRpcExtrasChange[] {
  const existing = pricing.persons.filter((person) => person.bookingPilgrimId);
  const personEntries = existing.flatMap((person) => {
    const held = holdingsOf(pricing, person.key);
    const zeroed = droppedCodes(
      pricing,
      person,
      held.map((holding) => holding.extraCode),
    );
    return [
      ...held.map((holding) => ({ booking_pilgrim_id: person.key, ...toRpcExtra(holding) })),
      ...zeroed.map((code) => zeroEntry(person.key, code)),
    ];
  });
  const poolEntries = holdingsOf(pricing, null).flatMap((holding) =>
    holding.chunks.map((chunk) => ({
      booking_pilgrim_id: null,
      extra_code: holding.extraCode,
      quantity: chunk.quantity,
      unit_price: chunk.unitPrice,
    })),
  );
  return [...personEntries, ...poolEntries];
}

function rpcAmounts(pricing: AmendmentPricing, retainedAmount: number): AmendmentRpcAmounts {
  return {
    rooms_amount: pricing.amounts.roomsAmount,
    persons_amount: pricing.amounts.personsAmount,
    persons_discount_amount: pricing.amounts.personsDiscountAmount,
    extras_amount: pricing.amounts.extrasAmount,
    discount_amount: pricing.discount.amount,
    total_amount: roundMoney(amendmentNewTotal(pricing) + retainedAmount),
  };
}

function assertPriceable(pricing: AmendmentPricing): void {
  if (pricing.errors.length > 0 || pricing.discount.pending) {
    throw new AmendmentNotPriceableError(pricing.errors.map((issue) => issue.code));
  }
}

function personsPart(pricing: AmendmentPricing, input: AmendmentPayloadInput) {
  return {
    add: addedPersons(pricing, input),
    remove: pricing.request.remove.map((item) => ({
      booking_pilgrim_id: item.booking_pilgrim_id,
      extras: item.extras,
      reassign_to: item.extras === 'reassign' ? (item.reassign_to ?? null) : null,
    })),
    replace: replacedPersons(pricing, input),
    main_booker: pricing.request.main_booker ?? null,
  };
}

/**
 * Turns a pricing into the `p_amendment` payload (ticket 14 calls this).
 * `amounts.total_amount` = gross − discount + existing amendment fees +
 * `retained_amount` (D1 / B18). Refuses a pricing with errors or a pending code.
 */
export function buildAmendmentPayload(
  pricing: AmendmentPricing,
  input: AmendmentPayloadInput,
): AmendmentRpcPayload {
  assertPriceable(pricing);
  const retainedAmount = roundMoney(Math.max(input.retainedAmount, 0));
  return {
    amendment_id: input.amendmentId,
    booking_id: pricing.bookingId,
    expected_version: pricing.expectedVersion,
    actor_auth_user_id: input.actorAuthUserId,
    trip_change: pricing.newTrip ? { to_trip_id: pricing.newTrip.id } : null,
    ...personsPart(pricing, input),
    room_changes: roomChanges(pricing),
    extras_changes: extrasChanges(pricing),
    discount: { action: pricing.request.discount.action, code: pricing.discount.code },
    retained_amount: retainedAmount,
    amounts: rpcAmounts(pricing, retainedAmount),
    room_selection: pricing.roomSelection,
    extras_selection: pricing.extrasSelection,
    travelers_selection: pricing.travelersSelection,
  };
}
