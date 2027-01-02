import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { LINK_BUTTON } from '../ui/styles';
import { useScheduleText } from './schedule-text';
import { TimeEditor } from './TimeEditor';

import type { ScheduleRow as Row, ScheduleTime } from '../domain/schedule';

interface ScheduleRowProps {
  row: Row;
  /** Absent when the times can no longer change. */
  onChangeTime?: (edit: ScheduleTime, time: string) => void;
}

/** One moment of the schedule; "Wijzig" changes its time on the spot. */
export function ScheduleRow({ row, onChangeTime }: ScheduleRowProps) {
  const translate = useTranslations('trips.create.schedule');
  const scheduleText = useScheduleText();
  const [isEditing, setIsEditing] = useState(false);
  const what = scheduleText(row.text);
  const { edit } = row;
  const save = (time: string) => {
    setIsEditing(false);
    if (edit && time && time !== row.time) {
      onChangeTime?.(edit, time);
    }
  };
  return (
    <li className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 py-1.5 text-gray-900 sm:py-0">
      {isEditing ? (
        <TimeEditor
          what={what}
          time={row.time}
          onSave={save}
          onCancel={() => setIsEditing(false)}
        />
      ) : (
        <span className="w-15 text-lg font-bold">{row.time}</span>
      )}
      <span className="w-15 text-sm text-gray-600">{translate(`kinds.${row.kind}`)}</span>
      <span className="min-w-0 flex-1 basis-48">{what}</span>
      {edit && onChangeTime && !isEditing && (
        <button
          type="button"
          onClick={() => setIsEditing(true)}
          aria-label={translate('editTime', { what })}
          className={`text-sm sm:me-4 ${LINK_BUTTON}`}
        >
          {translate('edit')}
        </button>
      )}
    </li>
  );
}
