'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/helpers/utils';

import type { RoomCountMode } from '@/lib/utils/room-count-mode';

const OPTIONS = [
  { mode: 'from_bookings', label: 'fromBookings', help: 'fromBookingsHelp' },
  { mode: 'fixed', label: 'fixed', help: 'fixedHelp' },
] as const;

interface RoomCountModeChoiceProps {
  value: RoomCountMode;
  onChange: (mode: RoomCountMode) => void;
  disabled?: boolean;
}

interface ModeOptionProps {
  groupName: string;
  label: string;
  checked: boolean;
  disabled: boolean;
  onSelect: () => void;
}

function ModeOption({ groupName, label, checked, disabled, onSelect }: ModeOptionProps) {
  return (
    <label
      className={cn(
        'flex items-center justify-center rounded-lg border p-3 text-center text-gray-800',
        'focus-within:ring-2 focus-within:ring-yellow-500',
        checked ? 'border-yellow-400 bg-yellow-50' : 'border-gray-300 bg-white',
        disabled ? 'opacity-60' : 'cursor-pointer',
      )}
    >
      <input
        type="radio"
        name={groupName}
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
        className="sr-only"
      />
      {label}
    </label>
  );
}

/** Card #853, design 3: who decides the number of rooms. */
export default function RoomCountModeChoice({
  value,
  onChange,
  disabled = false,
}: RoomCountModeChoiceProps) {
  const translate = useTranslations('trips.rooms.countMode');
  const groupName = useId();
  const selected = OPTIONS.find(({ mode }) => mode === value) ?? OPTIONS[0];
  return (
    <fieldset className="rounded-lg border border-gray-300 px-4 pt-2 pb-4">
      <legend className="px-1 text-sm text-gray-600">{translate('title')}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {OPTIONS.map(({ mode, label }) => (
          <ModeOption
            key={mode}
            groupName={groupName}
            label={translate(label)}
            checked={mode === selected.mode}
            disabled={disabled}
            onSelect={() => onChange(mode)}
          />
        ))}
      </div>
      <p className="mt-3 text-sm text-gray-600">{translate(selected.help)}</p>
    </fieldset>
  );
}
