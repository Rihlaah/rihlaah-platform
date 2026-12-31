'use client';

import { useState } from 'react';

import { getKeptPilgrimsAction } from '@/lib/actions/upgrade-stay';

import type { KeptPilgrimName } from '@/lib/services/room-assignment/room-assignment-service';
import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';

/** Who a complete new run keeps (card #812: the question about unassigned upgrades is gone). */
export interface RunStep {
  kept: KeptPilgrimName[];
}

interface RunGateInput {
  tripId: string;
  hotelId: string;
  /** True when somebody already has a room in this hotel. */
  hasAssignments: boolean;
  run: (mode?: RoomAssignmentRunMode) => Promise<void>;
  onError: () => void;
}

/** The question before an automatic run of a hotel with pilgrims: how to assign (card #865). */
export function useRunGate({ tripId, hotelId, hasAssignments, run, onError }: RunGateInput) {
  const [step, setStep] = useState<RunStep | null>(null);

  const runNow = async (mode?: RoomAssignmentRunMode) => {
    setStep(null);
    await run(mode);
  };

  const askRerun = async () => {
    try {
      const kept = await getKeptPilgrimsAction(hotelId, tripId);
      if (hasAssignments || kept.length > 0) {
        setStep({ kept });
        return;
      }
    } catch {
      setStep(null);
      onError();
      return;
    }
    await runNow();
  };

  return { step, start: askRerun, runNow, cancel: () => setStep(null) };
}
