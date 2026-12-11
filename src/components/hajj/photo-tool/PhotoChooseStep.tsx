'use client';

import { useRef } from 'react';

import {
  ERROR_TEXT,
  MUTED,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
} from '@/lib/hajj-photo/photo-tool-classes';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import PhotoFileInputs from './PhotoFileInputs';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

const GUIDANCE: Record<NusukPhotoKind, string[]> = {
  pasfoto: [
    'Kijk recht in de camera, met uw schouders in beeld.',
    'Sta voor een lichte, effen achtergrond, zoals een witte muur.',
    'Uw gezicht is helemaal zichtbaar: geen zonnebril of pet. Een hoofddoek mag, zolang uw gezicht vrij blijft.',
  ],
  passport: [
    'Leg uw paspoort geopend op een vlakke, effen ondergrond.',
    'Fotografeer de pagina met uw foto en de twee regels onderaan (de coderegels).',
    'Zorg voor goed licht, zonder weerspiegeling.',
  ],
};

const INFORMAL_GUIDANCE: Record<NusukPhotoKind, string[]> = {
  pasfoto: [
    'Kijk recht in de camera, met je schouders in beeld.',
    'Sta voor een lichte, effen achtergrond, zoals een witte muur.',
    'Zorg dat je gezicht helemaal zichtbaar is, zonder zonnebril of pet. Een hoofddoek mag, zolang je gezicht vrij blijft.',
  ],
  passport: [
    'Leg je paspoort geopend op een vlakke, effen ondergrond.',
    'Fotografeer de pagina met je foto en de twee coderegels onderaan.',
    'Zorg voor goed licht, zonder weerspiegeling.',
  ],
};

const COPY: Record<NusukPhotoKind, { pick: string; camera: string; help: string }> = {
  pasfoto: {
    pick: 'Foto kiezen',
    camera: 'Selfie maken',
    help: 'Kies een foto van uzelf. JPG, PNG of HEIC, minimaal 480 x 640 pixels.',
  },
  passport: {
    pick: 'Foto kiezen',
    camera: 'Foto maken met camera',
    help: 'Kies een foto van de gegevenspagina van uw paspoort. Een pdf werkt niet.',
  },
};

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
  const text = useHajjCopy();
  return (
    <>
      <p className={MUTED}>
        {text(
          COPY[kind].help,
          kind === 'pasfoto'
            ? 'Kies een foto van jezelf. JPG, PNG of HEIC, minimaal 480 x 640 pixels.'
            : 'Kies een foto van de gegevenspagina van je paspoort. Een pdf werkt niet.',
        )}
      </p>
      <ul className={`list-disc space-y-1 pl-5 text-sm ${MUTED}`}>
        {GUIDANCE[kind].map((line, index) => (
          <li key={line}>{text(line, INFORMAL_GUIDANCE[kind][index])}</li>
        ))}
      </ul>
    </>
  );
}

export default function PhotoChooseStep({ kind, error, isBusy, onPick }: PhotoChooseStepProps) {
  const pickInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const copy = COPY[kind];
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
          {isBusy ? 'Bezig\u2026' : copy.pick}
        </button>
        <button
          type="button"
          className={CAMERA_BUTTON}
          disabled={isBusy}
          onClick={() => cameraInput.current?.click()}
        >
          {copy.camera}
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
          {error}
        </p>
      )}
    </div>
  );
}
