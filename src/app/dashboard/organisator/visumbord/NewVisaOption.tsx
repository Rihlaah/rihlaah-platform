'use client';

import { useTranslations } from 'next-intl';

import VisaDocumentPicker from './VisaDocumentPicker';

import type { ApproveVisaForm } from './use-approve-visa-form';
import type { PilgrimDocumentOption } from './VisaDocumentPicker';

interface NewVisaOptionProps {
  form: ApproveVisaForm;
  pilgrimId: string;
  pilgrimName: string;
  documents: PilgrimDocumentOption[];
}

const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-yellow-400 focus:outline-none';

/** Expiry date (optional, prefilled), visa number and document for a new visa. */
export default function NewVisaOption({
  form,
  pilgrimId,
  pilgrimName,
  documents,
}: NewVisaOptionProps) {
  const translate = useTranslations('bookings.visa');
  const fields = form.newVisa;
  return (
    <div className="mt-3 flex flex-col gap-3 ps-6">
      <label className="text-sm font-medium text-gray-700">
        {translate('approve.expiry')}
        <input
          type="date"
          value={fields.expiryDate}
          onChange={(event) => fields.setExpiryDate(event.target.value)}
          aria-invalid={Boolean(form.dateError)}
          className={`${INPUT_CLASS} ${form.dateError ? 'border-red-400' : ''}`}
        />
      </label>
      {form.dateError && (
        <p role="alert" className="-mt-2 text-xs text-red-600">
          {form.dateError}
        </p>
      )}
      <label className="text-sm font-medium text-gray-700">
        {translate('approve.number')}
        <input
          type="text"
          dir="ltr"
          value={fields.visaNumber}
          onChange={(event) => fields.setVisaNumber(event.target.value)}
          className={INPUT_CLASS}
        />
      </label>
      <VisaDocumentPicker
        pilgrimId={pilgrimId}
        pilgrimName={pilgrimName}
        documents={documents}
        fields={fields}
      />
    </div>
  );
}
