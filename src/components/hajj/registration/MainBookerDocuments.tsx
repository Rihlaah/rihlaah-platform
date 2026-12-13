'use client';

import { MAIN_BOOKER_PERSON_INDEX } from '@/lib/hajj-photo/nusuk-photo-rules';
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
        <HajjText formal="Uw foto’s voor Nusuk" informal="Je foto’s voor Nusuk" />
      </h5>
      <p className="mt-1 text-[15px]">
        <HajjText
          formal="Maak hier uw eigen pasfoto en paspoortkopie klaar in het formaat dat Nusuk vraagt."
          informal="Maak hier je eigen pasfoto en paspoortkopie klaar in het formaat dat Nusuk vraagt."
        />
      </p>
    </div>
  );
}

/**
 * The pasfoto and the passport copy of the main booker, as far as the season asks for them. A sent
 * file is also kept on this device, so step 2 can show it again.
 */
export default function MainBookerDocuments({
  controller,
  config,
}: {
  controller: HajjRegistrationController;
  config: HajjRegistrationFormConfig;
}) {
  const { form, errors, uploads } = controller;
  const devicePhotos = useDevicePhotos(config);
  const ownPhotos = devicePhotos.photos[MAIN_BOOKER_PERSON_INDEX] ?? {};
  const slots = slotsOf(config);
  if (!slots.length) {
    return null;
  }
  const sendAndKeep = async (kind: NusukPhotoKind, file: File) => {
    const isSent = await uploads.upload({ kind, file });
    if (isSent) {
      await devicePhotos.save({ personIndex: MAIN_BOOKER_PERSON_INDEX, kind, file });
    }
    return isSent;
  };
  return (
    <section className="flex flex-col gap-4" aria-labelledby="hajj-documents-title">
      <DocumentsHeading />
      <PhotoPair>
        {slots.map(({ kind, requirement }) => {
          const field = documentFieldOf(kind);
          return (
            <DocumentSlot
              key={kind}
              path={field}
              kind={kind}
              hasDocument={!!form[field]}
              deviceFile={ownPhotos[kind] ?? null}
              requirement={requirement}
              status={uploads.statuses[kind] ?? IDLE}
              error={form[field] ? undefined : errors[field]}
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
