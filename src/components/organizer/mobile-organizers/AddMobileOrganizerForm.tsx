'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

export interface NewMobileOrganizer {
  firstName: string;
  lastName: string;
  email: string;
}

const EMPTY_PERSON: NewMobileOrganizer = { firstName: '', lastName: '', email: '' };

const FIELDS = [
  { name: 'firstName', type: 'text', direction: undefined },
  { name: 'lastName', type: 'text', direction: undefined },
  { name: 'email', type: 'email', direction: 'ltr' },
] as const;

interface AddMobileOrganizerFormProps {
  saving: boolean;
  onCancel: () => void;
  onSubmit: (person: NewMobileOrganizer) => void;
}

export default function AddMobileOrganizerForm({
  saving,
  onCancel,
  onSubmit,
}: AddMobileOrganizerFormProps) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  const [person, setPerson] = useState(EMPTY_PERSON);
  const complete = Object.values(person).every((value) => value.trim() !== '');

  return (
    <form
      className="mb-6 rounded-lg bg-gray-50 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(person);
      }}
    >
      <h3 className="text-md mb-4 font-medium text-gray-800">{translate('addTitle')}</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {FIELDS.map((field) => (
          <label key={field.name} className="flex flex-col gap-1 text-sm text-gray-700">
            {translate(field.name)}
            <input
              type={field.type}
              dir={field.direction}
              value={person[field.name]}
              onChange={(event) => setPerson({ ...person, [field.name]: event.target.value })}
              className="rounded-md border border-gray-300 bg-white px-3 py-2 text-base focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </label>
        ))}
      </div>
      <div className="mt-4 flex justify-end space-x-2 rtl:space-x-reverse">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
        >
          {translate('cancel')}
        </button>
        <button
          type="submit"
          disabled={saving || !complete}
          className="rounded-md bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? translate('adding') : translate('add')}
        </button>
      </div>
    </form>
  );
}
