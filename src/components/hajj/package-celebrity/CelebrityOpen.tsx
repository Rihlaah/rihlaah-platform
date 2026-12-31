'use client';

import { useState } from 'react';

import { CH_BADGE, CH_TITLE } from '@/lib/utils/celebrity-package-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import PackageDetailsStep from '../package/PackageDetailsStep';
import CelebrityCheckStep from './CelebrityCheckStep';
import CelebrityNowOrLater from './CelebrityNowOrLater';
import CelebrityNumber from './CelebrityNumber';

import type { PackageStepProps } from '../package/PackageOpen';
import type {
  HajjPackageOpenView,
  HajjPackageView,
} from '@/lib/services/hajj-package/package-types';

export function CelebrityHead({ view }: { view: HajjPackageOpenView }) {
  const copy = useHajjPackageCopy();
  const isCheck = view.registration.step === 'package_check';
  return (
    <header className="max-w-[760px]">
      <span className={CH_BADGE}>{view.season.label}</span>
      <h1 className={CH_TITLE}>{copy('title')}</h1>
      <CelebrityNumber number={view.registration.registration_number} />
      <p className="mt-5">{copy(isCheck ? 'intro' : 'celebrity.introDetails')}</p>
    </header>
  );
}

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
  return (
    <div className="flex flex-col gap-8">
      <CelebrityHead view={props.view} />
      <PackageDetailsStep {...props} onBack={onBack} />
    </div>
  );
}
