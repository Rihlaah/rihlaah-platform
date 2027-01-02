'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { changeRoomCountModeAction, tripHasRoomsAction } from '@/lib/actions/trip-room-count-mode';

import { announceRoomChange, ROOM_DATA_CHANGED } from './use-stay-moves';

import type { TripWithDetails } from '@/lib/types';
import type { RoomCountMode } from '@/lib/utils/room-count-mode';

/** True until the server says that no hotel of the trip has rooms. */
function useModeLocked(tripId: string): boolean {
  const [locked, setLocked] = useState(true);
  const check = useCallback(async () => {
    setLocked((await tripHasRoomsAction(tripId).catch(() => null)) !== false);
  }, [tripId]);
  useEffect(() => {
    void check();
    window.addEventListener(ROOM_DATA_CHANGED, check);
    return () => window.removeEventListener(ROOM_DATA_CHANGED, check);
  }, [check]);
  return locked;
}

/** Card #853: the choice of this trip, and whether it may still change. */
export function useRoomCountMode(tripId: string, trip: TripWithDetails) {
  const translate = useTranslations('trips.rooms.countMode');
  const locked = useModeLocked(tripId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = async (mode: RoomCountMode) => {
    setSaving(true);
    setError(null);
    try {
      const result = await changeRoomCountModeAction(tripId, mode);
      setError(result.ok ? null : result.error);
      // Also after a refusal: somebody else may have added rooms meanwhile.
      announceRoomChange();
    } catch {
      setError(translate('saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  /** Undefined: the backend does not store the choice yet. */
  const canChange = trip.room_count_mode !== undefined && trip.status !== 'archived' && !locked;
  return { mode: trip.room_count_mode, canChange, saving, error, change };
}
