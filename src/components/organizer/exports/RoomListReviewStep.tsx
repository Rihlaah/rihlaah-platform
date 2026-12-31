import ExportConfirmFooter from './ExportConfirmFooter';
import RoomListEntryCard from './RoomListEntryCard';
import RoomListTogether from './RoomListTogether';

import type { RoomListFlow } from '@/hooks/useRoomListFlow';
import type { ExportAccommodation } from '@/lib/exports/export-rows';

interface RoomListReviewStepProps {
  flow: RoomListFlow;
  accommodations: ExportAccommodation[];
}

/** Steps 2 and 3: per-accommodation check results, then the export footer. */
export default function RoomListReviewStep({ flow, accommodations }: RoomListReviewStepProps) {
  const byId = new Map(accommodations.map((accommodation) => [accommodation.id, accommodation]));
  return (
    <div className="space-y-4">
      <div className="max-h-[60vh] space-y-3 overflow-y-auto">
        {flow.entries.map((entry) => {
          const accommodation = byId.get(entry.accommodationId);
          return accommodation ? (
            <RoomListEntryCard
              key={entry.accommodationId}
              entry={entry}
              accommodation={accommodation}
              onToggleFormat={(format) => flow.toggleEntryFormat(entry.accommodationId, format)}
            >
              {entry.check && (
                <RoomListTogether
                  tripId={flow.tripId}
                  check={entry.check}
                  disabled={entry.isUpdating || flow.phase === 'exporting'}
                  recheck={(change) => flow.recheckEntry(entry.accommodationId, change)}
                />
              )}
            </RoomListEntryCard>
          ) : null;
        })}
      </div>
      <ExportConfirmFooter
        hasWarnings={flow.hasWarnings}
        acknowledged={flow.acknowledged}
        onAcknowledgedChange={flow.setAcknowledged}
        isExporting={flow.phase === 'exporting'}
        exportBlocked={flow.isChecking || flow.readyCount === 0}
        onExport={flow.runExport}
        onBack={flow.backToChoose}
      />
    </div>
  );
}
