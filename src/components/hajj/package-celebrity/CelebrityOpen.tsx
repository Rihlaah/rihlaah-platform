'use client';

import { useState } from 'react';

import CelebrityCheckStep from './CelebrityCheckStep';
import CelebrityDetails from './CelebrityDetails';
import CelebrityHead from './CelebrityHead';
import CelebrityNowOrLater from './CelebrityNowOrLater';

import type { PackageStepProps } from '../package/PackageOpen';
import type { HajjPackageView } from '@/lib/services/hajj-package/package-types';

/** An open registration, at the step it is at. */
export default function CelebrityOpen(props: PackageStepProps) {
  const { step } = props.view.registration;
  const [isAnswered, setIsAnswered] = useState(false);
  const [isStarted, setIsStarted] = useState(false);
  if (step === 'package_check') {
    const onView = (view: HajjPackageView) => {
      setIsAnswered(true);
      props.onView(view);
    };
    return (
      <div className="flex flex-col gap-8">
        <CelebrityHead view={props.view} />
        <CelebrityCheckStep {...props} onView={onView} />
      </div>
    );
  }
  if (step === 'choice' && !isStarted) {
    return (
      <div className="flex flex-col gap-8">
        <CelebrityHead view={props.view} />
        <CelebrityNowOrLater
          view={props.view}
          isNew={isAnswered}
          onNow={() => setIsStarted(true)}
        />
      </div>
    );
  }
  const onBack = step === 'choice' ? () => setIsStarted(false) : undefined;
  return <CelebrityDetails {...props} onBack={onBack} />;
}
