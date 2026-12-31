'use client';

import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { FAILURE_BOX } from '@/lib/utils/hajj-package-styles';
import ErrorSummary from '@/components/hajj/registration/ErrorSummary';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

function Problems() {
  const { errors, failure, attempt } = usePackageForm();
  // A sentence about one traveller stands at their card.
  const isAtTraveller = Object.keys(errors).some((path) => path.startsWith('companions.'));
  return (
    <>
      {!failure && <ErrorSummary errors={errors} attempt={attempt} />}
      {failure && !isAtTraveller && (
        <p role="alert" className={FAILURE_BOX}>
          {failure}
        </p>
      )}
    </>
  );
}

function useSubmitLabel() {
  const { view, isSaving, uploads } = usePackageForm();
  const copy = useHajjPackageCopy();
  if (isSaving) {
    return copy('saving');
  }
  if (uploads.isUploading) {
    return copy('nusuk.uploading');
  }
  return copy(view.registration.details_submitted_at ? 'save' : 'submit');
}

/** The buttons of the form; "Annuleren" only when there is a screen to go back to. */
export default function CelebrityFormActions({ onCancel }: { onCancel?: () => void }) {
  const { view, isSaving, uploads, save } = usePackageForm();
  const copy = useHajjPackageCopy();
  const label = useSubmitLabel();
  const isBlocked = isSaving || uploads.isUploading;
  return (
    <>
      <Problems />
      <button type="submit" className={`${PRIMARY_BUTTON} w-full`} disabled={isBlocked}>
        {label}
      </button>
      {!view.registration.details_submitted_at && (
        <button
          type="button"
          className={`${SECONDARY_BUTTON} w-full`}
          disabled={isBlocked}
          onClick={() => void save(false)}
        >
          {copy('keep')}
        </button>
      )}
      {onCancel && (
        <button
          type="button"
          className={`${SECONDARY_BUTTON} w-full`}
          disabled={isBlocked}
          onClick={onCancel}
        >
          {copy('cancel')}
        </button>
      )}
      <p>{copy('celebrity.formOutro')}</p>
    </>
  );
}
