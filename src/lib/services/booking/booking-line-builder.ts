import { dutchText } from '@/lib/i18n/dutch-text';
import { personTypeByName } from '@/lib/services/booking/pricing/person-type-lookup';
import {
  claimRoomPlaces,
  roomLineCapacities,
  type RoomLineCapacity,
  roomLineMatchesLabel,
} from '@/lib/services/booking/room-place-allocation';
import { resolvePersonTypes } from '@/lib/types/person-type';

import type { Translate } from '@/lib/i18n/translate';
import type { PersonTypeConfig } from '@/lib/types/person-type';

/**
 * Shared booking-line builder (Card #240, slice P3).
 *
 * Five call sites independently grouped `booking_pilgrims` rows by
 * (person-type label, assigned room), singularized the label with a
 * hardcoded Dutch map (`Volwassenen` → `Volwassene`, `Kinderen` → `Kind`,
 * else strip a trailing "en"), and detected babies with a substring test on
 * the label to emit a free roomless line. This module
 * replaces all five with one pure builder driven by the resolved
 * `PersonTypeConfig[]` (see `src/lib/types/person-type.ts`) instead of
 * string heuristics — see
 * `docs/tickets/CARD_240_PERSON_TYPE_PRICING_PLAN.md` §3.2 and §5.
 */

export type BookingLineKind = 'room' | 'roomless' | 'fixed' | 'discount';

export interface BookingLine {
  kind: BookingLineKind;
  label: string;
  roomType: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface BookingLinePilgrim {
  person_type_label: string | null;
  preferred_roomtype: string | null;
}

export interface BookingLineRoomSelectionItem {
  room_type_label: string;
  room_type?: string | null;
  unit_price_per_person: number;
  /** Room places on this line (amended bookings); absent on legacy rows. */
  quantity?: number | null;
}

export interface BuildBookingLinesInput {
  pilgrims: BookingLinePilgrim[];
  roomSelection: BookingLineRoomSelectionItem[];
  personTypes: PersonTypeConfig[];
  /** Wording of the generated lines (namespace bookings.lines); Dutch by default. */
  translate?: Translate;
}

// A traveler with no recognizable person-type label priced as an adult
// today (the un-singularized default every one of the five copies used).
const DEFAULT_UNLABELED_PERSON_TYPE_NAME = 'Volwassenen';
// An unrecognized person type takes one room place (roomPlacesFor baseline).
const DEFAULT_ROOM_PLACES = 1;

interface LineGroup {
  label: string;
  roomType: string | null;
  quantity: number;
  unitPrice: number;
}

interface GroupContribution {
  key: string;
  label: string;
  roomType: string | null;
  unitPrice: number;
}

interface PersonTypeMatch {
  personType: PersonTypeConfig | undefined;
  singularLabel: string;
}

interface LineGroupAccumulators {
  roomGroups: Map<string, LineGroup>;
  fixedGroups: Map<string, LineGroup>;
  roomlessGroups: Map<string, LineGroup>;
  discountGroups: Map<string, LineGroup>;
  roomCapacities: RoomLineCapacity<BookingLineRoomSelectionItem>[];
  roomSelection: BookingLineRoomSelectionItem[];
  translate: Translate;
}

function createAccumulators(
  translate: Translate,
  roomSelection: BookingLineRoomSelectionItem[],
): LineGroupAccumulators {
  return {
    translate,
    roomSelection,
    roomCapacities: roomLineCapacities(roomSelection),
    roomGroups: new Map(),
    fixedGroups: new Map(),
    roomlessGroups: new Map(),
    discountGroups: new Map(),
  };
}

function addToGroup(groups: Map<string, LineGroup>, contribution: GroupContribution): void {
  const existing = groups.get(contribution.key);
  if (existing) {
    existing.quantity += 1;
    return;
  }
  groups.set(contribution.key, {
    label: contribution.label,
    roomType: contribution.roomType,
    quantity: 1,
    unitPrice: contribution.unitPrice,
  });
}

// Singular label = the type's `label_singular` (or `name`); an unknown
// label falls back to itself, verbatim — no hardcoded singularization
// table anywhere in this module.
function matchPersonType(personTypes: PersonTypeConfig[], rawLabel: string): PersonTypeMatch {
  const personType = personTypeByName(personTypes, rawLabel);
  const singularLabel = personType?.label_singular ?? personType?.name ?? rawLabel;
  return { personType, singularLabel };
}

// Claim the person's places on a line with remaining quantity (card #650: an
// amended booking holds one line per room type and price). No line with room
// left (legacy rows store no quantity) → the first line with the label, as
// before; no line with the label at all → 0.
function roomUnitPrice(accumulators: LineGroupAccumulators, roomType: string, places: number) {
  const line =
    claimRoomPlaces(accumulators.roomCapacities, places, roomType) ??
    accumulators.roomSelection.find((room) => roomLineMatchesLabel(room, roomType));
  return Number(line?.unit_price_per_person) || 0;
}

function accumulateRoomDiscount(params: {
  accumulators: LineGroupAccumulators;
  match: PersonTypeMatch;
}): void {
  const rule = params.match.personType?.price_rule;
  if (rule?.kind !== 'discount') {
    return;
  }
  addToGroup(params.accumulators.discountGroups, {
    key: params.match.singularLabel,
    label: params.accumulators.translate('discount', { label: params.match.singularLabel }),
    roomType: null,
    unitPrice: -rule.amount,
  });
}

function accumulateRoomedPilgrim(params: {
  accumulators: LineGroupAccumulators;
  match: PersonTypeMatch;
  roomType: string;
}): void {
  const { accumulators, match, roomType } = params;
  const places = match.personType?.room_places ?? DEFAULT_ROOM_PLACES;
  const unitPrice = roomUnitPrice(accumulators, roomType, places);
  addToGroup(accumulators.roomGroups, {
    key: `${match.singularLabel}|${roomType}|${unitPrice}`,
    label: match.singularLabel,
    roomType,
    unitPrice,
  });
  accumulateRoomDiscount({ accumulators, match });
}

function accumulateRoomlessPilgrim(params: {
  accumulators: LineGroupAccumulators;
  match: PersonTypeMatch;
}): void {
  const { accumulators, match } = params;
  const rule = match.personType?.price_rule;

  if (rule?.kind === 'fixed') {
    addToGroup(accumulators.fixedGroups, {
      key: match.singularLabel,
      label: match.singularLabel,
      roomType: null,
      unitPrice: rule.amount,
    });
    return;
  }

  addToGroup(accumulators.roomlessGroups, {
    key: match.singularLabel,
    label: accumulators.translate('sharesParentsRoom', { label: match.singularLabel }),
    roomType: null,
    unitPrice: 0,
  });
}

function accumulatePilgrim(params: {
  accumulators: LineGroupAccumulators;
  pilgrim: BookingLinePilgrim;
  personTypes: PersonTypeConfig[];
}): void {
  const { accumulators, pilgrim, personTypes } = params;
  const rawLabel = pilgrim.person_type_label || DEFAULT_UNLABELED_PERSON_TYPE_NAME;
  const roomType = pilgrim.preferred_roomtype || '';
  const match = matchPersonType(personTypes, rawLabel);

  if (roomType) {
    accumulateRoomedPilgrim({ accumulators, match, roomType });
    return;
  }
  accumulateRoomlessPilgrim({ accumulators, match });
}

function toLines(groups: Map<string, LineGroup>, kind: BookingLineKind): BookingLine[] {
  return Array.from(groups.values()).map((group) => ({
    kind,
    label: group.label,
    roomType: group.roomType,
    quantity: group.quantity,
    unitPrice: group.unitPrice,
    lineTotal: group.quantity * group.unitPrice,
  }));
}

/**
 * Pure, no I/O. Room lines group by label, room type and unit price, so a
 * room type booked at two prices yields two lines. Order: room lines (first
 * appearance), then fixed,
 * then roomless, then discount — mirrors an invoice adding charges before
 * discounts.
 */
export function buildBookingLines({
  pilgrims,
  roomSelection,
  personTypes,
  translate = dutchText('bookings.lines'),
}: BuildBookingLinesInput): BookingLine[] {
  const accumulators = createAccumulators(translate, roomSelection);

  for (const pilgrim of pilgrims) {
    accumulatePilgrim({ accumulators, pilgrim, personTypes });
  }

  return [
    ...toLines(accumulators.roomGroups, 'room'),
    ...toLines(accumulators.fixedGroups, 'fixed'),
    ...toLines(accumulators.roomlessGroups, 'roomless'),
    ...toLines(accumulators.discountGroups, 'discount'),
  ];
}

export type FetchPersonTypesForTrip = (
  organizationId: string,
  tripId: string,
) => Promise<PersonTypeConfig[]>;

export interface BookingPersonTypesSource {
  organization_id: string;
  trip_id: string;
  person_types_snapshot?: unknown | null;
}

/**
 * `person_types_snapshot` present (booking created after this card) →
 * resolve it directly — the snapshot IS the config that applied at booking
 * time, so no org/trip fallback applies. Otherwise (legacy booking,
 * snapshot NULL) → fetch the trip's current resolved config; the backend
 * backfill (§4.3) makes that equivalent to what applied when the legacy
 * booking was made.
 */
export async function resolveBookingPersonTypes(
  booking: BookingPersonTypesSource,
  fetchPersonTypesForTrip: FetchPersonTypesForTrip,
): Promise<PersonTypeConfig[]> {
  if (booking.person_types_snapshot != null) {
    return resolvePersonTypes(booking.person_types_snapshot, null);
  }
  return fetchPersonTypesForTrip(booking.organization_id, booking.trip_id);
}
