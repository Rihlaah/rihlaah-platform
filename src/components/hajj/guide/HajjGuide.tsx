'use client';

import {
  type MutableRefObject,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import {
  type GuideAction,
  type GuideProgress,
  phaseProgressOf,
} from '@/lib/services/hajj/guide-state';
import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';
import { useGuideProgress } from '@/hooks/useGuideProgress';

import GuideDrawer from './GuideDrawer';
import GuidePhaseBar from './GuidePhaseBar';
import GuideStepCard from './GuideStepCard';
import GuideStepList from './GuideStepList';
import GuideWherePicker from './GuideWherePicker';

import type { HajjStep } from '@/lib/types/hajj';

export interface HajjGuideProps {
  steps: HajjStep[];
  phaseLabels: string[];
  title: string;
  intro: string;
  organizationName: string;
  orgSlug: string;
  seasonSlug: string;
  basePath: string;
  whatsappNumber: string | null;
  canRegister: boolean;
  // The photo tool for step 2. Without it step 2 shows the explanation and a
  // link to <basePath>/fotos.
  photoToolSlot?: ReactNode;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface StepFocusOptions {
  stepKey: string;
  seasonSlug: string;
  isRestored: boolean;
  shouldMoveFocus: MutableRefObject<boolean>;
}

// After a visitor's action: focus to the card heading, bring the card into
// view and report the step view. A deep link (#stap-4-...) also scrolls once.
function useStepFocus({ stepKey, seasonSlug, isRestored, shouldMoveFocus }: StepFocusOptions) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const hasScrolledToHash = useRef(false);

  useEffect(() => {
    const isDeepLink = isRestored && !hasScrolledToHash.current && window.location.hash !== '';
    if (!shouldMoveFocus.current && !isDeepLink) {
      return;
    }
    hasScrolledToHash.current = true;
    const wasUserAction = shouldMoveFocus.current;
    shouldMoveFocus.current = false;
    if (wasUserAction) {
      headingRef.current?.focus({ preventScroll: true });
      trackGaEvent('hajj_step_view', { season: seasonSlug, step_key: stepKey });
    }
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    cardRef.current?.scrollIntoView({ block: 'start', behavior });
  }, [stepKey, seasonSlug, isRestored, shouldMoveFocus]);

  return { headingRef, cardRef };
}

function useSelectStep(
  act: (action: GuideAction) => void,
  setIsDrawerOpen: (isOpen: boolean) => void,
) {
  return useCallback(
    (stepKey: string) => {
      setIsDrawerOpen(false);
      act({ type: 'goto', stepKey });
    },
    [act, setIsDrawerOpen],
  );
}

export default function HajjGuide(props: HajjGuideProps) {
  const { steps } = props;
  const { progress, act, currentStep, isRestored, shouldMoveFocus } = useGuideProgress({
    steps,
    orgSlug: props.orgSlug,
    seasonSlug: props.seasonSlug,
  });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const { headingRef, cardRef } = useStepFocus({
    stepKey: currentStep.key,
    seasonSlug: props.seasonSlug,
    isRestored,
    shouldMoveFocus,
  });
  const selectStep = useSelectStep(act, setIsDrawerOpen);
  const stepList = (
    <GuideStepList
      steps={steps}
      phaseLabels={props.phaseLabels}
      currentKey={currentStep.key}
      done={progress.done}
      onSelect={selectStep}
    />
  );

  return (
    <section id="stappen" aria-labelledby="guide-title" className="scroll-mt-4">
      <GuideTop
        props={props}
        progress={progress}
        currentStep={currentStep}
        onChoose={(stepKey) => act({ type: 'whereAmI', stepKey })}
        onOpenDrawer={() => setIsDrawerOpen(true)}
      />
      <GuideColumns stepList={stepList} cardRef={cardRef}>
        <GuideStepCard
          ref={headingRef}
          step={currentStep}
          isFirst={currentStep.number === 1}
          isLast={currentStep.number === steps.length}
          {...cardPropsFrom(props, progress.checks)}
          {...cardHandlers(act)}
        />
      </GuideColumns>
      <GuideDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)}>
        {stepList}
      </GuideDrawer>
    </section>
  );
}

interface GuideColumnsProps {
  stepList: ReactNode;
  cardRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

// Desktop: sticky step list left, card right. Mobile: the card only (the list
// lives in the drawer).
function GuideColumns({ stepList, cardRef, children }: GuideColumnsProps) {
  return (
    <div className="mt-5 grid gap-6 md:grid-cols-[300px_1fr] md:items-start lg:grid-cols-[340px_1fr]">
      <div className="hidden max-h-[calc(100vh-9rem)] overflow-y-auto md:sticky md:top-32 md:block">
        {stepList}
      </div>
      <div ref={cardRef} className="min-w-0 scroll-mt-32">
        {children}
      </div>
    </div>
  );
}

function cardHandlers(act: (action: GuideAction) => void) {
  return {
    onToggleCheck: (checkKey: string) => act({ type: 'toggleCheck', checkKey }),
    onPrevious: () => act({ type: 'previous' }),
    onComplete: () => act({ type: 'complete' }),
  };
}

function cardPropsFrom(props: HajjGuideProps, checks: Record<string, boolean>) {
  return {
    organizationName: props.organizationName,
    basePath: props.basePath,
    canRegister: props.canRegister,
    whatsappNumber: props.whatsappNumber,
    photoToolSlot: props.photoToolSlot,
    checks,
  };
}

interface GuideTopProps {
  props: HajjGuideProps;
  progress: GuideProgress;
  currentStep: HajjStep;
  onChoose: (stepKey: string) => void;
  onOpenDrawer: () => void;
}

// Title, "Waar bent u nu?" and the sticky progress bar.
function GuideTop({ props, progress, currentStep, onChoose, onOpenDrawer }: GuideTopProps) {
  return (
    <>
      <GuideIntro title={props.title} intro={props.intro} />
      <div className="mb-5">
        <GuideWherePicker currentKey={currentStep.key} onChoose={onChoose} />
      </div>
      <StickyProgress
        steps={props.steps}
        phaseLabels={props.phaseLabels}
        progress={progress}
        currentStep={currentStep}
        onOpenDrawer={onOpenDrawer}
      />
    </>
  );
}

function GuideIntro({ title, intro }: { title: string; intro: string }) {
  return (
    <div className="mb-5 max-w-[760px]">
      <h2
        id="guide-title"
        className="text-[28px] leading-[1.1] font-bold tracking-[-0.01em] text-[var(--hajj-ink)] md:text-[40px]"
      >
        {title}
      </h2>
      <p className="mt-3 text-base leading-relaxed md:text-lg">{intro}</p>
    </div>
  );
}

interface StickyProgressProps {
  steps: HajjStep[];
  phaseLabels: string[];
  progress: GuideProgress;
  currentStep: HajjStep;
  onOpenDrawer: () => void;
}

// Sticky: the phase bar with "Stap n van N", and on mobile a compact bar with
// the open step's title that opens the "Alle stappen" drawer.
function StickyProgress({
  steps,
  phaseLabels,
  progress,
  currentStep,
  onOpenDrawer,
}: StickyProgressProps) {
  return (
    <div className="sticky top-0 z-30 -mx-5 border-b border-[var(--hajj-line)] bg-[var(--hajj-page)]/95 px-5 py-3 backdrop-blur md:mx-0 md:rounded-2xl md:border md:px-5">
      <GuidePhaseBar
        phases={phaseProgressOf(steps, progress)}
        phaseLabels={phaseLabels}
        stepNumber={currentStep.number}
        stepCount={steps.length}
      />
      <button
        type="button"
        onClick={onOpenDrawer}
        className={`${FOCUS_RING} mt-2 flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-[var(--hajj-surface)] px-4 text-left text-sm font-bold text-[var(--hajj-ink)] md:hidden`}
      >
        <span className="truncate">
          Alle stappen · {currentStep.number}. {currentStep.title}
        </span>
        <span aria-hidden="true">▾</span>
      </button>
    </div>
  );
}
