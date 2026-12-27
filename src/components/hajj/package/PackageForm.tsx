'use client';

import { type FormEvent } from 'react';

import { PANEL_CARD, PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { FAILURE_BOX } from '@/lib/utils/hajj-package-styles';
import ErrorSummary from '@/components/hajj/registration/ErrorSummary';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import {
  PackageFormContext,
  type PackageFormInput,
  useHajjPackageForm,
  usePackageForm,
} from '@/hooks/useHajjPackageForm';

import MainApplicantSection from './MainApplicantSection';
import { FormMissingList } from './MissingList';
import NusukSection from './NusukSection';
import RoomSection from './RoomSection';
import TravellerList from './TravellerList';

function FormActions({ onCancel }: { onCancel?: () => void }) {
  const { view, errors, failure, attempt, isSaving, uploads, save } = usePackageForm();
  const copy = useHajjPackageCopy();
  const isSubmitted = Boolean(view.registration.details_submitted_at);
  // A sentence about one traveller stands at their card.
  const isAtTraveller = Object.keys(errors).some((path) => path.startsWith('companions.'));
  const isBlocked = isSaving || uploads.isUploading;
  return (
    <div className={`${PANEL_CARD} flex flex-col gap-4`}>
      {!failure && <ErrorSummary errors={errors} attempt={attempt} />}
      {failure && !isAtTraveller && (
        <p role="alert" className={FAILURE_BOX}>
          {failure}
        </p>
      )}
      <p>{copy(isSubmitted ? 'saveHint' : 'submitHint')}</p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={PRIMARY_BUTTON} disabled={isBlocked}>
          {isSaving ? copy('saving') : copy(isSubmitted ? 'save' : 'submit')}
        </button>
        {!isSubmitted && (
          <button
            type="button"
            className={SECONDARY_BUTTON}
            disabled={isBlocked}
            onClick={() => void save(false)}
          >
            {copy('keep')}
          </button>
        )}
        {onCancel && (
          <button type="button" className={SECONDARY_BUTTON} onClick={onCancel}>
            {copy('cancel')}
          </button>
        )}
      </div>
    </div>
  );
}

export default function PackageForm({
  onCancel,
  ...input
}: PackageFormInput & { onCancel?: () => void }) {
  const api = useHajjPackageForm(input);
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void api.save(true);
  };
  return (
    <PackageFormContext value={api}>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
        <RoomSection />
        <NusukSection />
        <MainApplicantSection />
        <TravellerList />
        <FormMissingList />
        <FormActions onCancel={onCancel} />
      </form>
    </PackageFormContext>
  );
}
