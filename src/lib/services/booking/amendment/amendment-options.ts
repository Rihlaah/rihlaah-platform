import { oncePerType, upgradeOffersOf } from '@/lib/booking-amendment/upgrade-rules';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';

import { fetchOrganizationBooking } from './amendment-booking-loader';
import { AmendmentDataError } from './amendment-errors';
import { chunksAmount, holdingQuantity } from './amendment-extra-holdings';
import { loadAmendmentInput } from './amendment-input-loader';
import { priceAmendment } from './amendment-pricer';
import { amendmentRequestSchema } from './amendment-request.schema';
import { type PastTripLabel, pastTripLabel, sortTripChoices } from './amendment-trip-choices';
import { toTripSummary, type TripRow } from './amendment-trip-loader';

import type {
  AmendmentBooking,
  AmendmentPerson,
  AmendmentPricing,
  BookingPersonRow,
  ExtraOffer,
  RoomTypeOffer,
  RoomTypeSuggestion,
  TripOffer,
  TripSummary,
} from './amendment-types';

/**
 * Card #646: what the "Boeking wijzigen" wizard needs to build its steps —
 * the booking as it is now (persons with their room type, extras per person
 * and the unassigned pool), the trips it may move to, and the room types,
 * extras and person types of the current trip or of `tripId`. Read-only; the
 * same loaders and refusals as the preview.
 */

export interface AmendmentOptionTrip {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
}

/** Card #814: a trip to move to; `past` is set when it departed or is archived. */
export interface AmendmentTripChoice extends AmendmentOptionTrip {
  past?: PastTripLabel;
}

export interface AmendmentOptionPerson {
  booking_pilgrim_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type: string;
  person_type_label: string;
  room_places: number;
  room_type_count_id: string | null;
  room_type: string | null;
  /** #650: the booking-time price per person of that room; null without a room. */
  room_unit_price: number | null;
  /** Card #804: hotels in which the person has a room, on a trip with a hotel upgrade. */
  assigned_hotel_ids?: string[];
}

export interface AmendmentOptionExtra {
  booking_pilgrim_id: string | null;
  extra_code: string;
  name: string;
  price_type: string;
  quantity: number;
  /** Card #795: absent when the booking recorded no maximum. */
  max_per_person?: number | null;
  /** Card #804: what a hotel upgrade costs on this booking. */
  amount?: number;
}

export interface AmendmentOptionPersonType {
  name: string;
  label: string;
  room_places: number;
}

export interface AmendmentOptions {
  version: number;
  booking_status: string;
  current_trip: AmendmentOptionTrip;
  /** The trip whose room types, extras and person types are listed. */
  offer_trip: AmendmentOptionTrip;
  /** Every other trip of the organization, upcoming trips first. */
  trips: AmendmentTripChoice[];
  room_types: RoomTypeOffer[];
  extras: ExtraOffer[];
  person_types: AmendmentOptionPersonType[];
  persons: AmendmentOptionPerson[];
  extras_held: AmendmentOptionExtra[];
  discount_code: string | null;
  /** On a trip change: the new trip's room type with the same name, per person. */
  room_type_suggestions: RoomTypeSuggestion[];
}

export interface AmendmentOptionsTarget {
  bookingId: string;
  organizationId: string;
  tripId: string | null;
}

const TRIP_COLUMNS = 'id, trip_name, start_date, end_date, status, organization_id';

function optionTrip(trip: TripSummary): AmendmentOptionTrip {
  return { id: trip.id, name: trip.name, start_date: trip.start_date, end_date: trip.end_date };
}

function tripChoice(row: TripRow): AmendmentTripChoice {
  const past = pastTripLabel(row);
  return { ...optionTrip(toTripSummary(row)), ...(past && { past }) };
}

async function fetchTripChoices(organizationId: string): Promise<AmendmentTripChoice[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select(TRIP_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('type', UMRAH_TRIP_TYPE)
    .order('start_date', { ascending: true });
  if (error) {
    throw new AmendmentDataError(`trips read failed: ${error.message}`);
  }
  return sortTripChoices((data ?? []) as TripRow[]).map(tripChoice);
}

function optionPerson(row: BookingPersonRow, person: AmendmentPerson): AmendmentOptionPerson {
  return {
    booking_pilgrim_id: row.id,
    first_name: row.first_name,
    last_name: row.last_name,
    email: row.email,
    type: row.type,
    person_type_label: person.personTypeName,
    room_places: person.roomPlaces,
    room_type_count_id: person.oldRoom?.roomTypeCountId ?? null,
    room_type: person.oldRoom?.roomTypeLabel ?? null,
    room_unit_price: person.oldRoom?.unitPrice ?? null,
  };
}

// No change is requested, so every booked person is in `pricing.persons`.
function optionPersons(booking: AmendmentBooking, pricing: AmendmentPricing) {
  const byKey = new Map(pricing.persons.map((person) => [person.key, person] as const));
  return booking.persons
    .filter((row) => byKey.has(row.id))
    .map((row) => ({
      ...optionPerson(row, byKey.get(row.id) as AmendmentPerson),
      ...(row.pilgrim_id &&
        booking.assignedHotels?.has(row.pilgrim_id) && {
          assigned_hotel_ids: booking.assignedHotels.get(row.pilgrim_id),
        }),
    }));
}

function optionExtras(pricing: AmendmentPricing, offer: TripOffer): AmendmentOptionExtra[] {
  const upgrades = new Set(upgradeOffersOf(offer.extras).map((extra) => extra.code));
  return pricing.oldExtraHoldings.map((holding) => ({
    ...(upgrades.has(holding.extraCode) && {
      amount: chunksAmount(holding.chunks, holding.priceType),
    }),
    booking_pilgrim_id: holding.ownerKey,
    extra_code: holding.extraCode,
    name: holding.name,
    price_type: holding.priceType,
    quantity: holdingQuantity(holding),
    ...(holding.maxPerPerson !== undefined && { max_per_person: holding.maxPerPerson }),
  }));
}

function optionPersonTypes(offer: TripOffer): AmendmentOptionPersonType[] {
  return offer.personTypes
    .filter((type) => type.active !== false)
    .map((type) => ({
      name: type.name,
      label: type.label_singular || type.name,
      room_places: type.room_places,
    }));
}

function optionRoomTypes(offer: TripOffer, persons: AmendmentOptionPerson[]): RoomTypeOffer[] {
  if (!offer.hasUpgradeHotel) {
    return offer.roomTypes;
  }
  const booked = new Set(persons.flatMap((person) => person.room_type_count_id ?? []));
  return oncePerType(offer.roomTypes, booked);
}

function buildOptions(input: {
  booking: AmendmentBooking;
  bookingStatus: string;
  pricing: AmendmentPricing;
  offer: TripOffer;
  trips: AmendmentTripChoice[];
}): AmendmentOptions {
  const { booking, pricing, offer } = input;
  const persons = optionPersons(booking, pricing);
  return {
    version: booking.version,
    booking_status: input.bookingStatus,
    current_trip: optionTrip(pricing.oldTrip),
    offer_trip: optionTrip(offer.trip),
    trips: input.trips.filter((trip) => trip.id !== pricing.oldTrip.id),
    room_types: optionRoomTypes(offer, persons),
    extras: offer.extras,
    person_types: optionPersonTypes(offer),
    persons,
    extras_held: optionExtras(pricing, offer),
    discount_code: booking.discountCode,
    room_type_suggestions: pricing.roomTypeSuggestions,
  };
}

/** Refuses like the preview: cancelled booking, target trip of another organization. */
export async function loadAmendmentOptions(
  target: AmendmentOptionsTarget,
): Promise<AmendmentOptions> {
  const row = await fetchOrganizationBooking(target.bookingId, target.organizationId);
  const request = amendmentRequestSchema.parse({
    expected_version: Number(row.version) || 0,
    trip_change: target.tripId ? { to_trip_id: target.tripId } : null,
  });
  const [{ booking, changes }, trips] = await Promise.all([
    loadAmendmentInput({ ...target, request }),
    fetchTripChoices(target.organizationId),
  ]);
  const pricing = priceAmendment(booking, changes);
  const offer = changes.targetTrip ?? changes.currentTrip;
  const bookingStatus = String(row.booking_status);
  return buildOptions({ booking, bookingStatus, pricing, offer, trips });
}
