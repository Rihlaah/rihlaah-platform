'use client';

import { useTranslations } from 'next-intl';

import { formatDateNl } from '@/lib/visa/visa-dates';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { ApproveVisaForm } from './use-approve-visa-form';
import type { PilgrimVisa } from '@/lib/types/visa-board';

function ExistingVisaRow({ form, visa }: { form: ApproveVisaForm; visa: PilgrimVisa }) {
  const translate = useTranslations('bookings.visa');
  const locale = useAppLocale();
  return (
    <label className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2 text-sm">
      <input
        type="radio"
        name="existing-visa"
        checked={form.selectedVisaId === visa.id}
        onChange={() => form.setSelectedVisaId(visa.id)}
        className="accent-yellow-500"
      />
      <span className="flex-1">
        {translate.rich('card.validUntil', {
          date: formatDateNl(visa.expiry_date, locale),
          strong: (chunks) => (
            <strong>
              <bdi>{chunks}</bdi>
            </strong>
          ),
        })}
        {visa.visa_number && (
          <span className="text-gray-500">
            {' '}
            · <bdi>{visa.visa_number}</bdi>
          </span>
        )}
      </span>
      <span className="text-xs text-gray-500">
        {visa.document_id
          ? translate('approve.withDocument')
          : translate('approve.withoutDocument')}
      </span>
    </label>
  );
}

/** List of covering visas plus the required "gecontroleerd" checkbox. */
export default function ExistingVisaOption({ form }: { form: ApproveVisaForm }) {
  const translate = useTranslations('bookings.visa');
  return (
    <div className="mt-3 flex flex-col gap-2 ps-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{translate('approve.chooseVisa')}</legend>
        {form.coveringVisas.map((visa) => (
          <ExistingVisaRow key={visa.id} form={form} visa={visa} />
        ))}
      </fieldset>
      <label className="mt-1 flex items-start gap-2 text-sm text-gray-800">
        <input
          type="checkbox"
          checked={form.isChecked}
          onChange={(event) => form.setIsChecked(event.target.checked)}
          className="mt-0.5 accent-yellow-500"
        />
        {translate('approve.checked')}
      </label>
    </div>
  );
}
