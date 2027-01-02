'use client';

import { useTranslations } from 'next-intl';

import { HAJJ_TRIP_TYPE, UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';
import { useHajjModuleEnabled } from '@/hooks/useHajjModuleEnabled';

import type { TripType } from '@/lib/utils/trip-type';

// Card #766: the Umrah / Hadj choice of "Reis aanmaken", only for an organisation with the Hajj
// module. The type cannot be changed once the trip exists.

interface TripTypeFieldProps {
  value: TripType;
  onChange: (type: TripType) => void;
}

const CHOICE =
  'flex h-[46px] flex-1 cursor-pointer items-center justify-center rounded-lg border-2 text-gray-900 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-yellow-700 hover:bg-yellow-50';

export default function TripTypeField({ value, onChange }: TripTypeFieldProps) {
  const translate = useTranslations('trips.create.tripType');
  const hajjEnabled = useHajjModuleEnabled(true);
  if (!hajjEnabled) {
    return null;
  }
  const choices = [
    { type: UMRAH_TRIP_TYPE, label: translate('umrah') },
    { type: HAJJ_TRIP_TYPE, label: translate('hajj') },
  ];
  return (
    <fieldset aria-describedby="trip_type_help">
      <legend className="mb-1.5 block text-sm text-gray-700">{translate('label')}</legend>
      <div className="flex gap-2">
        {choices.map(({ type, label }) => (
          <label
            key={type}
            className={`${CHOICE} ${value === type ? 'border-yellow-400 bg-yellow-50' : 'border-gray-300 bg-white'}`}
          >
            <input
              type="radio"
              name="trip_type"
              value={type}
              checked={value === type}
              onChange={() => onChange(type)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
      <p id="trip_type_help" className="mt-1.5 text-sm text-gray-600">
        {translate('help')}
      </p>
    </fieldset>
  );
}
