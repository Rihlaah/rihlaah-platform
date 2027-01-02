import { useTranslations } from 'next-intl';

import { ChoiceCard } from '../ui/ChoiceCard';

import type { RoomCountMode } from '@/lib/utils/trip-schedule-settings';

interface RoomCountChoiceProps {
  mode: RoomCountMode;
  onChange: (mode: RoomCountMode) => void;
}

/** Whether the bookings or the organizer decide how many rooms there are. */
export function RoomCountChoice({ mode, onChange }: RoomCountChoiceProps) {
  const translate = useTranslations('trips.create.rooms');
  const isFixed = mode === 'fixed';
  return (
    <fieldset className="rounded-xl border border-gray-200 bg-white px-4 pt-4 pb-5 sm:px-6">
      <legend className="px-2 font-bold text-gray-900">{translate('modeTitle')}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <ChoiceCard
          name="room-count-mode"
          checked={!isFixed}
          onChange={() => onChange('from_bookings')}
          className="text-center"
        >
          {translate('fromBookings')}
        </ChoiceCard>
        <ChoiceCard
          name="room-count-mode"
          checked={isFixed}
          onChange={() => onChange('fixed')}
          className="text-center"
        >
          {translate('fixed')}
        </ChoiceCard>
      </div>
      <p className="mt-3 text-gray-600">
        {isFixed ? translate('fixedHelp') : translate('fromBookingsHelp')}
      </p>
    </fieldset>
  );
}
