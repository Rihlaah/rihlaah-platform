'use client';

import { useCallback, useRef } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import { nusukFileName, type NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';
import { SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import {
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_WARNING,
  hajjErrorId,
  hajjFieldId,
} from '@/lib/utils/hajj-registration-ui';
import PhotoSlot, { EMBEDDED_SLOT_BOX } from '@/components/hajj/device-photos/PhotoSlot';
import PhotoSlotHeading from '@/components/hajj/device-photos/PhotoSlotHeading';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useHajjFailureText } from '@/hooks/useHajjFailureText';

import type { PhotoToolStep } from '@/hooks/hajj-photo/useNusukPhotoFlow';
import type { DocumentUploadStatus } from '@/hooks/useHajjDocumentUpload';

export interface DocumentSlotProps {
  path: string;
  kind: NusukPhotoKind;
  hasDocument: boolean;
  // The same file kept on this device (thumbnail and download), null when this device lacks it.
  deviceFile: File | null;
  status: DocumentUploadStatus;
  // The upload failed for a technical reason and the slot is still empty.
  isNotSent?: boolean;
  // Sends the same file again; absent after a reload, when the file is gone.
  onRetry?: () => void;
  error?: string;
  seasonSlug: string;
  isPreview: boolean;
  onFile: (file: File) => Promise<boolean>;
  /** The screen of the slot (PhotoSlot). */
  onStepChange?: (step: PhotoToolStep) => void;
}

/** Not the visitor's fault: the form goes out without this photo, or the upload is tried again. */
function NotSentNotice({ kind, onRetry }: Pick<DocumentSlotProps, 'kind' | 'onRetry'>) {
  const copy = useHajjCopy();
  return (
    <div role="alert" className="flex flex-col items-start gap-2">
      <p className={FIELD_WARNING}>{copy(`registration.documents.notSent.${kind}`)}</p>
      {onRetry ? (
        <button type="button" className={SECONDARY_BUTTON} onClick={onRetry}>
          {copy('registration.documents.notSent.retry')}
        </button>
      ) : (
        <p className={FIELD_HINT}>{copy('registration.documents.notSent.chooseAgain')}</p>
      )}
    </div>
  );
}

function UploadFeedback(props: DocumentSlotProps) {
  const { status } = props;
  const copy = useHajjCopy();
  const failureText = useHajjFailureText();
  if (status.state === 'uploading') {
    return (
      <p role="status" className="text-[15px] font-medium text-[var(--hajj-ink)]">
        {copy('registration.submitting')}
      </p>
    );
  }
  if (props.isNotSent) {
    return <NotSentNotice kind={props.kind} onRetry={props.onRetry} />;
  }
  if (status.state === 'error') {
    return (
      <p role="alert" className={FIELD_ERROR}>
        {failureText(status)}
      </p>
    );
  }
  return null;
}

function SlotIntro(props: DocumentSlotProps) {
  return (
    <>
      <PhotoSlotHeading kind={props.kind} level="h5" />
      {props.error && (
        <p id={hajjErrorId(props.path)} className={FIELD_ERROR}>
          {props.error}
        </p>
      )}
    </>
  );
}

// Card #687: photo_tool_open once per tool session, photo_added when the upload went through.
function useDocumentEvents(props: DocumentSlotProps) {
  const { kind, seasonSlug, onFile } = props;
  const hasReportedOpen = useRef(false);
  const onToolOpen = useCallback(() => {
    if (!hasReportedOpen.current) {
      hasReportedOpen.current = true;
      trackHajjEvent('photo_tool_open', { target: kind });
    }
  }, [kind]);
  const handleUse = useCallback(
    async (file: File) => {
      trackGaEvent('hajj_photo_tool_used', { season: seasonSlug, kind });
      const isAdded = await onFile(file);
      if (isAdded) {
        hasReportedOpen.current = false;
        trackHajjEvent('photo_added', { target: kind });
      }
      return isAdded;
    },
    [kind, seasonSlug, onFile],
  );
  return { onToolOpen, handleUse };
}

/**
 * One document of the main booker in step 1: the shared photo slot, which here sends its result to
 * the draft. "Deze foto gebruiken" also saves the file on the device, for Nusuk.
 */
export default function DocumentSlot(props: DocumentSlotProps) {
  const copy = useHajjCopy();
  const { onToolOpen, handleUse } = useDocumentEvents(props);
  const header = <SlotIntro {...props} />;
  const sectionId = hajjFieldId(props.path);
  const describedBy = props.error ? hajjErrorId(props.path) : undefined;
  if (props.isPreview) {
    return (
      <section id={sectionId} tabIndex={-1} className={EMBEDDED_SLOT_BOX}>
        {header}
        <p className={FIELD_HINT}>{copy('registration.documents.previewNote')}</p>
      </section>
    );
  }
  return (
    <PhotoSlot
      kind={props.kind}
      fileName={nusukFileName(props.kind)}
      imageAlt={copy(`registration.documents.imageAlt.${props.kind}`)}
      file={props.deviceFile}
      isAdded={props.hasDocument}
      header={header}
      onUse={handleUse}
      onToolOpen={onToolOpen}
      onStepChange={props.onStepChange}
      isEmbedded
      sectionId={sectionId}
      describedBy={describedBy}
    >
      <UploadFeedback {...props} />
    </PhotoSlot>
  );
}
