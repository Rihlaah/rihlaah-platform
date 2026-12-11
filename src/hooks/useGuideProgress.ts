'use client';

import { type MutableRefObject, useCallback, useEffect, useReducer, useRef, useState } from 'react';

import {
  createInitialProgress,
  type GuideAction,
  type GuideProgress,
  guideReducer,
  parseStepHash,
  parseStoredProgress,
  resolveStartStep,
  stepHash,
  storageKeyFor,
} from '@/lib/services/hajj/guide-state';
import { guideActionEventOf } from '@/lib/services/hajj-analytics/guide-action-events';
import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';

import type { HajjStep } from '@/lib/types/hajj';

interface GuideProgressOptions {
  steps: HajjStep[];
  orgSlug: string;
  seasonSlug: string;
}

type Dispatch = (action: GuideAction) => void;

function readStored(storageKey: string): string | null {
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function writeStored(storageKey: string, progress: GuideProgress): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(progress));
  } catch {
    // Private mode or a full disk: the guide still works, it just forgets.
  }
}

// Card #687: complete / where am I / already registered / registered go to our own analytics.
function reportGuideAction(action: GuideAction, progressBefore: GuideProgress): void {
  const event = guideActionEventOf(action, progressBefore);
  if (event) {
    trackHajjEvent(event.type, event);
  }
}

// After mount: stored progress, then the hash. Returns whether that has happened.
function useRestoreProgress(steps: HajjStep[], storageKey: string, dispatch: Dispatch): boolean {
  const [isRestored, setIsRestored] = useState(false);
  useEffect(() => {
    const raw = readStored(storageKey);
    const stored = parseStoredProgress(raw, steps);
    const hashStepKey = parseStepHash(window.location.hash, steps);
    const current = resolveStartStep({
      steps,
      stored,
      hashStepKey,
      hasStoredProgress: raw !== null,
    });
    dispatch({ type: 'restore', progress: { ...stored, current } });
    setIsRestored(true);
  }, [storageKey, steps, dispatch]);
  return isRestored;
}

// A hash typed or clicked while the page is open (a link to #stap-4-...).
function useFollowHash(
  steps: HajjStep[],
  dispatch: Dispatch,
  userAction: MutableRefObject<boolean>,
) {
  useEffect(() => {
    function followHash() {
      const stepKey = parseStepHash(window.location.hash, steps);
      if (stepKey) {
        userAction.current = true;
        dispatch({ type: 'goto', stepKey });
      }
    }
    window.addEventListener('hashchange', followHash);
    return () => window.removeEventListener('hashchange', followHash);
  }, [steps, dispatch, userAction]);
}

/**
 * Progress of the guide. The first render is always the start state (no
 * hydration mismatch); after mount the stored progress and the hash apply.
 * Opening a step by the visitor also writes #stap-<n>-<key> into the address.
 */
export function useGuideProgress({ steps, orgSlug, seasonSlug }: GuideProgressOptions) {
  const storageKey = storageKeyFor(orgSlug, seasonSlug);
  const [progress, dispatch] = useReducer(
    (state: GuideProgress, action: GuideAction) => guideReducer(steps, state, action),
    steps,
    createInitialProgress,
  );
  // True from a visitor action until the card has moved focus (see HajjGuide).
  const shouldMoveFocus = useRef(false);
  const isRestored = useRestoreProgress(steps, storageKey, dispatch);
  useFollowHash(steps, dispatch, shouldMoveFocus);

  useEffect(() => {
    if (isRestored) {
      writeStored(storageKey, progress);
    }
  }, [isRestored, storageKey, progress]);

  const currentStep = steps.find((step) => step.key === progress.current) ?? steps[0];

  useEffect(() => {
    const isHashStale = window.location.hash !== stepHash(currentStep);
    if (isRestored && shouldMoveFocus.current && isHashStale) {
      window.history.replaceState(null, '', stepHash(currentStep));
    }
  }, [isRestored, currentStep]);

  const progressRef = useRef(progress);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  const act = useCallback((action: GuideAction) => {
    shouldMoveFocus.current = true;
    reportGuideAction(action, progressRef.current);
    dispatch(action);
  }, []);

  return { progress, act, currentStep, isRestored, shouldMoveFocus };
}
