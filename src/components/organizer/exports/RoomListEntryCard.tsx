import { hasExportWarnings } from '@/lib/exports/export-warnings';

import ExportWarningsList from './ExportWarningsList';

import type { RoomListEntry } from '@/hooks/useRoomListFlow';
import type { ExportAccommodation } from '@/lib/exports/export-rows';
import type { RoomListCheck } from '@/lib/exports/room-list-export';

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

function CheckStats({ check }: { check: RoomListCheck }) {
  return (
    <dl className="space-y-1 text-sm text-gray-800">
      <Stat label="Aantal pelgrims" value={check.pilgrim_count} />
      <Stat label="Met diner" value={check.dinner_count} />
      <Stat label="Zonder bed" value={check.bedless_count} />
    </dl>
  );
}

function RoomSections({ check }: { check: RoomListCheck }) {
  if (check.sections.length === 0) {
    return null;
  }
  return (
    <p className="text-sm text-gray-800" data-testid="room-list-sections">
      {check.sections.map((section) => `${section.label}: ${section.room_count}`).join(' - ')}
    </p>
  );
}

function EntryBody({ entry }: { entry: RoomListEntry }) {
  const { check } = entry;
  if (entry.status === 'checking') {
    return (
      <p role="status" className="text-sm text-gray-600">
        Gegevens controleren...
      </p>
    );
  }
  if (entry.status === 'done') {
    return (
      <p role="status" className="text-sm text-green-700">
        {entry.downloadedFileName} is gedownload.
      </p>
    );
  }
  if (!check) {
    return null;
  }
  return (
    <div className="space-y-3">
      <RoomSections check={check} />
      <CheckStats check={check} />
      {hasExportWarnings(check) ? (
        <ExportWarningsList check={check} />
      ) : (
        <p className="text-sm text-green-700">Geen waarschuwingen.</p>
      )}
      {entry.status === 'exporting' && (
        <p role="status" className="text-sm text-gray-600">
          Bezig met exporteren...
        </p>
      )}
    </div>
  );
}

/** Per-accommodation block of step 2: loading, error, counts and warnings of one accommodation. */
export default function RoomListEntryCard({
  entry,
  accommodation,
}: {
  entry: RoomListEntry;
  accommodation: ExportAccommodation;
}) {
  return (
    <section
      className="space-y-3 rounded-lg border border-gray-200 p-4"
      data-testid={`room-list-entry-${accommodation.id}`}
    >
      <h3 className="font-semibold text-gray-900">
        {accommodation.hotel_name} - {accommodation.city}
      </h3>
      {entry.errorMessage && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {entry.errorMessage}
        </div>
      )}
      <EntryBody entry={entry} />
    </section>
  );
}
