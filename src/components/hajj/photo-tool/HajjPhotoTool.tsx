'use client';

import { fullRect } from '@/lib/hajj-photo/free-rect-geometry';
import { CARD, ERROR_TEXT, PRIMARY_BUTTON } from '@/lib/hajj-photo/photo-tool-classes';
import { useNusukPhotoFlow } from '@/lib/hajj-photo/use-nusuk-photo-flow';

import PasfotoCropStep from './PasfotoCropStep';
import PassportCropStep from './PassportCropStep';
import PhotoChooseStep from './PhotoChooseStep';
import PhotoReviewStep from './PhotoReviewStep';
import PhotoToolSteps from './PhotoToolSteps';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

export interface HajjPhotoToolProps {
  kind: NusukPhotoKind;
  /** Receives the finished file when the pilgrim presses "Deze foto gebruiken". */
  onReady?: (file: File) => void;
  /** Offer "Opslaan op mijn apparaat". Defaults to true when no onReady is given. */
  showDownload?: boolean;
}

function CropScreen({
  kind,
  flow,
}: {
  kind: NusukPhotoKind;
  flow: ReturnType<typeof useNusukPhotoFlow>;
}) {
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
          {flow.error}
        </p>
      )}
      <button type="button" className={PRIMARY_BUTTON} disabled={flow.isBusy} onClick={flow.finish}>
        {flow.isBusy ? 'Bezig…' : 'Naar controle'}
      </button>
    </div>
  );
}

/** One Nusuk photo: Foto kiezen, Bijsnijden, Controle, Opslaan. Everything stays in the browser. */
export default function HajjPhotoTool({ kind, onReady, showDownload }: HajjPhotoToolProps) {
  const flow = useNusukPhotoFlow(kind);
  const { result } = flow;
  return (
    <section className={`${CARD} flex flex-col gap-4`} data-testid={`hajj-photo-tool-${kind}`}>
      <PhotoToolSteps current={flow.step} />
      {flow.step === 'choose' && (
        <PhotoChooseStep kind={kind} error={flow.error} isBusy={flow.isBusy} onPick={flow.choose} />
      )}
      {flow.step === 'crop' && <CropScreen kind={kind} flow={flow} />}
      {flow.step === 'review' && result && (
        <PhotoReviewStep
          kind={kind}
          result={result}
          showDownload={showDownload ?? onReady === undefined}
          onUse={onReady ? () => onReady(result.file) : undefined}
          onBack={flow.backToCrop}
          onStartOver={flow.startOver}
        />
      )}
    </section>
  );
}
