'use client';

import { useTranslations } from 'next-intl';

import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';

import type { UpgradeExtraFields } from '@/lib/booking-settings/booking-categories';

export interface UpgradeHotelChoice {
  id: string;
  hotel_name?: string | null;
  city?: string | null;
}

interface UpgradeHotelFieldProps {
  extra: UpgradeExtraFields;
  /** The upgrade hotels of the trip. */
  hotels: UpgradeHotelChoice[];
  /** Present while the extra is being edited. */
  onChange?: (hotelId: string | undefined) => void;
}

/** The "Upgradehotel" cell of a trip extra (card #801). */
export default function UpgradeHotelField({ extra, hotels, onChange }: UpgradeHotelFieldProps) {
  const translate = useTranslations('trips.upgradeHotel');
  if (!isUpgradeExtra(extra)) {
    return <span className="text-gray-500">—</span>;
  }
  const label = (hotel: UpgradeHotelChoice) =>
    translate('option', { hotel: hotel.hotel_name ?? '', city: hotel.city ?? '' });
  const linked = hotels.find((hotel) => hotel.id === extra.trip_accommodation_id);

  if (!onChange) {
    return linked ? (
      <span className="text-gray-600">{label(linked)}</span>
    ) : (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-amber-800">
        {translate('notBookable')}
      </span>
    );
  }

  return (
    <div className="space-y-1">
      <select
        aria-label={translate('column')}
        aria-required="true"
        value={linked?.id ?? ''}
        onChange={(event) => onChange(event.target.value || undefined)}
        className={`rounded border px-3 py-2 text-sm text-gray-700 ${
          linked ? 'border-gray-300' : 'border-yellow-400 ring-2 ring-yellow-200'
        }`}
      >
        <option value="">{translate('choose')}</option>
        {hotels.map((hotel) => (
          <option key={hotel.id} value={hotel.id}>
            {label(hotel)}
          </option>
        ))}
      </select>
      {!linked && <p className="text-xs text-red-600">{translate('required')}</p>}
    </div>
  );
}
