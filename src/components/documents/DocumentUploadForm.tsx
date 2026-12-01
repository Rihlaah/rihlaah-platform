'use client';

import { useRef, useState } from 'react';

import {
  DOCUMENT_TYPE_REQUIRED_MESSAGE,
  isDocumentTypeMissing,
} from '@/lib/documents/document-type-required';
import { DOCUMENT_UPLOAD_HINT } from '@/lib/utils/prepare-upload-file';

const UPLOAD_FAILED_MESSAGE = 'Er is een fout opgetreden bij het uploaden van het document';
const FILE_REQUIRED_MESSAGE = 'Kies eerst een bestand';
const NAME_REQUIRED_MESSAGE = 'Document naam is vereist';

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400';
const FILE_INPUT_CLASS =
  'w-full text-sm text-gray-500 file:mr-4 file:rounded-full file:border-0 file:bg-yellow-400 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gray-800 hover:file:bg-yellow-500';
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
  /** Resolves to a Dutch error message, or null when the upload succeeded. */
  onUpload: (input: DocumentUploadInput) => Promise<string | null>;
  onCancel: () => void;
}

function validateUploadFields(
  file: File | undefined,
  documentName: string,
  documentType: string,
): string | null {
  if (!file) {
    return FILE_REQUIRED_MESSAGE;
  }
  if (documentName === '') {
    return NAME_REQUIRED_MESSAGE;
  }
  return isDocumentTypeMissing(documentType) ? DOCUMENT_TYPE_REQUIRED_MESSAGE : null;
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const submit = async (form: HTMLFormElement) => {
    if (submittingRef.current) {
      return;
    }
    const { file, documentName, documentType } = readFields(form);
    const validationMessage = validateUploadFields(file, documentName, documentType);
    setErrorMessage(validationMessage);
    if (validationMessage || !file) {
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      setErrorMessage(await onUpload({ documentName, documentType, file }));
    } catch {
      setErrorMessage(UPLOAD_FAILED_MESSAGE);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return { errorMessage, submitting, submit };
}

function NameField() {
  return (
    <div>
      <label htmlFor="documentName" className={LABEL_CLASS}>
        Document naam
      </label>
      <input
        type="text"
        id="documentName"
        name="documentName"
        placeholder="bijv. Paspoort, Visum, Certificaat"
        className={INPUT_CLASS}
      />
    </div>
  );
}

function TypeField({ typeOptions }: { typeOptions: DocumentUploadFormProps['typeOptions'] }) {
  return (
    <div>
      <label htmlFor="documentType" className={LABEL_CLASS}>
        Document type <span className="text-red-500">*</span>
      </label>
      <select id="documentType" name="documentType" className={INPUT_CLASS}>
        <option value="">Selecteer type</option>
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
  return (
    <div>
      <label htmlFor="documentFile" className={LABEL_CLASS}>
        Bestand
      </label>
      <input
        type="file"
        id="documentFile"
        name="documentFile"
        accept={accept}
        className={FILE_INPUT_CLASS}
      />
      <p className="mt-1 text-xs text-gray-500">{DOCUMENT_UPLOAD_HINT}</p>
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
      <h3 className="text-md mb-4 font-medium text-gray-900">Nieuw document uploaden</h3>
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
      <div className="mt-4 flex justify-end space-x-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
        >
          Annuleren
        </button>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
        >
          {busy ? 'Uploaden...' : 'Uploaden'}
        </button>
      </div>
    </form>
  );
}
