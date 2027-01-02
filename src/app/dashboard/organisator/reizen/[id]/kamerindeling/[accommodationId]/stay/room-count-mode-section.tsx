'use client';

import { useTranslations } from 'next-intl';

import RoomCountModeChoice from '@/components/organizer/room-count-mode/RoomCountModeChoice';

import { useRoomCountMode } from './use-room-count-mode';

import type { TripWithDetails } from '@/lib/types';

/** Card #853: shown above the hotels for as long as no hotel of the trip has rooms. */
export default function RoomCountModeSection({
  tripId,
  trip,
}: {
  tripId: string;
  trip: TripWithDetails;
}) {
  const translate = useTranslations('trips.rooms.countMode');
  const { mode, canChange, saving, error, change } = useRoomCountMode(tripId, trip);
  return (
    <>
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-4 text-red-800">
          {error}
        </p>
      )}
      {canChange && mode && (
        <section className="mb-6 rounded-lg bg-white p-6 shadow">
          <RoomCountModeChoice
            value={mode}
            disabled={saving}
            onChange={(next) => void change(next)}
          />
          <p className="mt-3 text-sm text-gray-600">{translate('scope')}</p>
        </section>
      )}
    </>
  );
}
