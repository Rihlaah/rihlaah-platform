'use client';

import { useEffect, useState } from 'react';

import { downloadFile, withFileName } from '@/lib/hajj-photo/download-file';
import { fullRect } from '@/lib/hajj-photo/free-rect-geometry';
import { translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { nusukFileName } from '@/lib/hajj-photo/nusuk-photo-rules';
import {
  CARD,
  ERROR_TEXT,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
} from '@/lib/hajj-photo/photo-tool-classes';
import { useNusukPhotoFlow } from '@/hooks/hajj-photo/useNusukPhotoFlow';

import PasfotoCropStep from './PasfotoCropStep';
import PassportCropStep from './PassportCropStep';
import PhotoChooseStep from './PhotoChooseStep';
import PhotoReviewStep from './PhotoReviewStep';
import { usePhotoCopy } from './PhotoSubject';
import PhotoToolSteps from './PhotoToolSteps';

import type { PhotoToolStep } from '@/hooks/hajj-photo/useNusukPhotoFlow';
import type { NusukPhotoResult } from '@/lib/hajj-photo/build-nusuk-result';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

export interface HajjPhotoToolProps {
  kind: NusukPhotoKind;
  /**
   * Receives the finished file when the pilgrim presses "Deze foto gebruiken". It runs first (the
   * upload); once it settles, the same press saves the file on the device (round 3), so the pilgrim
   * has it for Nusuk. The order matters: iOS Safari cancels in-flight requests when a download starts.
   */
  onReady?: (file: File) => unknown;
  /**
   * Also save the file on the device on "Deze foto gebruiken". Defaults to true (the public page);
   * the organiser dashboard turns it off because the organiser already has the file.
   */
  downloadOnUse?: boolean;
  /** Offer "Opslaan op mijn apparaat". Defaults to true when no onReady is given. */
  showDownload?: boolean;
  /** The name the file is saved under; defaults to the plain Nusuk name of this kind. */
  fileName?: string;
  /** Tells the caller which screen is open (a crop needs more room than the choice). */
  onStepChange?: (step: PhotoToolStep) => void;
  /**
   * Card #861: inside the photo block of the registration form. No card of its own, and an outlined
   * "Foto kiezen": the only filled button there is the one that sends the form.
   */
  isEmbedded?: boolean;
}

// "Deze foto gebruiken": one press is one hand-over and one download; a second press waits until the
// caller is done (an upload can take a moment). The hand-over goes first: iOS Safari treats the
// download as a navigation and cancels the page's in-flight fetches, so the upload would fail.
function useUsePhoto(
  onReady: HajjPhotoToolProps['onReady'],
  fileName: string,
  downloadOnUse: boolean,
) {
  const [isUsing, setIsUsing] = useState(false);
  if (!onReady) {
    return { isUsing, use: undefined };
  }
  const use = async (result: NusukPhotoResult) => {
    if (isUsing) {
      return;
    }
    const file = withFileName(result.file, fileName);
    setIsUsing(true);
    try {
      await onReady(file);
    } finally {
      if (downloadOnUse) {
        downloadFile(file, fileName);
      }
      setIsUsing(false);
    }
  };
  return { isUsing, use };
}

// Finding 2026-12-11: a chosen photo can be swapped on the crop screen too, not only after the review.
function CropActions({ flow }: { flow: ReturnType<typeof useNusukPhotoFlow> }) {
  const copy = usePhotoCopy();
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <button type="button" className={PRIMARY_BUTTON} disabled={flow.isBusy} onClick={flow.finish}>
        {flow.isBusy ? copy('photo.busy') : copy('photo.crop.toReview')}
      </button>
      <button
        type="button"
        className={SECONDARY_BUTTON}
        disabled={flow.isBusy}
        onClick={flow.startOver}
      >
        {copy('photo.chooseOther')}
      </button>
    </div>
  );
}

function CropScreen({
  kind,
  flow,
}: {
  kind: NusukPhotoKind;
  flow: ReturnType<typeof useNusukPhotoFlow>;
}) {
  const translate = usePhotoCopy();
  const { source, pasfotoCrop, passportRect } = flow;
  if (!source || !pasfotoCrop || !passportRect) {
    return null;
  }
  return (
    <div className="flex flex-col items-center gap-4">
      {kind === 'pasfoto' ? (
        <PasfotoCropStep source={source} crop={pasfotoCrop} onCropChange={flow.setPasfotoCrop} />
      ) : (
        <PassportCropStep
          source={source}
          rect={passportRect}
          onRectChange={flow.setPassportRect}
          onRotate={flow.rotate}
          onReset={() => flow.setPassportRect(fullRect(source.dimensions))}
        />
      )}
      {flow.error && (
        <p role="alert" className={ERROR_TEXT}>
          {translateNusukMessage(flow.error, translate)}
        </p>
      )}
      <CropActions flow={flow} />
    </div>
  );
}

function toolClassName(isEmbedded: boolean): string {
  return `${isEmbedded ? 'flex-1' : CARD} ph-no-capture flex flex-col gap-4`;
}

/** One Nusuk photo: Foto kiezen, Bijsnijden, Controle, Opslaan. Everything stays in the browser. */
export default function HajjPhotoTool({
  kind,
  onReady,
  downloadOnUse = true,
  showDownload,
  fileName = nusukFileName(kind),
  onStepChange,
  isEmbedded = false,
}: HajjPhotoToolProps) {
  const flow = useNusukPhotoFlow(kind);
  const { result, step } = flow;
  const { isUsing, use } = useUsePhoto(onReady, fileName, downloadOnUse);
  useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);
  return (
    <section className={toolClassName(isEmbedded)} data-testid={`hajj-photo-tool-${kind}`}>
      <PhotoToolSteps current={step} />
      {step === 'choose' && (
        <PhotoChooseStep
          kind={kind}
          error={flow.error}
          isBusy={flow.isBusy}
          onPick={flow.choose}
          isEmbedded={isEmbedded}
        />
      )}
      {step === 'crop' && <CropScreen kind={kind} flow={flow} />}
      {step === 'review' && result && (
        <PhotoReviewStep
          kind={kind}
          result={result}
          fileName={fileName}
          showDownload={showDownload ?? onReady === undefined}
          isUsing={isUsing}
          onUse={use ? () => void use(result) : undefined}
          onBack={flow.backToCrop}
          onStartOver={flow.startOver}
        />
      )}
    </section>
  );
}
