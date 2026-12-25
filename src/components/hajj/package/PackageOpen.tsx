'use client';

import { useState } from 'react';

import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { HERO_TITLE } from '@/lib/utils/hajj-landing-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import NowOrLater from './NowOrLater';
import PackageCheckStep from './PackageCheckStep';
import PackageDetailsStep from './PackageDetailsStep';

import type {
  HajjPackageOpenView,
  HajjPackageView,
} from '@/lib/services/hajj-package/package-types';
import type { PackageFailure } from '@/lib/services/hajj-package/page/package-api-client';

export interface PackageStepProps {
  view: HajjPackageOpenView;
  orgSlug: string;
  token: string;
  onView: (view: HajjPackageView) => void;
  onRefused: (failure: PackageFailure) => boolean;
}

/** What step 1 answered. The customer cannot change it here, the organization can. */
function ReportedPackage({ view }: { view: HajjPackageOpenView }) {
  const copy = useHajjPackageCopy();
  const { package_id: packageId, reported_person_count: count } = view.registration;
  const name = view.packages.find((option) => option.id === packageId)?.name;
  return (
    <>
      <p className="font-bold text-[var(--hajj-ink)]">
        <bdi>{name}</bdi>
        {name && count ? ' · ' : ''}
        {count ? copy('reported.persons', { count }) : ''}
      </p>
      <p className="text-sm">{copy('reported.wrong', { organization: view.organization.name })}</p>
    </>
  );
}

function Heading({ view }: { view: HajjPackageOpenView }) {
  const copy = useHajjPackageCopy();
  const { registration } = view;
  const isReported = registration.step !== 'package_check';
  return (
    <header className={`${PANEL_CARD} flex flex-col gap-2`}>
      <h1 className={HERO_TITLE}>{copy('title')}</h1>
      {isReported ? <ReportedPackage view={view} /> : <p>{copy('intro')}</p>}
      <p className="text-sm">
        {copy('registrationNumber', { number: registration.registration_number })}
      </p>
    </header>
  );
}

function OpenStep(props: PackageStepProps) {
  const { step } = props.view.registration;
  const [isAnswered, setIsAnswered] = useState(false);
  const [isStarted, setIsStarted] = useState(false);
  if (step === 'package_check') {
    const onView = (view: HajjPackageView) => {
      setIsAnswered(true);
      props.onView(view);
    };
    return <PackageCheckStep {...props} onView={onView} />;
  }
  if (step === 'choice' && !isStarted) {
    return <NowOrLater isNew={isAnswered} onNow={() => setIsStarted(true)} />;
  }
  const onBack = step === 'choice' ? () => setIsStarted(false) : undefined;
  return <PackageDetailsStep {...props} onBack={onBack} />;
}

/** Card #830: an open registration, at the step it is at. */
export default function PackageOpen(props: PackageStepProps) {
  return (
    <>
      <Heading view={props.view} />
      <OpenStep {...props} />
    </>
  );
}
