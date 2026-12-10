'use client';

import { useState } from 'react';

import { hajjSeasonInputSchema } from '@/lib/validations/hajj-season.schema';

import HajjSeasonBasicFields from './HajjSeasonBasicFields';
import HajjSeasonContactFields from './HajjSeasonContactFields';
import HajjSeasonRulesFields from './HajjSeasonRulesFields';
import HajjSeasonWindowFields from './HajjSeasonWindowFields';

import type { HajjFieldErrors } from './HajjFormField';
import type { SeasonFieldGroupProps } from './HajjSeasonBasicFields';
import type { HajjSeasonFormValues } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: the one season form, for create and edit. The same schema as the API checks it first,
// so a mistake shows next to its field without a round trip; the server answers the rest.

interface HajjSeasonFormProps {
  initialValues: HajjSeasonFormValues;
  submitLabel: string;
  isSaving: boolean;
  serverErrors: HajjFieldErrors;
  formError: string | null;
  onSubmit: (values: HajjSeasonFormValues) => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6">
      <h2 className="mb-4 text-lg font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function SeasonSections(group: SeasonFieldGroupProps) {
  return (
    <>
      <Section title="Seizoen">
        <HajjSeasonBasicFields {...group} />
      </Section>
      <Section title="Aanmelding">
        <HajjSeasonWindowFields {...group} />
      </Section>
      <Section title="Contact en partners">
        <HajjSeasonContactFields {...group} />
      </Section>
      <Section title="Documenten en groepsgrootte">
        <HajjSeasonRulesFields {...group} />
      </Section>
    </>
  );
}

function clientErrorsOf(values: HajjSeasonFormValues): HajjFieldErrors {
  const result = hajjSeasonInputSchema.safeParse(values);
  return result.success ? {} : (result.error.flatten().fieldErrors as HajjFieldErrors);
}

export default function HajjSeasonForm({
  initialValues,
  submitLabel,
  isSaving,
  serverErrors,
  formError,
  onSubmit,
}: HajjSeasonFormProps) {
  const [values, setValues] = useState(initialValues);
  const [clientErrors, setClientErrors] = useState<HajjFieldErrors>({});
  const errors = { ...serverErrors, ...clientErrors };
  const group = {
    values,
    errors,
    onChange: (patch: Partial<HajjSeasonFormValues>) => setValues({ ...values, ...patch }),
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = clientErrorsOf(values);
    setClientErrors(found);
    if (Object.keys(found).length === 0) {
      onSubmit(values);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      {formError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          {formError}
        </p>
      )}
      <SeasonSections {...group} />
      <button
        type="submit"
        disabled={isSaving}
        className="self-start rounded-lg bg-yellow-500 px-6 py-3 font-medium text-white hover:bg-yellow-600 disabled:opacity-50"
      >
        {isSaving ? 'Bezig…' : submitLabel}
      </button>
    </form>
  );
}
