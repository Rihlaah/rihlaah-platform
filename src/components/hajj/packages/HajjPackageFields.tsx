import { useTranslations } from 'next-intl';

import { formatDateNumeric } from '@/lib/utils/date-time';
import { HajjSelectField, HajjTextField } from '@/components/hajj/seasons/HajjFormField';

import HajjRoomTypeField from './HajjRoomTypeField';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type {
  HajjPackageFormValues,
  HajjPackageTrip,
} from '@/lib/services/hajj-packages/hajj-package-types';

// Card #765: the inputs of the package form.

export interface PackageFieldsProps {
  values: HajjPackageFormValues;
  errors: HajjFieldErrors;
  trips: HajjPackageTrip[];
  onChange: (patch: Partial<HajjPackageFormValues>) => void;
}

function TripField({ values, errors, trips, onChange }: PackageFieldsProps) {
  const fields = useTranslations('hajjSeasons.packages.fields');
  const options = trips.map((trip) => ({
    value: trip.id,
    label: `${trip.name} (${formatDateNumeric(trip.startDate)} – ${formatDateNumeric(trip.endDate)})`,
  }));
  return (
    <HajjSelectField
      id="package-trip"
      label={fields('trip')}
      help={fields('tripHelp')}
      value={values.tripId}
      onChange={(tripId) => onChange({ tripId })}
      options={[{ value: '', label: fields('noTripOption') }, ...options]}
      errors={errors.tripId}
    />
  );
}

export default function HajjPackageFields(props: PackageFieldsProps) {
  const fields = useTranslations('hajjSeasons.packages.fields');
  const { values, errors, onChange } = props;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <HajjTextField
        id="package-name"
        label={fields('name')}
        value={values.name}
        onChange={(name) => onChange({ name })}
        errors={errors.name}
      />
      <HajjTextField
        id="package-nusuk-name"
        label={fields('nusukPackageName')}
        value={values.nusukPackageName}
        onChange={(nusukPackageName) => onChange({ nusukPackageName })}
        errors={errors.nusukPackageName}
      />
      <HajjTextField
        id="package-category"
        label={fields('category')}
        value={values.category}
        onChange={(category) => onChange({ category })}
        errors={errors.category}
      />
      <HajjTextField
        id="package-order"
        label={fields('sortOrder')}
        type="number"
        value={values.sortOrder}
        onChange={(sortOrder) => onChange({ sortOrder })}
        errors={errors.sortOrder}
      />
      <div className="sm:col-span-2">
        <HajjRoomTypeField
          chosen={values.roomTypes}
          errors={errors.roomTypes}
          onChange={(roomTypes) => onChange({ roomTypes })}
        />
      </div>
      <div className="sm:col-span-2">
        <TripField {...props} />
      </div>
    </div>
  );
}
