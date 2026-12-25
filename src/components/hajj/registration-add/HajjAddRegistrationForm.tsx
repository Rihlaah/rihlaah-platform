'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import {
  FieldRefusalsContext,
  SelectField,
  TextField,
} from '@/components/hajj/registration-edit/EditFields';

const TEXT_FIELDS = ['firstName', 'lastName', 'email', 'phone', 'passportNumber'] as const;
const INPUT_TYPES: Partial<Record<string, 'email' | 'tel'>> = { email: 'email', phone: 'tel' };
const GENDERS = ['male', 'female'] as const;

export type HajjAddValues = Record<(typeof TEXT_FIELDS)[number] | 'gender', string>;

const EMPTY_VALUES: HajjAddValues = {
  firstName: '',
  lastName: '',
  gender: '',
  email: '',
  phone: '',
  passportNumber: '',
};

export interface HajjAddRefusal {
  message: string;
  fields: string[];
}

interface HajjAddRegistrationFormProps {
  sending: boolean;
  refusal: HajjAddRefusal | null;
  onSubmit: (values: HajjAddValues) => void;
}

function GenderField(props: { path: string; value: string; onChange: (value: string) => void }) {
  const edit = useTranslations('hajj.dashboard.edit');
  return (
    <SelectField
      {...props}
      label={edit('fields.gender')}
      options={[
        { value: '', label: edit('choose') },
        ...GENDERS.map((value) => ({ value, label: edit(`gender.${value}`) })),
      ]}
    />
  );
}

function RefusalAlert({ refusal }: { refusal: HajjAddRefusal | null }) {
  return (
    refusal && (
      <p role="alert" className="text-sm font-medium text-red-700">
        {refusal.message}
      </p>
    )
  );
}

/** The main applicant of a registration added by hand (card #770). */
export default function HajjAddRegistrationForm({
  sending,
  refusal,
  onSubmit,
}: HajjAddRegistrationFormProps) {
  const translate = useTranslations('hajj.dashboard.add');
  const edit = useTranslations('hajj.dashboard.edit');
  const [values, setValues] = useState(EMPTY_VALUES);
  const field = (name: keyof HajjAddValues) => ({
    path: name,
    value: values[name],
    onChange: (value: string) => setValues({ ...values, [name]: value }),
  });
  const refusals = { fields: refusal?.fields ?? [], message: edit('invalidField') };
  return (
    <FieldRefusalsContext.Provider value={refusals}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(values);
        }}
        className="flex flex-col gap-4"
        {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}
      >
        <p className="text-sm text-gray-700">{translate('intro')}</p>
        {TEXT_FIELDS.map((name) => (
          <TextField
            key={name}
            label={edit(`fields.${name}`)}
            type={INPUT_TYPES[name]}
            {...field(name)}
          />
        ))}
        <GenderField {...field('gender')} />
        <RefusalAlert refusal={refusal} />
        <button
          type="submit"
          disabled={sending}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60"
        >
          {translate('submit')}
        </button>
      </form>
    </FieldRefusalsContext.Provider>
  );
}
