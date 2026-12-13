import { hajjApiBasePath } from '@/lib/services/hajj-registration-form/registration-api-client';
import { detectDeviceType } from '@/lib/utils/detect-device-type';

import { getSessionVisitorSource } from './session-source';
import { getHajjVisitorIdentity } from './visitor-id';

import type { HajjEventType } from './hajj-event-types';

// Card #687: sends a batch of events to the Hajj ingest route. The URL is relative to the page
// (like the draft and registration calls), so on an organization's PHP proxy host it goes through
// the same proxy. The body is sent as text/plain: a "simple" request, so it never needs a CORS
// preflight, also not when sent with sendBeacon. Never throws.

export interface HajjQueuedEvent {
  type: HajjEventType;
  stepKey?: string;
  target?: string;
}

interface BatchContext {
  orgSlug: string;
  seasonSlug: string;
  websiteHost?: string | null;
}

const TEXT_PLAIN = 'text/plain;charset=UTF-8';

function buildBody(
  { orgSlug, seasonSlug, websiteHost }: BatchContext,
  events: HajjQueuedEvent[],
): string {
  return JSON.stringify({
    ...getHajjVisitorIdentity(orgSlug, seasonSlug),
    deviceType: detectDeviceType(),
    source: getSessionVisitorSource(websiteHost),
    events,
  });
}

function sendWithBeacon(url: string, body: string): boolean {
  try {
    return (
      typeof navigator.sendBeacon === 'function' &&
      navigator.sendBeacon(url, new Blob([body], { type: TEXT_PLAIN }))
    );
  } catch {
    return false;
  }
}

async function sendWithFetch(url: string, body: string): Promise<void> {
  const request = () =>
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body,
      keepalive: true,
      credentials: 'same-origin',
    });
  try {
    await request();
  } catch {
    // One more try, then the batch is dropped: analytics never get in the visitor's way.
    await request().catch(() => undefined);
  }
}

export async function sendHajjEvents(
  context: BatchContext,
  events: HajjQueuedEvent[],
  options: { useBeacon: boolean },
): Promise<void> {
  try {
    const url = `${hajjApiBasePath(context.orgSlug, context.seasonSlug)}/events`;
    const body = buildBody(context, events);
    if (options.useBeacon && sendWithBeacon(url, body)) {
      return;
    }
    await sendWithFetch(url, body);
  } catch {
    // Never throws.
  }
}
