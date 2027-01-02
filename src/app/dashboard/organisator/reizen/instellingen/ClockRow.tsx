'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import SettingRow from './SettingRow';

type ClockField = 'firstNightCutoff' | 'intercityDepartureTime';

interface ClockRowProps {
  field: ClockField;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

export default function ClockRow({ field, value, disabled, onChange }: ClockRowProps) {
  const translate = useTranslations('trips.settings.defaults');
  const id = useId();
  return (
    <SettingRow
      label={translate(`fields.${field}.label`)}
      hint={translate(`fields.${field}.hint`)}
      htmlFor={id}
    >
      <input
        id={id}
        type="time"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-14 w-60 rounded-lg border border-gray-400 px-4 text-gray-900 focus-visible:ring-2 focus-visible:ring-yellow-500 focus-visible:outline-none disabled:opacity-60"
      />
    </SettingRow>
  );
}
