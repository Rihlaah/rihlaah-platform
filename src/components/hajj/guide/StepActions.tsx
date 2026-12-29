'use client';

import { stepHelpMessage, whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { PHOTO_STEP_ANCHOR } from '@/lib/utils/hajj-landing-styles';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import type { HajjStep, HajjStepCta } from '@/lib/types/hajj';

interface CtaTarget {
  href: string;
  isExternal: boolean;
}

/** Where a step's call-to-action goes; null hides it (status page: phase 2). */
export function resolveCtaTarget(cta: HajjStepCta, basePath: string): CtaTarget | null {
  switch (cta.target) {
    case 'photo_tool':
      // The photos are made in guide step 2 on the same page (round 3: no separate photo page).
      return { href: `${basePath}${PHOTO_STEP_ANCHOR}`, isExternal: false };
    case 'url':
      return cta.url ? { href: cta.url, isExternal: true } : null;
    default:
      return null;
  }
}

interface StepCtaLinkProps {
  cta: HajjStepCta | null;
  basePath: string;
  stepKey: string;
}

export function StepCtaLink({ cta, basePath, stepKey }: StepCtaLinkProps) {
  const target = cta ? resolveCtaTarget(cta, basePath) : null;
  if (!cta || !target) {
    return null;
  }
  return (
    <a
      href={target.href}
      className={PRIMARY_BUTTON}
      {...(target.isExternal
        ? {
            target: '_blank',
            rel: 'noopener noreferrer',
            'data-hajj-event': 'step_link_click',
            'data-hajj-step': stepKey,
          }
        : {})}
    >
      <span dir="auto">{cta.label}</span>
      {target.isExternal && <span aria-hidden="true">↗</span>}
    </a>
  );
}

// "Hulp via WhatsApp", prefilled with the step; hidden without a number.
export function StepHelpLink({
  step,
  whatsappNumber,
}: {
  step: HajjStep;
  whatsappNumber: string | null;
}) {
  const copy = useHajjCopy();
  const href = whatsappLink(whatsappNumber, stepHelpMessage(step.number, step.title));
  if (!href) {
    return null;
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={SECONDARY_BUTTON}
      data-hajj-event="whatsapp_click"
      data-hajj-target="step"
      data-hajj-step={step.key}
    >
      {copy('guide.card.help')}
    </a>
  );
}

interface StepNavigationProps {
  isFirst: boolean;
  // Null hides the next button; on the first step the whole row then goes (nothing to press).
  nextLabel: string | null;
  onPrevious: () => void;
  onComplete: () => void;
}

export function StepNavigation({
  isFirst,
  nextLabel,
  onPrevious,
  onComplete,
}: StepNavigationProps) {
  const copy = useHajjCopy();
  if (isFirst && !nextLabel) {
    return null;
  }
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-[var(--hajj-line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
      <button
        type="button"
        onClick={onPrevious}
        disabled={isFirst}
        className={`${SECONDARY_BUTTON} disabled:opacity-40 max-sm:border-transparent max-sm:bg-transparent max-sm:hover:bg-transparent`}
      >
        {copy('guide.card.previous')}
      </button>
      {nextLabel && (
        <button type="button" onClick={onComplete} className={`${PRIMARY_BUTTON} max-sm:w-full`}>
          {copy('guide.card.nextArrow', { label: nextLabel })}
        </button>
      )}
    </div>
  );
}
