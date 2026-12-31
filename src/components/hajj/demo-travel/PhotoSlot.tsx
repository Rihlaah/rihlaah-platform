'use client';

// One photo of one person: choose, crop, check, use. The finished file has the format Nusuk asks for.

import { useEffect, useMemo, useState } from 'react';

import { NUSUK_BACKGROUND_WARNING, NUSUK_PDF_MESSAGE } from '@/lib/hajj-photo/nusuk-photo-rules';
import { TRAVELLER_PHOTO_COPY, travellerPhotoMessage } from '@/lib/hajj-photo/traveller-photo-copy';
import { zoomCropForTarget } from '@/lib/passport-photo/target-crop-geometry';
import { PHOTO_CHOOSE_AGAIN, PHOTO_NOT_SENT } from '@/lib/services/hajj-demo-travel/photo-texts';
import { PASFOTO_TARGET } from '@/hooks/hajj-photo/useFinishPhoto';
import { useNusukPhotoFlow } from '@/hooks/hajj-photo/useNusukPhotoFlow';

import { HajjIcon } from './HajjIcon';
import { PasfotoFrame, PassportFrame } from './PhotoCropFrame';
import { PhotoExample } from './PhotoExample';
import { PhotoChoose, PhotoRules } from './PhotoSlotParts';
import { useIsTravellerPhoto } from './PhotoSubject';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

const ZOOM_FACTOR = 1.15;
const READER_MESSAGES = {
  pdf: NUSUK_PDF_MESSAGE,
  backgroundWarning: NUSUK_BACKGROUND_WARNING,
};
const KIND = {
  pasfoto: {
    title: 'Pasfoto',
    description:
      'Een recente foto op een witte, effen achtergrond. Wij zetten hem in het formaat van Nusuk.',
    cropHelp: 'Zet je gezicht in het midden',
  },
  passport: {
    title: 'Paspoortkopie',
    description:
      'De pagina met de foto en de gegevens. Wij maken er een bestand van dat Nusuk accepteert.',
    cropHelp:
      'Sleep de hoeken tot alleen de gegevenspagina overblijft. Beide coderegels onderaan moeten zichtbaar zijn.',
  },
} as const;
const STAGES = ['choose', 'crop', 'review', 'save'] as const;
const STAGE_LABEL = {
  choose: 'Foto kiezen',
  crop: 'Bijsnijden',
  review: 'Controle',
  save: 'Opslaan',
};
type Stage = (typeof STAGES)[number] | 'done';
type Flow = ReturnType<typeof useNusukPhotoFlow>;

export interface PhotoSlotProps {
  /** The field this slot fills in the form; the slots of step 2 have none. */
  field?: string;
  kind: NusukPhotoKind;
  isOptional: boolean;
  isReady: boolean;
  file: File | null;
  error?: string;
  /** The upload failed for a technical reason and the slot is still empty. */
  isNotSent?: boolean;
  /** Takes the finished file; the text of what went wrong, or null. */
  onUse: (file: File) => Promise<string | null>;
  onOpen?: () => void;
  /** The screen the slot is on; "choose" too while it shows an added photo (card #861). */
  onStepChange?: (step: Flow['step']) => void;
}

function useObjectUrl(file: File | null): string | null {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url;
}

function StageLine({ stage }: { stage: Exclude<Stage, 'done'> }) {
  const at = STAGES.indexOf(stage);
  return (
    <p className="h-photo__at">
      <span className="h-dots" aria-hidden="true">
        {STAGES.map((name, index) => (
          <i key={name} className={index <= at ? 'on' : undefined} />
        ))}
      </span>
      {`Stap ${at + 1} van ${STAGES.length} · ${STAGE_LABEL[stage]}`}
    </p>
  );
}

function StillFrame(props: { kind: NusukPhotoKind; stage: Stage; url: string | null }) {
  const { kind, stage, url } = props;
  const isTraveller = useIsTravellerPhoto();
  const own = kind === 'pasfoto' ? 'Je pasfoto' : 'Je paspoortfoto';
  const alt = isTraveller ? TRAVELLER_PHOTO_COPY.alt[kind] : own;
  return (
    <div className={`h-frame h-frame--${kind} is-${stage}`}>
      {url && stage !== 'choose' ? (
        <div className="h-frame__pic">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
          <img src={url} alt={alt} className="ph-no-capture" />
        </div>
      ) : (
        <div className="h-frame__pic">
          <PhotoExample kind={kind} />
        </div>
      )}
    </div>
  );
}

function Frame(props: { kind: NusukPhotoKind; stage: Stage; flow: Flow; readyUrl: string | null }) {
  const { kind, stage, flow, readyUrl } = props;
  const { source, pasfotoCrop, passportRect } = flow;
  if (stage === 'crop' && source && kind === 'pasfoto' && pasfotoCrop) {
    return <PasfotoFrame source={source} crop={pasfotoCrop} onCrop={flow.setPasfotoCrop} />;
  }
  if (stage === 'crop' && source && passportRect) {
    return <PassportFrame source={source} rect={passportRect} onRect={flow.setPassportRect} />;
  }
  return (
    <StillFrame kind={kind} stage={stage} url={flow.result ? flow.result.previewUrl : readyUrl} />
  );
}

function ZoomButtons({ flow }: { flow: Flow }) {
  const zoom = (factor: number) => {
    if (flow.source && flow.pasfotoCrop) {
      const frame = { image: flow.source.dimensions, target: PASFOTO_TARGET };
      flow.setPasfotoCrop(
        zoomCropForTarget(frame, flow.pasfotoCrop, flow.pasfotoCrop.zoom * factor),
      );
    }
  };
  return (
    <>
      <button
        type="button"
        className="icon-btn"
        aria-label="Kleiner"
        onClick={() => zoom(1 / ZOOM_FACTOR)}
      >
        <HajjIcon name="minus" />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Groter"
        onClick={() => zoom(ZOOM_FACTOR)}
      >
        <HajjIcon name="plus" />
      </button>
    </>
  );
}

function CropControls({ kind, flow }: { kind: NusukPhotoKind; flow: Flow }) {
  const isTraveller = useIsTravellerPhoto();
  const help =
    isTraveller && kind === 'pasfoto' ? TRAVELLER_PHOTO_COPY.pasfotoCropHelp : KIND[kind].cropHelp;
  return (
    <>
      <p className="text-small">{help}</p>
      <div className="actions">
        {kind === 'pasfoto' && <ZoomButtons flow={flow} />}
        <button
          type="button"
          className="icon-btn"
          aria-label="Draaien"
          onClick={() => void flow.rotate()}
        >
          <HajjIcon name="rotate" />
        </button>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={flow.isBusy}
          onClick={() => void flow.finish()}
        >
          {flow.isBusy ? 'Bezig…' : 'Naar controle'}
        </button>
      </div>
      <button type="button" className="btn-text btn-text--sm" onClick={flow.startOver}>
        Andere foto kiezen
      </button>
    </>
  );
}

function ReviewControls(props: {
  kind: NusukPhotoKind;
  flow: Flow;
  isSaving: boolean;
  isNotSent?: boolean;
  onUse: () => void;
}) {
  const { kind, flow, isSaving, isNotSent, onUse } = props;
  const useLabel = isNotSent ? 'Opnieuw proberen' : 'Deze foto gebruiken';
  const isTraveller = useIsTravellerPhoto();
  const own = flow.result?.backgroundWarning;
  const warning = isTraveller ? travellerPhotoMessage(own, READER_MESSAGES) : own;
  return (
    <>
      <PhotoRules kind={kind} />
      {warning && (
        <p className="text-small text-muted" role="status">
          {warning}
        </p>
      )}
      <div className="actions">
        <button
          type="button"
          className="btn btn--primary btn--sm"
          disabled={isSaving}
          onClick={onUse}
        >
          {isSaving ? 'Bezig…' : useLabel}
        </button>
      </div>
      <button
        type="button"
        className="btn-text btn-text--sm"
        disabled={isSaving}
        onClick={flow.backToCrop}
      >
        Opnieuw bijsnijden
      </button>
    </>
  );
}

function stageOf(flow: Flow, isReady: boolean, isSaving: boolean): Stage {
  if (isSaving) {
    return 'save';
  }
  return flow.step === 'choose' && isReady ? 'done' : flow.step;
}

function classNameOf(stage: Stage, hasError: boolean): string {
  return [
    'h-photo',
    stage === 'done' && 'is-ok',
    stage === 'crop' && 'is-cropping',
    hasError && 'is-error',
  ]
    .filter(Boolean)
    .join(' ');
}

function useSlot({ kind, isReady, onUse }: PhotoSlotProps) {
  const flow = useNusukPhotoFlow(kind);
  const [isReplacing, setIsReplacing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const save = async () => {
    if (!flow.result) {
      return;
    }
    setIsSaving(true);
    setSaveError(null);
    const problem = await onUse(flow.result.file);
    setIsSaving(false);
    setSaveError(problem);
    if (!problem) {
      setIsReplacing(false);
      flow.startOver();
    }
  };
  const replace = () => {
    setSaveError(null);
    setIsReplacing(true);
  };
  const stage = stageOf(flow, isReady && !isReplacing, isSaving);
  return { flow, stage, isSaving, saveError, save, replace };
}

type Slot = ReturnType<typeof useSlot>;

function DoneControls({ onReplace }: { onReplace: () => void }) {
  return (
    <>
      <p className="h-added">
        <HajjIcon name="check" />
        Toegevoegd
      </p>
      <button type="button" className="btn-text btn-text--sm" onClick={onReplace}>
        Andere foto kiezen
      </button>
    </>
  );
}

function SlotTitle({ kind, isOptional }: { kind: NusukPhotoKind; isOptional: boolean }) {
  return (
    <h5 className="h-photo__title">
      {KIND[kind].title}
      {isOptional && <span className="opt"> (optioneel)</span>}
    </h5>
  );
}

function SlotScreen(props: {
  kind: NusukPhotoKind;
  slot: Slot;
  isNotSent?: boolean;
  onPick: (file: File) => void;
}) {
  const { kind, slot, isNotSent, onPick } = props;
  const { flow, stage, isSaving } = slot;
  switch (stage) {
    case 'choose':
      return <PhotoChoose kind={kind} isBusy={flow.isBusy} onPick={onPick} />;
    case 'crop':
      return <CropControls kind={kind} flow={flow} />;
    case 'done':
      return <DoneControls onReplace={slot.replace} />;
    default:
      return (
        <ReviewControls
          kind={kind}
          flow={flow}
          isSaving={isSaving}
          isNotSent={isNotSent}
          onUse={() => void slot.save()}
        />
      );
  }
}

/** The sentence of a failed upload, with what to do once the chosen file is gone. */
function notSentText({ kind, isNotSent }: PhotoSlotProps, { stage, isSaving }: Slot) {
  if (!isNotSent || isSaving) {
    return undefined;
  }
  const again = stage === 'choose' ? ` ${PHOTO_CHOOSE_AGAIN}` : '';
  return `${PHOTO_NOT_SENT[kind]}${again}`;
}

// Tells the form which screen the slot shows: a chosen photo that is not saved is asked about.
function useReportedStep({ flow, stage }: Slot, onStepChange: PhotoSlotProps['onStepChange']) {
  const step = stage === 'done' ? 'choose' : flow.step;
  useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);
}

export function PhotoSlot(props: PhotoSlotProps) {
  const { field, kind, isOptional, file, error, onOpen } = props;
  const slot = useSlot(props);
  const { flow, stage, saveError } = slot;
  useReportedStep(slot, props.onStepChange);
  const readyUrl = useObjectUrl(file);
  const isTraveller = useIsTravellerPhoto();
  const refusal = isTraveller ? travellerPhotoMessage(flow.error, READER_MESSAGES) : flow.error;
  const problem =
    refusal ?? notSentText(props, slot) ?? saveError ?? (stage === 'choose' ? error : undefined);
  const pick = (picked: File) => {
    onOpen?.();
    void flow.choose(picked);
  };
  return (
    <div
      className={classNameOf(stage, !!problem)}
      id={field && `f-${field}`}
      tabIndex={-1}
      data-photo={kind}
    >
      <Frame kind={kind} stage={stage} flow={flow} readyUrl={readyUrl} />
      <div className="h-photo__body">
        <SlotTitle kind={kind} isOptional={isOptional} />
        {stage === 'choose' && <p className="text-small text-muted">{KIND[kind].description}</p>}
        {stage !== 'done' && <StageLine stage={stage} />}
        <SlotScreen kind={kind} slot={slot} isNotSent={props.isNotSent} onPick={pick} />
        {problem && (
          <p className="field__message" role="alert">
            <HajjIcon name="alert" />
            <span>{problem}</span>
          </p>
        )}
      </div>
    </div>
  );
}
