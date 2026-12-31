'use client';

import { type ReactNode, useCallback, useEffect, useState } from 'react';

import { FIELD_HINT } from '@/lib/utils/hajj-registration-ui';
import HajjPhotoTool from '@/components/hajj/photo-tool/HajjPhotoTool';

import AddedPhoto from './AddedPhoto';

import type { PhotoToolStep } from '@/hooks/hajj-photo/useNusukPhotoFlow';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

export const PHOTO_SLOT_BOX =
  'flex min-w-0 flex-col gap-3 rounded-2xl border border-gray-100/50 bg-white p-4 shadow-sm md:p-5 [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:border-0 [[data-hajj-skin=celebrity]_&]:shadow-[4px_4px_93px_10px_rgba(0,0,0,0.05)]';

/** Card #861: the slot inside the white photo block of step 1, which needs a border to show. */
export const EMBEDDED_SLOT_BOX =
  'flex min-w-0 flex-col gap-3 rounded-2xl border border-[var(--hajj-line)] bg-white p-4 md:p-5 [[data-hajj-skin=celebrity]_&]:rounded-[10px]';

// The crop and check screens need the room of both columns of a PhotoPair.
const WIDE_STEPS: PhotoToolStep[] = ['crop', 'review'];

export interface PhotoSlotProps {
  kind: NusukPhotoKind;
  fileName: string;
  imageAlt: string;
  /** The ready file on this device, for the thumbnail and "Opslaan op mijn apparaat". */
  file: File | null;
  /** Done: in step 1 sent to the registration draft, in step 2 kept on this device. */
  isAdded: boolean;
  header: ReactNode;
  /** One line shown above the tool while the photo is made or replaced. */
  editingNote?: string | null;
  /** "Deze foto gebruiken" (the tool already saved the file on the device): true when taken. */
  onUse: (file: File) => Promise<boolean>;
  /** Card #861: inside the photo block of step 1 (see HajjPhotoTool). */
  isEmbedded?: boolean;
  /** The screen the slot is on; "choose" too while it shows an added photo. */
  onStepChange?: (step: PhotoToolStep) => void;
  /** Card #687: the visitor started the tool (the photo is chosen and the crop screen opens). */
  onToolOpen?: () => void;
  /** Feedback under the tool, such as the upload status. */
  children?: ReactNode;
  sectionId?: string;
  describedBy?: string;
}

function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const created = URL.createObjectURL(file);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  return url;
}

// Tells the owner of the slot which screen it shows (card #861: a chosen, unsaved photo).
function useReportedStep(step: PhotoToolStep, onStepChange: PhotoSlotProps['onStepChange']) {
  useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);
}

// The step the tool is on; reaching the crop screen means the visitor started the tool (card #687).
function useToolStep(onToolOpen: (() => void) | undefined) {
  const [toolStep, setToolStep] = useState<PhotoToolStep>('choose');
  const handleStepChange = useCallback(
    (step: PhotoToolStep) => {
      setToolStep(step);
      if (step === 'crop') {
        onToolOpen?.();
      }
    },
    [onToolOpen],
  );
  return { toolStep, setToolStep, handleStepChange };
}

function slotClassName(isEmbedded: boolean | undefined, isWide: boolean): string {
  const box = isEmbedded ? EMBEDDED_SLOT_BOX : PHOTO_SLOT_BOX;
  return `${box} ph-no-capture ${isWide ? '@md:col-span-2' : ''}`;
}

/**
 * One pasfoto or passport copy, in step 1 (main booker, sent to the organization) and in step 2
 * (every person, kept on this device): the photo tool until the photo is added, then the added state.
 */
export default function PhotoSlot(props: PhotoSlotProps) {
  const [isReplacing, setIsReplacing] = useState(false);
  const { toolStep, setToolStep, handleStepChange } = useToolStep(props.onToolOpen);
  const previewUrl = useObjectUrl(props.isAdded ? props.file : null);
  const showTool = isReplacing || !props.isAdded;
  const isWide = showTool && WIDE_STEPS.includes(toolStep);
  const { onUse } = props;
  useReportedStep(showTool ? toolStep : 'choose', props.onStepChange);

  const handleReady = useCallback(
    async (file: File) => {
      if (await onUse(file)) {
        setIsReplacing(false);
        setToolStep('choose');
      }
    },
    [onUse, setToolStep],
  );

  return (
    <section
      id={props.sectionId}
      tabIndex={props.sectionId ? -1 : undefined}
      aria-describedby={props.describedBy}
      className={slotClassName(props.isEmbedded, isWide)}
      data-testid={`hajj-photo-slot-${props.kind}`}
    >
      {props.header}
      {!showTool && (
        <AddedPhoto
          fileName={props.fileName}
          imageAlt={props.imageAlt}
          previewUrl={previewUrl}
          onReplace={() => setIsReplacing(true)}
        />
      )}
      {showTool && props.editingNote && <p className={FIELD_HINT}>{props.editingNote}</p>}
      {showTool && (
        <HajjPhotoTool
          kind={props.kind}
          onReady={handleReady}
          showDownload
          fileName={props.fileName}
          onStepChange={handleStepChange}
          isEmbedded={props.isEmbedded}
        />
      )}
      {props.children}
    </section>
  );
}
