'use client';

import { useEffect, useState } from 'react';

import { toPassportPhotoFile } from '@/lib/passport-photo/encode-passport-photo';
import { loadPassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';
import {
  PASSPORT_PHOTO_FILE_ACCEPT,
  PASSPORT_PHOTO_HINT,
} from '@/lib/passport-photo/passport-photo-rules';
import PassportPhotoCropper from '@/components/passport-photo/PassportPhotoCropper';
import PassportPhotoGuidelines from '@/components/passport-photo/PassportPhotoGuidelines';

import type { Settings } from './ProfileFormFields';
import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

export interface PassportPhotoFormValues {
  passportPhotoFile: File | null;
  passportPhotoUrl: string | null;
  passportPhotoUploading: boolean;
  passportPhotoMissing: boolean;
}

export type PassportPhotoField = keyof PassportPhotoFormValues;

export interface PassportPhotoSectionProps {
  pilgrimId: string;
  pilgrimName: string;
  values: PassportPhotoFormValues;
  settings: Settings;
  onChange: (field: PassportPhotoField, value: PassportPhotoFormValues[PassportPhotoField]) => void;
}

function statusLabel(values: PassportPhotoFormValues): string | null {
  if (values.passportPhotoUploading) {
    return 'Pasfoto wordt geüpload…';
  }
  return values.passportPhotoUrl ? '✓ Pasfoto opgeslagen' : null;
}

function useSourceLifecycle() {
  const [source, setSource] = useState<PassportPhotoSource | null>(null);
  useEffect(() => {
    return () => {
      if (source) {
        URL.revokeObjectURL(source.objectUrl);
      }
    };
  }, [source]);
  return [source, setSource] as const;
}

interface PhotoPickerProps {
  pilgrimId: string;
  hasPhoto: boolean;
  settings: Settings;
  onPicked: (file: File) => void;
}

function PhotoPicker({ pilgrimId, hasPhoto, settings, onPicked }: PhotoPickerProps) {
  const inputId = `passport-photo-upload-${pilgrimId}`;
  return (
    <div>
      <input
        type="file"
        accept={PASSPORT_PHOTO_FILE_ACCEPT}
        className="hidden"
        id={inputId}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) {
            onPicked(file);
          }
        }}
      />
      <label
        htmlFor={inputId}
        className="flex w-full cursor-pointer items-center justify-center rounded-lg border-2 px-4 py-3 font-semibold transition-colors hover:opacity-90"
        style={{ borderColor: settings.buttonColor, color: settings.buttonColor }}
      >
        {hasPhoto ? 'Andere foto kiezen' : 'Foto kiezen'}
      </label>
      <p className="mt-1 text-xs text-gray-500">{PASSPORT_PHOTO_HINT}</p>
    </div>
  );
}

function PhotoStatus({
  values,
  previewUrl,
}: {
  values: PassportPhotoFormValues;
  previewUrl: string | null;
}) {
  const label = statusLabel(values);
  if (!label) {
    return null;
  }
  return (
    <div
      className="flex items-center gap-3 text-sm text-gray-700"
      data-testid="passport-photo-status"
    >
      {previewUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL of the cropped photo
        <img
          src={previewUrl}
          alt="Gekozen pasfoto"
          width={64}
          height={64}
          className="rounded border"
        />
      )}
      <span>{label}</span>
    </div>
  );
}

function MissingPhotoError({ pilgrimName }: { pilgrimName: string }) {
  return (
    <p className="text-sm text-red-600" role="alert">
      Pasfoto ontbreekt voor {pilgrimName}. Upload een pasfoto om verder te gaan.
    </p>
  );
}

function usePickedPreview(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url;
}

function usePassportPhotoSection(onChange: PassportPhotoSectionProps['onChange']) {
  const [source, setSource] = useSourceLifecycle();
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<File | null>(null);
  const pick = async (file: File) => {
    setError(null);
    const loaded = await loadPassportPhotoSource(file);
    setSource(loaded.source);
    setError(loaded.error);
  };
  const use = (photo: Blob) => {
    const file = toPassportPhotoFile(photo);
    setChosen(file);
    setSource(null);
    onChange('passportPhotoFile', file);
  };
  return { source, error, chosen, pick, use, cancel: () => setSource(null) };
}

/** Mandatory per-pilgrim passport photo: pick, crop to 200 x 200, preview, upload. */
export default function PassportPhotoSection(props: PassportPhotoSectionProps) {
  const { pilgrimId, pilgrimName, values, settings, onChange } = props;
  const section = usePassportPhotoSection(onChange);
  const previewUrl = usePickedPreview(section.chosen);
  return (
    <div data-testid={`passport-photo-section-${pilgrimId}`}>
      <h3 className="mb-4 text-lg font-semibold text-gray-900">Pasfoto *</h3>
      <div className="space-y-4">
        <PassportPhotoGuidelines />
        <PhotoStatus values={values} previewUrl={previewUrl} />
        {section.source ? (
          <PassportPhotoCropper
            source={section.source}
            buttonColor={settings.buttonColor}
            onUse={section.use}
            onCancel={section.cancel}
          />
        ) : (
          <PhotoPicker
            pilgrimId={pilgrimId}
            hasPhoto={Boolean(values.passportPhotoUrl)}
            settings={settings}
            onPicked={(file) => void section.pick(file)}
          />
        )}
        {section.error && (
          <p className="text-sm text-red-600" role="alert">
            {section.error}
          </p>
        )}
        {values.passportPhotoMissing && !values.passportPhotoUrl && (
          <MissingPhotoError pilgrimName={pilgrimName} />
        )}
      </div>
    </div>
  );
}
