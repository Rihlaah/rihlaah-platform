'use client';

import { useTranslations } from 'next-intl';

import { HajjTextField } from '@/components/hajj/seasons/HajjFormField';
import { useHajjOverviewForm } from '@/hooks/useHajjOverviewForm';

import FlightList from './FlightList';
import StayList from './StayList';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { OverviewCatalog } from '@/hooks/useOverviewCatalog';
import type { OverviewFormValues } from '@/lib/services/hajj-overview-editor/overview-form-values';
import type { HajjRoomType } from '@/lib/validations/hajj-package.schema';

interface OverviewFormProps {
  seasonId: string;
  packageId: string;
  roomTypes: HajjRoomType[];
  initialValues: OverviewFormValues;
  catalog: OverviewCatalog;
  onClose: () => void;
}

interface PeriodProps {
  values: OverviewFormValues;
  errors: HajjFieldErrors;
  onChange: (patch: Partial<OverviewFormValues>) => void;
}

function PeriodFields({ values, errors, onChange }: PeriodProps) {
  const translate = useTranslations('hajjSeasons.packages.overview.period');
  return (
    <fieldset className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
      <legend className="mb-2 font-semibold text-gray-900">{translate('title')}</legend>
      <HajjTextField
        id="overview-start"
        type="date"
        label={translate('start')}
        value={values.startDate}
        errors={errors.startDate}
        onChange={(startDate) => onChange({ startDate })}
      />
      <HajjTextField
        id="overview-end"
        type="date"
        label={translate('end')}
        value={values.endDate}
        errors={errors.endDate}
        onChange={(endDate) => onChange({ endDate })}
      />
    </fieldset>
  );
}

function FormButtons({ isSaving, onCancel }: { isSaving: boolean; onCancel: () => void }) {
  const translate = useTranslations('hajjSeasons.packages.form');
  return (
    <div className="flex flex-wrap gap-3">
      <button
        type="submit"
        disabled={isSaving}
        className="rounded-lg bg-yellow-500 px-6 py-2 font-medium text-white hover:bg-yellow-600 disabled:opacity-50"
      >
        {isSaving ? translate('busy') : translate('save')}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg border border-gray-300 px-6 py-2 font-medium text-gray-700 hover:bg-gray-50"
      >
        {translate('cancel')}
      </button>
    </div>
  );
}

export default function OverviewForm({ catalog, onClose, ...options }: OverviewFormProps) {
  const form = useHajjOverviewForm({ ...options, onSaved: onClose });
  return (
    <form onSubmit={form.submit} noValidate className="flex flex-col gap-6">
      <PeriodFields values={form.values} errors={form.errors} onChange={form.change} />
      <StayList
        stays={form.values.stays}
        catalog={catalog}
        errors={form.errors}
        onChange={(stays) => form.change({ stays })}
      />
      <FlightList
        flights={form.values.flights}
        catalog={catalog}
        roomTypes={options.roomTypes}
        errors={form.errors}
        onChange={(flights) => form.change({ flights })}
      />
      {form.formError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          {form.formError}
        </p>
      )}
      <FormButtons isSaving={form.isSaving} onCancel={onClose} />
    </form>
  );
}
