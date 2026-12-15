'use client';

import { useTranslations } from 'next-intl';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the form parts the four note modals share. The option VALUES are
// stored in the database and stay Dutch; only the visible labels translate.

const FIELD_CLASS =
  'w-full rounded-lg border-2 border-yellow-400 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400';
const LABEL_CLASS = 'mb-2 block text-base font-bold text-gray-800';
const FILE_INPUT_ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.heic,.heif';

export const CONTACT_METHOD_OPTIONS = [
  ['Telefoon', 'phone'],
  ['E-mail', 'email'],
  ['Whatsapp', 'whatsapp'],
  ['In persoon', 'inPerson'],
] as const;

export const CONTACT_REASON_OPTIONS = [
  ['Informatie over pakketten', 'packages'],
  ['Boeking of betaling', 'bookingPayment'],
  ['Visum of documenten', 'visaDocuments'],
  ['Voorbereiding en vertrek', 'preparation'],
  ['Kamer of groepsindeling', 'rooms'],
  ['Hulp tijdens de reis', 'helpOnTrip'],
  ['Klacht of probleem melden', 'complaint'],
  ['Overig', 'other'],
] as const;

/** The label of a stored contact reason; `translate` is the `bookings.notes` translator. */
export function contactReasonLabel(storedValue: string, translate: Translate): string {
  const entry = CONTACT_REASON_OPTIONS.find(([stored]) => stored === storedValue);
  return entry ? translate(`reason.${entry[1]}`) : storedValue;
}

interface ValueFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export function ContactMethodSelect({ value, onChange }: ValueFieldProps) {
  const translate = useTranslations('bookings.notes');
  return (
    <div>
      <label className={LABEL_CLASS}>{translate('method.label')}</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={translate('method.label')}
        className={FIELD_CLASS}
      >
        <option value="">{translate('method.label')}</option>
        {CONTACT_METHOD_OPTIONS.map(([stored, key]) => (
          <option key={stored} value={stored}>
            {translate(`method.${key}`)}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ContactReasonSelect({ value, onChange }: ValueFieldProps) {
  const translate = useTranslations('bookings.notes');
  return (
    <div>
      <label className={LABEL_CLASS}>{translate('reason.label')}</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={translate('reason.aria')}
        className={FIELD_CLASS}
      >
        <option value="">{translate('reason.label')}</option>
        {CONTACT_REASON_OPTIONS.map(([stored, key]) => (
          <option key={stored} value={stored}>
            {translate(`reason.${key}`)}
          </option>
        ))}
      </select>
    </div>
  );
}

export function NoteTextArea({ value, onChange }: ValueFieldProps) {
  const translate = useTranslations('bookings.notes');
  return (
    <div>
      <label className={LABEL_CLASS}>{translate('field.note')}</label>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={5}
        dir="auto"
        className={`${FIELD_CLASS} resize-none`}
        placeholder={translate('field.placeholder')}
      />
    </div>
  );
}

interface FileInputProps {
  inputId: string;
  selectedCount: number;
  emptyLabel: string;
  onChange: (files: File[]) => void;
}

/** The hidden file input with its button-like label; shows the count once files are picked. */
export function FilePickerButton({ inputId, selectedCount, emptyLabel, onChange }: FileInputProps) {
  const translate = useTranslations('bookings.notes');
  return (
    <div className="relative">
      <input
        type="file"
        onChange={(event) => onChange(event.target.files ? Array.from(event.target.files) : [])}
        className="hidden"
        id={inputId}
        accept={FILE_INPUT_ACCEPT}
        multiple
      />
      <label
        htmlFor={inputId}
        className="flex w-full cursor-pointer items-center justify-center rounded-lg border-2 border-yellow-400 px-4 py-3 font-bold text-yellow-400 transition-colors hover:bg-yellow-50"
      >
        {selectedCount > 0
          ? translate('field.filesSelected', { count: selectedCount })
          : emptyLabel}
      </label>
    </div>
  );
}

interface ExistingAttachmentProps {
  url: string;
  onRemove: () => void;
}

export function ExistingAttachmentItem({ url, onRemove }: ExistingAttachmentProps) {
  const translate = useTranslations('bookings.notes');
  return (
    <div className="flex items-center justify-between rounded-lg border-2 border-yellow-400 px-4 py-2">
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="me-4 truncate text-yellow-500 underline"
      >
        {translate('field.viewCurrent')}
      </a>
      <button
        type="button"
        onClick={onRemove}
        className="rounded-lg border-2 border-red-500 bg-white px-3 py-2 text-sm font-bold text-red-500 hover:bg-red-50"
      >
        {translate('action.remove')}
      </button>
    </div>
  );
}

interface ActionButtonsProps {
  isBusy: boolean;
  onCancel: () => void;
  onSave: () => void;
}

export function ModalActionButtons({ isBusy, onCancel, onSave }: ActionButtonsProps) {
  const translate = useTranslations('bookings.notes');
  return (
    <div className="flex justify-end space-x-4 pt-4 rtl:space-x-reverse">
      <button
        type="button"
        onClick={onCancel}
        disabled={isBusy}
        className="rounded-lg border-2 border-yellow-400 bg-white px-6 py-3 font-bold text-yellow-400 transition-colors hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translate('action.cancel')}
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={isBusy}
        className="rounded-lg bg-yellow-400 px-6 py-3 font-bold text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isBusy ? translate('action.busy') : translate('action.save')}
      </button>
    </div>
  );
}
