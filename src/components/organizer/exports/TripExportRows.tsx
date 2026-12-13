import {
  airlineNamelistDisabledReason,
  type ExportAccommodation,
  type ExportFlight,
  type ExportRowConfig,
  roomListDisabledReason,
} from '@/lib/exports/export-rows';

import AirlineNamelistModal from './AirlineNamelistModal';
import RoomListModal from './RoomListModal';

interface TripExportInput {
  tripId: string;
  flights: ExportFlight[];
  pilgrimCount: number;
  accommodations: ExportAccommodation[];
}

export function buildAirlineNamelistRow({
  tripId,
  flights,
  pilgrimCount,
}: Pick<TripExportInput, 'tripId' | 'flights' | 'pilgrimCount'>): ExportRowConfig {
  return {
    id: 'airline-namelist',
    title: 'Namelist luchtvaartmaatschappij',
    description: 'Passagierslijst per vlucht voor de luchtvaartmaatschappij.',
    buttonLabel: 'Namelist exporteren',
    disabledReason: airlineNamelistDisabledReason({ flightCount: flights.length, pilgrimCount }),
    renderModal: ({ isOpen, onClose }) => (
      <AirlineNamelistModal tripId={tripId} flights={flights} isOpen={isOpen} onClose={onClose} />
    ),
  };
}

export function buildRoomListRow({
  tripId,
  accommodations,
}: Pick<TripExportInput, 'tripId' | 'accommodations'>): ExportRowConfig {
  return {
    id: 'room-list',
    title: 'Kamerindeling',
    description: 'Kamerlijst per accommodatie voor het hotel.',
    buttonLabel: 'Kamerindeling exporteren',
    disabledReason: roomListDisabledReason(accommodations),
    renderModal: ({ isOpen, onClose }) => (
      <RoomListModal
        tripId={tripId}
        accommodations={accommodations}
        isOpen={isOpen}
        onClose={onClose}
      />
    ),
  };
}

/** All export rows of the trip page, in display order. */
export function buildExportRows(input: TripExportInput): ExportRowConfig[] {
  return [buildAirlineNamelistRow(input), buildRoomListRow(input)];
}
