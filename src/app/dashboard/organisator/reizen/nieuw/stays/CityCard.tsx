import { useTranslations } from 'next-intl';

import { cityOptions, hotelOptions } from '@/lib/utils/accommodation-options';
import { HAJJ_TRIP_TYPE } from '@/lib/utils/trip-type';
import { useActiveAccommodations, useActiveCities } from '@/hooks/queries/useReferenceData';
import { useLeftToRight } from '@/hooks/useMoney';

import { withCity, withHotel, withoutCity, withStayPatch } from '../domain/stays';
import { SelectField } from '../ui/SelectField';
import { CARD_TITLE } from '../ui/styles';
import { WizardCard } from '../ui/WizardCard';
import { NightsStepper } from './NightsStepper';
import { StayPeriod } from './StayPeriod';
import { UpgradeHotelChoice } from './UpgradeHotelChoice';
import { useCityName } from './use-city-name';

import type { TripCreationData } from '../domain/wizard-data';
import type { UpdateTrip } from '../hooks/use-trip-wizard';

export interface CityCardProps {
  trip: TripCreationData;
  index: number;
  update: UpdateTrip;
}

function HotelFields({ trip, index, update }: CityCardProps) {
  const translate = useTranslations('trips.create.stays');
  const isolate = useLeftToRight();
  const { data: cities = [], isPending: areCitiesPending } = useActiveCities();
  const { data: accommodations = [], isPending: areHotelsPending } = useActiveAccommodations();
  const stay = trip.cities[index];
  const hotels = hotelOptions({
    accommodations,
    cities,
    cityName: stay.city,
    currentHotelName: stay.hotel_name,
  });
  const isLoaded = !areCitiesPending && !areHotelsPending;
  const hasNoHotels = Boolean(stay.city) && isLoaded && hotels.length === 0;
  return (
    <>
      <SelectField
        label={translate('city')}
        value={stay.city}
        options={[{ value: '', label: translate('selectCity') }, ...cityOptions(cities, stay.city)]}
        onChange={(city) => update((data) => withCity(data, index, city))}
      />
      <SelectField
        label={translate('hotel')}
        value={stay.hotel_name}
        disabled={!stay.city}
        options={[{ value: '', label: translate('selectHotel') }, ...hotels]}
        help={hasNoHotels ? translate('noHotels', { city: isolate(stay.city) }) : undefined}
        onChange={(hotel) => update((data) => withHotel(data, index, hotel))}
      />
    </>
  );
}

/** One city of the trip: its hotel, its nights and the dates that follow from them. */
export function CityCard({ trip, index, update }: CityCardProps) {
  const translate = useTranslations('trips.create.stays');
  const cityName = useCityName(trip);
  const stay = trip.cities[index];
  const name = cityName(index);
  const hasUpgrade = trip.trip_type !== HAJJ_TRIP_TYPE && Boolean(stay.hotel_name);
  return (
    <WizardCard label={name}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={CARD_TITLE}>{name}</h2>
        <StayPeriod stay={stay} isFirst={index === 0} />
      </div>
      <div className="grid items-start gap-4 md:grid-cols-[17fr_30fr_11.4fr]">
        <HotelFields trip={trip} index={index} update={update} />
        <NightsStepper
          nights={stay.nights}
          city={name}
          onChange={(nights) => update((data) => withStayPatch(data, index, { nights }))}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        {hasUpgrade ? <UpgradeHotelChoice trip={trip} index={index} update={update} /> : <span />}
        {trip.cities.length > 1 && (
          <button
            type="button"
            onClick={() => update((data) => withoutCity(data, index))}
            aria-label={`${translate('removeCity')}: ${name}`}
            className="rounded px-1 text-sm text-gray-600 hover:underline"
          >
            {translate('removeCity')}
          </button>
        )}
      </div>
    </WizardCard>
  );
}
