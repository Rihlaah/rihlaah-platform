'use client';

import { useTranslations } from 'next-intl';

import HajjOffTripBadge from '@/components/hajj/dashboard/HajjOffTripBadge';

import { FieldGroup, SelectField, type SelectOption, TextField } from './EditFields';

import type { HajjEditPerson } from '@/lib/services/hajj-registration-actions/edit-values';

const TEXT_FIELDS = [
  'firstName',
  'lastName',
  'passportNumber',
  'passportExpiryDate',
  'dateOfBirth',
  'nationality',
  'email',
  'phone',
  'nusukAccountEmail',
] as const;

const INPUT_TYPES: Partial<Record<string, 'email' | 'tel' | 'date'>> = {
  email: 'email',
  nusukAccountEmail: 'email',
  phone: 'tel',
  dateOfBirth: 'date',
  passportExpiryDate: 'date',
};

const GENDERS = ['male', 'female'] as const;
const PERSON_TYPES = ['adult', 'child'] as const;
const RELATIONSHIPS = ['partner', 'child', 'parent', 'sibling', 'other'] as const;

export interface HajjTravellerProps {
  person: HajjEditPerson;
  /** Its place in the list; 0 is the main applicant. */
  index: number;
  isOffTrip: boolean;
  roomTypeOptions: readonly SelectOption[];
  onChange: (person: HajjEditPerson) => void;
  onRemove?: () => void;
}

/** Gender of everyone; age group and relationship only of the co-travellers. */
function ChoiceFields({ person, index, roomTypeOptions, onChange }: HajjTravellerProps) {
  const translate = useTranslations('hajj.dashboard.edit');
  const choose = { value: '', label: translate('choose') };
  const field = (name: keyof HajjEditPerson) => ({
    path: `persons.${index}.${name}`,
    value: String(person[name]),
    onChange: (value: string) => onChange({ ...person, [name]: value }),
  });
  return (
    <>
      <SelectField
        label={translate('fields.gender')}
        {...field('gender')}
        options={[
          choose,
          ...GENDERS.map((value) => ({ value, label: translate(`gender.${value}`) })),
        ]}
      />
      {!person.isMainApplicant && (
        <>
          <SelectField
            label={translate('fields.personType')}
            {...field('personType')}
            options={PERSON_TYPES.map((value) => ({
              value,
              label: translate(`personType.${value}`),
            }))}
          />
          <SelectField
            label={translate('fields.relationship')}
            {...field('relationship')}
            options={[
              choose,
              ...RELATIONSHIPS.map((value) => ({
                value,
                label: translate(`relationship.${value}`),
              })),
            ]}
          />
        </>
      )}
      <SelectField label={translate('roomType')} {...field('roomType')} options={roomTypeOptions} />
    </>
  );
}

export default function HajjTravellerFields(props: HajjTravellerProps) {
  const { person, index, isOffTrip, onChange, onRemove } = props;
  const translate = useTranslations('hajj.dashboard.edit');
  const legend = person.isMainApplicant
    ? translate('mainApplicant')
    : translate('companion', { number: index });
  return (
    <FieldGroup
      legend={
        <>
          {legend}
          {isOffTrip && <HajjOffTripBadge />}
        </>
      }
    >
      {TEXT_FIELDS.map((name) => (
        <TextField
          key={name}
          label={translate(`fields.${name}`)}
          path={`persons.${index}.${name}`}
          type={INPUT_TYPES[name]}
          hint={name === 'email' && !person.isMainApplicant ? translate('emailHint') : undefined}
          value={person[name]}
          onChange={(value) => onChange({ ...person, [name]: value })}
        />
      ))}
      <ChoiceFields {...props} />
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="self-end justify-self-start rounded-lg border border-red-300 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
        >
          {translate('removeTraveller')}
        </button>
      )}
    </FieldGroup>
  );
}
