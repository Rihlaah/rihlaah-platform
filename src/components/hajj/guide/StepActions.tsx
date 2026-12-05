import { stepHelpMessage, whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';

import type { HajjStep, HajjStepCta } from '@/lib/types/hajj';

interface CtaTarget {
  href: string;
  isExternal: boolean;
}

interface CtaContext {
  basePath: string;
  canRegister: boolean;
}

/** Where a step's call-to-action goes; null hides it (status page: phase 2). */
export function resolveCtaTarget(cta: HajjStepCta, context: CtaContext): CtaTarget | null {
  switch (cta.target) {
    case 'register':
      return context.canRegister
        ? { href: `${context.basePath}/aanmelden`, isExternal: false }
        : null;
    case 'photo_tool':
      return { href: `${context.basePath}/fotos`, isExternal: false };
    case 'url':
      return cta.url ? { href: cta.url, isExternal: true } : null;
    default:
      return null;
  }
}

export function StepCtaLink({ cta, context }: { cta: HajjStepCta | null; context: CtaContext }) {
  const target = cta ? resolveCtaTarget(cta, context) : null;
  if (!cta || !target) {
    return null;
  }
  return (
    <a
      href={target.href}
      className={PRIMARY_BUTTON}
      {...(target.isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {cta.label}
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
  const href = whatsappLink(whatsappNumber, stepHelpMessage(step.number, step.title));
  if (!href) {
    return null;
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={SECONDARY_BUTTON}>
      Hulp via WhatsApp
    </a>
  );
}

interface StepNavigationProps {
  isFirst: boolean;
  nextLabel: string;
  onPrevious: () => void;
  onComplete: () => void;
}

export function StepNavigation({
  isFirst,
  nextLabel,
  onPrevious,
  onComplete,
}: StepNavigationProps) {
  return (
    <div className="flex flex-col-reverse gap-3 border-t border-[var(--hajj-line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
      <button
        type="button"
        onClick={onPrevious}
        disabled={isFirst}
        className={`${SECONDARY_BUTTON} disabled:opacity-40`}
      >
        ← Vorige
      </button>
      <button type="button" onClick={onComplete} className={PRIMARY_BUTTON}>
        {nextLabel} →
      </button>
    </div>
  );
}
