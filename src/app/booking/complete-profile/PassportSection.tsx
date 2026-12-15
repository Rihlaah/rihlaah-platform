'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { translatePilgrimMessage } from '@/lib/i18n/pilgrim-messages';
import { pickPreparedFile } from '@/lib/utils/prepare-upload-file';
import { useAppLocale } from '@/hooks/useAppLocale';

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

function PassportUploadLabel({ values }: { values: PassportFormValues }) {
  const translate = useTranslations('public.completeProfile.passport');
  const locale = useAppLocale();
  const fileName = values.passportFile ? isolateLeftToRight(values.passportFile.name, locale) : '';
  if (values.passportUploading && values.passportFile) {
    return (
      <span className="block max-w-[180px] truncate" title={values.passportFile.name}>
        {translate('uploading', { name: fileName })}
      </span>
    );
  }
  if (values.passportDocumentUrl) {
    return translate('uploaded');
  }
  if (values.passportFile) {
    return (
      <span className="block max-w-[180px] truncate" title={values.passportFile.name}>
        {translate('chosen', { name: fileName })}
      </span>
    );
  }
  return translate('chooseFile');
}

export default function PassportSection({
  pilgrimId,
  values,
  settings,
  onChange,
}: PassportSectionProps) {
  const translate = useTranslations('public.completeProfile.passport');
  const translateField = useTranslations('pilgrims.new.fields');
  return (
    <div>
      <h3 className="mb-4 text-lg font-semibold text-gray-900">{translate('heading')}</h3>
      <div className="space-y-4">
        <TextField
          label={translateField('passportNumber')}
          value={values.passportNumber || ''}
          onChange={(val) => onChange('passportNumber', val)}
          settings={settings}
          direction="ltr"
          required
        />
        <DateField
          label={translate('expiry')}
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
  const translate = useTranslations('public.completeProfile.passport');
  const translateDocuments = useTranslations('pilgrims.documents');
  const translateMessage = useTranslations('pilgrims.messages');
  const [conversionError, setConversionError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">{translate('copy')}</label>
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
          <PassportUploadLabel values={values} />
        </label>
        <p className="mt-1 text-xs text-gray-500">{translateDocuments('uploadHint')}</p>
        {conversionError && (
          <p className="mt-1 text-sm text-red-600" role="alert">
            {translatePilgrimMessage(conversionError, translateMessage)}
          </p>
        )}
      </div>
    </div>
  );
}
