'use client';

import { useTranslations } from 'next-intl';

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400';

interface StaffVisaFieldsProps {
  visaNumber: string;
  expiryDate: string;
  onChange: (field: 'visa_number' | 'visa_expiry_date', value: string) => void;
}

/** The optional visa of a new Reismedewerker, with the labels of the pilgrim page. */
export default function StaffVisaFields(props: StaffVisaFieldsProps) {
  const { visaNumber, expiryDate, onChange } = props;
  const translate = useTranslations('pilgrims.visas.form');
  return (
    <>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-gray-700">
          {translate('visaNumber')}
        </span>
        <input
          type="text"
          value={visaNumber}
          onChange={(event) => onChange('visa_number', event.target.value)}
          className={INPUT_CLASS}
        />
      </label>
      <label className="block">
        <span className="mb-2 block text-sm font-medium text-gray-700">
          {translate('expiryDateOptional')}
        </span>
        <input
          type="date"
          value={expiryDate}
          onChange={(event) => onChange('visa_expiry_date', event.target.value)}
          className={INPUT_CLASS}
        />
      </label>
    </>
  );
}
