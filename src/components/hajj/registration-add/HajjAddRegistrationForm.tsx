'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { quotesDocumentNumber } from '@/lib/observability/posthog/posthog-mask';
import {
  EMPTY_HAJJ_ADD_VALUES,
  type HajjAddField,
  type HajjAddValues,
} from '@/lib/services/hajj-registration-actions/add-form';

import { HajjAddGenderField, HajjAddPhoneField, HajjAddTextField } from './HajjAddFields';

import type { HajjAddRefusal } from '@/hooks/useHajjAddRegistration';

interface HajjAddRegistrationFormProps {
  /** Ties the button in the footer of the dialog to this form. */
  id: string;
  refusal: HajjAddRefusal | null;
  onSubmit: (values: HajjAddValues, askPackage: boolean) => void;
}

function useFocusOnRefusal(refusal: HajjAddRefusal | null) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const refused = refusal && form.current?.querySelector<HTMLElement>('[aria-invalid]');
    const input = refused?.matches('input') ? refused : refused?.querySelector('input');
    input?.focus();
  }, [refusal]);
  return form;
}

export function HajjPackageQuestion(props: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const translate = useTranslations('hajj.dashboard.add.askPackage');
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-gray-50 p-4">
      <input
        type="checkbox"
        aria-describedby="hajj-add-ask-hint"
        checked={props.checked}
        onChange={(event) => props.onChange(event.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 accent-gray-900"
      />
      <span className="min-w-0">
        <span className="block font-medium text-gray-900">{translate('label')}</span>
        <span id="hajj-add-ask-hint" className="mt-1 block text-sm text-gray-600">
          {translate('hint')}
        </span>
      </span>
    </label>
  );
}

function ApplicantFields({
  fieldOf,
}: {
  fieldOf: (name: HajjAddField) => {
    label: string;
    value: string;
    onChange: (value: string) => void;
    error?: string;
  };
}) {
  return (
    <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
      <HajjAddTextField {...fieldOf('firstName')} />
      <HajjAddTextField {...fieldOf('lastName')} />
      <HajjAddTextField {...fieldOf('email')} type="email" />
      <HajjAddPhoneField {...fieldOf('phone')} />
      <HajjAddTextField {...fieldOf('passportNumber')} />
      <HajjAddGenderField {...fieldOf('gender')} />
    </div>
  );
}

/** The main applicant of a registration added by hand (card #770). */
export default function HajjAddRegistrationForm({
  id,
  refusal,
  onSubmit,
}: HajjAddRegistrationFormProps) {
  const translate = useTranslations('hajj.dashboard.add');
  const labels = useTranslations('hajj.dashboard.edit.fields');
  const [values, setValues] = useState(EMPTY_HAJJ_ADD_VALUES);
  const [askPackage, setAskPackage] = useState(false);
  const form = useFocusOnRefusal(refusal);
  const fieldOf = (name: HajjAddField) => ({
    label: labels(name),
    value: values[name],
    onChange: (value: string) => setValues((current) => ({ ...current, [name]: value })),
    error: refusal?.fields[name],
  });
  return (
    <form
      id={id}
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(values, askPackage);
      }}
      className="flex flex-col gap-4"
    >
      <h3 className="text-sm font-semibold tracking-wide text-gray-600 uppercase">
        {translate('mainApplicant')}
      </h3>
      <ApplicantFields fieldOf={fieldOf} />
      <HajjPackageQuestion checked={askPackage} onChange={setAskPackage} />
      {refusal?.message && (
        <p
          role="alert"
          className="text-sm font-medium text-red-700"
          data-ph-mask={quotesDocumentNumber(refusal.message) || undefined}
        >
          {refusal.message}
        </p>
      )}
    </form>
  );
}
