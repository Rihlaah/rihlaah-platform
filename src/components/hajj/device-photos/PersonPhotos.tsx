'use client';

import {
  MAIN_BOOKER_PERSON_INDEX,
  nusukPersonFileName,
  type NusukPhotoKind,
} from '@/lib/hajj-photo/nusuk-photo-rules';
import { CARD_TITLE_PERSON } from '@/lib/utils/hajj-landing-styles';
import { FIELD_HINT } from '@/lib/utils/hajj-registration-ui';
import { PhotoSubjectProvider } from '@/components/hajj/photo-tool/PhotoSubject';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import PhotoPair from './PhotoPair';
import PhotoSlot from './PhotoSlot';
import PhotoSlotHeading from './PhotoSlotHeading';

import type { DevicePhoto } from '@/lib/hajj-photo/device-photo-store';
import type { ReactNode } from 'react';

const KINDS: NusukPhotoKind[] = ['pasfoto', 'passport'];
const OWN_ALT_KEYS: Record<NusukPhotoKind, string> = {
  pasfoto: 'devicePhotos.alt.ownPasfoto',
  passport: 'devicePhotos.alt.ownPassport',
};
const COMPANION_ALT_KEYS: Record<NusukPhotoKind, string> = {
  pasfoto: 'devicePhotos.alt.companionPasfoto',
  passport: 'devicePhotos.alt.companionPassport',
};

export interface PersonPhotosProps {
  personIndex: number;
  title: string;
  intro?: string | null;
  files: Partial<Record<NusukPhotoKind, File>>;
  editingNote?: string | null;
  onSave: (photo: DevicePhoto) => Promise<void>;
  // For instance "Medereiziger 3 verwijderen" on a block added by hand.
  action?: ReactNode;
}

function imageAltOf(
  copy: ReturnType<typeof useHajjCopy>,
  kind: NusukPhotoKind,
  personIndex: number,
) {
  if (personIndex === MAIN_BOOKER_PERSON_INDEX) {
    return copy(OWN_ALT_KEYS[kind]);
  }
  return copy(COMPANION_ALT_KEYS[kind], { number: personIndex });
}

/** One person's pasfoto and passport copy in guide step 2, kept only on this device. */
export default function PersonPhotos(props: PersonPhotosProps) {
  const copy = useHajjCopy();
  const { personIndex, files, onSave } = props;
  const titleId = `hajj-person-photos-${personIndex}`;
  const subject = personIndex === MAIN_BOOKER_PERSON_INDEX ? 'self' : 'traveller';
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4"
      data-testid={`hajj-person-photos-${personIndex}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h5 id={titleId} className={CARD_TITLE_PERSON}>
            {props.title}
          </h5>
          {props.intro && <p className={FIELD_HINT}>{props.intro}</p>}
        </div>
        {props.action}
      </div>
      <PhotoSubjectProvider value={subject}>
        <PhotoPair>
          {KINDS.map((kind) => (
            <PhotoSlot
              key={kind}
              kind={kind}
              fileName={nusukPersonFileName(kind, personIndex)}
              imageAlt={imageAltOf(copy, kind, personIndex)}
              file={files[kind] ?? null}
              isAdded={!!files[kind]}
              header={<PhotoSlotHeading kind={kind} level="h6" />}
              editingNote={props.editingNote}
              onUse={async (file) => {
                await onSave({ personIndex, kind, file });
                return true;
              }}
            />
          ))}
        </PhotoPair>
      </PhotoSubjectProvider>
    </section>
  );
}
