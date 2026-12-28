'use client';

import { useState } from 'react';

import { getKeptPilgrimsAction } from '@/lib/actions/upgrade-stay';

import type { KeptPilgrimName } from '@/lib/services/room-assignment/room-assignment-service';

/** What a new run clears and who stays (card #812: the question about unassigned upgrades is gone). */
export interface RunStep {
  kept: KeptPilgrimName[];
}

interface RunGateInput {
  tripId: string;
  hotelId: string;
  /** True when a run would clear a room of this hotel. */
  hasAssignments: boolean;
  run: () => Promise<void>;
  onError: () => void;
}

/** The question before an automatic run of one hotel of a stay: what a new run clears and who stays. */
export function useRunGate({ tripId, hotelId, hasAssignments, run, onError }: RunGateInput) {
  const [step, setStep] = useState<RunStep | null>(null);

  const runNow = async () => {
    setStep(null);
    await run();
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
