'use client';

import { useState } from 'react';

import { reportNoPackageBought } from '@/lib/services/hajj-package/page/package-api-client';
import { useHajjPackageCopy, useHajjPackageSentence } from '@/hooks/useHajjPackageCopy';

import FocusedCard from './FocusedCard';
import PackageChoices, { NoPackageConfirm, type PackageChoice } from './PackageChoices';
import PackageReportForm from './PackageReportForm';

import type { PackageStepProps } from './PackageOpen';

type Answering = 'rest' | 'form' | 'confirm';

function useNoPackage(props: PackageStepProps, onDone: () => void) {
  const copy = useHajjPackageCopy();
  const sentence = useHajjPackageSentence();
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const report = async () => {
    setIsBusy(true);
    const reply = await reportNoPackageBought(props.orgSlug, props.token);
    setIsBusy(false);
    if (reply.ok) {
      onDone();
      props.onView(reply.data);
    } else if (!props.onRefused(reply)) {
      setFailure(sentence(reply.message) || copy('saveFailed'));
    }
  };
  return { isBusy, failure, report, forget: () => setFailure(null) };
}

function chosenOf(answering: Answering, isNoPackage: boolean): PackageChoice {
  if (answering === 'form') {
    return 'bought';
  }
  return answering === 'confirm' || isNoPackage ? 'none' : null;
}

/** Card #830: step 1, "did you buy a package": yes or no, and nothing else. */
export default function PackageCheckStep(props: PackageStepProps) {
  const { view } = props;
  const copy = useHajjPackageCopy();
  const [answering, setAnswering] = useState<Answering>('rest');
  const none = useNoPackage(props, () => setAnswering('rest'));
  const isNoPackage = view.registration.status === 'no_package';
  const organization = view.organization.name;
  const open = (next: Answering) => {
    none.forget();
    setAnswering(next);
  };
  return (
    <>
      <PackageChoices
        chosen={chosenOf(answering, isNoPackage)}
        organization={organization}
        onBought={() => open('form')}
        onNone={() => open('confirm')}
      />
      {none.failure && (
        <p role="alert" className="rounded-[14px] border border-red-300 bg-red-50 p-4 text-red-900">
          {none.failure}
        </p>
      )}
      {answering === 'confirm' && (
        <NoPackageConfirm
          organization={organization}
          isBusy={none.isBusy}
          onConfirm={() => void none.report()}
          onCancel={() => open('rest')}
        />
      )}
      {answering === 'form' && (
        <PackageReportForm {...props} onReported={props.onView} onCancel={() => open('rest')} />
      )}
      {answering === 'rest' && isNoPackage && (
        <FocusedCard id="hajj-package-none" title={copy('noPackage.title')} isNew={false}>
          <p>{copy('noPackage.body')}</p>
        </FocusedCard>
      )}
    </>
  );
}
