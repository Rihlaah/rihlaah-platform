'use client';

import { type FormEvent } from 'react';

import { PANEL_CARD, PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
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
import PackageSelection from './PackageSelection';
import TravellerList from './TravellerList';

function FormActions({ onCancel }: { onCancel: () => void }) {
  const { errors, failure, attempt, isSaving, uploads } = usePackageForm();
  const copy = useHajjPackageCopy();
  return (
    <div className={`${PANEL_CARD} flex flex-col gap-4`}>
      <ErrorSummary errors={errors} attempt={attempt} />
      {failure && (
        <p role="alert" className="rounded-[14px] border border-red-300 bg-red-50 p-4 text-red-900">
          {failure}
        </p>
      )}
      <p>{copy('saveHint')}</p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={PRIMARY_BUTTON} disabled={isSaving || uploads.isUploading}>
          {isSaving ? copy('saving') : copy('save')}
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={onCancel}>
          {copy('cancel')}
        </button>
      </div>
    </div>
  );
}

export default function PackageForm({
  onCancel,
  ...input
}: PackageFormInput & { onCancel: () => void }) {
  const api = useHajjPackageForm(input);
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void api.submit();
  };
  return (
    <PackageFormContext value={api}>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
        <PackageSelection />
        <NusukSection />
        <MainApplicantSection />
        <TravellerList />
        <FormMissingList />
        <FormActions onCancel={onCancel} />
      </form>
    </PackageFormContext>
  );
}
