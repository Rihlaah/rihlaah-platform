import { useTranslations } from 'next-intl';

import { HAJJ_TRIP_TYPE } from '@/lib/utils/trip-type';

import { CARD_TITLE } from '../ui/styles';
import { WizardCard } from '../ui/WizardCard';
import { RoomCountChoice } from './RoomCountChoice';
import { RoomTypeRow } from './RoomTypeRow';

import type { RoomTypeOffer } from '../domain/room-types';
import type { TripWizard } from '../hooks/use-trip-wizard';

/** Step 3: the room types with one price per person for the whole trip (card #853). */
export function RoomsStep({ wizard }: { wizard: TripWizard }) {
  const translate = useTranslations('trips.create.rooms');
  const { trip, mode, update } = wizard;
  const hasPrices = trip.trip_type !== HAJJ_TRIP_TYPE;
  const changeType = (index: number, patch: Partial<RoomTypeOffer>) =>
    update((data) => ({
      ...data,
      room_types: data.room_types.map((type, position) =>
        position === index ? { ...type, ...patch } : type,
      ),
    }));
  return (
    <div className="space-y-5">
      <WizardCard>
        <h2 className={CARD_TITLE}>{translate('title')}</h2>
        {hasPrices && <p className="mt-1.5 text-gray-600">{translate('priceHelp')}</p>}
        <ul className="mt-3.5">
          {trip.room_types.map((offer, index) => (
            <RoomTypeRow
              key={offer.room_type}
              offer={offer}
              mode={mode}
              hasPrice={hasPrices}
              onChange={(patch) => changeType(index, patch)}
            />
          ))}
        </ul>
      </WizardCard>
      <RoomCountChoice
        mode={mode}
        onChange={(chosen) => update((data) => ({ ...data, room_count_mode: chosen }))}
      />
    </div>
  );
}
