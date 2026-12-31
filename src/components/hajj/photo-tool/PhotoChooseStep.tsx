'use client';

import { useRef } from 'react';

import { translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { NUSUK_PASFOTO_MIN_SOURCE } from '@/lib/hajj-photo/nusuk-photo-rules';
import {
  ERROR_TEXT,
  MUTED,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
} from '@/lib/hajj-photo/photo-tool-classes';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useAppLocale } from '@/hooks/useAppLocale';

import PhotoFileInputs from './PhotoFileInputs';
import { usePhotoCopy } from './PhotoSubject';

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
  /** Card #861: inside the photo block of the registration form (HajjPhotoTool). */
  isEmbedded?: boolean;
}

// Side by side in the block, both "Foto kiezen" buttons are outlined and sit at the bottom of their
// card, so they line up whatever the texts above them need; the camera button goes under it.
const EMBEDDED_LAYOUT = {
  step: 'flex flex-1 flex-col gap-4',
  actions: 'mt-auto flex flex-col items-start gap-3',
  pick: SECONDARY_BUTTON,
};
const LAYOUT = {
  step: 'flex flex-col gap-4',
  actions: 'flex flex-wrap gap-3',
  pick: PRIMARY_BUTTON,
};

function PhotoGuidance({ kind }: { kind: NusukPhotoKind }) {
  const copy = usePhotoCopy();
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

export default function PhotoChooseStep(props: PhotoChooseStepProps) {
  const { kind, error, isBusy, onPick } = props;
  const layout = props.isEmbedded ? EMBEDDED_LAYOUT : LAYOUT;
  const pickInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const copy = usePhotoCopy();
  const translate = usePhotoCopy();
  return (
    <div className={layout.step}>
      <PhotoGuidance kind={kind} />
      <div className={layout.actions}>
        <button
          type="button"
          className={layout.pick}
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
