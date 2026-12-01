import {
  airlineNamelistDisabledReason,
  type ExportFlight,
  type ExportRowConfig,
} from '@/lib/exports/export-rows';

import AirlineNamelistModal from './AirlineNamelistModal';

interface TripExportInput {
  tripId: string;
  flights: ExportFlight[];
  pilgrimCount: number;
}

export function buildAirlineNamelistRow({
  tripId,
  flights,
  pilgrimCount,
}: TripExportInput): ExportRowConfig {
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

/** All export rows of the trip page; #626 adds its row here. */
export function buildExportRows(input: TripExportInput): ExportRowConfig[] {
  return [buildAirlineNamelistRow(input)];
}
