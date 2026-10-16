'use client';

import { formatDateNl } from '@/lib/visa/visa-dates';

import type { ApproveVisaForm } from './use-approve-visa-form';

/** List of covering visas plus the required "gecontroleerd" checkbox. */
export default function ExistingVisaOption({ form }: { form: ApproveVisaForm }) {
  return (
    <div className="mt-3 flex flex-col gap-2 pl-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Kies een visum</legend>
        {form.coveringVisas.map((visa) => (
          <label
            key={visa.id}
            className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2 text-sm"
          >
            <input
              type="radio"
              name="existing-visa"
              checked={form.selectedVisaId === visa.id}
              onChange={() => form.setSelectedVisaId(visa.id)}
              className="accent-yellow-500"
            />
            <span className="flex-1">
              Geldig t/m <strong>{formatDateNl(visa.expiry_date)}</strong>
              {visa.visa_number && <span className="text-gray-500"> · {visa.visa_number}</span>}
            </span>
            <span className="text-xs text-gray-500">
              {visa.document_id ? 'Met document' : 'Geen document'}
            </span>
          </label>
        ))}
      </fieldset>
      <label className="mt-1 flex items-start gap-2 text-sm text-gray-800">
        <input
          type="checkbox"
          checked={form.isChecked}
          onChange={(event) => form.setIsChecked(event.target.checked)}
          className="mt-0.5 accent-yellow-500"
        />
        Ik heb de vervaldatum en het visumdocument gecontroleerd
      </label>
    </div>
  );
}
