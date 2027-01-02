import { type ReactNode } from 'react';

import { hasExportWarnings } from '@/lib/exports/export-warnings';
import { availableFormats } from '@/lib/exports/room-list-formats';
import { useExportText } from '@/hooks/useExportText';

import ExportWarningsList from './ExportWarningsList';

import type { RoomListEntry } from '@/hooks/useRoomListFlow';
import type { ExportAccommodation } from '@/lib/exports/export-rows';
import type { RoomListCheck, RoomListFormat } from '@/lib/exports/room-list-export';

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

function CheckStats({ check }: { check: RoomListCheck }) {
  const { translate } = useExportText();
  const guideCount = check.guide_count ?? 0;
  const organizerCount = check.organizer_count ?? 0;
  return (
    <dl className="space-y-1 text-sm text-gray-800">
      <Stat label={translate('common.pilgrimCount')} value={check.pilgrim_count} />
      {guideCount > 0 && <Stat label={translate('roomList.guides')} value={guideCount} />}
      {organizerCount > 0 && (
        <Stat label={translate('roomList.organizers')} value={organizerCount} />
      )}
      <Stat label={translate('roomList.dinner')} value={check.dinner_count} />
      <Stat label={translate('roomList.bedless')} value={check.bedless_count} />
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

function FormatChoice({
  entry,
  onToggleFormat,
}: {
  entry: RoomListEntry;
  onToggleFormat: (format: RoomListFormat) => void;
}) {
  const { translate } = useExportText();
  const formats = availableFormats(entry.check);
  if (formats.length < 2 || entry.status === 'exporting') {
    return null;
  }
  const onlyOneLeft = entry.selectedFormats.length === 1;
  return (
    <div className="space-y-1" data-testid="room-list-format-choice">
      {formats.map((format) => {
        const checked = entry.selectedFormats.includes(format);
        return (
          <label key={format} className="flex items-center gap-2 text-sm text-gray-800">
            <input
              type="checkbox"
              checked={checked}
              disabled={checked && onlyOneLeft}
              onChange={() => onToggleFormat(format)}
              className="h-4 w-4 accent-yellow-500"
            />
            {translate(`roomList.format.${format}`)}
          </label>
        );
      })}
    </div>
  );
}

function FileOutcomes({ entry }: { entry: RoomListEntry }) {
  const { translate, localize } = useExportText();
  return (
    <>
      {entry.selectedFormats.map((format) => {
        const outcome = entry.files[format];
        if (!outcome) {
          return null;
        }
        return outcome.status === 'done' ? (
          <p key={format} role="status" className="text-sm text-green-700">
            {translate('common.downloaded', { file: outcome.fileName ?? '' })}
          </p>
        ) : (
          <div
            key={format}
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {translate('roomList.formatFailed', {
              format: translate(`roomList.format.${format}`),
              message: localize(outcome.errorMessage ?? ''),
            })}
          </div>
        );
      })}
    </>
  );
}

function EntryBody({
  entry,
  onToggleFormat,
  children,
}: {
  entry: RoomListEntry;
  onToggleFormat: (format: RoomListFormat) => void;
  children?: ReactNode;
}) {
  const { translate } = useExportText();
  const { check } = entry;
  if (entry.status === 'checking') {
    return (
      <p role="status" className="text-sm text-gray-600">
        {translate('common.checking')}
      </p>
    );
  }
  if (entry.status === 'done') {
    return <FileOutcomes entry={entry} />;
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
        <p className="text-sm text-green-700">{translate('common.noWarnings')}</p>
      )}
      {children}
      <FormatChoice entry={entry} onToggleFormat={onToggleFormat} />
      <FileOutcomes entry={entry} />
      {entry.status === 'exporting' && (
        <p role="status" className="text-sm text-gray-600">
          {translate('footer.exporting')}
        </p>
      )}
    </div>
  );
}

/** Per-accommodation block of step 2: loading, error, counts and warnings of one accommodation. */
export default function RoomListEntryCard({
  entry,
  accommodation,
  onToggleFormat,
  children,
}: {
  entry: RoomListEntry;
  accommodation: ExportAccommodation;
  onToggleFormat: (format: RoomListFormat) => void;
  /** Card #867: the rooms that stay together, shown between the warnings and the files. */
  children?: ReactNode;
}) {
  const { localize } = useExportText();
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
          {localize(entry.errorMessage)}
        </div>
      )}
      <EntryBody entry={entry} onToggleFormat={onToggleFormat}>
        {children}
      </EntryBody>
    </section>
  );
}
