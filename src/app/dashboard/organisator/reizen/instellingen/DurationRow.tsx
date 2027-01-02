'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { formatDuration, parseDuration, stepDuration } from '@/lib/helpers/duration-input';
import {
  DEFAULT_TRIP_SCHEDULE_SETTINGS,
  type ScheduleDurationKey,
} from '@/lib/utils/trip-schedule-settings';

import SettingRow from './SettingRow';
import Stepper from './Stepper';

const ARROW_STEPS: Record<string, 1 | -1> = { ArrowUp: 1, ArrowDown: -1 };

interface DurationRowProps {
  field: ScheduleDurationKey;
  text: string;
  disabled: boolean;
  onChange: (text: string) => void;
}

export default function DurationRow({ field, text, disabled, onChange }: DurationRowProps) {
  const translate = useTranslations('trips.settings.defaults');
  const id = useId();
  const label = translate(`fields.${field}.label`);
  const minutes = parseDuration(text);
  const isInvalid = minutes === null;
  const step = (direction: 1 | -1) =>
    onChange(stepDuration(text, direction, DEFAULT_TRIP_SCHEDULE_SETTINGS[field]));
  const handleKeyDown = (event: React.KeyboardEvent) => {
    const direction = ARROW_STEPS[event.key];
    if (direction) {
      event.preventDefault();
      step(direction);
    }
  };
  return (
    <SettingRow label={label} hint={translate(`fields.${field}.hint`)} htmlFor={id}>
      <div>
        <Stepper label={label} disabled={disabled} invalid={isInvalid} onStep={step}>
          <input
            id={id}
            type="text"
            value={text}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            onBlur={() => minutes !== null && onChange(formatDuration(minutes))}
            onKeyDown={handleKeyDown}
            aria-invalid={isInvalid}
            aria-describedby={isInvalid ? `${id}-error` : `${id}-unit`}
            className="w-14 bg-transparent text-end font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500"
          />
          <span id={`${id}-unit`} className="ms-1 text-sm font-normal text-gray-500">
            {translate('unit')}
          </span>
        </Stepper>
        {isInvalid && (
          <p id={`${id}-error`} className="mt-1 max-w-60 text-sm text-red-600">
            {translate('durationInvalid')}
          </p>
        )}
      </div>
    </SettingRow>
  );
}
