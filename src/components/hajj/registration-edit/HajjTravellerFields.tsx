'use client';

import { useState } from 'react';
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
  /** Card #764: there are more travellers than the customer reported. */
  isOutsideCount: boolean;
  /** Whether the field for another room type stands open. */
  showRoomType: boolean;
  /** Offers that field when it does not. */
  canChooseRoomType: boolean;
  roomTypeOptions: readonly SelectOption[];
  onChange: (person: HajjEditPerson) => void;
  onRemove?: () => void;
}

/** Gender of everyone; age group and relationship only of the co-travellers. */
function ChoiceFields(props: HajjTravellerProps) {
  const { person, index, onChange } = props;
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
      <OtherRoomType {...props} />
    </>
  );
}

/** Card #764: the room type of the registration counts for everyone without one of their own. */
function OtherRoomType(props: HajjTravellerProps) {
  const { person, index, showRoomType, canChooseRoomType, roomTypeOptions, onChange } = props;
  const translate = useTranslations('hajj.dashboard.edit');
  const [isOpen, setIsOpen] = useState(false);
  if (showRoomType || (isOpen && canChooseRoomType)) {
    return (
      <SelectField
        label={translate('personRoomType')}
        path={`persons.${index}.roomType`}
        value={person.roomType}
        onChange={(roomType) => onChange({ ...person, roomType })}
        options={roomTypeOptions}
      />
    );
  }
  return (
    canChooseRoomType && (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="self-end justify-self-start py-2 text-sm font-medium text-gray-700 underline"
      >
        {translate('otherRoomType')}
      </button>
    )
  );
}

export default function HajjTravellerFields(props: HajjTravellerProps) {
  const { person, index, isOffTrip, isOutsideCount, onChange, onRemove } = props;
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
          {isOutsideCount && (
            <span className="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-sm font-medium text-amber-900">
              {translate('outsideCount')}
            </span>
          )}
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
