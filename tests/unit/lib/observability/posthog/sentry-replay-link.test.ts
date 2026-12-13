import { describe, expect, it } from 'vitest';

import { attachPosthogReplay } from '@/lib/observability/posthog/sentry-replay-link';

import type { ErrorEvent } from '@sentry/nextjs';

describe('attachPosthogReplay', () => {
  const replayUrl = 'https://eu.posthog.com/project/phc/replay/session-1?t=10';

  it('tags the Sentry event with the replay link', () => {
    const event = attachPosthogReplay(
      { type: undefined, tags: { a: 'b' } } as ErrorEvent,
      replayUrl,
    );
    expect(event.tags).toEqual({ a: 'b', posthog_replay: replayUrl });
    expect(event.contexts?.posthog).toEqual({ replay_url: replayUrl });
  });

  it('leaves the event alone without a replay', () => {
    const event = attachPosthogReplay({ type: undefined } as ErrorEvent, null);
    expect(event.tags).toBeUndefined();
  });
});
