'use client';

import { useTranslations } from 'next-intl';

import {
  type HajjEditValues,
  newTraveller,
} from '@/lib/services/hajj-registration-actions/edit-values';

import HajjTravellerFields from './HajjTravellerFields';

import type { SelectOption } from './EditFields';

interface HajjTravellerListProps {
  values: HajjEditValues;
  maxPersons: number;
  readOnly: boolean;
  /** The travellers who were removed from the trip. */
  offTripIds: readonly string[];
  roomTypeOptions: readonly SelectOption[];
  onChange: (values: HajjEditValues) => void;
}

export default function HajjTravellerList({
  values,
  maxPersons,
  readOnly,
  offTripIds,
  roomTypeOptions,
  onChange,
}: HajjTravellerListProps) {
  const translate = useTranslations('hajj.dashboard.edit');
  const { persons } = values;
  const reported = Number(values.reportedPersonCount) || Infinity;
  // Once one traveller has a room type of their own, everyone's is shown.
  const hasOwnRoomTypes = persons.some((person) => person.roomType !== '');
  const setPersons = (next: HajjEditValues['persons']) => onChange({ ...values, persons: next });
  return (
    <>
      {persons.map((person, index) => (
        <HajjTravellerFields
          key={person.key}
          person={person}
          index={index}
          isOffTrip={offTripIds.includes(person.id ?? '')}
          isOutsideCount={index >= reported}
          showRoomType={hasOwnRoomTypes}
          canChooseRoomType={!readOnly && values.roomType !== ''}
          roomTypeOptions={roomTypeOptions}
          onChange={(changed) =>
            setPersons(persons.map((other) => (other.key === changed.key ? changed : other)))
          }
          onRemove={
            readOnly || person.isMainApplicant
              ? undefined
              : () => setPersons(persons.filter((other) => other.key !== person.key))
          }
        />
      ))}
      {!readOnly && (
        <button
          type="button"
          disabled={persons.length >= maxPersons}
          onClick={() => setPersons([...persons, newTraveller(crypto.randomUUID())])}
          className="self-start rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60"
        >
          {translate('addTraveller')}
        </button>
      )}
    </>
  );
}
