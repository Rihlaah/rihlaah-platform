'use client';

import { isTripUrgent } from '@/lib/visa/visa-board-logic';
import { useVisaText } from '@/hooks/useVisaText';

import BulkActionBar from './BulkActionBar';
import TripSectionHeader from './TripSectionHeader';
import VisaBoardDnd from './VisaBoardDnd';

import type { VisaBoardActions } from './use-visa-board-actions';
import type { VisaBoardTrip } from '@/lib/types/visa-board';

interface TripSectionProps {
  /** All pilgrims of the trip: drives the header, counts and urgency. */
  trip: VisaBoardTrip;
  /** The cards left after search/attention filtering; null when none match. */
  visibleTrip: VisaBoardTrip | null;
  isExpanded: boolean;
  onToggle: () => void;
  actions: VisaBoardActions;
}

function TripBoard({ trip, actions }: { trip: VisaBoardTrip; actions: VisaBoardActions }) {
  const selectedRows = trip.columns.to_request.filter((row) =>
    actions.selectedIds.has(row.trip_pilgrim_id),
  );
  const selectedIds = selectedRows.map((row) => row.trip_pilgrim_id);
  return (
    <>
      {selectedRows.length > 0 && (
        <BulkActionBar
          count={selectedRows.length}
          onRequest={() => void actions.requestRows(selectedRows)}
          onCancel={() => actions.clearSelected(selectedIds)}
        />
      )}
      <VisaBoardDnd trip={trip} actions={actions} />
    </>
  );
}

/** A collapsible trip section with its three-column board. */
export default function TripSection({
  trip,
  visibleTrip,
  isExpanded,
  onToggle,
  actions,
}: TripSectionProps) {
  const { translate } = useVisaText();
  const isUrgent = isTripUrgent(trip);
  const urgentClass = isUrgent ? 'border-s-4 border-amber-400' : '';

  return (
    <section
      id={`trip-${trip.tripId}`}
      aria-label={trip.tripName}
      className={`scroll-mt-4 rounded-xl bg-white p-6 shadow-sm ${urgentClass}`}
    >
      <TripSectionHeader
        trip={trip}
        isUrgent={isUrgent}
        isExpanded={isExpanded}
        onToggle={onToggle}
      />
      {isExpanded && (
        <div id={`trip-board-${trip.tripId}`} className="mt-5">
          {visibleTrip && visibleTrip.total > 0 ? (
            <TripBoard trip={visibleTrip} actions={actions} />
          ) : (
            <p className="rounded-lg bg-gray-50 p-6 text-center text-sm text-gray-500">
              {translate('noPilgrims')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
