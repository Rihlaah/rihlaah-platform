'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { getDefaultVisaExpiryDate } from '@/lib/visa/visa-dates';
import { visaErrorText } from '@/lib/visa/visa-error-text';
import { VISA_DOCUMENT_TYPE } from '@/lib/visa/visa-labels';
import StandardModal from '@/components/modals/StandardModal';
import { usePilgrimDocuments } from '@/hooks/queries/usePilgrims';
import { useSavePilgrimVisa } from '@/hooks/queries/usePilgrimVisas';

import type { PilgrimVisa } from '@/lib/types/visa-board';
import type { FormEvent } from 'react';

interface VisaDocumentOption {
  id: string;
  document_name: string;
  document_type: string | null;
}

interface PilgrimVisaFormModalProps {
  pilgrimId: string;
  visa: PilgrimVisa | null;
  preselectedDocumentId?: string | null;
  onClose: () => void;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400';

function toVisaDocumentOptions(data: unknown): VisaDocumentOption[] {
  const documents = Array.isArray(data) ? (data as VisaDocumentOption[]) : [];
  return documents.filter((document) => document.document_type === VISA_DOCUMENT_TYPE);
}

interface DocumentSelectProps {
  documents: VisaDocumentOption[];
  value: string;
  onChange: (value: string) => void;
}

function DocumentSelect({ documents, value, onChange }: DocumentSelectProps) {
  const translate = useTranslations('pilgrims.visas');
  return (
    <div>
      <label htmlFor="visaDocument" className="mb-2 block text-sm font-medium text-gray-700">
        {translate('form.document')}
      </label>
      <select
        id="visaDocument"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT_CLASS}
      >
        <option value="">{translate('noDocument')}</option>
        {documents.map((document) => (
          <option key={document.id} value={document.id} data-ph-mask>
            {document.document_name}
          </option>
        ))}
      </select>
    </div>
  );
}

interface VisaFormValues {
  expiryDate: string;
  visaNumber: string;
  documentId: string;
}

function toInitialValues(visa: PilgrimVisa | null, preselectedDocumentId: string | null) {
  return {
    expiryDate: visa?.expiry_date ?? getDefaultVisaExpiryDate(),
    visaNumber: visa?.visa_number ?? '',
    documentId: visa?.document_id ?? preselectedDocumentId ?? '',
  };
}

function useVisaForm(props: PilgrimVisaFormModalProps) {
  const { pilgrimId, visa, preselectedDocumentId = null, onClose } = props;
  const translate = useTranslations('pilgrims.visas');
  const saveVisa = useSavePilgrimVisa();
  const [values, setValues] = useState<VisaFormValues>(
    toInitialValues(visa, preselectedDocumentId),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const setField = (field: keyof VisaFormValues, value: string) =>
    setValues((previous) => ({ ...previous, [field]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    try {
      await saveVisa.mutateAsync({
        pilgrimId,
        expiryDate: values.expiryDate || null,
        visaNumber: values.visaNumber.trim() || null,
        documentId: values.documentId || null,
        visaId: visa?.id ?? null,
      });
      onClose();
    } catch (error: unknown) {
      setErrorMessage(visaErrorText(error, translate, 'saveFailed'));
    }
  };

  return { values, setField, submit, errorMessage, isSaving: saveVisa.isPending };
}

function TextField(props: {
  id: string;
  label: string;
  type: string;
  value: string;
  required?: boolean;
  onChange: (value: string) => void;
}) {
  const { id, label, type, value, required, onChange } = props;
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-gray-700">
        {label}
      </label>
      <input
        id={id}
        type={type}
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT_CLASS}
      />
    </div>
  );
}

function FormActions({ isSaving, onCancel }: { isSaving: boolean; onCancel: () => void }) {
  const translate = useTranslations('common');
  return (
    <div className="flex justify-end space-x-3 pt-2 rtl:space-x-reverse">
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg border border-gray-300 px-6 py-2 text-gray-700 hover:bg-gray-50"
      >
        {translate('actions.cancel')}
      </button>
      <button
        type="submit"
        disabled={isSaving}
        className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-900 hover:bg-yellow-500 disabled:opacity-50"
      >
        {isSaving ? translate('status.saving') : translate('actions.save')}
      </button>
    </div>
  );
}

export default function PilgrimVisaFormModal(props: PilgrimVisaFormModalProps) {
  const { pilgrimId, visa, onClose } = props;
  const translate = useTranslations('pilgrims.visas');
  const documentsQuery = usePilgrimDocuments(pilgrimId);
  const form = useVisaForm(props);

  return (
    <StandardModal
      isOpen
      title={visa ? translate('edit') : translate('add')}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="lg"
    >
      <form onSubmit={(event) => void form.submit(event)} className="space-y-4">
        <TextField
          id="visaExpiryDate"
          label={visa ? translate('form.expiryDate') : translate('form.expiryDateOptional')}
          type="date"
          required={Boolean(visa)}
          value={form.values.expiryDate}
          onChange={(value) => form.setField('expiryDate', value)}
        />
        <TextField
          id="visaNumber"
          label={translate('form.visaNumber')}
          type="text"
          value={form.values.visaNumber}
          onChange={(value) => form.setField('visaNumber', value)}
        />
        <DocumentSelect
          documents={toVisaDocumentOptions(documentsQuery.data)}
          value={form.values.documentId}
          onChange={(value) => form.setField('documentId', value)}
        />
        {form.errorMessage && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {form.errorMessage}
          </p>
        )}
        <FormActions isSaving={form.isSaving} onCancel={onClose} />
      </form>
    </StandardModal>
  );
}
