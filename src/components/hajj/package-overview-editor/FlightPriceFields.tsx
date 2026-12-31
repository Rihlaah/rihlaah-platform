'use client';

import { useTranslations } from 'next-intl';

import { HajjTextField } from '@/components/hajj/seasons/HajjFormField';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { HajjRoomType } from '@/lib/validations/hajj-package.schema';

// The price of a flight option per room type of the package.

interface PriceProps {
  id: string;
  prices: Record<HajjRoomType, string>;
  roomTypes: HajjRoomType[];
  errors: HajjFieldErrors;
  onChange: (prices: Record<HajjRoomType, string>) => void;
}

export default function FlightPriceFields(props: PriceProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.flights');
  const roomType = useTranslations('hajjSeasons.packages.roomTypes');
  return (
    <fieldset className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-3">
      <legend className="mb-2 text-sm font-semibold text-gray-900">{translate('prices')}</legend>
      {props.roomTypes.map((type) => (
        <HajjTextField
          key={type}
          id={`${props.id}-price-${type}`}
          inputMode="decimal"
          label={roomType(type)}
          value={props.prices[type]}
          errors={props.errors[type]}
          onChange={(value) => props.onChange({ ...props.prices, [type]: value })}
        />
      ))}
    </fieldset>
  );
}
