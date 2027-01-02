'use client';

import { useTranslations } from 'next-intl';

import { tripScheduleSettingsOf } from '@/lib/utils/trip-schedule-settings';

import GeneralSettingsCard from './GeneralSettingsCard';
import RoomCountCard from './RoomCountCard';
import ScheduleTimesCard from './ScheduleTimesCard';
import { hasScheduleColumns, isSavableDraft, type SettingsDraft } from './settings-draft';

import type { SaveState } from './use-trip-defaults';
import type { TripSettings } from '@/lib/types';

interface SaveBarProps {
  state: SaveState;
  saving: boolean;
  canSave: boolean;
  onSave: () => void;
}

function SaveBar({ state, saving, canSave, onSave }: SaveBarProps) {
  const translate = useTranslations('trips.settings.defaults');
  const translateCommon = useTranslations('common');
  return (
    <div className="flex flex-wrap items-center justify-end gap-4">
      {state?.kind === 'error' && (
        <p role="alert" className="text-red-700">
          {state.message}
        </p>
      )}
      <p role="status" className="text-green-700">
        {state?.kind === 'saved' ? translate('saved') : ''}
      </p>
      <button
        type="button"
        onClick={onSave}
        disabled={saving || !canSave}
        className="h-14 rounded-lg bg-yellow-400 px-9 font-bold text-gray-900 hover:bg-yellow-500 focus-visible:ring-2 focus-visible:ring-yellow-600 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? translateCommon('status.saving') : translateCommon('actions.save')}
      </button>
    </div>
  );
}

interface TripDefaultsFormProps {
  row: TripSettings;
  draft: SettingsDraft;
  saving: boolean;
  saveState: SaveState;
  onChange: (patch: Partial<SettingsDraft>) => void;
  onSave: () => void;
}

export default function TripDefaultsForm(props: TripDefaultsFormProps) {
  const { row, draft, saving, saveState, onChange, onSave } = props;
  const translate = useTranslations('trips.settings.defaults');
  const locked = !hasScheduleColumns(row);
  return (
    <div className="space-y-8">
      {locked && (
        <p className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-gray-800">
          {translate('unavailable')}
        </p>
      )}
      <ScheduleTimesCard
        draft={draft}
        stored={tripScheduleSettingsOf(row)}
        locked={locked}
        disabled={saving}
        onChange={onChange}
      />
      <RoomCountCard
        value={draft.roomCountMode}
        disabled={saving || locked}
        onChange={(roomCountMode) => onChange({ roomCountMode })}
      />
      <GeneralSettingsCard draft={draft} disabled={saving} onChange={onChange} />
      <SaveBar state={saveState} saving={saving} canSave={isSavableDraft(draft)} onSave={onSave} />
    </div>
  );
}
