'use client';

import { forwardRef, type ReactNode } from 'react';

import { REGISTER_STEP_KEY } from '@/lib/services/hajj/guide-state';
import {
  BLOCK_HEADING,
  NUSUK_CHIP,
  SECONDARY_BUTTON,
  WHITE_ROW,
} from '@/lib/utils/hajj-guide-styles';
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
        className="flex flex-col gap-6 rounded-[30px] bg-[var(--hajj-surface)] p-5 shadow-[0_0_60px_6px_rgba(0,0,0,0.04)] md:p-8"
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
            className={`text-[25px] leading-[1.15] ${HEADING_WEIGHT} text-[var(--hajj-ink)] outline-none md:text-[32px]`}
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
        <p className={`${WHITE_ROW} px-4 py-3 text-[15px]`}>
          Op Nusuk ziet u dit als <kbd className={NUSUK_CHIP}>{step.nusukLabel}</kbd>
        </p>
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
        <StepCtaLink cta={step.cta} basePath={props.basePath} />
        <StepHelpLink step={step} whatsappNumber={props.whatsappNumber} />
      </div>
    </div>
  );
}

function StepVideo({ url }: { url: string }) {
  return (
    <div className={`${WHITE_ROW} p-4`}>
      <a href={url} target="_blank" rel="noopener noreferrer" className={SECONDARY_BUTTON}>
        <span aria-hidden="true">▷</span> Bekijk de uitlegvideo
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
        Zo doet u het
      </h4>
      <ol className="flex flex-col gap-2.5 text-[15px] leading-relaxed">
        {lines.map((line, index) => (
          <li key={line} className={`${WHITE_ROW} flex items-start gap-3 px-4 py-3`}>
            <span
              aria-hidden="true"
              className="mt-px flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--hajj-accent)] text-sm font-medium text-[var(--hajj-accent-text)]"
            >
              {index + 1}
            </span>
            <span className="pt-0.5">
              <StepText text={line} />
            </span>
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
    <section className={`${WHITE_ROW} px-4 py-3`}>
      <h4 className={`${BLOCK_HEADING} mb-2`}>Wat Nusuk eist</h4>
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
    <aside
      className="rounded-l-[4px] rounded-r-[12px] border-l-4 border-[var(--hajj-accent)] bg-[var(--hajj-accent)]/10 px-5 py-4"
      aria-label="Let op"
    >
      <p className={`mb-2 text-base ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}>Let op</p>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px]">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </aside>
  );
}
