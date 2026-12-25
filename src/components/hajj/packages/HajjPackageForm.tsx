'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { createHajjPackageInputSchema } from '@/lib/validations/hajj-package.schema';

import HajjPackageFields from './HajjPackageFields';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { Translate } from '@/lib/i18n/translate';
import type {
  HajjPackageFormValues,
  HajjPackageTrip,
} from '@/lib/services/hajj-packages/hajj-package-types';

// Card #765: the one package form, for create and edit. The same schema as the API checks it first,
// so a mistake shows next to its field without a round trip; the server answers the rest.

interface HajjPackageFormProps {
  title: string;
  initialValues: HajjPackageFormValues;
  trips: HajjPackageTrip[];
  isSaving: boolean;
  serverErrors: HajjFieldErrors;
  formError: string | null;
  onSubmit: (values: HajjPackageFormValues) => void;
  onCancel: () => void;
}

function clientErrorsOf(values: HajjPackageFormValues, translate: Translate): HajjFieldErrors {
  const result = createHajjPackageInputSchema(translate).safeParse(values);
  return result.success ? {} : (result.error.flatten().fieldErrors as HajjFieldErrors);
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

export default function HajjPackageForm(props: HajjPackageFormProps) {
  const validation = useTranslations('hajjSeasons.packages.validation');
  const [values, setValues] = useState(props.initialValues);
  const [clientErrors, setClientErrors] = useState<HajjFieldErrors>({});

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = clientErrorsOf(values, validation);
    setClientErrors(found);
    if (Object.keys(found).length === 0) {
      props.onSubmit(values);
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4 rounded-lg border border-gray-200 bg-white p-5"
    >
      <h2 className="text-lg font-semibold text-gray-900">{props.title}</h2>
      {props.formError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          {props.formError}
        </p>
      )}
      <HajjPackageFields
        values={values}
        errors={{ ...props.serverErrors, ...clientErrors }}
        trips={props.trips}
        onChange={(patch) => setValues({ ...values, ...patch })}
      />
      <FormButtons isSaving={props.isSaving} onCancel={props.onCancel} />
    </form>
  );
}
