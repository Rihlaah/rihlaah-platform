'use client';

import { useTranslations } from 'next-intl';

import { cityIdOptions, hotelIdOptions } from '@/lib/utils/accommodation-options';
import { withPlaceholderOption } from '@/lib/utils/flight-options';
import { HajjSelectField, HajjTextField } from '@/components/hajj/seasons/HajjFormField';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { OverviewCatalog } from '@/hooks/useOverviewCatalog';
import type { OverviewStayValues } from '@/lib/services/hajj-overview-editor/overview-form-values';

interface StayFieldsProps {
  id: string;
  stay: OverviewStayValues;
  catalog: OverviewCatalog;
  errors: HajjFieldErrors;
  onChange: (patch: Partial<OverviewStayValues>) => void;
}

// A hotel belongs to one city, so changing the city empties the hotel.
function HotelFields({ id, stay, catalog, errors, onChange }: StayFieldsProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.stays');
  const city = { id: stay.cityId, label: stay.cityName };
  const hotel = { id: stay.accommodationId, label: stay.hotelName };
  const hotels = hotelIdOptions({
    accommodations: catalog.accommodations,
    cityId: stay.cityId,
    current: hotel,
  });
  return (
    <>
      <HajjSelectField
        id={`${id}-city`}
        label={translate('city')}
        value={stay.cityId}
        options={withPlaceholderOption(
          cityIdOptions(catalog.cities, city),
          translate('chooseCity'),
        )}
        onChange={(cityId) => onChange({ cityId, accommodationId: '' })}
      />
      <HajjSelectField
        id={`${id}-hotel`}
        label={translate('hotel')}
        value={stay.accommodationId}
        errors={errors.accommodationId}
        options={withPlaceholderOption(hotels, translate('chooseHotel'))}
        onChange={(accommodationId) => onChange({ accommodationId })}
      />
    </>
  );
}

export default function StayFields(props: StayFieldsProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.stays');
  const { id, stay, errors, onChange } = props;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <HotelFields {...props} />
      <HajjTextField
        id={`${id}-check-in`}
        type="date"
        label={translate('checkIn')}
        value={stay.checkInDate}
        errors={errors.checkInDate}
        onChange={(checkInDate) => onChange({ checkInDate })}
      />
      <HajjTextField
        id={`${id}-check-out`}
        type="date"
        label={translate('checkOut')}
        value={stay.checkOutDate}
        errors={errors.checkOutDate}
        onChange={(checkOutDate) => onChange({ checkOutDate })}
      />
    </div>
  );
}
