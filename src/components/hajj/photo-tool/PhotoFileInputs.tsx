'use client';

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
        aria-label={kind === 'pasfoto' ? 'Foto kiezen voor pasfoto' : 'Foto kiezen van paspoort'}
        data-testid={`photo-file-${kind}`}
        onChange={handle}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture={kind === 'pasfoto' ? 'user' : 'environment'}
        className="sr-only"
        aria-label="Foto maken met camera"
        data-testid={`photo-camera-${kind}`}
        onChange={handle}
      />
    </>
  );
}
