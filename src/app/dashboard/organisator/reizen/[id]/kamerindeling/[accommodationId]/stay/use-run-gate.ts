'use client';

import { useState } from 'react';

import {
  getKeptPilgrimsAction,
  getUnassignedUpgradesAction,
  type UnassignedUpgradeWarning,
} from '@/lib/actions/upgrade-stay';

import type { KeptPilgrimName } from '@/lib/services/room-assignment/room-assignment-service';

export type RunStep =
  | { kind: 'upgrades'; bookings: UnassignedUpgradeWarning[] }
  | { kind: 'rerun'; kept: KeptPilgrimName[] };

interface RunGateInput {
  tripId: string;
  hotelId: string;
  /** True when a run would clear a room of this hotel. */
  hasAssignments: boolean;
  run: () => Promise<void>;
  onError: () => void;
}

/**
 * The questions before an automatic run of one hotel of a stay (card #803): first the upgrades
 * without a pilgrim, then what a new run clears and who stays.
 */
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
        setStep({ kind: 'rerun', kept });
        return;
      }
    } catch {
      setStep(null);
      onError();
      return;
    }
    await runNow();
  };

  const start = async () => {
    try {
      const bookings = await getUnassignedUpgradesAction(hotelId, tripId);
      if (bookings.length > 0) {
        setStep({ kind: 'upgrades', bookings });
        return;
      }
    } catch {
      onError();
      return;
    }
    await askRerun();
  };

  return { step, start, skipUpgrades: askRerun, runNow, cancel: () => setStep(null) };
}
