'use client';

import { forwardRef, type ReactNode } from 'react';

import { REGISTER_STEP_KEY } from '@/lib/services/hajj/guide-state';
import { CARD } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';

import { StepCtaLink, StepHelpLink, StepNavigation } from './StepActions';
import StepBadges from './StepBadges';
import StepNeeds from './StepNeeds';
import StepText from './StepText';

import type { HajjStep } from '@/lib/types/hajj';

const PHOTO_STEP_KEY = 'documenten-klaarzetten';
const DEFAULT_NEXT_LABEL = 'Gelukt, volgende stap';
const LAST_STEP_LABEL = 'Gelukt, ik ben klaar';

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
  photoToolSlot?: ReactNode;
  onToggleCheck: (checkKey: string) => void;
  onPrevious: () => void;
  onComplete: () => void;
}

function nextLabelOf(step: HajjStep, isLast: boolean): string {
  if (step.nextLabel) {
    return step.nextLabel;
  }
  return isLast ? LAST_STEP_LABEL : DEFAULT_NEXT_LABEL;
}

const GuideStepCard = forwardRef<HTMLHeadingElement, GuideStepCardProps>(
  function GuideStepCard(props, headingRef) {
    const { step } = props;
    return (
      <article
        className={`${CARD} flex flex-col gap-6 p-5 md:p-8`}
        aria-labelledby="guide-step-title"
      >
        <header className="flex flex-col gap-3">
          <StepBadges
            place={step.place}
            durationLabel={step.durationLabel}
            organizationName={props.organizationName}
          />
          <h3
            id="guide-step-title"
            ref={headingRef}
            tabIndex={-1}
            className={`text-[24px] leading-[1.15] ${HEADING_WEIGHT} text-[var(--hajj-ink)] outline-none md:text-[30px]`}
          >
            {step.number}. {step.title}
          </h3>
          {!props.hidesIntro && (
            <p className="text-base leading-relaxed">
              <StepText text={step.intro} />
            </p>
          )}
        </header>
        <StepBody {...props} />
        <StepNavigation
          isFirst={props.isFirst}
          nextLabel={props.hidesNext ? null : nextLabelOf(step, props.isLast)}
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
  if (step.key === REGISTER_STEP_KEY && registrationSlot) {
    // Registering comes first: the form directly under the intro, the rest of the step below it.
    return (
      <div className="flex flex-col gap-8">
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
    <div className="flex flex-col gap-6">
      {step.nusukLabel && (
        <p className="rounded-xl bg-[var(--hajj-surface)] px-4 py-3 text-[15px]">
          Op Nusuk ziet u dit als{' '}
          <kbd className="inline-block rounded-md bg-[var(--hajj-ink)] px-2 py-0.5 font-sans text-[0.9em] font-medium whitespace-nowrap text-white">
            {step.nusukLabel}
          </kbd>
        </p>
      )}
      <StepHowList stepKey={step.key} lines={step.how} />
      <StepNeeds
        stepKey={step.key}
        needs={step.needs}
        checks={props.checks}
        onToggle={props.onToggleCheck}
      />
      <StepRequirements lines={step.nusukRequirements} />
      <StepNotes lines={step.notes} />
      <div className="flex flex-wrap gap-3">
        <StepCtaLink cta={step.cta} basePath={props.basePath} />
        <StepHelpLink step={step} whatsappNumber={props.whatsappNumber} />
      </div>
    </div>
  );
}

function StepHowList({ stepKey, lines }: { stepKey: string; lines: string[] }) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={`how-${stepKey}`}>
      <h4
        id={`how-${stepKey}`}
        className={`mb-2 text-base ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}
      >
        Zo doet u het
      </h4>
      <ol className="flex list-decimal flex-col gap-2 pl-6 text-[15px] leading-relaxed marker:font-bold marker:text-[var(--hajj-accent-dark)]">
        {lines.map((line) => (
          <li key={line} className="pl-1">
            <StepText text={line} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function StepRequirements({ lines }: { lines: string[] }) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <section className="rounded-xl border border-[var(--hajj-line)] px-4 py-3">
      <h4 className={`mb-2 text-base ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}>Wat Nusuk eist</h4>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-[15px]">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

function StepNotes({ lines }: { lines: string[] }) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <aside className="rounded-xl bg-[var(--hajj-surface-deep)] px-4 py-3" aria-label="Let op">
      <p className={`mb-1 text-base ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}>Let op</p>
      <ul className="flex flex-col gap-1 text-[15px]">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </aside>
  );
}
