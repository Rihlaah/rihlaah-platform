'use client';

import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import {
  FIELD_CONTROL,
  FIELD_ERROR,
  FIELD_HINT,
  FIELD_LABEL,
  FIELD_ROW,
  hajjFieldId,
} from '@/lib/utils/hajj-registration-ui';
import { MAX_ROUTE_UPLOAD_BYTES, pickPreparedFile } from '@/lib/utils/prepare-upload-file';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { PackageInput } from './PackageFields';

const FIELD = 'nusuk_confirmation_path';
const ACCEPTED = 'application/pdf,image/jpeg,image/png,image/heic';
const REFERENCE_MAX = 100;

export function useConfirmationUpload() {
  const { view, uploads, set } = usePackageForm();
  const copy = useHajjPackageCopy();
  const main = view.persons.find((person) => person.is_main_applicant);
  return async (input: HTMLInputElement) => {
    const file = await pickPreparedFile(input, (message) => uploads.fail(FIELD, message));
    input.value = '';
    if (!file) {
      return;
    }
    if (file.size > MAX_ROUTE_UPLOAD_BYTES) {
      uploads.fail(FIELD, copy('api.confirmationSize'));
      return;
    }
    const upload = { personKey: main?.id ?? 'main', kind: 'nusuk_confirmation' as const, file };
    const reference = await uploads.send(FIELD, upload);
    if (reference) {
      set(FIELD, reference);
    }
  };
}

function ConfirmationStatus() {
  const { view, form, uploads } = usePackageForm();
  const copy = useHajjPackageCopy();
  const status = uploads.statusOf(FIELD);
  if (status?.state === 'error') {
    return (
      <p role="alert" className={FIELD_ERROR}>
        {status.message}
      </p>
    );
  }
  const isReceived = view.registration.has_nusuk_confirmation || form.nusuk_confirmation_path;
  const text = status ? copy('nusuk.uploading') : isReceived && copy('nusuk.received');
  return text ? (
    <p role="status" className="mt-1.5 font-medium text-[var(--hajj-ink)]">
      {text}
    </p>
  ) : null;
}

function Confirmation() {
  const copy = useHajjPackageCopy();
  const upload = useConfirmationUpload();
  const id = hajjFieldId(FIELD);
  return (
    <div className={`${FIELD_ROW} ph-no-capture`}>
      <label htmlFor={id} className={FIELD_LABEL}>
        {copy('nusuk.confirmation')}
      </label>
      <div className={FIELD_CONTROL}>
        <input
          id={id}
          type="file"
          accept={ACCEPTED}
          aria-describedby={`${id}-hint`}
          onChange={(event) => void upload(event.target)}
          className="min-h-11 w-full text-base text-[var(--hajj-ink)]"
        />
        <p id={`${id}-hint`} className={FIELD_HINT}>
          {copy('nusuk.confirmationHint')}
        </p>
        <ConfirmationStatus />
      </div>
    </div>
  );
}

/** What the booking in Nusuk gave: its number and the confirmation. */
export default function NusukSection() {
  const copy = useHajjPackageCopy();
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-4`} aria-labelledby="hajj-package-nusuk">
      <h2 id="hajj-package-nusuk" className={CARD_TITLE_SECTION}>
        {copy('nusuk.title')}
      </h2>
      <PackageInput
        path="nusuk_reference"
        label={copy('nusuk.reference')}
        maxLength={REFERENCE_MAX}
        autoComplete="off"
        dir="ltr"
      />
      <Confirmation />
    </section>
  );
}
