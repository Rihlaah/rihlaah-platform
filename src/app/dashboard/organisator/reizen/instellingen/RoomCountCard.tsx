'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import SettingsCard from './SettingsCard';

import type { RoomCountMode } from '@/lib/utils/room-count-mode';

const OPTIONS = [
  { mode: 'from_bookings', key: 'fromBookings' },
  { mode: 'fixed', key: 'fixed' },
] as const;

interface RoomCountCardProps {
  value: RoomCountMode;
  disabled: boolean;
  onChange: (mode: RoomCountMode) => void;
}

export default function RoomCountCard({ value, disabled, onChange }: RoomCountCardProps) {
  const translate = useTranslations('trips.settings.defaults');
  const id = useId();
  return (
    <SettingsCard title={translate('roomsTitle')}>
      <p className="mb-4 text-gray-600">{translate('roomsIntro')}</p>
      <div
        role="radiogroup"
        aria-label={translate('roomsTitle')}
        className="grid gap-4 md:grid-cols-2"
      >
        {OPTIONS.map(({ mode, key }) => (
          <label
            key={mode}
            className={`block rounded-xl border-2 p-5 focus-within:ring-2 focus-within:ring-yellow-500 ${
              value === mode ? 'border-yellow-400 bg-yellow-50' : 'border-gray-300'
            } ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
          >
            <input
              type="radio"
              name={`${id}-mode`}
              checked={value === mode}
              disabled={disabled}
              onChange={() => onChange(mode)}
              aria-labelledby={`${id}-${mode}`}
              aria-describedby={`${id}-${mode}-help`}
              className="sr-only"
            />
            <span id={`${id}-${mode}`} className="block font-bold text-gray-900">
              {translate(`rooms.${key}.label`)}
            </span>
            <span id={`${id}-${mode}-help`} className="block text-sm text-gray-600">
              {translate(`rooms.${key}.help`)}
            </span>
          </label>
        ))}
      </div>
    </SettingsCard>
  );
}
