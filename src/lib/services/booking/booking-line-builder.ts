import { dutchText } from '@/lib/i18n/dutch-text';
import { personTypeByName } from '@/lib/services/booking/pricing/person-type-lookup';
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
  unit_price_per_person: number;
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
  translate: Translate;
}

function createAccumulators(translate: Translate): LineGroupAccumulators {
  return {
    translate,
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

function roomUnitPrice(roomSelection: BookingLineRoomSelectionItem[], roomType: string): number {
  return (
    roomSelection.find((room) => room.room_type_label === roomType)?.unit_price_per_person ?? 0
  );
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
  roomSelection: BookingLineRoomSelectionItem[];
}): void {
  const { accumulators, match, roomType, roomSelection } = params;
  addToGroup(accumulators.roomGroups, {
    key: `${match.singularLabel}|${roomType}`,
    label: match.singularLabel,
    roomType,
    unitPrice: roomUnitPrice(roomSelection, roomType),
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
  roomSelection: BookingLineRoomSelectionItem[];
  personTypes: PersonTypeConfig[];
}): void {
  const { accumulators, pilgrim, roomSelection, personTypes } = params;
  const rawLabel = pilgrim.person_type_label || DEFAULT_UNLABELED_PERSON_TYPE_NAME;
  const roomType = pilgrim.preferred_roomtype || '';
  const match = matchPersonType(personTypes, rawLabel);

  if (roomType) {
    accumulateRoomedPilgrim({ accumulators, match, roomType, roomSelection });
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
 * Pure, no I/O. Order: room lines (today's grouping order), then fixed,
 * then roomless, then discount — mirrors an invoice adding charges before
 * discounts.
 */
export function buildBookingLines({
  pilgrims,
  roomSelection,
  personTypes,
  translate = dutchText('bookings.lines'),
}: BuildBookingLinesInput): BookingLine[] {
  const accumulators = createAccumulators(translate);

  for (const pilgrim of pilgrims) {
    accumulatePilgrim({ accumulators, pilgrim, roomSelection, personTypes });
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
