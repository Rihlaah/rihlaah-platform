'use client';

import { type RefObject, useEffect, useRef } from 'react';

import { trackHajjStepView } from '@/lib/services/hajj-analytics/hajj-tracker';

// Card #687: the step that is open when the page loads is "viewed" when its card first comes into
// the viewport (about 30% of it, or 30% of the window height for a tall card), once. A visitor who
// never scrolls to the guide has no step_view. Without IntersectionObserver nothing is sent.

const VISIBLE_RATIO = 0.3;
const THRESHOLDS = [0, 0.1, 0.2, VISIBLE_RATIO, 0.5, 1];

function isCardVisibleEnough(entry: IntersectionObserverEntry): boolean {
  if (!entry.isIntersecting) {
    return false;
  }
  const windowHeight = entry.rootBounds?.height ?? window.innerHeight;
  return (
    entry.intersectionRatio >= VISIBLE_RATIO ||
    entry.intersectionRect.height >= windowHeight * VISIBLE_RATIO
  );
}

export function useOpenStepViewOnLoad(
  stepKey: string,
  isRestored: boolean,
  cardRef: RefObject<HTMLElement | null>,
) {
  const loadStepKey = useRef<string | null>(null);
  const hasReported = useRef(false);
  useEffect(() => {
    if (isRestored && loadStepKey.current === null) {
      loadStepKey.current = stepKey;
    }
    const card = cardRef.current;
    const isLoadStep = loadStepKey.current === stepKey;
    if (!isRestored || hasReported.current || !isLoadStep || !card) {
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!hasReported.current && entries.some(isCardVisibleEnough)) {
          hasReported.current = true;
          observer.disconnect();
          trackHajjStepView(stepKey);
        }
      },
      { threshold: THRESHOLDS },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, [isRestored, stepKey, cardRef]);
}
