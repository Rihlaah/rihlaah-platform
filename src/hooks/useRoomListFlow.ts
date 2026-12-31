import { useCallback, useState } from 'react';

import { ExportError, exportErrorMessage } from '@/lib/exports/export-errors';
import {
  defaultSelectedAccommodationIds,
  type ExportAccommodation,
} from '@/lib/exports/export-rows';
import { hasExportWarnings } from '@/lib/exports/export-warnings';
import {
  checkRoomList,
  downloadRoomList,
  type RoomListCheck,
  type RoomListFormat,
} from '@/lib/exports/room-list-export';
import { availableFormats, fallbackFileName, toggleFormat } from '@/lib/exports/room-list-formats';

export type RoomListPhase = 'choose' | 'review' | 'exporting' | 'done';
export type RoomListEntryStatus = 'checking' | 'ready' | 'check_failed' | 'exporting' | 'done';

/** Outcome of one file of an accommodation: downloaded, or the reason it failed. */
export interface RoomListFileOutcome {
  status: 'done' | 'failed';
  fileName: string | null;
  errorMessage: string | null;
}

/** One selected accommodation: its own check result, chosen files and download state. */
export interface RoomListEntry {
  accommodationId: string;
  status: RoomListEntryStatus;
  check: RoomListCheck | null;
  errorMessage: string | null;
  selectedFormats: RoomListFormat[];
  files: Partial<Record<RoomListFormat, RoomListFileOutcome>>;
  /** A change is being stored and checked again; the export waits for it. */
  isUpdating?: boolean;
}

type EntryPatch = Partial<Omit<RoomListEntry, 'accommodationId'>>;

function newEntry(accommodationId: string): RoomListEntry {
  return {
    accommodationId,
    status: 'checking',
    check: null,
    errorMessage: null,
    selectedFormats: ['pdf'],
    files: {},
  };
}

async function checkEntry(tripId: string, accommodationId: string): Promise<EntryPatch> {
  try {
    const check = await checkRoomList({ tripId, accommodationId, format: 'pdf' });
    if (!check.has_occupied_rooms) {
      return { status: 'check_failed', errorMessage: new ExportError('no_rooms').message };
    }
    return { status: 'ready', check, selectedFormats: availableFormats(check) };
  } catch (error: unknown) {
    return { status: 'check_failed', errorMessage: exportErrorMessage(error) };
  }
}

async function exportFile(
  tripId: string,
  entry: RoomListEntry,
  format: RoomListFormat,
): Promise<RoomListFileOutcome> {
  try {
    const request = { tripId, accommodationId: entry.accommodationId, format };
    const fileName = await downloadRoomList(request, fallbackFileName(format, entry.check));
    return { status: 'done', fileName, errorMessage: null };
  } catch (error: unknown) {
    return { status: 'failed', fileName: null, errorMessage: exportErrorMessage(error) };
  }
}

/** Downloads the chosen files not yet downloaded; one failing file never stops the others. */
async function exportEntry(tripId: string, entry: RoomListEntry): Promise<EntryPatch> {
  const files = { ...entry.files };
  for (const format of entry.selectedFormats) {
    if (files[format]?.status !== 'done') {
      files[format] = await exportFile(tripId, entry, format);
    }
  }
  const allDone = entry.selectedFormats.every((format) => files[format]?.status === 'done');
  return { status: allDone ? 'done' : 'ready', files };
}

function useSelection(accommodations: ExportAccommodation[]) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    defaultSelectedAccommodationIds(accommodations),
  );
  const toggle = useCallback((accommodationId: string) => {
    setSelectedIds((current) =>
      current.includes(accommodationId)
        ? current.filter((id) => id !== accommodationId)
        : [...current, accommodationId],
    );
  }, []);
  return { selectedIds, toggle };
}

function useEntries() {
  const [entries, setEntries] = useState<RoomListEntry[]>([]);
  const patchEntry = useCallback((accommodationId: string, patch: EntryPatch) => {
    setEntries((current) =>
      current.map((entry) =>
        entry.accommodationId === accommodationId ? { ...entry, ...patch } : entry,
      ),
    );
  }, []);
  const toggleEntryFormat = useCallback((accommodationId: string, format: RoomListFormat) => {
    setEntries((current) =>
      current.map((entry) =>
        entry.accommodationId === accommodationId
          ? { ...entry, selectedFormats: toggleFormat(entry.selectedFormats, format) }
          : entry,
      ),
    );
  }, []);
  return { entries, setEntries, patchEntry, toggleEntryFormat };
}

/** Card #867: what a change of the stored choices returns, and whether the report is new. */
export interface Rechecked<Outcome> {
  outcome: Outcome;
  rechecked: boolean;
}

function useRecheckEntry(
  tripId: string,
  patchEntry: (accommodationId: string, patch: EntryPatch) => void,
) {
  return useCallback(
    async <Outcome>(
      accommodationId: string,
      change: () => Promise<Outcome>,
    ): Promise<Rechecked<Outcome>> => {
      patchEntry(accommodationId, { isUpdating: true });
      const outcome = await change();
      const { status, check } = await checkEntry(tripId, accommodationId);
      const rechecked = status === 'ready';
      // The chosen formats stay; a file downloaded before the change is out of date.
      patchEntry(accommodationId, { isUpdating: false, ...(rechecked && { check, files: {} }) });
      return { outcome, rechecked };
    },
    [tripId, patchEntry],
  );
}

interface RunExportInput {
  tripId: string;
  entries: RoomListEntry[];
  patchEntry: (accommodationId: string, patch: EntryPatch) => void;
  setPhase: (phase: RoomListPhase) => void;
}

/** Exports the ready accommodations one by one. */
function useRunExport({ tripId, entries, patchEntry, setPhase }: RunExportInput) {
  return useCallback(async () => {
    setPhase('exporting');
    const toExport = entries.filter((entry) => entry.status === 'ready');
    let anyFailed = false;
    for (const entry of toExport) {
      patchEntry(entry.accommodationId, { status: 'exporting' });
      const outcome = await exportEntry(tripId, entry);
      anyFailed = anyFailed || outcome.status !== 'done';
      patchEntry(entry.accommodationId, outcome);
    }
    setPhase(anyFailed ? 'review' : 'done');
  }, [tripId, entries, patchEntry, setPhase]);
}

/** State machine of the modal: choose accommodations -> check each -> export one by one. */
export function useRoomListFlow({
  tripId,
  accommodations,
}: {
  tripId: string;
  accommodations: ExportAccommodation[];
}) {
  const { selectedIds, toggle } = useSelection(accommodations);
  const { entries, setEntries, patchEntry, toggleEntryFormat } = useEntries();
  const recheckEntry = useRecheckEntry(tripId, patchEntry);
  const [phase, setPhase] = useState<RoomListPhase>('choose');
  const [acknowledged, setAcknowledged] = useState(false);

  const runCheck = useCallback(async () => {
    setEntries(selectedIds.map(newEntry));
    setAcknowledged(false);
    setPhase('review');
    await Promise.all(selectedIds.map(async (id) => patchEntry(id, await checkEntry(tripId, id))));
  }, [tripId, selectedIds, setEntries, patchEntry]);

  const runExport = useRunExport({ tripId, entries, patchEntry, setPhase });

  const backToChoose = useCallback(() => {
    setEntries([]);
    setPhase('choose');
  }, [setEntries]);

  const hasWarnings = entries.some((entry) => entry.check && hasExportWarnings(entry.check));
  return {
    tripId,
    phase,
    recheckEntry,
    selectedIds,
    toggleAccommodation: toggle,
    entries,
    hasWarnings,
    acknowledged,
    setAcknowledged,
    isChecking: entries.some((entry) => entry.status === 'checking' || entry.isUpdating),
    readyCount: entries.filter((entry) => entry.status === 'ready').length,
    runCheck,
    runExport,
    toggleEntryFormat,
    backToChoose,
  };
}

export type RoomListFlow = ReturnType<typeof useRoomListFlow>;
