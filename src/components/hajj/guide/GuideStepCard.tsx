'use client';

import { forwardRef, type ReactNode } from 'react';

import { REGISTER_STEP_KEY } from '@/lib/services/hajj/guide-state';
import {
  BLOCK_HEADING,
  CREAM_ROW,
  INFO_BOX,
  NUSUK_CHIP,
  ROW_CARD,
  SECONDARY_BUTTON,
} from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT, STEP_TITLE } from '@/lib/utils/hajj-landing-styles';
import { HajjText, useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import HajjInfoIcon from '@/components/hajj/shell/HajjInfoIcon';

import AlreadyRegisteredButton from './AlreadyRegisteredButton';
import { StepCtaLink, StepHelpLink, StepNavigation } from './StepActions';
import StepBadges from './StepBadges';
import StepNeeds from './StepNeeds';
import StepText from './StepText';

import type { HajjStep } from '@/lib/types/hajj';

const PHOTO_STEP_KEY = 'documenten-klaarzetten';

export interface GuideStepCardProps {
  step: HajjStep;
  isFirst: boolean;
  isLast: boolean;
  organizationName: string;
  basePath: string;
  whatsappNumber: string | null;
  checks: Record<string, boolean>;
  registrationSlot?: ReactNode;
  // Step 1 before registering (register-step-view.ts): no intro while registration is closed or
  // not yet open; no "Gelukt, volgende stap" while the form can be sent.
  hidesIntro?: boolean;
  hidesNext?: boolean;
  // Step 1 before registration opens: "Volgende stap bekijken" instead of "Gelukt, volgende stap".
  isReadOnly?: boolean;
  // Step 1 only: show "Ik heb mij al aangemeld" (not done, no registration number on this device).
  offersAlreadyRegistered?: boolean;
  onAlreadyRegistered?: () => void;
  photoToolSlot?: ReactNode;
  onToggleCheck: (checkKey: string) => void;
  onPrevious: () => void;
  onComplete: () => void;
}

type Copy = ReturnType<typeof useHajjCopy>;

interface StepPosition {
  isLast: boolean;
  isReadOnly: boolean;
}

function nextLabelOf(copy: Copy, step: HajjStep, position: StepPosition): string {
  const { isLast, isReadOnly } = position;
  if (isReadOnly) {
    return copy('guide.card.readOnlyNext');
  }
  if (step.nextLabel) {
    return step.nextLabel;
  }
  return copy(isLast ? 'guide.card.last' : 'guide.card.next');
}

const GuideStepCard = forwardRef<HTMLHeadingElement, GuideStepCardProps>(
  function GuideStepCard(props, headingRef) {
    const { step } = props;
    const copy = useHajjCopy();
    return (
      <article className="flex flex-col gap-8" aria-labelledby="guide-step-title">
        <header className="flex flex-col gap-4">
          <StepBadges
            place={step.place}
            durationLabel={step.durationLabel}
            organizationName={props.organizationName}
          />
          <h3
            id="guide-step-title"
            dir="auto"
            ref={headingRef}
            tabIndex={-1}
            className={`${STEP_TITLE} outline-none`}
          >
            {step.number}. {step.title}
          </h3>
          {!props.hidesIntro && (
            <p dir="auto" className="max-w-[760px] text-base leading-relaxed">
              <StepText text={step.intro} />
            </p>
          )}
        </header>
        <StepBody {...props} />
        <StepNavigation
          isFirst={props.isFirst}
          nextLabel={
            props.hidesNext
              ? null
              : nextLabelOf(copy, step, { isLast: props.isLast, isReadOnly: !!props.isReadOnly })
          }
          onPrevious={props.onPrevious}
          onComplete={props.onComplete}
        />
      </article>
    );
  },
);

export default GuideStepCard;

function StepBody(props: GuideStepCardProps) {
  const { step, registrationSlot, photoToolSlot } = props;
  const explanation = <StepExplanation {...props} />;
  if (step.key === REGISTER_STEP_KEY && (registrationSlot || props.offersAlreadyRegistered)) {
    // Registering comes first: the form directly under the intro, the rest of the step below it.
    // Whoever registered before presses the button above the form, so they need not scroll past it.
    return (
      <div className="flex flex-col gap-8">
        {props.offersAlreadyRegistered && props.onAlreadyRegistered && (
          <AlreadyRegisteredButton
            organizationName={props.organizationName}
            onAlreadyRegistered={props.onAlreadyRegistered}
          />
        )}
        {registrationSlot}
        {explanation}
      </div>
    );
  }
  if (step.key === PHOTO_STEP_KEY && photoToolSlot) {
    // Round 3: no tabs and no separate page: the explanation, then the photos per person.
    return (
      <div className="flex flex-col gap-8">
        {explanation}
        {photoToolSlot}
      </div>
    );
  }
  return explanation;
}

function StepExplanation(props: GuideStepCardProps) {
  const { step } = props;
  return (
    <div className="flex flex-col gap-8">
      {step.nusukLabel && (
        <div className={`${INFO_BOX} items-center`}>
          <HajjInfoIcon />
          <p className="text-base leading-6">
            <HajjText id="guide.card.nusukCalls" />{' '}
            <kbd dir="ltr" className={NUSUK_CHIP}>
              {step.nusukLabel}
            </kbd>
          </p>
        </div>
      )}
      {step.videoUrl && <StepVideo url={step.videoUrl} />}
      <StepNeeds
        stepKey={step.key}
        needs={step.needs}
        checks={props.checks}
        onToggle={props.onToggleCheck}
      />
      <StepHowList stepKey={step.key} lines={step.how} />
      <StepRequirements lines={step.nusukRequirements} />
      <StepNotes lines={step.notes} />
      <div className="flex flex-wrap gap-3">
        <StepCtaLink cta={step.cta} basePath={props.basePath} stepKey={step.key} />
        <StepHelpLink step={step} whatsappNumber={props.whatsappNumber} />
      </div>
    </div>
  );
}

function StepVideo({ url }: { url: string }) {
  const copy = useHajjCopy();
  return (
    <div className={`${CREAM_ROW} p-4`}>
      <a href={url} target="_blank" rel="noopener noreferrer" className={SECONDARY_BUTTON}>
        <span aria-hidden="true">▷</span> {copy('guide.card.video')}
      </a>
    </div>
  );
}

function StepHowList({ stepKey, lines }: { stepKey: string; lines: string[] }) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={`how-${stepKey}`}>
      <h4 id={`how-${stepKey}`} className={`${BLOCK_HEADING} mb-3`}>
        <HajjText id="guide.card.howTitle" />
      </h4>
      <ol className="flex flex-col gap-4">
        {lines.map((line, index) => (
          <li key={line} className={ROW_CARD}>
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--hajj-accent)] text-sm font-medium text-[var(--hajj-accent-text)]"
            >
              {index + 1}
            </span>
            <span dir="auto" className="text-base leading-snug">
              <StepText text={line} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function StepRequirements({ lines }: { lines: string[] }) {
  const copy = useHajjCopy();
  if (lines.length === 0) {
    return null;
  }
  return (
    <section className={`${CREAM_ROW} px-5 py-4`}>
      <h4 className={`${BLOCK_HEADING} mb-2`}>{copy('guide.card.requirementsTitle')}</h4>
      <ul className="flex list-disc flex-col gap-1 ps-5 text-[15px]">
        {lines.map((line) => (
          <li key={line} dir="auto">
            {line}
          </li>
        ))}
      </ul>
    </section>
  );
}

function StepNotes({ lines }: { lines: string[] }) {
  const copy = useHajjCopy();
  if (lines.length === 0) {
    return null;
  }
  return (
    <aside className={INFO_BOX} aria-label={copy('guide.card.notesTitle')}>
      <HajjInfoIcon />
      <div>
        <p className={`mb-2 text-base ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}>
          {copy('guide.card.notesTitle')}
        </p>
        <ul className="flex list-disc flex-col gap-1.5 ps-5 text-[15px]">
          {lines.map((line) => (
            <li key={line} dir="auto">
              {line}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
