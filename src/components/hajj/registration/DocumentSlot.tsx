'use client';

import { useCallback, useRef } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import { nusukFileName, type NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';
import {
  FIELD_ERROR,
  FIELD_HINT,
  hajjErrorId,
  hajjFieldId,
} from '@/lib/utils/hajj-registration-ui';
import PhotoSlot, { PHOTO_SLOT_BOX } from '@/components/hajj/device-photos/PhotoSlot';
import PhotoSlotHeading from '@/components/hajj/device-photos/PhotoSlotHeading';
import { HajjText, useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import type { DocumentUploadStatus } from '@/hooks/useHajjDocumentUpload';
import type { HajjDocumentRequirement } from '@/lib/types/hajj';

export interface DocumentSlotProps {
  path: string;
  kind: NusukPhotoKind;
  hasDocument: boolean;
  // The same file kept on this device (thumbnail and download), null when this device lacks it.
  deviceFile: File | null;
  requirement: HajjDocumentRequirement;
  status: DocumentUploadStatus;
  error?: string;
  organizationName: string;
  seasonSlug: string;
  isPreview: boolean;
  onFile: (file: File) => Promise<boolean>;
}

const IMAGE_ALT: Record<NusukPhotoKind, string> = {
  pasfoto: 'Uw pasfoto',
  passport: 'Uw paspoortkopie',
};

function UploadFeedback({ status }: { status: DocumentUploadStatus }) {
  if (status.state === 'uploading') {
    return (
      <p role="status" className="text-[15px] font-medium text-[var(--hajj-ink)]">
        Bezig met versturen…
      </p>
    );
  }
  if (status.state === 'error') {
    return (
      <p role="alert" className={FIELD_ERROR}>
        {status.message}
      </p>
    );
  }
  return null;
}

function SlotIntro(props: DocumentSlotProps) {
  const isOptional = props.requirement === 'optional';
  const suffix = isOptional ? (
    <span className="font-normal text-[var(--hajj-muted)]"> (optioneel)</span>
  ) : null;
  return (
    <>
      <PhotoSlotHeading kind={props.kind} level="h5" suffix={suffix} />
      {isOptional && !props.hasDocument && (
        <p className={FIELD_HINT}>
          <HajjText
            formal={`Heeft u deze nu niet bij de hand? Dan kunt u hem later aan ${props.organizationName} geven.`}
            informal={`Heb je deze nu niet bij de hand? Dan kun je hem later aan ${props.organizationName} geven.`}
          />
        </p>
      )}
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
      <section id={sectionId} tabIndex={-1} className={PHOTO_SLOT_BOX}>
        {header}
        <p className={FIELD_HINT}>In de voorbeeldweergave worden geen foto’s verstuurd.</p>
      </section>
    );
  }
  return (
    <PhotoSlot
      kind={props.kind}
      fileName={nusukFileName(props.kind)}
      imageAlt={copy(
        IMAGE_ALT[props.kind],
        props.kind === 'pasfoto' ? 'Je pasfoto' : 'Je paspoortkopie',
      )}
      file={props.deviceFile}
      isAdded={props.hasDocument}
      header={header}
      onUse={handleUse}
      onToolOpen={onToolOpen}
      sectionId={sectionId}
      describedBy={describedBy}
    >
      <UploadFeedback status={props.status} />
    </PhotoSlot>
  );
}
