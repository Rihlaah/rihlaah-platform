'use client';

import { useRef } from 'react';
import { useTranslations } from 'next-intl';

import { translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { NUSUK_PASFOTO_MIN_SOURCE } from '@/lib/hajj-photo/nusuk-photo-rules';
import {
  ERROR_TEXT,
  MUTED,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
} from '@/lib/hajj-photo/photo-tool-classes';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';

import PhotoFileInputs from './PhotoFileInputs';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

const PASFOTO_SOURCE_SIZE = `${NUSUK_PASFOTO_MIN_SOURCE.shortSide} x ${NUSUK_PASFOTO_MIN_SOURCE.longSide}`;
const GUIDANCE_LINES = 3;
const GUIDANCE_NUMBERS = Array.from({ length: GUIDANCE_LINES }, (_, index) => index + 1);

// Finding 2026-12-11: the camera button only on a phone or tablet. A computer with a mouse has
// a fine pointer, and there the camera input would only open the same file picker again.
const CAMERA_BUTTON = `${SECONDARY_BUTTON} [@media(pointer:fine)]:hidden`;

interface PhotoChooseStepProps {
  kind: NusukPhotoKind;
  error: string | null;
  isBusy: boolean;
  onPick: (file: File) => void;
}

function PhotoGuidance({ kind }: { kind: NusukPhotoKind }) {
  const copy = useHajjCopy();
  const locale = useAppLocale();
  const values =
    kind === 'pasfoto' ? { size: isolateLeftToRight(PASFOTO_SOURCE_SIZE, locale) } : undefined;
  return (
    <>
      <p className={MUTED}>{copy(`photo.choose.help.${kind}`, values)}</p>
      <ul className={`list-disc space-y-1 ps-5 text-sm ${MUTED}`}>
        {GUIDANCE_NUMBERS.map((number) => (
          <li key={number}>{copy(`photo.choose.guidance.${kind}.${number}`)}</li>
        ))}
      </ul>
    </>
  );
}

export default function PhotoChooseStep({ kind, error, isBusy, onPick }: PhotoChooseStepProps) {
  const pickInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const copy = useHajjCopy();
  const translate = useTranslations('hajj.public');
  return (
    <div className="flex flex-col gap-4">
      <PhotoGuidance kind={kind} />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={isBusy}
          onClick={() => pickInput.current?.click()}
        >
          {isBusy ? copy('photo.busy') : copy('photo.choose.pick')}
        </button>
        <button
          type="button"
          className={CAMERA_BUTTON}
          disabled={isBusy}
          onClick={() => cameraInput.current?.click()}
        >
          {copy(kind === 'pasfoto' ? 'photo.choose.cameraSelfie' : 'photo.choose.cameraPassport')}
        </button>
      </div>
      <PhotoFileInputs
        kind={kind}
        pickInput={pickInput}
        cameraInput={cameraInput}
        onPick={onPick}
      />
      {error && (
        <p role="alert" className={ERROR_TEXT}>
          {translateNusukMessage(error, translate)}
        </p>
      )}
    </div>
  );
}
