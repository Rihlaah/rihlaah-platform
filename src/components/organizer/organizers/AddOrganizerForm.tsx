'use client';

import { useTranslations } from 'next-intl';

import type { NewOrganizerFormData } from '@/hooks/useAddOrganizer';

interface AddOrganizerFormProps {
  newOrganizerData: NewOrganizerFormData;
  addingOrganizer: boolean;
  onInputChange: (field: string, value: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
}

// eslint-disable-next-line max-lines-per-function -- five plain fields, moved as they were from the Mijn organisatie page
export default function AddOrganizerForm({
  newOrganizerData,
  addingOrganizer,
  onInputChange,
  onCancel,
  onSubmit,
}: AddOrganizerFormProps) {
  const translate = useTranslations('organization.page');
  return (
    <div className="mb-6 rounded-lg bg-gray-50 p-4">
      <h3 className="text-md mb-4 font-medium text-gray-800">{translate('organizers.addTitle')}</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
        <input
          type="text"
          placeholder={translate('fields.firstName')}
          value={newOrganizerData.first_name}
          onChange={(e) => onInputChange('first_name', e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
        <input
          type="text"
          placeholder={translate('fields.lastName')}
          value={newOrganizerData.last_name}
          onChange={(e) => onInputChange('last_name', e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
        <input
          type="email"
          placeholder={translate('organizers.emailPlaceholder')}
          dir="ltr"
          value={newOrganizerData.email}
          onChange={(e) => onInputChange('email', e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
        <input
          type="tel"
          placeholder={translate('fields.mobile')}
          dir="ltr"
          value={newOrganizerData.mobile}
          onChange={(e) => onInputChange('mobile', e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
        <select
          value={newOrganizerData.status}
          onChange={(e) => onInputChange('status', e.target.value)}
          aria-label={translate('organizers.statusLabel')}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        >
          <option value="active">{translate('organizers.statusActive')}</option>
          <option value="inactive">{translate('organizers.statusInactive')}</option>
          <option value="pending">{translate('organizers.statusPending')}</option>
        </select>
      </div>
      <div className="mt-4 flex justify-end space-x-2 rtl:space-x-reverse">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
        >
          {translate('organizers.cancel')}
        </button>
        <button
          type="button"
          onClick={onSubmit}
          disabled={
            addingOrganizer ||
            !newOrganizerData.first_name ||
            !newOrganizerData.last_name ||
            !newOrganizerData.email
          }
          className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {addingOrganizer ? translate('organizers.adding') : translate('organizers.add')}
        </button>
      </div>
    </div>
  );
}
