'use client';

import { useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { queryKeys } from '@/lib/query-keys';
import { formatDateNl } from '@/lib/visa/visa-dates';
import { VISA_DOCUMENT_TYPE } from '@/lib/visa/visa-labels';
import { DUTCH_VISA_TEXT } from '@/lib/visa/visa-text';
import { useVisaText } from '@/hooks/useVisaText';

import { uploadVisaDocument } from './upload-visa-document';
import { UPLOAD_NEW_DOCUMENT } from './use-approve-visa-form';

import type { NewVisaFields } from './use-approve-visa-form';
import type { ChangeEvent } from 'react';

export interface PilgrimDocumentOption {
  id: string;
  document_name: string;
  document_type?: string | null;
  upload_date: string;
}

interface VisaDocumentPickerProps {
  pilgrimId: string;
  pilgrimName: string;
  documents: PilgrimDocumentOption[];
  fields: NewVisaFields;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-yellow-400 focus:outline-none';

function useVisaDocumentUpload({ pilgrimId, pilgrimName, fields }: VisaDocumentPickerProps) {
  const queryClient = useQueryClient();
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    setUploadError(null);
    fields.setIsUploading(true);
    try {
      // Stored name of the document: Dutch, whatever the organizer's language.
      const documentName = DUTCH_VISA_TEXT.translate('document.name', { name: pilgrimName });
      const documentId = await uploadVisaDocument({ pilgrimId, file, documentName });
      await queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.documents(pilgrimId) });
      fields.setDocumentChoice(documentId);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : String(error));
    } finally {
      fields.setIsUploading(false);
    }
  };
  return { uploadError, handleFileChange };
}

/** Pick an existing "visum" document of the pilgrim, or upload a new one. */
export default function VisaDocumentPicker(props: VisaDocumentPickerProps) {
  const { documents, fields } = props;
  const { translate, locale } = useVisaText();
  const { uploadError, handleFileChange } = useVisaDocumentUpload(props);
  const visaDocuments = documents.filter((doc) => doc.document_type === VISA_DOCUMENT_TYPE);
  const isUploadChoice = fields.documentChoice === UPLOAD_NEW_DOCUMENT;

  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-medium text-gray-700">
        {translate('document.label')}
        <select
          value={fields.documentChoice}
          onChange={(event) => fields.setDocumentChoice(event.target.value)}
          className={`mt-1 ${INPUT_CLASS}`}
        >
          <option value="">{translate('document.none')}</option>
          {visaDocuments.map((doc) => (
            <option key={doc.id} value={doc.id} data-ph-mask>
              {isolateLeftToRight(doc.document_name, locale)} (
              {formatDateNl(doc.upload_date, locale)})
            </option>
          ))}
          <option value={UPLOAD_NEW_DOCUMENT}>{translate('document.upload')}</option>
        </select>
      </label>
      {isUploadChoice && (
        <label className="text-sm text-gray-700">
          <span className="sr-only">{translate('document.choose')}</span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={(event) => void handleFileChange(event)}
            disabled={fields.isUploading}
            className="block w-full text-sm"
          />
        </label>
      )}
      {fields.isUploading && (
        <p className="text-xs text-gray-500">{translate('document.uploading')}</p>
      )}
      {isUploadChoice && uploadError && <p className="text-xs text-red-600">{uploadError}</p>}
    </div>
  );
}
