'use client';

import { Fragment, type ReactNode, useId } from 'react';
import { useTranslations } from 'next-intl';

import { standardHotels, upgradeHotelsOf } from '@/lib/utils/upgrade-hotels';
import SectionTitle from '@/components/layout/SectionTitle';

export interface RoomsHotel {
  id: string;
  city: string;
  hotel_name: string;
  upgrade_of_id?: string | null;
}

export interface HotelRoomStatus {
  hasRoomTypes: boolean;
  hasAssignments: boolean;
}

interface StayRoomCardsProps<Hotel extends RoomsHotel> {
  accommodations: Hotel[];
  statusOf: (accommodationId: string) => HotelRoomStatus;
  onView: (accommodationId: string) => void;
  /** The card of a city with one hotel. */
  renderHotel: (hotel: Hotel) => ReactNode;
}

function StatusValue({ label, entered }: { label: string; entered: boolean }) {
  const translate = useTranslations('trips.detail.rooms');
  return (
    <div>
      <p className="text-lg font-bold text-gray-900">{label}</p>
      <p className="text-lg text-gray-900">{translate(entered ? 'entered' : 'notEntered')}</p>
    </div>
  );
}

function HotelStatus({ hotel, status }: { hotel: RoomsHotel; status: HotelRoomStatus }) {
  const translate = useTranslations('trips.detail');
  const translateStay = useTranslations('trips.rooms.stay');
  const nameId = useId();
  const isUpgrade = Boolean(hotel.upgrade_of_id);
  return (
    <div
      role="group"
      aria-labelledby={nameId}
      className="grid min-w-0 grid-cols-1 content-start gap-4 break-words"
    >
      <div>
        <p className="text-lg font-bold text-gray-900">{translate('accommodation.hotel')}</p>
        <p dir="auto" className="text-lg text-gray-900">
          <bdi id={nameId}>{hotel.hotel_name}</bdi>
        </p>
        <span
          className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-semibold ${
            isUpgrade ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-700'
          }`}
        >
          {translateStay(isUpgrade ? 'upgrade' : 'standard')}
        </span>
      </div>
      <StatusValue label={translate('rooms.availability')} entered={status.hasRoomTypes} />
      <StatusValue
        label={translate('sections.rooms')}
        entered={status.hasRoomTypes && status.hasAssignments}
      />
    </div>
  );
}

function StayCard<Hotel extends RoomsHotel>({
  hotels,
  statusOf,
  onView,
}: Pick<StayRoomCardsProps<Hotel>, 'statusOf' | 'onView'> & { hotels: Hotel[] }) {
  const translateCommon = useTranslations('common.actions');
  const [standard] = hotels;
  return (
    <div className="flex flex-col rounded-lg border border-gray-200 p-4">
      <SectionTitle title={standard.city} className="mb-4" />
      {/* Two columns while each can be 13rem wide, else the hotels stack. */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(13rem,50%_-_0.5rem)),1fr))] gap-x-4 gap-y-8">
        {hotels.map((hotel) => (
          <HotelStatus key={hotel.id} hotel={hotel} status={statusOf(hotel.id)} />
        ))}
      </div>
      <div className="mt-8 flex justify-center">
        <button
          onClick={() => onView(standard.id)}
          className="w-3/5 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
        >
          {translateCommon('view')}
        </button>
      </div>
    </div>
  );
}

/** One card per city; a city with an upgrade hotel shows both hotels in it (card #803). */
export default function StayRoomCards<Hotel extends RoomsHotel>(props: StayRoomCardsProps<Hotel>) {
  const { accommodations, renderHotel } = props;
  return standardHotels(accommodations).map((stay) => {
    const upgrades = upgradeHotelsOf(accommodations, stay.id);
    return upgrades.length === 0 ? (
      <Fragment key={stay.id}>{renderHotel(stay)}</Fragment>
    ) : (
      <StayCard key={stay.id} {...props} hotels={[stay, ...upgrades]} />
    );
  });
}
