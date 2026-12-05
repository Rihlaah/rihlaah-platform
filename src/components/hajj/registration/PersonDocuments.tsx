import { CARD, SECTION_HEADING } from '@/lib/utils/hajj-registration-ui';
import { documentStatusKey } from '@/hooks/useHajjDocumentUpload';

import DocumentSlot from './DocumentSlot';

import type { HajjWizardController } from '@/hooks/useHajjWizard';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjWizardConfig } from '@/lib/services/hajj-registration-form/wizard-config';

const IDLE = { state: 'idle' } as const;

/** The passport photo and the pasfoto of one person, as far as the season asks for them. */
export default function PersonDocuments({
  controller,
  config,
}: {
  controller: HajjWizardController;
  config: HajjWizardConfig;
}) {
  const { form, errors, uploads } = controller;
  const index = form.personIndex;
  const person = form.persons[index];
  const slots: Array<{
    kind: NusukPhotoKind;
    field: 'passport_path' | 'photo_path';
    requirement: typeof config.photoRequirement;
  }> = [
    { kind: 'passport', field: 'passport_path', requirement: config.passportCopyRequirement },
    { kind: 'pasfoto', field: 'photo_path', requirement: config.photoRequirement },
  ];
  const visible = slots.filter((slot) => slot.requirement !== 'hidden');
  if (!person || !visible.length) {
    return null;
  }
  return (
    <div className={`${CARD} flex flex-col gap-4`}>
      <h3 className={SECTION_HEADING}>Foto’s voor Nusuk</h3>
      {visible.map((slot) => (
        <DocumentSlot
          key={slot.kind}
          path={`persons.${index}.${slot.field}`}
          kind={slot.kind}
          hasDocument={!!person[slot.field]}
          requirement={slot.requirement}
          status={uploads.statuses[documentStatusKey(index, slot.kind)] ?? IDLE}
          error={person[slot.field] ? undefined : errors[`persons.${index}.${slot.field}`]}
          organizationName={config.organizationName}
          seasonSlug={config.seasonSlug}
          isPreview={config.isPreview}
          onFile={(file) => uploads.upload({ personIndex: index, kind: slot.kind, file })}
        />
      ))}
    </div>
  );
}
