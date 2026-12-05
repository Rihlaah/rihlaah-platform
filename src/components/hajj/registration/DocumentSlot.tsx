'use client';

import { useEffect, useState } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import {
  FIELD_ERROR,
  FIELD_HINT,
  hajjErrorId,
  hajjFieldId,
  SECONDARY_BUTTON,
} from '@/lib/utils/hajj-registration-ui';
import HajjPhotoTool from '@/components/hajj/photo-tool/HajjPhotoTool';

import type { DocumentUploadStatus } from '@/hooks/useHajjDocumentUpload';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjDocumentRequirement } from '@/lib/types/hajj';

const TITLES: Record<NusukPhotoKind, string> = {
  passport: 'Foto van het paspoort',
  pasfoto: 'Pasfoto',
};

const DESCRIPTIONS: Record<NusukPhotoKind, string> = {
  passport:
    'De pagina met de foto en de gegevens. Wij maken er een bestand van dat Nusuk accepteert.',
  pasfoto:
    'Een recente foto op een witte, effen achtergrond. Wij zetten hem in het formaat van Nusuk.',
};

export interface DocumentSlotProps {
  path: string;
  kind: NusukPhotoKind;
  hasDocument: boolean;
  requirement: HajjDocumentRequirement;
  status: DocumentUploadStatus;
  error?: string;
  organizationName: string;
  seasonSlug: string;
  isPreview: boolean;
  onFile: (file: File) => Promise<boolean>;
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

function AddedState({
  previewUrl,
  onReplace,
}: {
  previewUrl: string | null;
  onReplace: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      {previewUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- a local blob preview, not a page image
        <img
          src={previewUrl}
          alt=""
          className="h-24 w-auto rounded-md border border-[var(--hajj-line)]"
        />
      )}
      <p role="status" className="font-medium text-green-800">
        ✓ Toegevoegd
      </p>
      <button type="button" className={SECONDARY_BUTTON} onClick={onReplace}>
        Andere foto kiezen
      </button>
    </div>
  );
}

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
  return (
    <>
      <h4 className="text-base font-bold text-[var(--hajj-ink)]">
        {TITLES[props.kind]}
        {isOptional && <span className="font-normal text-[var(--hajj-muted)]"> (optioneel)</span>}
      </h4>
      <p className={FIELD_HINT}>{DESCRIPTIONS[props.kind]}</p>
      {isOptional && !props.hasDocument && (
        <p className={FIELD_HINT}>
          Heeft u deze nu niet bij de hand? Dan kunt u hem later aan {props.organizationName} geven.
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

/** One document of one person: the photo tool, which here sends its result to the draft. */
export default function DocumentSlot(props: DocumentSlotProps) {
  const [isEditing, setIsEditing] = useState(!props.hasDocument);
  const [sentFile, setSentFile] = useState<File | null>(null);
  const previewUrl = useObjectUrl(props.hasDocument ? sentFile : null);
  const showTool = isEditing || !props.hasDocument;

  const handleReady = async (file: File) => {
    trackGaEvent('hajj_photo_tool_used', { season: props.seasonSlug, kind: props.kind });
    if (await props.onFile(file)) {
      setSentFile(file);
      setIsEditing(false);
    }
  };

  return (
    <section
      id={hajjFieldId(props.path)}
      tabIndex={-1}
      aria-describedby={props.error ? hajjErrorId(props.path) : undefined}
      className="flex flex-col gap-3 rounded-[16px] border border-[var(--hajj-line)] p-4 md:p-5"
    >
      <SlotIntro {...props} />
      {props.isPreview ? (
        <p className={FIELD_HINT}>In de voorbeeldweergave worden geen foto’s verstuurd.</p>
      ) : (
        <>
          {!showTool && <AddedState previewUrl={previewUrl} onReplace={() => setIsEditing(true)} />}
          {showTool && (
            <HajjPhotoTool kind={props.kind} onReady={handleReady} showDownload={false} />
          )}
          <UploadFeedback status={props.status} />
        </>
      )}
    </section>
  );
}
