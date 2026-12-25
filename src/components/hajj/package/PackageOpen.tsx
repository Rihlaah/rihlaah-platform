'use client';

import { useEffect, useRef, useState } from 'react';

import {
  type PackageFailure,
  reportNoPackageBought,
} from '@/lib/services/hajj-package/page/package-api-client';
import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION, HERO_TITLE } from '@/lib/utils/hajj-landing-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import MissingList from './MissingList';
import PackageChoices, { NoPackageConfirm, type PackageChoice } from './PackageChoices';
import PackageForm from './PackageForm';
import PackageSummary from './PackageSummary';

import type {
  HajjPackageOpenView,
  HajjPackageView,
} from '@/lib/services/hajj-package/package-types';

export interface PackageOpenProps {
  view: HajjPackageOpenView;
  orgSlug: string;
  token: string;
  onView: (view: HajjPackageView) => void;
  onRefused: (failure: PackageFailure) => boolean;
}

/** Which of the two answers is being given, and what happened to the last one. */
function useAnswers(props: PackageOpenProps) {
  const copy = useHajjPackageCopy();
  const [step, setStep] = useState<'rest' | 'form' | 'confirm'>('rest');
  const [isBusy, setIsBusy] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const open = (next: 'rest' | 'form' | 'confirm') => {
    setStep(next);
    setIsSaved(false);
    setFailure(null);
  };
  const reportNone = async () => {
    setIsBusy(true);
    const reply = await reportNoPackageBought(props.orgSlug, props.token);
    setIsBusy(false);
    if (reply.ok) {
      open('rest');
      props.onView(reply.data);
    } else if (!props.onRefused(reply)) {
      setFailure(reply.message || copy('saveFailed'));
    }
  };
  const saved = (view: HajjPackageView) => {
    setStep('rest');
    setIsSaved(true);
    props.onView(view);
  };
  return { step, isBusy, isSaved, failure, open, reportNone, saved };
}

type Answers = ReturnType<typeof useAnswers>;

function chosenOf(view: HajjPackageOpenView, step: Answers['step']): PackageChoice {
  if (step === 'form') {
    return 'bought';
  }
  if (step === 'confirm') {
    return 'none';
  }
  const chosen = { new: null, package_bought: 'bought', no_package: 'none' } as const;
  return chosen[view.registration.status];
}

function Heading({ view }: { view: HajjPackageOpenView }) {
  const copy = useHajjPackageCopy();
  return (
    <header className={`${PANEL_CARD} flex flex-col gap-2`}>
      <h1 className={HERO_TITLE}>{copy('title')}</h1>
      <p>{copy('intro')}</p>
      <p className="text-sm">
        {copy('registrationNumber', { number: view.registration.registration_number })}
      </p>
    </header>
  );
}

/** Shown where the long form was: taking the focus also scrolls it into view. */
function SavedMessage() {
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
      {copy('saved')}
    </p>
  );
}

interface AtRestProps {
  view: HajjPackageOpenView;
  token: string;
  answers: Answers;
}

function AtRest({ view, token, answers }: AtRestProps) {
  const copy = useHajjPackageCopy();
  if (view.registration.status === 'no_package') {
    return (
      <section className={`${PANEL_CARD} flex flex-col gap-3`} aria-labelledby="hajj-package-none">
        <h2 id="hajj-package-none" className={CARD_TITLE_SECTION}>
          {copy('noPackage.title')}
        </h2>
        <p>{copy('noPackage.body')}</p>
      </section>
    );
  }
  if (view.registration.status !== 'package_bought') {
    return null;
  }
  return (
    <>
      {answers.isSaved && <SavedMessage />}
      <PackageSummary view={view} onEdit={() => answers.open('form')} />
      <MissingList view={view} token={token} />
    </>
  );
}

/** An open registration: the two answers, and below them the form, the question or the summary. */
export default function PackageOpen(props: PackageOpenProps) {
  const { view } = props;
  const answers = useAnswers(props);
  const organization = view.organization.name;
  return (
    <>
      <Heading view={view} />
      <PackageChoices
        chosen={chosenOf(view, answers.step)}
        organization={organization}
        onBought={() => answers.open('form')}
        onNone={() => answers.open('confirm')}
      />
      {answers.failure && (
        <p role="alert" className="rounded-[14px] border border-red-300 bg-red-50 p-4 text-red-900">
          {answers.failure}
        </p>
      )}
      {answers.step === 'confirm' && (
        <NoPackageConfirm
          organization={organization}
          isBusy={answers.isBusy}
          onConfirm={() => void answers.reportNone()}
          onCancel={() => answers.open('rest')}
        />
      )}
      {answers.step === 'form' && (
        <PackageForm
          view={view}
          orgSlug={props.orgSlug}
          token={props.token}
          onSaved={answers.saved}
          onRefused={props.onRefused}
          onCancel={() => answers.open('rest')}
        />
      )}
      {answers.step === 'rest' && <AtRest view={view} token={props.token} answers={answers} />}
    </>
  );
}
