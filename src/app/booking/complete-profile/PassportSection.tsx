'use client';

import { useState } from 'react';

import { DOCUMENT_UPLOAD_HINT, pickPreparedFile } from '@/lib/utils/prepare-upload-file';

import PassportCopyGuidelines from './PassportCopyGuidelines';
import { DateField, TextField } from './ProfileFormFields';

import type { Settings } from './ProfileFormFields';

export interface PassportFormValues {
  passportNumber: string;
  passportExpiry: string;
  passportFile: File | null;
  passportDocumentUrl: string | null;
  passportUploading: boolean;
}

export type PassportField = keyof PassportFormValues;

export interface PassportSectionProps {
  pilgrimId: string;
  values: PassportFormValues;
  settings: Settings;
  onChange: (field: PassportField, value: PassportFormValues[PassportField]) => void;
}

function renderPassportUploadLabel(values: PassportFormValues) {
  if (values.passportUploading && values.passportFile) {
    return (
      <span className="block max-w-[180px] truncate" title={values.passportFile.name}>
        Uploaden… {values.passportFile.name}
      </span>
    );
  }
  if (values.passportDocumentUrl) {
    return '✓ Document geüpload';
  }
  if (values.passportFile) {
    return (
      <span className="block max-w-[180px] truncate" title={values.passportFile.name}>
        ✓ {values.passportFile.name}
      </span>
    );
  }
  return 'Bestand kiezen';
}

export default function PassportSection({
  pilgrimId,
  values,
  settings,
  onChange,
}: PassportSectionProps) {
  return (
    <div>
      <h3 className="mb-4 text-lg font-semibold text-gray-900">Paspoort</h3>
      <div className="space-y-4">
        <TextField
          label="Paspoortnummer *"
          value={values.passportNumber || ''}
          onChange={(val) => onChange('passportNumber', val)}
          settings={settings}
          required
        />
        <DateField
          label="Vervaldatum *"
          value={values.passportExpiry || ''}
          onChange={(val) => onChange('passportExpiry', val)}
          settings={settings}
          required
        />
        <PassportCopyGuidelines />
        <PassportUploadField
          pilgrimId={pilgrimId}
          values={values}
          settings={settings}
          onChange={onChange}
        />
      </div>
    </div>
  );
}

async function selectPassportFile(
  input: HTMLInputElement,
  onChange: PassportSectionProps['onChange'],
  setConversionError: (message: string | null) => void,
): Promise<void> {
  setConversionError(null);
  const hadSelection = Boolean(input.files?.length);
  const file = await pickPreparedFile(input, setConversionError);
  if (file || !hadSelection) {
    onChange('passportFile', file);
  }
}

function PassportUploadField({ pilgrimId, values, settings, onChange }: PassportSectionProps) {
  const [conversionError, setConversionError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">Kopie paspoort *</label>
      <div className="relative">
        <input
          type="file"
          accept="image/*,.heic,.heif,.pdf"
          onChange={(e) => void selectPassportFile(e.target, onChange, setConversionError)}
          className="hidden"
          id={`passport-upload-${pilgrimId}`}
        />
        <label
          htmlFor={`passport-upload-${pilgrimId}`}
          className="flex w-full cursor-pointer items-center justify-center rounded-lg border-2 px-4 py-3 font-semibold transition-colors hover:opacity-90"
          style={{
            borderColor: settings.buttonColor,
            color: settings.buttonColor,
            backgroundColor: 'transparent',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = settings.buttonColor + '15';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          {renderPassportUploadLabel(values)}
        </label>
        <p className="mt-1 text-xs text-gray-500">{DOCUMENT_UPLOAD_HINT}</p>
        {conversionError && (
          <p className="mt-1 text-sm text-red-600" role="alert">
            {conversionError}
          </p>
        )}
      </div>
    </div>
  );
}
