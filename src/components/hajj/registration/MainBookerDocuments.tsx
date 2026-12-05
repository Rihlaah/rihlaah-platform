import { documentFieldOf } from '@/lib/services/hajj-registration-form/registration-form-state';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';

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

/** The pasfoto and the passport copy of the main booker, as far as the season asks for them. */
export default function MainBookerDocuments({
  controller,
  config,
}: {
  controller: HajjRegistrationController;
  config: HajjRegistrationFormConfig;
}) {
  const { form, errors, uploads } = controller;
  const slots = slotsOf(config);
  if (!slots.length) {
    return null;
  }
  return (
    <section className="flex flex-col gap-4" aria-labelledby="hajj-documents-title">
      <div>
        <h5
          id="hajj-documents-title"
          className={`text-lg ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}
        >
          Uw foto’s voor Nusuk
        </h5>
        <p className="mt-1 text-[15px]">
          Maak hier uw eigen pasfoto en paspoortkopie klaar in het formaat dat Nusuk vraagt.
        </p>
      </div>
      {slots.map(({ kind, requirement }) => {
        const field = documentFieldOf(kind);
        return (
          <DocumentSlot
            key={kind}
            path={field}
            kind={kind}
            hasDocument={!!form[field]}
            requirement={requirement}
            status={uploads.statuses[kind] ?? IDLE}
            error={form[field] ? undefined : errors[field]}
            organizationName={config.organizationName}
            seasonSlug={config.seasonSlug}
            isPreview={config.isPreview}
            onFile={(file) => uploads.upload({ kind, file })}
          />
        );
      })}
    </section>
  );
}
