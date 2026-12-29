'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { isDocumentTypeMissing } from '@/lib/documents/document-type-required';

import type { Translate } from '@/lib/i18n/translate';

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400';
const FILE_INPUT_CLASS =
  'w-full text-sm text-gray-500 file:me-4 file:rounded-full file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-800 hover:file:bg-yellow-500';
const LABEL_CLASS = 'mb-1 block text-sm font-medium text-gray-700';

export interface DocumentUploadInput {
  documentName: string;
  documentType: string;
  file: File;
}

export interface DocumentUploadFormProps {
  typeOptions: ReadonlyArray<{ value: string; label: string }>;
  accept: string;
  uploading: boolean;
  /** Resolves to an error message in the reader's language, or null when the upload succeeded. */
  onUpload: (input: DocumentUploadInput) => Promise<string | null>;
  onCancel: () => void;
}

interface UploadFields {
  file: File | undefined;
  documentName: string;
  documentType: string;
}

function validateUploadFields(fields: UploadFields, translate: Translate): string | null {
  if (!fields.file) {
    return translate('fileRequired');
  }
  if (fields.documentName === '') {
    return translate('nameRequired');
  }
  return isDocumentTypeMissing(fields.documentType) ? translate('typeRequired') : null;
}

function readFields(form: HTMLFormElement) {
  const values = new FormData(form);
  const fileInput = form.elements.namedItem('documentFile') as HTMLInputElement | null;
  return {
    file: fileInput?.files?.[0],
    documentName: String(values.get('documentName') ?? '').trim(),
    documentType: String(values.get('documentType') ?? ''),
  };
}

function useDocumentUploadSubmit(onUpload: DocumentUploadFormProps['onUpload']) {
  const translate = useTranslations('pilgrims.documents');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const submit = async (form: HTMLFormElement) => {
    if (submittingRef.current) {
      return;
    }
    const { file, documentName, documentType } = readFields(form);
    const validationMessage = validateUploadFields({ file, documentName, documentType }, translate);
    setErrorMessage(validationMessage);
    if (validationMessage || !file) {
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      setErrorMessage(await onUpload({ documentName, documentType, file }));
    } catch {
      setErrorMessage(translate('uploadFailed'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return { errorMessage, submitting, submit };
}

function NameField() {
  const translate = useTranslations('pilgrims.documents');
  return (
    <div>
      <label htmlFor="documentName" className={LABEL_CLASS}>
        {translate('nameLabel')}
      </label>
      <input
        type="text"
        id="documentName"
        name="documentName"
        placeholder={translate('namePlaceholder')}
        className={INPUT_CLASS}
      />
    </div>
  );
}

function TypeField({ typeOptions }: { typeOptions: DocumentUploadFormProps['typeOptions'] }) {
  const translate = useTranslations('pilgrims.documents');
  return (
    <div>
      <label htmlFor="documentType" className={LABEL_CLASS}>
        {translate('typeLabel')} <span className="text-red-500">*</span>
      </label>
      <select id="documentType" name="documentType" className={INPUT_CLASS}>
        <option value="">{translate('typePlaceholder')}</option>
        {typeOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function FileField({ accept }: { accept: string }) {
  const translate = useTranslations('pilgrims.documents');
  return (
    <div>
      <label htmlFor="documentFile" className={LABEL_CLASS}>
        {translate('fileLabel')}
      </label>
      <input
        type="file"
        id="documentFile"
        name="documentFile"
        accept={accept}
        className={FILE_INPUT_CLASS}
      />
      <p className="mt-1 text-xs text-gray-500">{translate('uploadHint')}</p>
    </div>
  );
}

export default function DocumentUploadForm({
  typeOptions,
  accept,
  uploading,
  onUpload,
  onCancel,
}: DocumentUploadFormProps) {
  const translate = useTranslations('pilgrims.documents');
  const translateCommon = useTranslations('common');
  const { errorMessage, submitting, submit } = useDocumentUploadSubmit(onUpload);
  const busy = uploading || submitting;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit(event.currentTarget);
      }}
      className="mb-6 rounded-lg border bg-gray-50 p-4"
    >
      <h3 className="text-md mb-4 font-medium text-gray-900">{translate('newTitle')}</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <NameField />
        <TypeField typeOptions={typeOptions} />
        <FileField accept={accept} />
      </div>
      {errorMessage && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {errorMessage}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
        >
          {translateCommon('actions.cancel')}
        </button>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
        >
          {busy ? translate('uploading') : translate('upload')}
        </button>
      </div>
    </form>
  );
}
