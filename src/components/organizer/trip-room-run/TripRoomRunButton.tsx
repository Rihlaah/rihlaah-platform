'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { useTripRoomRun } from '@/hooks/useTripRoomRun';

import TripRoomRunDialogs from './TripRoomRunDialogs';

interface TripRoomRunButtonProps {
  tripId: string;
  /** Whether a hotel of the trip has kamerbeschikbaarheid; null while that is being read. */
  hasAvailability: boolean | null;
  onRoomsChanged: () => void;
}

/** "Automatisch indelen" for all hotels, on the trip page (card #866). */
export default function TripRoomRunButton(props: TripRoomRunButtonProps) {
  const { tripId, hasAvailability, onRoomsChanged } = props;
  const translate = useTranslations('trips.detail.rooms');
  const commonStatus = useTranslations('common.status');
  const hintId = useId();
  const run = useTripRoomRun({ tripId, onRoomsChanged });
  const isLoading = run.step.kind === 'loading';
  const showsHint = hasAvailability === false;
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {showsHint && (
        <span id={hintId} className="text-sm text-gray-600">
          {translate('assignHint')}
        </span>
      )}
      <button
        type="button"
        onClick={() => !isLoading && void run.start({ confirmed: false })}
        disabled={!hasAvailability}
        aria-busy={isLoading}
        aria-describedby={showsHint ? hintId : undefined}
        className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoading ? commonStatus('busy') : translate('assign')}
      </button>
      <TripRoomRunDialogs run={run} />
    </div>
  );
}
