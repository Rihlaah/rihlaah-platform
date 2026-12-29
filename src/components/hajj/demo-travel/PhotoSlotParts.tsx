'use client';

// The first and the third screen of a photo slot: the tips with the buttons, and the Nusuk rules.

import { type ChangeEvent, useRef } from 'react';

import { TRAVELLER_PHOTO_COPY } from '@/lib/hajj-photo/traveller-photo-copy';
import { classNames } from '@/lib/services/hajj-demo-travel/class-names';

import { HajjIcon } from './HajjIcon';
import { useIsTravellerPhoto } from './PhotoSubject';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

const TIPS: Record<NusukPhotoKind, string[]> = {
  pasfoto: [
    'Kies een foto van jezelf. JPG, PNG of HEIC, minimaal 480 x 640 pixels.',
    'Kijk recht in de camera, met je schouders in beeld.',
    'Sta voor een lichte, effen achtergrond, zoals een witte muur.',
    'Je gezicht is helemaal zichtbaar: geen zonnebril of pet. Een hoofddoek mag, zolang je gezicht vrij blijft.',
  ],
  passport: [
    'Kies een foto van de gegevenspagina van je paspoort. Een pdf werkt niet.',
    'Leg je paspoort geopend op een vlakke, effen ondergrond.',
    'Fotografeer de pagina met je foto en de twee regels onderaan (de coderegels).',
    'Zorg voor goed licht, zonder weerspiegeling.',
  ],
};
const RULES: Record<NusukPhotoKind, string[]> = {
  pasfoto: ['Precies 480 x 640 pixels', 'PNG-bestand', 'Maximaal 1 MB'],
  passport: ['Langste zijde maximaal 1200 pixels', 'JPG-bestand', 'Maximaal 1 MB'],
};
const PICK_LABEL = { pasfoto: 'Foto kiezen voor pasfoto', passport: 'Foto kiezen van paspoort' };
const CAMERA_LABEL = { pasfoto: 'Selfie maken', passport: 'Foto maken met camera' };
const ACCEPT = 'image/*,.heic,.heif';

export function PhotoRules({ kind }: { kind: NusukPhotoKind }) {
  return (
    <ul className="h-rules">
      {RULES[kind].map((rule) => (
        <li key={rule}>
          <HajjIcon name="check" />
          <span>
            <span className="visually-hidden">Voldoet: </span>
            {rule}
          </span>
        </li>
      ))}
    </ul>
  );
}

interface PhotoChooseProps {
  kind: NusukPhotoKind;
  isBusy: boolean;
  onPick: (file: File) => void;
}

/** The words and the camera of the second button: a selfie only for the reader's own pasfoto. */
function useCamera(kind: NusukPhotoKind): { camera: string; facing: 'user' | 'environment' } {
  const isTraveller = useIsTravellerPhoto();
  if (isTraveller) {
    return { camera: TRAVELLER_PHOTO_COPY.camera[kind], facing: TRAVELLER_PHOTO_COPY.facing };
  }
  return { camera: CAMERA_LABEL[kind], facing: kind === 'pasfoto' ? 'user' : 'environment' };
}

function PickButton(props: PhotoChooseProps & { isCamera: boolean }) {
  const { kind, isBusy, isCamera, onPick } = props;
  const input = useRef<HTMLInputElement>(null);
  const { camera, facing } = useCamera(kind);
  const label = isCamera ? camera : 'Foto kiezen';
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      onPick(file);
    }
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        hidden
        aria-label={isCamera ? camera : PICK_LABEL[kind]}
        capture={isCamera ? facing : undefined}
        onChange={onChange}
      />
      <button
        type="button"
        className={classNames('btn btn--secondary btn--sm', isCamera && 'h-cam')}
        disabled={isBusy}
        onClick={() => input.current?.click()}
      >
        <HajjIcon name={isCamera ? 'camera' : 'plus'} />
        {isBusy && !isCamera ? 'Bezig…' : label}
      </button>
    </>
  );
}

export function PhotoChoose(props: PhotoChooseProps) {
  const isTraveller = useIsTravellerPhoto();
  const tips = (isTraveller ? TRAVELLER_PHOTO_COPY.tips : TIPS)[props.kind];
  return (
    <>
      <details className="h-tips">
        <summary>
          Waar moet de foto aan voldoen?
          <HajjIcon name="chevron-down" />
        </summary>
        <ul>
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </details>
      <div className="actions">
        <PickButton {...props} isCamera={false} />
        <PickButton {...props} isCamera />
      </div>
    </>
  );
}
