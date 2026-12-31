'use client';

import { useMemo, useState } from 'react';

import { MAIN_BOOKER_PERSON_INDEX } from '@/lib/hajj-photo/nusuk-photo-rules';
import { unsentPhotosOf } from '@/lib/hajj-photo/unsent-photos';
import { documentFieldOf } from '@/lib/services/hajj-registration-form/registration-form-state';
import PhotoPair from '@/components/hajj/device-photos/PhotoPair';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useDevicePhotos } from '@/hooks/hajj-photo/useDevicePhotos';

import DocumentSlot from './DocumentSlot';
import PhotoBlock from './PhotoBlock';

import type { PhotoToolStep } from '@/hooks/hajj-photo/useNusukPhotoFlow';
import type { PhotoBlockController } from '@/hooks/hajj-photo/usePhotoBlock';
import type { HajjRegistrationController } from '@/hooks/useHajjRegistration';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

const IDLE = { state: 'idle' } as const;

/** The photo slots the season asks for; none when it hides both. */
export function photoKindsOf(config: HajjRegistrationFormConfig): NusukPhotoKind[] {
  const asked: Record<NusukPhotoKind, boolean> = {
    pasfoto: config.photoRequirement !== 'hidden',
    passport: config.passportCopyRequirement !== 'hidden',
  };
  return (['pasfoto', 'passport'] as const).filter((kind) => asked[kind]);
}

type PhotoFiles = Partial<Record<NusukPhotoKind, File>>;

/**
 * The copies of the sent files. Those of the first person stay on this device, so step 2 can show
 * them again; those of somebody else last while this form is open, so they never replace the first.
 */
function usePhotoCopies(config: HajjRegistrationFormConfig, isAnother: boolean) {
  const devicePhotos = useDevicePhotos(config);
  const [formFiles, setFormFiles] = useState<PhotoFiles>({});
  if (isAnother) {
    const keep = async (kind: NusukPhotoKind, file: File) =>
      setFormFiles((current) => ({ ...current, [kind]: file }));
    return { files: formFiles, keep };
  }
  const keep = (kind: NusukPhotoKind, file: File) =>
    devicePhotos.save({ personIndex: MAIN_BOOKER_PERSON_INDEX, kind, file });
  return { files: devicePhotos.photos[MAIN_BOOKER_PERSON_INDEX] ?? {}, keep };
}

interface MainBookerDocumentsProps {
  controller: HajjRegistrationController;
  config: HajjRegistrationFormConfig;
  isAnother: boolean;
  block: PhotoBlockController;
  onStepChange: (kind: NusukPhotoKind, step: PhotoToolStep) => void;
}

/** One stable report per slot, so a slot only reports when its screen changes. */
function useSlotReports(onStepChange: MainBookerDocumentsProps['onStepChange']) {
  return useMemo(
    () => ({
      pasfoto: (step: PhotoToolStep) => onStepChange('pasfoto', step),
      passport: (step: PhotoToolStep) => onStepChange('passport', step),
    }),
    [onStepChange],
  );
}

// Sends a finished photo to the draft and keeps a copy of what arrived.
function sendAndKeepWith(
  uploads: HajjRegistrationController['uploads'],
  keep: ReturnType<typeof usePhotoCopies>['keep'],
) {
  return async (kind: NusukPhotoKind, file: File) => {
    const isSent = await uploads.upload({ kind, file });
    if (isSent) {
      await keep(kind, file);
    }
    return isSent;
  };
}

/** The optional pasfoto and passport copy of the main booker, as far as the season asks them. */
export default function MainBookerDocuments(props: MainBookerDocumentsProps) {
  const { controller, config, isAnother, block } = props;
  const { form, errors, uploads } = controller;
  const copy = useHajjCopy();
  const copies = usePhotoCopies(config, isAnother);
  const reports = useSlotReports(props.onStepChange);
  const kinds = photoKindsOf(config);
  if (!kinds.length) {
    return null;
  }
  const sendAndKeep = sendAndKeepWith(uploads, copies.keep);
  return (
    <PhotoBlock isOpen={block.isOpen} onToggle={block.toggle}>
      <PhotoPair>
        {kinds.map((kind) => {
          const field = documentFieldOf(kind);
          const isNotSent = unsentPhotosOf(form).includes(field);
          const failed = uploads.failedFiles[kind];
          return (
            <DocumentSlot
              key={kind}
              path={field}
              kind={kind}
              hasDocument={!!form[field]}
              deviceFile={copies.files[kind] ?? null}
              status={uploads.statuses[kind] ?? IDLE}
              isNotSent={isNotSent}
              onRetry={failed && (() => void sendAndKeep(kind, failed))}
              error={form[field] || isNotSent ? undefined : errors[field]}
              seasonSlug={config.seasonSlug}
              isPreview={config.isPreview}
              onFile={(file) => sendAndKeep(kind, file)}
              onStepChange={reports[kind]}
            />
          );
        })}
      </PhotoPair>
      {kinds.length > 1 && (
        <p className="text-[15px] text-[var(--hajj-muted)]">
          {copy('registration.documents.oneOfTwo')}
        </p>
      )}
    </PhotoBlock>
  );
}
