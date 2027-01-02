'use client';

import { useTranslations } from 'next-intl';

import ClockRow from './ClockRow';
import DurationRow from './DurationRow';

import type { ScheduleDraft } from './settings-draft';
import type { ScheduleDurationKey } from '@/lib/utils/trip-schedule-settings';

interface FieldsProps {
  draft: ScheduleDraft;
  /** The new columns are not there yet: only the first night limit can change. */
  locked: boolean;
  disabled: boolean;
  onChange: (patch: Partial<ScheduleDraft>) => void;
}

function useDurationRow({ draft, locked, disabled, onChange }: FieldsProps) {
  return function durationRow(field: ScheduleDurationKey) {
    return (
      <DurationRow
        field={field}
        text={draft.durations[field]}
        disabled={disabled || locked}
        onChange={(text) => onChange({ durations: { ...draft.durations, [field]: text } })}
      />
    );
  };
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="mb-6 min-w-0 last:mb-0">
      <legend className="mb-2 font-bold text-gray-900">{title}</legend>
      {children}
    </fieldset>
  );
}

export default function ScheduleFields(props: FieldsProps) {
  const translate = useTranslations('trips.settings.defaults.sections');
  const durationRow = useDurationRow(props);
  const { draft, locked, disabled, onChange } = props;
  return (
    <div className="min-w-0">
      <Group title={translate('arrival')}>
        {durationRow('arrivalTransferAfterLandingMinutes')}
        {durationRow('checkInAfterTransferMinutes')}
        <ClockRow
          field="firstNightCutoff"
          value={draft.firstNightCutoff}
          disabled={disabled}
          onChange={(firstNightCutoff) => onChange({ firstNightCutoff })}
        />
      </Group>
      <Group title={translate('checkOut')}>{durationRow('checkOutBeforeDepartureMinutes')}</Group>
      <Group title={translate('intercity')}>
        <ClockRow
          field="intercityDepartureTime"
          value={draft.intercityDepartureTime}
          disabled={disabled || locked}
          onChange={(intercityDepartureTime) => onChange({ intercityDepartureTime })}
        />
        {durationRow('busToCheckInMinutes')}
        {durationRow('trainStationTransferBeforeMinutes')}
        {durationRow('trainToHotelTransferMinutes')}
        {durationRow('stationToCheckInMinutes')}
      </Group>
      <Group title={translate('return')}>{durationRow('airportTransferBeforeFlightMinutes')}</Group>
    </div>
  );
}
