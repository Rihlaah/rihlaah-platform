'use client';

import {
  type MutableRefObject,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import {
  type DeviceRegistration,
  type GuideAction,
  type GuideProgress,
  phaseProgressOf,
  REGISTER_STEP_KEY,
  showsRegistrationReminder,
  stepHash,
} from '@/lib/services/hajj/guide-state';
import { registerStepViewOf } from '@/lib/services/hajj/register-step-view';
import { trackHajjStepView } from '@/lib/services/hajj-analytics/hajj-tracker';
import { FOCUS_RING, PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { SECTION_TITLE } from '@/lib/utils/hajj-landing-styles';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useGuideProgress } from '@/hooks/useGuideProgress';
import { useOpenStepViewOnLoad } from '@/hooks/useOpenStepViewOnLoad';

import GuideDrawer from './GuideDrawer';
import GuidePhaseBar from './GuidePhaseBar';
import { type GuideRegistration, GuideRegistrationProvider } from './GuideRegistrationContext';
import GuideStepCard from './GuideStepCard';
import GuideStepList from './GuideStepList';
import GuideWherePicker from './GuideWherePicker';
import RegisteredNotice from './RegisteredNotice';
import RegistrationReminder from './RegistrationReminder';

import type { HajjRegistrationState, HajjStep } from '@/lib/types/hajj';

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
  // The registration form of step 1 (or the closed notice). It reads and reports the
  // registration through GuideRegistrationContext.
  registrationSlot?: ReactNode;
  // Whether the season takes registrations: step 1 then leaves out its next button (open) or its
  // intro (closed / not yet open) until this device registered. See register-step-view.ts.
  registrationState?: HajjRegistrationState;
  isPreview?: boolean;
  // The photos per person for step 2, under its explanation. Without it step 2 is only the
  // explanation.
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

/** Where a deep link goes: the open card, or the part of the page outside the guide it names (a FAQ topic). */
function deepLinkTargetOf(card: HTMLElement | null): HTMLElement | null {
  const target = document.getElementById(window.location.hash.slice(1));
  const isOutsideGuide = target && !card?.closest('section')?.contains(target);
  return isOutsideGuide ? target : card;
}

// After a visitor's action: focus to the card heading, bring the card into
// view and report the step view. A deep link (#stap-4-...) also scrolls once.
// A deep link to a part outside the guide scrolls there: restoring the open step
// can move that part away from where the browser had scrolled to.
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
      trackHajjStepView(stepKey);
    }
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    const target = wasUserAction ? cardRef.current : deepLinkTargetOf(cardRef.current);
    target?.scrollIntoView({ block: 'start', behavior });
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

function stepAfter(steps: HajjStep[], stepKey: string): string | null {
  const index = steps.findIndex((step) => step.key === stepKey);
  return index < 0 ? null : (steps[index + 1]?.key ?? null);
}

// A registration from the form of step 1: it is stored in the guide progress (step 1 done, the
// next step opens) and announced above that next step during this visit. Registering somebody else
// leaves step 1 open: the confirmation there shows the new number.
function useGuideRegistrationValue(
  progress: GuideProgress,
  act: (action: GuideAction) => void,
): GuideRegistration & { justRegistered: string | null } {
  const [justRegistered, setJustRegistered] = useState<string | null>(null);
  const [isRegisteringAnother, setIsRegisteringAnother] = useState(false);
  const onRegistered = useCallback(
    (registration: DeviceRegistration) => {
      setJustRegistered(registration.registrationNumber);
      setIsRegisteringAnother(false);
      act({ type: 'registered', ...registration });
    },
    [act],
  );
  const { registrationNumber, earlierRegistrationNumbers, companionCount, missingPhotos } =
    progress;
  return useMemo(
    () => ({
      registrationNumber,
      earlierRegistrationNumbers,
      companionCount,
      missingPhotos,
      isRegisteringAnother,
      setIsRegisteringAnother,
      onRegistered,
      justRegistered,
    }),
    [
      registrationNumber,
      earlierRegistrationNumbers,
      companionCount,
      missingPhotos,
      isRegisteringAnother,
      onRegistered,
      justRegistered,
    ],
  );
}

interface OpenStepProps {
  guide: HajjGuideProps;
  step: HajjStep;
  progress: GuideProgress;
  act: (action: GuideAction) => void;
  registration: ReturnType<typeof useGuideRegistrationValue>;
  headingRef: RefObject<HTMLHeadingElement | null>;
}

// The open step's card. Right after registering, the number shows above the step that follows.
function OpenStep({ guide, step, progress, act, registration, headingRef }: OpenStepProps) {
  const { justRegistered } = registration;
  const isStepAfterRegistering = step.key === stepAfter(guide.steps, REGISTER_STEP_KEY);
  const { hidesIntro, hidesNext, isReadOnly } = registerStepViewOf({
    stepKey: step.key,
    hasRegistrationSlot: !!guide.registrationSlot,
    registrationState: guide.registrationState,
    isPreview: !!guide.isPreview,
    // With the form for somebody else open, step 1 is as before registering.
    registrationNumber: registration.isRegisteringAnother ? null : registration.registrationNumber,
  });
  const isUnregisteredStepOne =
    step.key === REGISTER_STEP_KEY && !progress.done[step.key] && !registration.registrationNumber;
  // Before registration opens nobody can register, so nothing reminds the visitor of step 1.
  const remindsOfRegistration =
    guide.registrationState !== 'not_yet_open' && showsRegistrationReminder(guide.steps, progress);
  return (
    <>
      {justRegistered && isStepAfterRegistering && (
        <RegisteredNotice
          registrationNumber={justRegistered}
          missingPhotos={registration.missingPhotos}
        />
      )}
      {remindsOfRegistration && (
        <RegistrationReminder
          organizationName={guide.organizationName}
          onGoToRegistration={() => act({ type: 'openRegisterStep' })}
        />
      )}
      <GuideRegistrationProvider value={registration}>
        <GuideStepCard
          ref={headingRef}
          step={step}
          isFirst={step.number === 1}
          isLast={step.number === guide.steps.length}
          hidesIntro={hidesIntro}
          hidesNext={hidesNext}
          isReadOnly={isReadOnly}
          offersAlreadyRegistered={isUnregisteredStepOne && !isReadOnly}
          onAlreadyRegistered={() => act({ type: 'alreadyRegistered' })}
          {...cardPropsFrom(guide, progress.checks)}
          {...stepHandlers(act, isReadOnly ? stepAfter(guide.steps, step.key) : null)}
        />
      </GuideRegistrationProvider>
    </>
  );
}

export default function HajjGuide(props: HajjGuideProps) {
  const { steps } = props;
  const { progress, act, currentStep, isRestored, shouldMoveFocus } = useGuideProgress({
    steps,
    orgSlug: props.orgSlug,
    seasonSlug: props.seasonSlug,
  });
  const registration = useGuideRegistrationValue(progress, act);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const { headingRef, cardRef } = useStepFocus({
    stepKey: currentStep.key,
    seasonSlug: props.seasonSlug,
    isRestored,
    shouldMoveFocus,
  });
  useOpenStepViewOnLoad(currentStep.key, isRestored, cardRef);
  const onSelect = useSelectStep(act, setIsDrawerOpen);
  const listProps = listPropsOf({ props, progress, currentKey: currentStep.key, onSelect });

  return (
    <section id="stappen" aria-labelledby="guide-title" className="scroll-mt-4">
      <GuideTop
        props={props}
        progress={progress}
        currentStep={currentStep}
        onChoose={(stepKey) => act({ type: 'whereAmI', stepKey })}
        onOpenDrawer={() => setIsDrawerOpen(true)}
      />
      <GuideColumns
        stepList={<GuideStepList {...listProps} hasPanelTitle />}
        cardRef={cardRef}
        anchorId={stepHash(currentStep).slice(1)}
      >
        <OpenStep
          guide={props}
          step={currentStep}
          progress={progress}
          act={act}
          registration={registration}
          headingRef={headingRef}
        />
      </GuideColumns>
      <GuideDrawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)}>
        <GuideStepList {...listProps} />
      </GuideDrawer>
    </section>
  );
}

interface GuideColumnsProps {
  stepList: ReactNode;
  cardRef: RefObject<HTMLDivElement | null>;
  // Id of the open step (stap-1-aanmelden): a link to the hash it already has still scrolls here.
  anchorId: string;
  children: ReactNode;
}

// Desktop (from the booking page's own breakpoint, 1024 px): the step on the page at the left, the
// step list in a white panel at the right ("Uw selectie" of the booking page: 793 / 529 columns,
// 18 px gap). The step comes first in the reading and tab order. The panel is sticky and scrolls
// inside itself when the window is lower than the list. Below that: the step only (the list lives
// in the drawer).
function GuideColumns({ stepList, cardRef, anchorId, children }: GuideColumnsProps) {
  return (
    <div className="mt-6 grid gap-[18px] lg:grid-cols-[793fr_529fr] lg:items-start">
      <div ref={cardRef} id={anchorId} className="min-w-0 scroll-mt-32">
        {children}
      </div>
      <div
        className={`${PANEL_CARD} hidden lg:sticky lg:top-32 lg:block lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto lg:[[data-hajj-skin=celebrity]_&]:!p-9`}
      >
        {stepList}
      </div>
    </div>
  );
}

interface ListPropsInput {
  props: HajjGuideProps;
  progress: GuideProgress;
  currentKey: string;
  onSelect: (stepKey: string) => void;
}

function listPropsOf({ props, progress, currentKey, onSelect }: ListPropsInput) {
  return {
    steps: props.steps,
    phaseLabels: props.phaseLabels,
    currentKey,
    done: progress.done,
    onSelect,
  };
}

function cardHandlers(act: (action: GuideAction) => void) {
  return {
    onToggleCheck: (checkKey: string) => act({ type: 'toggleCheck', checkKey }),
    onPrevious: () => act({ type: 'previous' }),
    onComplete: () => act({ type: 'complete' }),
  };
}

// Read-only step 1 (registration not open yet) is never done: its next button only opens the next step.
function stepHandlers(act: (action: GuideAction) => void, readOnlyNextKey: string | null) {
  const handlers = cardHandlers(act);
  return readOnlyNextKey
    ? { ...handlers, onComplete: () => act({ type: 'goto', stepKey: readOnlyNextKey }) }
    : handlers;
}

function cardPropsFrom(props: HajjGuideProps, checks: Record<string, boolean>) {
  return {
    organizationName: props.organizationName,
    basePath: props.basePath,
    whatsappNumber: props.whatsappNumber,
    registrationSlot: props.registrationSlot,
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

// Title, "Waar bent u nu?", the progress bar and, on phones, the row that opens the step list.
function GuideTop({ props, progress, currentStep, onChoose, onOpenDrawer }: GuideTopProps) {
  return (
    <>
      <GuideIntro title={props.title} intro={props.intro} />
      <div className="mb-6">
        <GuideWherePicker steps={props.steps} currentKey={currentStep.key} onChoose={onChoose} />
      </div>
      <GuidePhaseBar
        phases={phaseProgressOf(props.steps, progress)}
        phaseLabels={props.phaseLabels}
        stepNumber={currentStep.number}
        stepCount={props.steps.length}
      />
      <StepListToggle
        currentStep={currentStep}
        stepCount={props.steps.length}
        onOpen={onOpenDrawer}
      />
    </>
  );
}

function GuideIntro({ title, intro }: { title: string; intro: string }) {
  return (
    <div className="mb-6 max-w-[760px]">
      <h2 id="guide-title" dir="auto" className={SECTION_TITLE}>
        {title}
      </h2>
      <p dir="auto" className="mt-5">
        {intro}
      </p>
    </div>
  );
}

interface StepListToggleProps {
  currentStep: HajjStep;
  stepCount: number;
  onOpen: () => void;
}

// Phones: "Stap 4 van 11 · title" opens the step list (the drawer).
function StepListToggle({ currentStep, stepCount, onOpen }: StepListToggleProps) {
  const copy = useHajjCopy();
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`${FOCUS_RING} mt-4 flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-gray-100/50 bg-white px-4 text-start text-[16px] font-bold text-[var(--hajj-ink)] shadow-sm lg:hidden [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:border-0 [[data-hajj-skin=celebrity]_&]:border-r-[8px] [[data-hajj-skin=celebrity]_&]:border-[var(--hajj-accent)] [[data-hajj-skin=celebrity]_&]:text-[15px] [[data-hajj-skin=celebrity]_&]:shadow-[4px_4px_60px_4px_rgba(0,0,0,0.08)]`}
    >
      <span className="truncate">
        {copy('guide.progress.step', { number: currentStep.number, count: stepCount })} ·{' '}
        <span dir="auto">{currentStep.title}</span>
      </span>
      <span aria-hidden="true" className="text-[var(--hajj-accent-dark)]">
        ▾
      </span>
    </button>
  );
}
