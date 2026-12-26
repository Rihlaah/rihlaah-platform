'use client';

import { useLocale, useTranslations } from 'next-intl';

import { useMoney } from '@/hooks/useMoney';

import type { SelectOption } from '@/lib/utils/accommodation-options';

interface UpgradeHotelBlockProps {
  standardName: string;
  hotelName: string;
  /** Price per person of the extra that books this hotel. */
  price?: number | null;
  /** The formatted check-in and check-out of the standard hotel. */
  follows?: { from: string; until: string } | null;
  /** True when the zone of the hotel is known: the times are then called local. */
  followsLocalTime?: boolean;
  /** Bookable room types of the standard hotel this hotel lacks, e.g. "4-persoons". */
  missingRoomTypes: string[];
  /** Present while the stay is being edited. */
  edit?: {
    options: SelectOption[];
    onHotelChange: (hotelName: string) => void;
    onRemove: () => void;
  };
}

function MissingRoomTypeWarning(props: { upgrade: string; standard: string; roomTypes: string[] }) {
  const translate = useTranslations('trips.upgradeHotel');
  const locale = useLocale();
  const names = props.roomTypes.map((roomType) => {
    const size = Number.parseInt(roomType, 10);
    return Number.isNaN(size) ? roomType : translate('roomType', { size });
  });
  const list = (type: 'conjunction' | 'disjunction') =>
    new Intl.ListFormat(locale, { type }).format(names);

  return (
    <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
      {translate.rich('missingRoomType', {
        upgrade: props.upgrade,
        standard: props.standard,
        rooms: list('conjunction'),
        roomsEither: list('disjunction'),
        strong: (chunks) => <strong>{chunks}</strong>,
      })}
    </p>
  );
}

function HotelValue({ hotelName, edit }: Pick<UpgradeHotelBlockProps, 'hotelName' | 'edit'>) {
  const translate = useTranslations('trips.upgradeHotel');
  if (!edit) {
    return (
      <p dir="auto" className="text-lg text-gray-900">
        <bdi>{hotelName}</bdi>
      </p>
    );
  }
  return (
    <select
      aria-label={translate('hotel')}
      value={hotelName}
      onChange={(event) => edit.onHotelChange(event.target.value)}
      className="h-9 w-full max-w-[400px] rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900"
    >
      <option value="">{translate('selectHotel')}</option>
      {edit.options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** The upgrade hotel nested under its standard hotel (card #801). */
export default function UpgradeHotelBlock(props: UpgradeHotelBlockProps) {
  const { standardName, hotelName, price, follows, followsLocalTime, missingRoomTypes, edit } =
    props;
  const translate = useTranslations('trips.upgradeHotel');
  const translateTimeZone = useTranslations('trips.timeZone');
  const money = useMoney();

  return (
    <div className="ms-6 mt-4 rounded-lg border border-s-4 border-gray-200 border-s-yellow-400 bg-yellow-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-gray-900">
          ↳ {translate('title')}{' '}
          {price ? (
            <span className="ms-1 rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-semibold text-yellow-800">
              {translate('price', { price: money(price) })}
            </span>
          ) : null}
        </p>
        {edit && (
          <button
            type="button"
            onClick={edit.onRemove}
            className="font-medium text-red-600 underline hover:text-red-800"
          >
            {translate('remove')}
          </button>
        )}
      </div>
      <p className="mt-2 text-sm font-semibold text-gray-700">{translate('hotel')}</p>
      <HotelValue hotelName={hotelName} edit={edit} />
      <p className="mt-1 text-sm text-gray-600">
        {follows
          ? translate('follows', { hotel: standardName, ...follows })
          : translate('followsNoDates', { hotel: standardName })}
        {follows && followsLocalTime ? (
          <span className="block text-xs">{translateTimeZone('placeTime')}</span>
        ) : null}
      </p>
      {missingRoomTypes.length > 0 && (
        <MissingRoomTypeWarning
          upgrade={hotelName}
          standard={standardName}
          roomTypes={missingRoomTypes}
        />
      )}
    </div>
  );
}
