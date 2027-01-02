import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { formatList, formatNumber, joinNames } from '@/lib/i18n/format';
import { HAJJ_TRIP_TYPE } from '@/lib/utils/trip-type';
import { useAppLocale } from '@/hooks/useAppLocale';

import { offeredRoomTypes, priceOf } from '../domain/room-types';
import { WizardCard } from '../ui/WizardCard';

import type { TripCreationData } from '../domain/wizard-data';
import type { RoomCountMode } from '@/lib/utils/trip-schedule-settings';

interface TripSummaryCardProps {
  trip: TripCreationData;
  mode: RoomCountMode;
}

const NO_BREAK_SPACE = '\u00a0';

/** "1p € 2.450, 2p € 1.950": whole euros without decimals, as the organizer typed them. */
function usePriceLine({ trip }: TripSummaryCardProps): string {
  const translate = useTranslations('trips.create.schedule');
  const locale = useAppLocale();
  const prices = offeredRoomTypes(trip.room_types).flatMap((offer) => {
    const price = priceOf(offer);
    if (price === null) {
      return [];
    }
    const amount = formatNumber(price, locale, {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
    });
    const isolated = isolateLeftToRight(amount, locale);
    const text = translate('priceShort', { places: offer.places, price: isolated });
    return [text.replaceAll(' ', NO_BREAK_SPACE)];
  });
  return prices.length > 0 ? joinNames(prices, locale) : translate('noPrices');
}

function useRoomCountLine({ trip, mode }: TripSummaryCardProps): string {
  const translate = useTranslations('trips.create.schedule');
  const count = offeredRoomTypes(trip.room_types).reduce((sum, offer) => sum + offer.count, 0);
  return mode === 'fixed' ? translate('roomCount', { count }) : translate('countFromBookings');
}

export function TripSummaryCard(props: TripSummaryCardProps) {
  const { trip } = props;
  const translate = useTranslations('trips.create.schedule');
  const translateStays = useTranslations('trips.create.stays');
  const locale = useAppLocale();
  const priceLine = usePriceLine(props);
  const roomCountLine = useRoomCountLine(props);
  const stays = trip.cities.map((stay) =>
    translate('stay', {
      city: isolateLeftToRight(stay.city, locale),
      nights: translateStays('nightCount', { count: stay.nights }),
    }),
  );
  return (
    <WizardCard className="grid gap-3 md:grid-cols-[3fr_2fr]">
      <div>
        <h2 className="text-lg font-bold break-words text-gray-900">{trip.trip_name}</h2>
        <p className="text-gray-600">{formatList(stays, locale)}</p>
      </div>
      <div className="text-gray-600">
        {trip.trip_type !== HAJJ_TRIP_TYPE && <p>{priceLine}</p>}
        <p>{roomCountLine}</p>
      </div>
    </WizardCard>
  );
}
