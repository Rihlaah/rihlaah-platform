'use client';

import { useTranslations } from 'next-intl';

import {
  DEFAULT_TRIP_SCHEDULE_SETTINGS,
  type TripScheduleSettings,
} from '@/lib/utils/trip-schedule-settings';

import ScheduleFields from './ScheduleFields';
import SchedulePreview from './SchedulePreview';
import { type ScheduleDraft, scheduleDraftOf, scheduleOfDraft } from './settings-draft';
import SettingsCard from './SettingsCard';

interface ScheduleTimesCardProps {
  draft: ScheduleDraft;
  /** The stored times: the example shows them while a field cannot be read. */
  stored: TripScheduleSettings;
  locked: boolean;
  disabled: boolean;
  onChange: (patch: Partial<ScheduleDraft>) => void;
}

export default function ScheduleTimesCard({
  draft,
  stored,
  locked,
  disabled,
  onChange,
}: ScheduleTimesCardProps) {
  const translate = useTranslations('trips.settings.defaults');
  const reset = (
    <button
      type="button"
      onClick={() => onChange(scheduleDraftOf(DEFAULT_TRIP_SCHEDULE_SETTINGS))}
      disabled={disabled || locked}
      className="rounded font-bold text-amber-700 hover:underline focus-visible:ring-2 focus-visible:ring-yellow-500 focus-visible:outline-none disabled:opacity-50"
    >
      {translate('reset')}
    </button>
  );
  return (
    <SettingsCard title={translate('scheduleTitle')} action={reset}>
      <p className="mb-6 max-w-3xl text-gray-600">{translate('scheduleIntro')}</p>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_27rem]">
        <ScheduleFields draft={draft} locked={locked} disabled={disabled} onChange={onChange} />
        <SchedulePreview settings={scheduleOfDraft(draft, stored)} />
      </div>
    </SettingsCard>
  );
}
