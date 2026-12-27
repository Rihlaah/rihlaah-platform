'use client';

import { useEffect, useRef, useState } from 'react';

import { hasSavedDetails } from '@/lib/services/hajj-package/page/package-form';
import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import MissingList from './MissingList';
import PackageForm from './PackageForm';
import PackageSummary from './PackageSummary';

import type { PackageStepProps } from './PackageOpen';
import type { HajjPackageView } from '@/lib/services/hajj-package/package-types';

type Saved = 'submitted' | 'kept';

/** Shown where the long form was: taking the focus also scrolls it into view. */
function SavedMessage({ saved }: { saved: Saved }) {
  const copy = useHajjPackageCopy();
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    message.current?.focus();
  }, []);
  return (
    <p
      ref={message}
      tabIndex={-1}
      role="status"
      className={`${PANEL_CARD} font-bold text-[var(--hajj-ink)]`}
    >
      {copy(saved === 'submitted' ? 'saved' : 'kept')}
    </p>
  );
}

/** Card #830: step 2, the travellers and the confirmation from Nusuk. */
export default function PackageDetailsStep({
  onBack,
  ...props
}: PackageStepProps & { onBack?: () => void }) {
  const { view, token } = props;
  const isSavedBefore = hasSavedDetails(view.registration);
  const [isEditing, setIsEditing] = useState(!isSavedBefore);
  const [saved, setSaved] = useState<Saved | null>(null);
  const onSaved = (next: HajjPackageView, submit: boolean) => {
    setIsEditing(false);
    setSaved(submit ? 'submitted' : 'kept');
    props.onView(next);
  };
  if (isEditing) {
    const onCancel = isSavedBefore ? () => setIsEditing(false) : onBack;
    // Another number of persons means other places: the form starts again.
    const persons = props.view.registration.reported_person_count;
    return <PackageForm key={persons} {...props} onSaved={onSaved} onCancel={onCancel} />;
  }
  const onEdit = () => {
    setSaved(null);
    setIsEditing(true);
  };
  return (
    <>
      {saved && <SavedMessage saved={saved} />}
      <PackageSummary view={view} onEdit={onEdit} />
      <MissingList view={view} token={token} />
    </>
  );
}
