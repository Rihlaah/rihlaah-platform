import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { BedDouble } from 'lucide-react';

import { unplacedReasonSentence } from '@/lib/services/room-assignment/unplaced-reasons';
import HajjDialog, { DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';

import type { HotelRunResult, TripRunOutcome } from '@/lib/services/room-assignment/trip-run-types';
import type { UnassignedReason } from '@/lib/services/room-assignment/types';

/** Every different reason once, with the number of pilgrims it holds for. */
function countReasons(unplaced: UnassignedReason[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const sentence of unplaced.map(unplacedReasonSentence)) {
    counts.set(sentence, (counts.get(sentence) ?? 0) + 1);
  }
  return [...counts];
}

function PlacedCounts({ assigned, unplaced }: HotelRunResult) {
  const translate = useTranslations('trips.rooms.tripRun');
  return (
    <>
      <p>{translate('placed', { count: assigned })}</p>
      {unplaced.length > 0 && (
        <>
          <p>{translate('notPlaced', { count: unplaced.length })}</p>
          <ul className="list-disc ps-5 text-sm text-red-700">
            {countReasons(unplaced).map(([sentence, count]) => (
              <li key={sentence}>
                {/* The reasons are stored and shown in Dutch, as on the kamerindeling page. */}
                <bdi lang="nl">{sentence}</bdi> ({count})
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function HotelOutcome({ result }: { result: HotelRunResult }) {
  const translate = useTranslations('trips.rooms.tripRun');
  if (result.status === 'skipped_no_availability') {
    return <p className="text-gray-600">{translate('hotelSkipped')}</p>;
  }
  if (result.status === 'failed') {
    return (
      <p className="text-red-700">
        {result.restoreFailed ? translate('hotelNotRestored') : translate('hotelFailed')}
      </p>
    );
  }
  return <PlacedCounts {...result} />;
}

function HotelRow({ result }: { result: HotelRunResult }) {
  const nameId = useId();
  return (
    <li aria-labelledby={nameId} className="rounded-lg border border-gray-200 p-4">
      <h3 id={nameId} className="font-semibold text-gray-900">
        <bdi>{result.hotelName}</bdi>
      </h3>
      <HotelOutcome result={result} />
    </li>
  );
}

interface TripRoomRunResultProps {
  outcome: TripRunOutcome;
  onClose: () => void;
}

/** What the run did in every hotel of the trip. */
export default function TripRoomRunResult({ outcome, onClose }: TripRoomRunResultProps) {
  const translate = useTranslations('trips.rooms.tripRun');
  const commonActions = useTranslations('common.actions');
  return (
    <HajjDialog
      icon={BedDouble}
      tone={outcome.success ? 'green' : 'amber'}
      title={translate('resultTitle')}
      onClose={onClose}
      footer={
        <button type="button" className={DIALOG_CONFIRM} onClick={onClose}>
          {commonActions('close')}
        </button>
      }
    >
      <ul className="space-y-3">
        {outcome.hotels.map((result) => (
          <HotelRow key={result.accommodationId} result={result} />
        ))}
      </ul>
    </HajjDialog>
  );
}
