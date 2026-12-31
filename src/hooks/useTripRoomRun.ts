'use client';

import { useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import {
  getTripRunOverviewAction,
  runTripRoomAssignment,
} from '@/lib/actions/trip-room-assignment';
import { queryKeys } from '@/lib/query-keys';

import type {
  TripRunOutcome,
  TripRunOverview,
} from '@/lib/services/room-assignment/trip-run-types';
import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';

/** Card #866: the automatic run of all hotels of a trip, from the question to the result. */

export type TripRoomRunStep =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'question'; overview: TripRunOverview; isRunning: boolean }
  | { kind: 'result'; outcome: TripRunOutcome }
  /** Refused or failed as a whole; without a text the dialog has its own. */
  | { kind: 'error'; messages: string[] };

interface TripRoomRunInput {
  tripId: string;
  /** The rooms may have changed, also when the run failed: load them again. */
  onRoomsChanged: () => void;
}

const FAILED: TripRoomRunStep = { kind: 'error', messages: [] };

export function hasAssignedPilgrims({ hotels }: TripRunOverview): boolean {
  return hotels.some((hotel) => hotel.hasAssignments);
}

/** The reasons of pilgrims that were removed by hand no longer hold after a run. */
function forgetManualRemovals({ hotels }: TripRunOverview): void {
  sessionStorage.removeItem('roomRemovalLog');
  hotels.forEach(({ accommodationId }) =>
    sessionStorage.removeItem(`manualRemovalLog_${accommodationId}`),
  );
}

async function runAndDescribe(
  tripId: string,
  mode: RoomAssignmentRunMode,
): Promise<TripRoomRunStep> {
  try {
    const outcome = await runTripRoomAssignment(tripId, mode);
    return outcome.errors.length > 0
      ? { kind: 'error', messages: outcome.errors }
      : { kind: 'result', outcome };
  } catch {
    return FAILED;
  }
}

export function useTripRoomRun({ tripId, onRoomsChanged }: TripRoomRunInput) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<TripRoomRunStep>({ kind: 'idle' });

  const execute = async (overview: TripRunOverview, mode: RoomAssignmentRunMode) => {
    setStep({ kind: 'question', overview, isRunning: true });
    const finished = await runAndDescribe(tripId, mode);
    if (finished.kind === 'result') {
      forgetManualRemovals(overview);
    }
    setStep(finished);
    void queryClient.invalidateQueries({ queryKey: queryKeys.rooms.root });
    void queryClient.invalidateQueries({ queryKey: queryKeys.trips.occupancy(tripId) });
    onRoomsChanged();
  };

  /** `confirmed`: the organizer already said yes, so only the choice of the mode is asked. */
  const start = async ({ confirmed }: { confirmed: boolean }) => {
    setStep({ kind: 'loading' });
    const overview = await getTripRunOverviewAction(tripId).catch(() => null);
    if (!overview) {
      setStep(FAILED);
    } else if (confirmed && !hasAssignedPilgrims(overview)) {
      await execute(overview, 'rebuild');
    } else {
      setStep({ kind: 'question', overview, isRunning: false });
    }
  };

  return { step, start, execute, close: () => setStep({ kind: 'idle' }) };
}

export type TripRoomRun = ReturnType<typeof useTripRoomRun>;
