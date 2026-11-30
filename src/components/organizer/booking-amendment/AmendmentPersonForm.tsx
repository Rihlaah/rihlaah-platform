'use client';

import { useId, useState } from 'react';

import { personFieldsProblem } from '@/lib/booking-amendment/amendment-wizard-validation';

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
  return (
    <>
      <div>
        <FieldLabel htmlFor={`${idPrefix}-gender`}>Geslacht</FieldLabel>
        <SelectInput
          id={`${idPrefix}-gender`}
          value={values.gender}
          onChange={(event) => set('gender')(event.target.value)}
        >
          <option value="">Kies…</option>
          <option value="male">Man</option>
          <option value="female">Vrouw</option>
        </SelectInput>
      </div>
      {personTypes && (
        <div>
          <FieldLabel htmlFor={`${idPrefix}-type`}>Persoonstype</FieldLabel>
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

/** Card #646 step 1: the add / replace form (e-mail optional, required for a main booker). */
export default function AmendmentPersonForm(props: AmendmentPersonFormProps) {
  const idPrefix = useId();
  const { values, set } = useFormValues(props.personTypes);
  const [problem, setProblem] = useState<string | null>(null);
  const save = () => {
    const found = personFieldsProblem(values, { needsPersonType: props.personTypes !== null });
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          id={`${idPrefix}-first`}
          label="Voornaam"
          value={values.first_name}
          onChange={set('first_name')}
        />
        <TextField
          id={`${idPrefix}-last`}
          label="Achternaam"
          value={values.last_name}
          onChange={set('last_name')}
        />
        <ChoiceFields
          idPrefix={idPrefix}
          values={values}
          personTypes={props.personTypes}
          set={set}
        />
        <TextField
          id={`${idPrefix}-birth`}
          label="Geboortedatum"
          type="date"
          value={values.date_of_birth}
          onChange={set('date_of_birth')}
        />
        <TextField
          id={`${idPrefix}-email`}
          label="E-mailadres (optioneel, verplicht voor de hoofdboeker)"
          type="email"
          value={values.email}
          onChange={set('email')}
        />
      </div>
      {problem && <WizardNotice tone="error">{problem}</WizardNotice>}
      <div className="flex gap-3">
        <WizardButton variant="primary" onClick={save}>
          Opslaan
        </WizardButton>
        <WizardButton onClick={props.onCancel}>Annuleren</WizardButton>
      </div>
    </fieldset>
  );
}
