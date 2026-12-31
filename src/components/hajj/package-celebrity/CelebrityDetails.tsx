'use client';

import { useState } from 'react';

import { hasSavedDetails } from '@/lib/services/hajj-package/page/package-form';

import MissingList from '../package/MissingList';
import PackageSummary from '../package/PackageSummary';
import CelebrityForm from './CelebrityForm';

import type { PackageStepProps } from '../package/PackageOpen';
import type { HajjPackageView } from '@/lib/services/hajj-package/package-types';

/** Step 2: the form, or what was saved. */
export default function CelebrityDetails({
  onBack,
  ...props
}: PackageStepProps & { onBack?: () => void }) {
  const { view, token } = props;
  const isSavedBefore = hasSavedDetails(view.registration);
  const [isEditing, setIsEditing] = useState(!isSavedBefore);
  const onSaved = (next: HajjPackageView) => {
    setIsEditing(false);
    props.onView(next);
  };
  if (isEditing) {
    const onCancel = isSavedBefore ? () => setIsEditing(false) : onBack;
    // Another number of persons means other places: the form starts again.
    const persons = view.registration.reported_person_count;
    return <CelebrityForm key={persons} {...props} onSaved={onSaved} onCancel={onCancel} />;
  }
  return (
    <>
      <PackageSummary view={view} onEdit={() => setIsEditing(true)} />
      <MissingList view={view} token={token} />
    </>
  );
}
