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

export type RoomListPhase = 'choose' | 'review' | 'exporting' | 'done';
export type RoomListEntryStatus = 'checking' | 'ready' | 'check_failed' | 'exporting' | 'done';

/** One selected accommodation: its own check result, error and download state. */
export interface RoomListEntry {
  accommodationId: string;
  status: RoomListEntryStatus;
  check: RoomListCheck | null;
  errorMessage: string | null;
  downloadedFileName: string | null;
}

type EntryPatch = Partial<Omit<RoomListEntry, 'accommodationId'>>;

/** Card #628 replaces this with a per-accommodation choice (PDF or hotel Excel). */
const DEFAULT_FORMAT: RoomListFormat = 'pdf';

function newEntry(accommodationId: string): RoomListEntry {
  return {
    accommodationId,
    status: 'checking',
    check: null,
    errorMessage: null,
    downloadedFileName: null,
  };
}

async function checkEntry(tripId: string, accommodationId: string): Promise<EntryPatch> {
  try {
    const request = { tripId, accommodationId, format: DEFAULT_FORMAT };
    const check = await checkRoomList(request);
    if (!check.has_occupied_rooms) {
      return { status: 'check_failed', errorMessage: new ExportError('no_rooms').message };
    }
    return { status: 'ready', check };
  } catch (error: unknown) {
    return { status: 'check_failed', errorMessage: exportErrorMessage(error) };
  }
}

async function exportEntry(tripId: string, entry: RoomListEntry): Promise<EntryPatch> {
  try {
    const request = { tripId, accommodationId: entry.accommodationId, format: DEFAULT_FORMAT };
    const fileName = await downloadRoomList(request, entry.check?.file_name ?? '');
    return { status: 'done', errorMessage: null, downloadedFileName: fileName };
  } catch (error: unknown) {
    return { status: 'ready', errorMessage: exportErrorMessage(error) };
  }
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
  return { entries, setEntries, patchEntry };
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
  const { entries, setEntries, patchEntry } = useEntries();
  const [phase, setPhase] = useState<RoomListPhase>('choose');
  const [acknowledged, setAcknowledged] = useState(false);

  const runCheck = useCallback(async () => {
    setEntries(selectedIds.map(newEntry));
    setAcknowledged(false);
    setPhase('review');
    await Promise.all(selectedIds.map(async (id) => patchEntry(id, await checkEntry(tripId, id))));
  }, [tripId, selectedIds, setEntries, patchEntry]);

  const runExport = useCallback(async () => {
    setPhase('exporting');
    const toExport = entries.filter((entry) => entry.status === 'ready');
    let anyFailed = false;
    for (const entry of toExport) {
      patchEntry(entry.accommodationId, { status: 'exporting', errorMessage: null });
      const outcome = await exportEntry(tripId, entry);
      anyFailed = anyFailed || outcome.status !== 'done';
      patchEntry(entry.accommodationId, outcome);
    }
    setPhase(anyFailed ? 'review' : 'done');
  }, [tripId, entries, patchEntry]);

  const backToChoose = useCallback(() => {
    setEntries([]);
    setPhase('choose');
  }, [setEntries]);

  const hasWarnings = entries.some((entry) => entry.check && hasExportWarnings(entry.check));
  return {
    phase,
    selectedIds,
    toggleAccommodation: toggle,
    entries,
    hasWarnings,
    acknowledged,
    setAcknowledged,
    isChecking: entries.some((entry) => entry.status === 'checking'),
    readyCount: entries.filter((entry) => entry.status === 'ready').length,
    runCheck,
    runExport,
    backToChoose,
  };
}

export type RoomListFlow = ReturnType<typeof useRoomListFlow>;
