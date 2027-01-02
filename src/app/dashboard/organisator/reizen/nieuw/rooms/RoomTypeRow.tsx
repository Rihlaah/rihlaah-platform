import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { hasInvalidPrice, isStandardRoomType } from '../domain/room-types';
import { CHECKBOX, FIELD } from '../ui/styles';

import type { RoomTypeOffer } from '../domain/room-types';
import type { RoomCountMode } from '@/lib/utils/trip-schedule-settings';

interface RoomTypeRowProps {
  offer: RoomTypeOffer;
  mode: RoomCountMode;
  hasPrice: boolean;
  onChange: (patch: Partial<RoomTypeOffer>) => void;
}

interface SideInputProps {
  shown: string;
  /** The name for a screen reader: it also says which room type. */
  name: string;
  value: string;
  inputMode: 'decimal' | 'numeric';
  isInvalid?: boolean;
  className: string;
  onChange: (text: string) => void;
}

function SideInput({ shown, name, isInvalid, className, onChange, ...input }: SideInputProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2.5">
      <label htmlFor={id} className="text-sm text-gray-700">
        {shown}
      </label>
      <input
        {...input}
        id={id}
        type="text"
        autoComplete="off"
        aria-label={name}
        aria-invalid={isInvalid || undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`${FIELD} ${className} ${isInvalid ? 'border-red-600' : ''}`}
      />
    </div>
  );
}

const digitsOf = (text: string): number => Number(text.replace(/\D/g, '').slice(0, 3));

export function RoomTypeRow({ offer, mode, hasPrice, onChange }: RoomTypeRowProps) {
  const translate = useTranslations('trips.create.rooms');
  const type = isStandardRoomType(offer)
    ? translate('type', { places: offer.places })
    : offer.room_type;
  return (
    <li className="flex min-h-[77px] flex-wrap items-center justify-between gap-3 border-t border-gray-200 py-3">
      <label className="flex items-center gap-4 ps-1 font-bold text-gray-900">
        <input
          type="checkbox"
          checked={offer.offered}
          onChange={(event) => onChange({ offered: event.target.checked })}
          className={CHECKBOX}
        />
        {type}
      </label>
      {offer.offered && (
        <div className="flex flex-wrap items-center gap-5">
          {mode === 'fixed' && (
            <SideInput
              shown={translate('count')}
              name={translate('countFor', { type })}
              value={offer.count > 0 ? String(offer.count) : ''}
              inputMode="numeric"
              className="!w-20"
              onChange={(text) => onChange({ count: digitsOf(text) })}
            />
          )}
          {hasPrice && (
            <SideInput
              shown={`${translate('price')} €`}
              name={translate('priceFor', { type })}
              value={offer.price}
              inputMode="decimal"
              isInvalid={hasInvalidPrice(offer)}
              className="!w-52"
              onChange={(price) => onChange({ price })}
            />
          )}
        </div>
      )}
    </li>
  );
}
