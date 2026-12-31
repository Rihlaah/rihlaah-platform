'use client';

import { useState } from 'react';

import { hasSavedDetails } from '@/lib/services/hajj-package/page/package-form';

import CelebrityForm from './CelebrityForm';
import CelebrityHead from './CelebrityHead';
import CelebritySummary from './CelebritySummary';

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
  const [isJustSaved, setIsJustSaved] = useState(false);
  const onSaved = (next: HajjPackageView) => {
    setIsJustSaved(true);
    setIsEditing(false);
    props.onView(next);
  };
  if (isEditing) {
    const onCancel = isSavedBefore ? () => setIsEditing(false) : onBack;
    // Another number of persons means other places: the form starts again.
    const persons = view.registration.reported_person_count;
    return (
      <div className="flex flex-col gap-8">
        <CelebrityHead view={view} />
        <CelebrityForm key={persons} {...props} onSaved={onSaved} onCancel={onCancel} />
      </div>
    );
  }
  return (
    <CelebritySummary
      view={view}
      token={token}
      isNew={isJustSaved}
      onEdit={() => setIsEditing(true)}
    />
  );
}
