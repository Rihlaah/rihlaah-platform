'use client';

import { useTranslations } from 'next-intl';

import { PASSPORT_PHOTO_SIZE_PX } from '@/lib/passport-photo/passport-photo-rules';

const BYTES_PER_KB = 1024;

export interface PassportPhotoPreviewProps {
  photo: Blob;
  previewUrl: string;
  buttonColor: string;
  onUse: () => void;
  onRecrop: () => void;
}

/** The exact file that will be uploaded, before the pilgrim confirms it. */
export default function PassportPhotoPreview({
  photo,
  previewUrl,
  buttonColor,
  onUse,
  onRecrop,
}: PassportPhotoPreviewProps) {
  const translate = useTranslations('pilgrims.passportPhoto.preview');
  const sizeKb = Math.round(photo.size / BYTES_PER_KB);
  return (
    <div
      className="ph-no-capture flex flex-col items-center gap-3"
      role="group"
      aria-label={translate('groupLabel')}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL, never optimized */}
      <img
        src={previewUrl}
        alt={translate('imageAlt')}
        width={PASSPORT_PHOTO_SIZE_PX}
        height={PASSPORT_PHOTO_SIZE_PX}
        className="rounded border border-gray-300"
      />
      <p className="text-sm text-gray-600" data-testid="passport-photo-result">
        {translate('result', { size: PASSPORT_PHOTO_SIZE_PX, kilobytes: sizeKb })}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onRecrop}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
        >
          {translate('recrop')}
        </button>
        <button
          type="button"
          onClick={onUse}
          className="rounded-lg px-4 py-2 text-sm font-semibold text-white"
          style={{ backgroundColor: buttonColor }}
        >
          {translate('use')}
        </button>
      </div>
    </div>
  );
}
