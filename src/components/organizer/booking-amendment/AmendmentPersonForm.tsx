'use client';

import { useId, useState } from 'react';

import { personFieldsProblem } from '@/lib/booking-amendment/amendment-wizard-validation';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import { FieldLabel, SelectInput, TextInput, WizardButton, WizardNotice } from './WizardControls';

import type { AddedPerson, PersonFields } from '@/lib/booking-amendment/amendment-wizard-state';
import type { AmendmentOptionPersonType } from '@/lib/services/booking/amendment/amendment-options';

export type PersonFormValues = Omit<AddedPerson, 'client_ref'>;

interface AmendmentPersonFormProps {
  title: string;
  /** Person types of the (current or new) trip; null = no person type field (replace). */
  personTypes: AmendmentOptionPersonType[] | null;
  onSave: (values: PersonFormValues) => void;
  onCancel: () => void;
}

const EMPTY: PersonFormValues = {
  first_name: '',
  last_name: '',
  gender: '',
  date_of_birth: '',
  email: '',
  person_type_label: '',
};

type FieldName = keyof PersonFields | 'person_type_label';

function useFormValues(personTypes: AmendmentOptionPersonType[] | null) {
  const [values, setValues] = useState<PersonFormValues>({
    ...EMPTY,
    person_type_label: personTypes?.[0]?.name ?? '',
  });
  const set = (field: FieldName) => (value: string) =>
    setValues((current) => ({ ...current, [field]: value }));
  return { values, set };
}

function TextField(props: {
  id: string;
  label: string;
  value: string;
  type?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <FieldLabel htmlFor={props.id}>{props.label}</FieldLabel>
      <TextInput
        id={props.id}
        type={props.type ?? 'text'}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </div>
  );
}

function ChoiceFields(props: {
  idPrefix: string;
  values: PersonFormValues;
  personTypes: AmendmentOptionPersonType[] | null;
  set: (field: FieldName) => (value: string) => void;
}) {
  const { idPrefix, values, personTypes, set } = props;
  const { translate } = useAmendmentText();
  return (
    <>
      <div>
        <FieldLabel htmlFor={`${idPrefix}-gender`}>{translate('personForm.gender')}</FieldLabel>
        <SelectInput
          id={`${idPrefix}-gender`}
          value={values.gender}
          onChange={(event) => set('gender')(event.target.value)}
        >
          <option value="">{translate('personForm.choose')}</option>
          <option value="male">{translate('personForm.male')}</option>
          <option value="female">{translate('personForm.female')}</option>
        </SelectInput>
      </div>
      {personTypes && (
        <div>
          <FieldLabel htmlFor={`${idPrefix}-type`}>{translate('personForm.personType')}</FieldLabel>
          <SelectInput
            id={`${idPrefix}-type`}
            value={values.person_type_label}
            onChange={(event) => set('person_type_label')(event.target.value)}
          >
            {personTypes.map((type) => (
              <option key={type.name} value={type.name}>
                {type.label}
              </option>
            ))}
          </SelectInput>
        </div>
      )}
    </>
  );
}

function PersonFields(props: {
  idPrefix: string;
  values: PersonFormValues;
  personTypes: AmendmentOptionPersonType[] | null;
  set: (field: FieldName) => (value: string) => void;
}) {
  const { idPrefix, values, set } = props;
  const { translate } = useAmendmentText();
  const field = (name: FieldName, label: string, type = 'text') => (
    <TextField
      id={`${idPrefix}-${name}`}
      label={label}
      type={type}
      value={values[name]}
      onChange={set(name)}
    />
  );
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {field('first_name', translate('personForm.firstName'))}
      {field('last_name', translate('personForm.lastName'))}
      <ChoiceFields {...props} />
      {field('date_of_birth', translate('personForm.dateOfBirth'), 'date')}
      {field('email', translate('personForm.email'), 'email')}
    </div>
  );
}

/** Card #646 step 1: the add / replace form (e-mail optional, required for a main booker). */
export default function AmendmentPersonForm(props: AmendmentPersonFormProps) {
  const idPrefix = useId();
  const { values, set } = useFormValues(props.personTypes);
  const text = useAmendmentText();
  const [problem, setProblem] = useState<string | null>(null);
  const save = () => {
    const found = personFieldsProblem(
      values,
      { needsPersonType: props.personTypes !== null },
      text,
    );
    setProblem(found);
    if (!found) {
      props.onSave(values);
    }
  };
  return (
    <fieldset
      className="space-y-3 rounded-lg border border-gray-200 p-4"
      data-testid="amendment-person-form"
    >
      <legend className="px-1 font-medium text-gray-900">{props.title}</legend>
      <PersonFields idPrefix={idPrefix} values={values} personTypes={props.personTypes} set={set} />
      {problem && <WizardNotice tone="error">{problem}</WizardNotice>}
      <div className="flex gap-3">
        <WizardButton variant="primary" onClick={save}>
          {text.translate('personForm.save')}
        </WizardButton>
        <WizardButton onClick={props.onCancel}>{text.translate('cancel')}</WizardButton>
      </div>
    </fieldset>
  );
}
