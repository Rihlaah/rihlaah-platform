import { useCallback, useState } from 'react';

import {
  type AirlineNamelistCheck,
  checkAirlineNamelist,
  downloadAirlineNamelist,
} from '@/lib/exports/airline-namelist-export';
import { exportErrorMessage } from '@/lib/exports/export-errors';
import { type ExportFlight, preselectedFlightId } from '@/lib/exports/export-rows';
import { hasExportWarnings } from '@/lib/exports/export-warnings';

export type AirlineNamelistPhase = 'choose' | 'checking' | 'review' | 'exporting' | 'done';

interface FlowParams {
  tripId: string;
  flights: ExportFlight[];
}

type StepResult<Value> = { value: Value; error: null } | { value: null; error: string };

async function settle<Value>(action: Promise<Value>): Promise<StepResult<Value>> {
  try {
    return { value: await action, error: null };
  } catch (error: unknown) {
    return { value: null, error: exportErrorMessage(error) };
  }
}

function useFlightSelection(flights: ExportFlight[]) {
  const [selectedFlightId, selectFlight] = useState<string | null>(preselectedFlightId(flights));
  return { selectedFlightId, selectFlight };
}

/** State machine of the modal: choose flight -> check -> export. */
export function useAirlineNamelistFlow({ tripId, flights }: FlowParams) {
  const { selectedFlightId, selectFlight } = useFlightSelection(flights);
  const [phase, setPhase] = useState<AirlineNamelistPhase>('choose');
  const [check, setCheck] = useState<AirlineNamelistCheck | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadedFileName, setDownloadedFileName] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    if (!selectedFlightId) {
      return;
    }
    setPhase('checking');
    setErrorMessage(null);
    const result = await settle(checkAirlineNamelist({ tripId, tripFlightId: selectedFlightId }));
    setErrorMessage(result.error);
    setCheck(result.value);
    setAcknowledged(false);
    setPhase(result.value ? 'review' : 'choose');
  }, [tripId, selectedFlightId]);

  const runExport = useCallback(async () => {
    if (!selectedFlightId || !check) {
      return;
    }
    setPhase('exporting');
    setErrorMessage(null);
    const request = { tripId, tripFlightId: selectedFlightId };
    const result = await settle(downloadAirlineNamelist(request, check.file_name));
    setErrorMessage(result.error);
    setDownloadedFileName(result.value);
    setPhase(result.value ? 'done' : 'review');
  }, [tripId, selectedFlightId, check]);

  const backToChoose = useCallback(() => {
    setErrorMessage(null);
    setPhase('choose');
  }, []);

  return {
    phase,
    selectedFlightId,
    selectFlight,
    check,
    hasWarnings: check ? hasExportWarnings(check) : false,
    acknowledged,
    setAcknowledged,
    errorMessage,
    downloadedFileName,
    runCheck,
    runExport,
    backToChoose,
  };
}
