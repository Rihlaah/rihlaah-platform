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

export const NO_FLIGHTS_REASON = 'Voeg eerst een vlucht toe aan deze reis.';
export const NO_PILGRIMS_REASON = 'Nog geen pelgrims op deze reis.';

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
