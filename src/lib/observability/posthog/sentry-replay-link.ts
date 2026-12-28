import type { ErrorEvent } from '@sentry/nextjs';

// Card #667: a Sentry browser event links to the PostHog replay of the moment
// it happened, so a pilot bug can be watched instead of described.

export const POSTHOG_REPLAY_TAG = 'posthog_replay';

/** Adds the replay link as a tag (searchable) and a context (readable). */
export function attachPosthogReplay(event: ErrorEvent, replayUrl: string | null): ErrorEvent {
  if (!replayUrl) {
    return event;
  }
  event.tags = { ...event.tags, [POSTHOG_REPLAY_TAG]: replayUrl };
  event.contexts = { ...event.contexts, posthog: { replay_url: replayUrl } };
  return event;
}
