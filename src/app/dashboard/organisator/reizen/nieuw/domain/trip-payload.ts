// What the wizard sends to create the trip and each of its parts.

import { accommodationLinkPayload } from '@/lib/utils/accommodation-options';
import { nonEmptyFlightReferenceIds } from '@/lib/utils/flight-options';
import { flightZonePayload } from '@/lib/utils/flight-zones';
import { diffDateOnlyDays } from '@/lib/utils/time-zone/date-only';

import { journeyOf, tripDateOf } from './flight-journey';

import type { CityStay, Direction, TripCreationData } from './wizard-data';
import type { Accommodation, City, TripFlightWritePayload, TripFormData } from '@/lib/types';
import type { RoomCountMode } from '@/lib/utils/trip-schedule-settings';

const TRIP_CODE_TIMESTAMP_LENGTH = 6;
const COMPACT_DATE_LENGTH = 'YYYYMMDD'.length;

function generateTripCode(now: Date): string {
  const day = now.toISOString().replace(/-/g, '').slice(0, COMPACT_DATE_LENGTH);
  return `UMR${day}${String(now.getTime()).slice(-TRIP_CODE_TIMESTAMP_LENGTH)}`;
}

/** Card #604: no guide chosen ('') is sent as null. */
export function toLeadGuideId(selectedGuideId: string): string | null {
  return selectedGuideId || null;
}

interface TripPayloadInput {
  trip: TripCreationData;
  guideName: string | null;
  mode: RoomCountMode;
  now?: Date;
}

export function tripPayloadOf({
  trip,
  guideName,
  mode,
  now = new Date(),
}: TripPayloadInput): TripFormData {
  return {
    type: trip.trip_type,
    trip_name: trip.trip_name.trim(),
    trip_code: generateTripCode(now),
    day_count: (diffDateOnlyDays(trip.start_date, trip.end_date) ?? 0) + 1,
    status: 'planned',
    start_date: trip.start_date,
    end_date: trip.end_date,
    lead_guide_id: toLeadGuideId(trip.lead_guide_id),
    guides_info: guideName ?? undefined,
    city_count: trip.cities.length,
    groups_count: 0,
    pilgrim_count: 0,
    room_count_mode: mode,
  };
}

// The airport/airline text columns are never sent: a database trigger derives
// them from the reference ids. An unselected id is omitted rather than nulled.
export function flightPayloadsOf(
  trip: TripCreationData,
  direction: Direction,
): TripFlightWritePayload[] {
  const journey = journeyOf(trip, direction);
  return journey.map((segment, index) => ({
    flight_type: direction,
    leg_order: index + 1,
    connection_type: journey.length > 1 ? 'met_overstap' : 'direct',
    flight_number: segment.flight_number,
    departure_time: segment.departure_time,
    arrival_time: segment.arrival_time,
    departure_date: segment.flight_date || tripDateOf(trip, direction),
    ...flightZonePayload(segment),
    ...nonEmptyFlightReferenceIds(segment),
  }));
}

export interface HotelReferences {
  accommodations: Accommodation[];
  cities: City[];
}

export function stayPayloadOf(stay: CityStay, references: HotelReferences) {
  return {
    city: stay.city,
    hotel_name: stay.hotel_name,
    check_in_date: stay.check_in_date,
    first_night_date: stay.first_night_date || null,
    check_out_date: stay.check_out_date,
    check_in_time: stay.check_in_time,
    check_out_time: stay.check_out_time,
    // Card #787: a hotel picked from the list is linked to the hotel master data.
    ...accommodationLinkPayload({
      ...references,
      current: { city: stay.city, hotel_name: stay.hotel_name },
    }),
  };
}

export function upgradePayloadOf(stay: CityStay, standardId: string, references: HotelReferences) {
  const hotelName = stay.upgrade_hotel_name ?? '';
  return {
    upgrade_of_id: standardId,
    hotel_name: hotelName,
    ...accommodationLinkPayload({
      ...references,
      current: { city: stay.city, hotel_name: hotelName },
    }),
  };
}
