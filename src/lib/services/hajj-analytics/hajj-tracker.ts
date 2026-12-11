import { HAJJ_MAX_EVENTS_PER_BATCH, isHajjStepKey, isHajjTarget } from './hajj-event-keys';
import { type HajjQueuedEvent, sendHajjEvents } from './hajj-event-sender';

import type { HajjEventType } from './hajj-event-types';

// Card #687: the browser side of the Hajj page analytics. Events queue in memory and leave as one
// POST: at 20 events, 5 s after the first queued event, and when the page is hidden or closed
// (sendBeacon). Nothing is sent in a draft preview. Never throws, never waits for the network.

export interface HajjTrackerConfig {
  orgSlug: string;
  seasonSlug: string;
  isPreview: boolean;
  // Custom booking domain of the organization (its own website), for the "website" source.
  websiteHost?: string | null;
}

export interface HajjEventDetail {
  stepKey?: string | null;
  target?: string | null;
}

const FLUSH_DELAY_MS = 5000;

let config: HajjTrackerConfig | null = null;
let queue: HajjQueuedEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let hasLifecycleListeners = false;
let hasTrackedPageView = false;
let viewedStepKeys = new Set<string>();

function toQueuedEvent(type: HajjEventType, detail: HajjEventDetail): HajjQueuedEvent {
  const event: HajjQueuedEvent = { type };
  if (isHajjStepKey(detail.stepKey)) {
    event.stepKey = detail.stepKey;
  }
  if (isHajjTarget(detail.target)) {
    event.target = detail.target;
  }
  return event;
}

function clearFlushTimer(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

/** Sends everything queued. `useBeacon` is for a page that is going away. */
export function flushHajjEvents(options: { useBeacon: boolean } = { useBeacon: false }): void {
  clearFlushTimer();
  if (!config || config.isPreview || queue.length === 0) {
    queue = [];
    return;
  }
  const events = queue.slice(0, HAJJ_MAX_EVENTS_PER_BATCH);
  queue = queue.slice(HAJJ_MAX_EVENTS_PER_BATCH);
  try {
    void sendHajjEvents(config, events, options);
  } catch {
    // Never throws.
  }
  if (queue.length > 0) {
    flushHajjEvents(options);
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'hidden') {
    flushHajjEvents({ useBeacon: true });
  }
}

function attachLifecycleListeners(): void {
  if (hasLifecycleListeners || typeof window === 'undefined') {
    return;
  }
  hasLifecycleListeners = true;
  window.addEventListener('pagehide', () => flushHajjEvents({ useBeacon: true }));
  document.addEventListener('visibilitychange', onVisibilityChange);
}

/** Sets the page the tracker records for. Calling it again for the same page changes nothing. */
export function configureHajjTracker(next: HajjTrackerConfig): void {
  const isSamePage =
    config?.orgSlug === next.orgSlug &&
    config.seasonSlug === next.seasonSlug &&
    config.isPreview === next.isPreview;
  if (!isSamePage) {
    queue = [];
    clearFlushTimer();
    hasTrackedPageView = false;
    viewedStepKeys = new Set();
  }
  config = next;
  attachLifecycleListeners();
}

export function trackHajjEvent(type: HajjEventType, detail: HajjEventDetail = {}): void {
  try {
    if (!config || config.isPreview) {
      return;
    }
    queue.push(toQueuedEvent(type, detail));
    if (queue.length >= HAJJ_MAX_EVENTS_PER_BATCH) {
      flushHajjEvents();
    } else if (!flushTimer) {
      flushTimer = setTimeout(() => flushHajjEvents(), FLUSH_DELAY_MS);
    }
  } catch {
    // Never throws.
  }
}

/** Once per page load, however often the page component mounts. */
export function trackHajjPageView(): void {
  if (hasTrackedPageView) {
    return;
  }
  hasTrackedPageView = true;
  trackHajjEvent('page_view');
}

/** A guide step became the open step: at most once per step per page load. */
export function trackHajjStepView(stepKey: string): void {
  if (viewedStepKeys.has(stepKey)) {
    return;
  }
  viewedStepKeys.add(stepKey);
  trackHajjEvent('step_view', { stepKey });
}

export function resetHajjTrackerForTests(): void {
  clearFlushTimer();
  config = null;
  queue = [];
  hasTrackedPageView = false;
  viewedStepKeys = new Set();
}
