'use client';

import { useState } from 'react';

import {
  nusukFileName,
  nusukPersonFileName,
  type NusukPhotoKind,
} from '@/lib/hajj-photo/nusuk-photo-rules';
import { readField } from '@/lib/services/hajj-package/page/package-form';
import { BLOCK_HEADING } from '@/lib/utils/hajj-guide-styles';
import { FIELD_ERROR, FIELD_HINT, hajjFieldId } from '@/lib/utils/hajj-registration-ui';
import PhotoSlot from '@/components/hajj/device-photos/PhotoSlot';
import PhotoSlotHeading from '@/components/hajj/device-photos/PhotoSlotHeading';
import { PhotoSubjectProvider } from '@/components/hajj/photo-tool/PhotoSubject';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import type { HajjPackagePerson } from '@/lib/services/hajj-package/package-types';

export interface PackageDocumentsProps {
  /** "main_applicant" or "companions.N". */
  prefix: string;
  /** The folder of this person's files: the person id, or the key of a new traveller. */
  personKey: string;
  stored?: HajjPackagePerson;
  /** Place of a traveller in the list, for the name of the downloaded file. */
  travellerNumber?: number;
}

const FIELDS = { passport: 'passport_path', pasfoto: 'photo_path' } as const;

function useDocument(props: PackageDocumentsProps, kind: NusukPhotoKind) {
  const { form, uploads, set } = usePackageForm();
  const [file, setFile] = useState<File | null>(null);
  const path = `${props.prefix}.${FIELDS[kind]}`;
  const slot = `${props.personKey}/${kind}`;
  const hasStored = kind === 'passport' ? props.stored?.has_passport_copy : props.stored?.has_photo;
  const onUse = async (ready: File) => {
    const reference = await uploads.send(slot, { personKey: props.personKey, kind, file: ready });
    if (reference) {
      set(path, reference);
      setFile(ready);
    }
    return reference !== null;
  };
  return {
    path,
    file,
    onUse,
    hasStored: Boolean(hasStored),
    isAdded: Boolean(hasStored) || readField(form, path) !== '',
    status: uploads.statusOf(slot),
  };
}

export function DocumentPhoto(props: PackageDocumentsProps & { kind: NusukPhotoKind }) {
  const { kind, travellerNumber } = props;
  const copy = useHajjPackageCopy();
  const { path, file, onUse, hasStored, isAdded, status } = useDocument(props, kind);
  const fileName = travellerNumber
    ? nusukPersonFileName(kind, travellerNumber)
    : nusukFileName(kind);
  const header = (
    <>
      <PhotoSlotHeading kind={kind} level="h5" />
      {hasStored && <p className={FIELD_HINT}>{copy('documents.received')}</p>}
    </>
  );
  return (
    <PhotoSlot
      kind={kind}
      fileName={fileName}
      imageAlt={copy(kind === 'passport' ? 'documents.passportAlt' : 'documents.photoAlt')}
      file={file}
      isAdded={isAdded}
      header={header}
      onUse={onUse}
      sectionId={hajjFieldId(path)}
    >
      {status?.state === 'uploading' && <p role="status">{copy('nusuk.uploading')}</p>}
      {status?.state === 'error' && (
        <p role="alert" className={FIELD_ERROR}>
          {status.message}
        </p>
      )}
    </PhotoSlot>
  );
}

/** Passport copy and photo of one person, made with the photo tool of the season page. */
export default function PackageDocuments(props: PackageDocumentsProps) {
  const copy = useHajjPackageCopy();
  return (
    <PhotoSubjectProvider value={props.travellerNumber ? 'traveller' : 'self'}>
      <div className="@container flex flex-col gap-3">
        <h4 className={BLOCK_HEADING}>{copy('documents.title')}</h4>
        <DocumentPhoto {...props} kind="passport" />
        <DocumentPhoto {...props} kind="pasfoto" />
      </div>
    </PhotoSubjectProvider>
  );
}
