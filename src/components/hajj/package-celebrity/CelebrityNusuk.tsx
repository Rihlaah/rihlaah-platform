'use client';

import { type ChangeEvent, useRef, useState } from 'react';

import { CH_SECTION_TITLE } from '@/lib/utils/celebrity-package-styles';
import { PANEL_CARD, PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import {
  FIELD_CONTROL,
  FIELD_ERROR,
  FIELD_LABEL,
  FIELD_ROW,
  hajjFieldId,
} from '@/lib/utils/hajj-registration-ui';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { useConfirmationUpload } from '../package/NusukSection';
import { PackageInput } from '../package/PackageFields';

const FIELD = 'nusuk_confirmation_path';
const ACCEPTED = 'application/pdf,image/jpeg,image/png,image/heic,.heic,.heif';
const REFERENCE_MAX = 100;

function useConfirmation() {
  const { view, form, uploads, errors } = usePackageForm();
  const upload = useConfirmationUpload();
  const [fileName, setFileName] = useState('');
  const status = uploads.statusOf(FIELD);
  return {
    upload: (event: ChangeEvent<HTMLInputElement>) => {
      setFileName(event.target.files?.[0]?.name ?? '');
      void upload(event.target);
    },
    fileName: form.nusuk_confirmation_path ? fileName : '',
    isBusy: status?.state === 'uploading',
    isAdded: view.registration.has_nusuk_confirmation || Boolean(form.nusuk_confirmation_path),
    error: status?.state === 'error' ? status.message : errors[FIELD],
  };
}

function pickLabel(isAdded: boolean, isBusy: boolean): string {
  if (isBusy) {
    return 'celebrity.nusuk.busy';
  }
  return isAdded ? 'celebrity.nusuk.pickOther' : 'celebrity.nusuk.pick';
}

function PickButton({ isAdded, isBusy, onPick }: PickButtonProps) {
  const copy = useHajjPackageCopy();
  return (
    <button
      type="button"
      className={`${isAdded ? SECONDARY_BUTTON : PRIMARY_BUTTON} self-start`}
      disabled={isBusy}
      onClick={onPick}
    >
      {copy(pickLabel(isAdded, isBusy))}
    </button>
  );
}

interface PickButtonProps {
  isAdded: boolean;
  isBusy: boolean;
  onPick: () => void;
}

function Confirmation() {
  const copy = useHajjPackageCopy();
  const file = useRef<HTMLInputElement>(null);
  const { upload, fileName, isBusy, isAdded, error } = useConfirmation();
  return (
    <div className={`${FIELD_ROW} ph-no-capture`}>
      <span className={FIELD_LABEL}>{copy('nusuk.confirmation')}</span>
      <div id={hajjFieldId(FIELD)} tabIndex={-1} className={`${FIELD_CONTROL} gap-3`}>
        {isAdded ? (
          <>
            {fileName && <p className="font-medium break-words">{fileName}</p>}
            <p role="status" className="font-medium text-[var(--hajj-ink)]">
              ✓ {copy('celebrity.nusuk.added')}
            </p>
          </>
        ) : (
          <p>{copy('nusuk.confirmationHint')}</p>
        )}
        <PickButton isAdded={isAdded} isBusy={isBusy} onPick={() => file.current?.click()} />
        <input
          ref={file}
          type="file"
          accept={ACCEPTED}
          aria-label={copy('nusuk.confirmation')}
          tabIndex={-1}
          onChange={upload}
          className="sr-only"
        />
        {error && (
          <p role="alert" className={FIELD_ERROR}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

/** What the booking in Nusuk gave: its number and the confirmation. */
export default function CelebrityNusuk() {
  const copy = useHajjPackageCopy();
  return (
    <section className="flex flex-col gap-4" aria-labelledby="hajj-package-nusuk">
      <h2 id="hajj-package-nusuk" className={CH_SECTION_TITLE}>
        {copy('nusuk.title')}
      </h2>
      <div className={`${PANEL_CARD} flex flex-col gap-6`}>
        <PackageInput
          path="nusuk_reference"
          label={copy('nusuk.reference')}
          placeholder={copy('celebrity.nusuk.referencePlaceholder')}
          hint={copy('celebrity.nusuk.referenceHint')}
          maxLength={REFERENCE_MAX}
          autoComplete="off"
          dir="ltr"
        />
        <Confirmation />
      </div>
    </section>
  );
}
