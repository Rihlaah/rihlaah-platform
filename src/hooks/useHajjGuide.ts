'use client';

// The progress of the visitor (guide-state.ts) and what the hero card shows. Kept on this device.

import { useEffect, useReducer, useState } from 'react';
import { flushSync } from 'react-dom';

import {
  createInitialProgress,
  type DeviceRegistration,
  type GuideAction,
  type GuideProgress,
  guideReducer,
  parseStepHash,
  parseStoredProgress,
  REGISTER_STEP_KEY,
  storageKeyFor,
} from '@/lib/services/hajj/guide-state';
import { progressFromHash } from '@/lib/services/hajj-demo-travel/device-link';

import type { HajjPageData } from '@/lib/services/hajj-demo-travel/hajj-page-types';

export type HeroMode = 'menu' | 'form' | 'done';

const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function scrollToElement(element: Element | null, block: ScrollLogicalPosition = 'start') {
  element?.scrollIntoView({ block, behavior: isCalm() ? 'auto' : 'smooth' });
}

/** Runs a change as a view transition where the browser has them: the hero card grows into the form. */
export function transition(change: () => void) {
  if (isCalm() || !document.startViewTransition) {
    flushSync(change);
    return Promise.resolve();
  }
  return document.startViewTransition(() => flushSync(change)).updateCallbackDone;
}

const focusStep = () => {
  document.getElementById('step-title')?.focus({ preventScroll: true });
  scrollToElement(document.querySelector('[data-step-slot]'));
};
const focusCard = (selector: string) =>
  document
    .querySelector<HTMLElement>(`[data-hero-card] ${selector}`)
    ?.focus({ preventScroll: true });
const scrollToCard = () => scrollToElement(document.querySelector('[data-hero-card]'));

function useStoredProgress(data: HajjPageData) {
  const { steps, orgSlug, seasonSlug } = data;
  const [progress, dispatch] = useReducer(
    (current: ReturnType<typeof createInitialProgress>, action: GuideAction) =>
      guideReducer(steps, current, action),
    steps,
    createInitialProgress,
  );
  const [isRestored, setIsRestored] = useState(false);
  const storageKey = storageKeyFor(orgSlug, seasonSlug);

  useEffect(() => {
    const { hash } = window.location;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(storageKey);
    } catch {
      // Private mode: the progress lasts for this visit.
    }
    const stored = progressFromHash(hash, steps, parseStoredProgress(raw, steps));
    const hashStep = parseStepHash(hash, steps);
    dispatch({
      type: 'restore',
      progress: hashStep ? { ...stored.progress, current: hashStep } : stored.progress,
    });
    setIsRestored(true);
    if (hashStep || stored.isFromHash) {
      window.setTimeout(focusStep);
    }
  }, [steps, storageKey]);

  useEffect(() => {
    if (!isRestored) {
      return;
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch {
      // Private mode.
    }
  }, [isRestored, progress, storageKey]);

  return { progress, dispatch };
}

/** The hero card: the menu, the registration form or the confirmation. */
function useHeroCard(data: HajjPageData, progress: GuideProgress, showRegisterStep: () => void) {
  const [wantsForm, setWantsForm] = useState(false);
  const isOpen = data.state === 'open';
  const isRegistered = !!progress.done[REGISTER_STEP_KEY];
  const { registrationNumber } = progress;

  const showForm = async () => {
    await transition(() => setWantsForm(true));
    scrollToCard();
    focusCard('[data-card-title]');
  };
  const openForm = async () => {
    if (!isOpen || isRegistered) {
      return registrationNumber ? scrollToCard() : showRegisterStep();
    }
    return showForm();
  };
  /** Back to the menu, or to the confirmation when this device registered already. */
  const leaveForm = async () => {
    await transition(() => setWantsForm(false));
    focusCard(registrationNumber ? '.h-ok' : 'button');
  };
  const heroMode = heroModeOf({ registrationNumber, isOpen, isRegistered, wantsForm });
  const closeForm = () => setWantsForm(false);
  return { heroMode, isOpen, openForm, openAnotherForm: showForm, leaveForm, closeForm };
}

/** Opens a step, scrolls to it and focuses its title. */
function useStepMoves(dispatch: (action: GuideAction) => void) {
  const [isShut, setIsShut] = useState(false);
  const [isJustRegistered, setIsJustRegistered] = useState(false);
  const moveTo = (action: GuideAction) => {
    flushSync(() => {
      setIsJustRegistered(false);
      setIsShut(false);
      dispatch(action);
    });
    focusStep();
  };
  return { isShut, isJustRegistered, moveTo, setIsShut, setIsJustRegistered };
}

type Track = (type: string, stepKey?: string) => void;

interface StepState {
  progress: GuideProgress;
  isShut: boolean;
  shut: () => void;
  moveTo: (action: GuideAction) => void;
}

/** The buttons of the route: a step is done, a step is opened or closed. */
function stepActions(data: HajjPageData, state: StepState, track: Track) {
  const { progress, isShut, shut, moveTo } = state;
  const complete = () => {
    const isWaiting = progress.current === REGISTER_STEP_KEY && data.state === 'not_yet_open';
    track('step_complete', progress.current);
    moveTo(isWaiting ? { type: 'goto', stepKey: data.steps[1].key } : { type: 'complete' });
  };
  const toggleStep = (stepKey: string) => {
    if (stepKey === progress.current && !isShut) {
      shut();
    } else {
      moveTo({ type: 'goto', stepKey });
    }
  };
  return { complete, toggleStep };
}

export function useHajjGuide(data: HajjPageData, track: Track) {
  const { progress, dispatch } = useStoredProgress(data);
  const { moveTo, setIsShut, setIsJustRegistered, ...moves } = useStepMoves(dispatch);
  const { closeForm, ...card } = useHeroCard(data, progress, () =>
    moveTo({ type: 'goto', stepKey: REGISTER_STEP_KEY }),
  );

  const steps = { progress, moveTo, isShut: moves.isShut, shut: () => setIsShut(true) };
  const { complete, toggleStep } = stepActions(data, steps, track);

  const chooseWhere = (stepKey: string) => {
    track('where_am_i', stepKey);
    if (stepKey !== REGISTER_STEP_KEY) {
      return moveTo({ type: 'whereAmI', stepKey });
    }
    dispatch({ type: 'whereAmI', stepKey });
    void card.openForm();
  };
  const alreadyRegistered = () => {
    track('already_registered');
    closeForm();
    moveTo({ type: 'alreadyRegistered' });
  };
  const remind = () => {
    dispatch({ type: 'openRegisterStep' });
    void card.openForm();
  };
  const registered = (registration: DeviceRegistration) => {
    flushSync(() => {
      dispatch({ type: 'registered', ...registration });
      setIsJustRegistered(true);
      closeForm();
    });
    focusCard('.h-ok');
    scrollToCard();
  };
  const toggleCheck = (checkKey: string) => dispatch({ type: 'toggleCheck', checkKey });

  return {
    ...moves,
    ...card,
    progress,
    moveTo,
    chooseWhere,
    complete,
    toggleStep,
    alreadyRegistered,
    remind,
    registered,
    toggleCheck,
  };
}

function heroModeOf(state: {
  registrationNumber: string | null;
  isOpen: boolean;
  isRegistered: boolean;
  wantsForm: boolean;
}): HeroMode {
  const wantsForm = state.wantsForm && state.isOpen;
  if (state.registrationNumber) {
    return wantsForm ? 'form' : 'done';
  }
  return wantsForm && !state.isRegistered ? 'form' : 'menu';
}

export type HajjGuideController = ReturnType<typeof useHajjGuide>;
