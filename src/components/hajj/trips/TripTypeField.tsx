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
      <legend className="mb-2 block text-lg text-gray-700">{translate('label')}</legend>
      <div className="flex gap-8">
        {choices.map((choice) => (
          <label key={choice.type} className="flex items-center gap-2 text-lg text-gray-700">
            <input
              type="radio"
              name="trip_type"
              value={choice.type}
              checked={value === choice.type}
              onChange={() => onChange(choice.type)}
              className="h-4 w-4 accent-yellow-400"
            />
            {choice.label}
          </label>
        ))}
      </div>
      <p id="trip_type_help" className="mt-1 text-sm text-gray-500">
        {translate('help')}
      </p>
    </fieldset>
  );
}
