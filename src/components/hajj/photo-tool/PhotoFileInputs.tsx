'use client';

import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import { usePhotoSubject } from './PhotoSubject';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

interface PhotoFileInputsProps {
  kind: NusukPhotoKind;
  pickInput: React.RefObject<HTMLInputElement | null>;
  cameraInput: React.RefObject<HTMLInputElement | null>;
  onPick: (file: File) => void;
}

/** The two hidden file inputs: any photo (or a file), and the camera. A PDF is picked up here and refused later. */
export default function PhotoFileInputs({
  kind,
  pickInput,
  cameraInput,
  onPick,
}: PhotoFileInputsProps) {
  const copy = useHajjCopy();
  const subject = usePhotoSubject();
  const isSelfie = kind === 'pasfoto' && subject === 'self';
  const handle = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      onPick(file);
    }
  };
  return (
    <>
      <input
        ref={pickInput}
        type="file"
        accept="image/*,.heic,.heif,application/pdf"
        className="sr-only"
        aria-label={copy(`photo.choose.inputLabel.${kind}`)}
        data-testid={`photo-file-${kind}`}
        onChange={handle}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture={isSelfie ? 'user' : 'environment'}
        className="sr-only"
        aria-label={copy('photo.choose.cameraPassport')}
        data-testid={`photo-camera-${kind}`}
        onChange={handle}
      />
    </>
  );
}
