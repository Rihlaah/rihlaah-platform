'use client';

import { useMemo } from 'react';

import { type ExportFlight, sortFlightsForExport } from '@/lib/exports/export-rows';
import { formatDateNumeric } from '@/lib/utils/date-time';
import StandardModal from '@/components/modals/StandardModal';
import { useAirlineNamelistFlow } from '@/hooks/useAirlineNamelistFlow';

import ExportConfirmFooter from './ExportConfirmFooter';
import ExportWarningsList from './ExportWarningsList';

import type { AirlineNamelistCheck } from '@/lib/exports/airline-namelist-export';

interface AirlineNamelistModalProps {
  tripId: string;
  flights: ExportFlight[];
  isOpen: boolean;
  onClose: () => void;
}

const PRIMARY_BUTTON_CLASS =
  'min-w-[140px] rounded-lg bg-yellow-400 px-8 py-3 font-medium text-gray-900 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50';

function FlightOption({
  flight,
  selected,
  onSelect,
}: {
  flight: ExportFlight;
  selected: boolean;
  onSelect: () => void;
}) {
  const direction = flight.flight_type === 'heen' ? 'Heenvlucht' : 'Terugvlucht';
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${
        selected ? 'border-yellow-500 bg-yellow-50' : 'border-gray-200'
      }`}
    >
      <input
        type="radio"
        name="airline-namelist-flight"
        checked={selected}
        onChange={onSelect}
        className="mt-1 accent-yellow-500"
      />
      <span className="text-sm text-gray-800">
        <span className="block font-semibold">
          {direction} - {formatDateNumeric(flight.departure_date)} - {flight.flight_number}
        </span>
        <span className="block text-gray-600">
          {flight.airline} - {flight.departure_airport} naar {flight.arrival_airport}
        </span>
      </span>
    </label>
  );
}

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-red-700">
      {message}
    </div>
  );
}

function CheckSummary({ pilgrimCount, extraBaggageCount, fileName }: CheckSummaryProps) {
  return (
    <dl className="mb-4 space-y-1 text-sm text-gray-800">
      <div className="flex justify-between">
        <dt>Aantal pelgrims</dt>
        <dd className="font-semibold">{pilgrimCount}</dd>
      </div>
      <div className="flex justify-between">
        <dt>Met extra bagage (geel)</dt>
        <dd className="font-semibold">{extraBaggageCount}</dd>
      </div>
      <div className="flex justify-between">
        <dt>Bestandsnaam</dt>
        <dd className="font-semibold">{fileName}</dd>
      </div>
    </dl>
  );
}

interface CheckSummaryProps {
  pilgrimCount: number;
  extraBaggageCount: number;
  fileName: string;
}

type NamelistFlow = ReturnType<typeof useAirlineNamelistFlow>;

function ChooseFlightStep({ flow, flights }: { flow: NamelistFlow; flights: ExportFlight[] }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-700">Kies de vlucht waarvoor je de namelist wilt maken.</p>
      <div className="space-y-2">
        {flights.map((flight) => (
          <FlightOption
            key={flight.id}
            flight={flight}
            selected={flow.selectedFlightId === flight.id}
            onSelect={() => flow.selectFlight(flight.id)}
          />
        ))}
      </div>
      <div className="flex justify-center">
        <button
          type="button"
          onClick={flow.runCheck}
          disabled={!flow.selectedFlightId}
          className={PRIMARY_BUTTON_CLASS}
        >
          Controleren
        </button>
      </div>
    </div>
  );
}

function CheckingStep() {
  return (
    <div className="flex items-center justify-center py-8" role="status">
      <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400" />
      <span className="ml-2 text-gray-600">Gegevens controleren...</span>
    </div>
  );
}

function ReviewStep({ flow, check }: { flow: NamelistFlow; check: AirlineNamelistCheck }) {
  return (
    <div className="space-y-4">
      <CheckSummary
        pilgrimCount={check.pilgrim_count}
        extraBaggageCount={check.extra_baggage_count}
        fileName={check.file_name}
      />
      {flow.hasWarnings ? (
        <ExportWarningsList check={check} />
      ) : (
        <p className="text-sm text-green-700">Geen waarschuwingen. De namelist is klaar.</p>
      )}
      <ExportConfirmFooter
        hasWarnings={flow.hasWarnings}
        acknowledged={flow.acknowledged}
        onAcknowledgedChange={flow.setAcknowledged}
        isExporting={flow.phase === 'exporting'}
        onExport={flow.runExport}
        onBack={flow.backToChoose}
      />
    </div>
  );
}

function FlowStep({ flow, flights }: { flow: NamelistFlow; flights: ExportFlight[] }) {
  const { phase, check } = flow;
  if (phase === 'choose') {
    return <ChooseFlightStep flow={flow} flights={flights} />;
  }
  if (phase === 'checking') {
    return <CheckingStep />;
  }
  if (phase === 'done') {
    return (
      <p role="status" className="text-center text-gray-800">
        {flow.downloadedFileName} is gedownload.
      </p>
    );
  }
  return check ? <ReviewStep flow={flow} check={check} /> : null;
}

export default function AirlineNamelistModal({
  tripId,
  flights,
  isOpen,
  onClose,
}: AirlineNamelistModalProps) {
  const flow = useAirlineNamelistFlow({ tripId, flights });
  const sortedFlights = useMemo(() => sortFlightsForExport(flights), [flights]);
  const showClose = flow.phase === 'choose' || flow.phase === 'done';

  return (
    <StandardModal
      isOpen={isOpen}
      title="Namelist luchtvaartmaatschappij"
      onClose={onClose}
      showCloseButton={showClose}
      maxWidth="xl"
    >
      <ErrorBanner message={flow.errorMessage} />
      <FlowStep flow={flow} flights={sortedFlights} />
    </StandardModal>
  );
}
