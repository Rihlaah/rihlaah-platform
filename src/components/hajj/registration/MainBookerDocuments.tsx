'use client';

import { useState } from 'react';

import { MAIN_BOOKER_PERSON_INDEX } from '@/lib/hajj-photo/nusuk-photo-rules';
import { unsentPhotosOf } from '@/lib/hajj-photo/unsent-photos';
import { documentFieldOf } from '@/lib/services/hajj-registration-form/registration-form-state';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import PhotoPair from '@/components/hajj/device-photos/PhotoPair';
import { HajjText } from '@/components/hajj/shell/HajjCopy';
import { useDevicePhotos } from '@/hooks/hajj-photo/useDevicePhotos';

import DocumentSlot from './DocumentSlot';

import type { HajjRegistrationController } from '@/hooks/useHajjRegistration';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';
import type { HajjDocumentRequirement } from '@/lib/types/hajj';

const IDLE = { state: 'idle' } as const;

function slotsOf(config: HajjRegistrationFormConfig) {
  const slots: Array<{ kind: NusukPhotoKind; requirement: HajjDocumentRequirement }> = [
    { kind: 'pasfoto', requirement: config.photoRequirement },
    { kind: 'passport', requirement: config.passportCopyRequirement },
  ];
  return slots.filter((slot) => slot.requirement !== 'hidden');
}

function DocumentsHeading() {
  return (
    <div>
      <h5 id="hajj-documents-title" className={CARD_TITLE_SECTION}>
        <HajjText id="registration.documents.title" />
      </h5>
      <p className="mt-1 text-[15px]">
        <HajjText id="registration.documents.intro" />
      </p>
    </div>
  );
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
}

/** The pasfoto and the passport copy of the main booker, as far as the season asks for them. */
export default function MainBookerDocuments(props: MainBookerDocumentsProps) {
  const { controller, config, isAnother } = props;
  const { form, errors, uploads } = controller;
  const copies = usePhotoCopies(config, isAnother);
  const slots = slotsOf(config);
  if (!slots.length) {
    return null;
  }
  const sendAndKeep = async (kind: NusukPhotoKind, file: File) => {
    const isSent = await uploads.upload({ kind, file });
    if (isSent) {
      await copies.keep(kind, file);
    }
    return isSent;
  };
  return (
    <section className="flex flex-col gap-4" aria-labelledby="hajj-documents-title">
      <DocumentsHeading />
      <PhotoPair>
        {slots.map(({ kind, requirement }) => {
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
              requirement={requirement}
              status={uploads.statuses[kind] ?? IDLE}
              isNotSent={isNotSent}
              onRetry={failed && (() => void sendAndKeep(kind, failed))}
              error={form[field] || isNotSent ? undefined : errors[field]}
              organizationName={config.organizationName}
              seasonSlug={config.seasonSlug}
              isPreview={config.isPreview}
              onFile={(file) => sendAndKeep(kind, file)}
            />
          );
        })}
      </PhotoPair>
    </section>
  );
}
