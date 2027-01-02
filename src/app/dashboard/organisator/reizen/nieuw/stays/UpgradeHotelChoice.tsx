import { useTranslations } from 'next-intl';

import { hotelOptions } from '@/lib/utils/accommodation-options';
import { useActiveAccommodations, useActiveCities } from '@/hooks/queries/useReferenceData';

import { withStayPatch } from '../domain/stays';
import { SelectField } from '../ui/SelectField';
import { LINK_BUTTON } from '../ui/styles';

import type { CityCardProps } from './CityCard';

/** Card #801: the optional upgrade hotel of a city, another hotel than the standard one. */
export function UpgradeHotelChoice({ trip, index, update }: CityCardProps) {
  const translate = useTranslations('trips.create.stays');
  const { data: cities = [] } = useActiveCities();
  const { data: accommodations = [] } = useActiveAccommodations();
  const stay = trip.cities[index];
  const choose = (hotel: string | undefined) =>
    update((data) => withStayPatch(data, index, { upgrade_hotel_name: hotel }));

  if (stay.upgrade_hotel_name === undefined) {
    return (
      <button type="button" onClick={() => choose('')} className={`-ms-1 ${LINK_BUTTON}`}>
        {translate('addUpgrade')}
      </button>
    );
  }
  const hotels = hotelOptions({
    accommodations,
    cities,
    cityName: stay.city,
    currentHotelName: stay.upgrade_hotel_name,
  }).filter((option) => option.value !== stay.hotel_name);
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-full sm:w-96">
        <SelectField
          label={translate('upgradeHotel')}
          value={stay.upgrade_hotel_name}
          options={[{ value: '', label: translate('selectHotel') }, ...hotels]}
          onChange={choose}
        />
      </div>
      <button type="button" onClick={() => choose(undefined)} className={`mb-2.5 ${LINK_BUTTON}`}>
        {translate('removeUpgrade')}
      </button>
    </div>
  );
}
