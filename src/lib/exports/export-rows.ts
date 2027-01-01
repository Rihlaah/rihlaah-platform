import { dutchExportText } from './export-text';

import type { TripFlight } from '@/lib/types/trip';
import type { ReactNode } from 'react';

/** Props the "Exports" card hands to the modal of the row that was opened. */
export interface ExportModalRenderProps {
  isOpen: boolean;
  onClose: () => void;
}

/** One line in the "Exports" card; adding an export means adding one of these. */
export interface ExportRowConfig {
  id: string;
  title: string;
  description: string;
  buttonLabel: string;
  /** Set when the export cannot run yet; the button is disabled and shows this text. */
  disabledReason: string | null;
  renderModal: (props: ExportModalRenderProps) => ReactNode;
}

export const NO_FLIGHTS_REASON = dutchExportText('reasons.noFlights');
export const NO_PILGRIMS_REASON = dutchExportText('reasons.noPilgrims');

interface AirlineNamelistAvailability {
  flightCount: number;
  pilgrimCount: number;
}

export function airlineNamelistDisabledReason({
  flightCount,
  pilgrimCount,
}: AirlineNamelistAvailability): string | null {
  if (flightCount === 0) {
    return NO_FLIGHTS_REASON;
  }
  return pilgrimCount === 0 ? NO_PILGRIMS_REASON : null;
}

export type ExportFlight = Pick<
  TripFlight,
  | 'id'
  | 'flight_type'
  | 'leg_order'
  | 'departure_date'
  | 'flight_number'
  | 'airline'
  | 'departure_airport'
  | 'arrival_airport'
>;

/** Heen before terug, then by date and leg, so the list reads like the itinerary. */
export function sortFlightsForExport<Flight extends ExportFlight>(flights: Flight[]): Flight[] {
  const typeRank = (flight: Flight) => (flight.flight_type === 'heen' ? 0 : 1);
  return [...flights].sort(
    (first, second) =>
      typeRank(first) - typeRank(second) ||
      first.departure_date.localeCompare(second.departure_date) ||
      first.leg_order - second.leg_order,
  );
}

/** The flight to preselect: only when the trip has exactly one. */
export function preselectedFlightId(flights: ExportFlight[]): string | null {
  return flights.length === 1 ? flights[0].id : null;
}

export const NO_ACCOMMODATIONS_REASON = dutchExportText('reasons.noAccommodations');
export const NO_ROOM_ASSIGNMENT_REASON = dutchExportText('reasons.noRoomAssignment');
export const NO_ROOM_LIST_YET_LABEL = dutchExportText('reasons.noRoomListYet');

/** An accommodation as the room list modal lists it. */
export interface ExportAccommodation {
  id: string;
  hotel_name: string;
  city: string;
  check_in_date: string;
  /** Card #854: first night the room is needed; null or absent = the check-in date. */
  first_night_date?: string | null;
  check_out_date: string;
  /** True once at least one pilgrim sits in a room of this accommodation. */
  hasRoomAssignment: boolean;
}

export function roomListDisabledReason(accommodations: ExportAccommodation[]): string | null {
  if (accommodations.length === 0) {
    return NO_ACCOMMODATIONS_REASON;
  }
  return accommodations.some((accommodation) => accommodation.hasRoomAssignment)
    ? null
    : NO_ROOM_ASSIGNMENT_REASON;
}

/** Accommodations in itinerary order (check-in date), so Medina comes before Mekka. */
export function sortAccommodationsForExport<Accommodation extends ExportAccommodation>(
  accommodations: Accommodation[],
): Accommodation[] {
  return [...accommodations].sort((first, second) =>
    first.check_in_date.localeCompare(second.check_in_date),
  );
}

/** Accommodations that are checked by default: every one that has a room assignment. */
export function defaultSelectedAccommodationIds(accommodations: ExportAccommodation[]): string[] {
  return accommodations
    .filter((accommodation) => accommodation.hasRoomAssignment)
    .map((accommodation) => accommodation.id);
}
