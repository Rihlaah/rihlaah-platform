'use client';

import { useEffect } from 'react';

import {
  HAJJ_EVENT_TYPES,
  type HajjEventType,
} from '@/lib/services/hajj-analytics/hajj-event-types';
import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';

// Card #687: one click listener for every link of the Hajj page that the server renders. A link
// opts in with data-hajj-event="<event type>" and optionally data-hajj-target / data-hajj-step.
// Server components stay server components.

function eventTypeOf(value: string | undefined): HajjEventType | null {
  return HAJJ_EVENT_TYPES.find((type) => type === value) ?? null;
}

function trackedElementOf(event: MouseEvent): HTMLElement | null {
  return event.target instanceof Element
    ? event.target.closest<HTMLElement>('[data-hajj-event]')
    : null;
}

function onDocumentClick(event: MouseEvent): void {
  const element = trackedElementOf(event);
  const type = eventTypeOf(element?.dataset.hajjEvent);
  if (element && type) {
    trackHajjEvent(type, { stepKey: element.dataset.hajjStep, target: element.dataset.hajjTarget });
  }
}

export default function HajjClickTracker() {
  useEffect(() => {
    document.addEventListener('click', onDocumentClick);
    return () => document.removeEventListener('click', onDocumentClick);
  }, []);
  return null;
}
