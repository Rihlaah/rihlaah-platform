import { scrubActivationToken } from '@/lib/observability/scrub-activation-token';

import type { CapturedNetworkRequest, CaptureResult, Properties } from 'posthog-js';

// Card #667: URLs leave the browser without their secrets. The activation and
// reset links carry `?token=` (card #618, the same scrubber Sentry uses); the
// Supabase recovery links carry session tokens in the fragment (/reset-app).

const AUTH_FRAGMENT_TOKENS =
  /([#?&](?:access_token|refresh_token|provider_token|token_hash)=)[^&#\s]*/g;
// Card #667 round 2: the public booking pages carry capability ids. The Stripe
// success URL has `session_id` and `booking_id`, the Mollie return page has
// `booking_id` and `payment_id`, and a pay link is `/pay/<id>`. Whoever holds
// one can read the booking, so none of them reaches PostHog.
const BOOKING_QUERY_IDS = /([?&](?:session_id|booking_id|payment_id)=)[^&#\s]*/g;
const PAY_LINK_ID = /(\/pay\/)[^/?#\s]+/g;
const MASK = '[redacted]';
// rrweb's Meta event carries the page URL of a recording in `data.href`.
const RRWEB_META_EVENT = 4;

export function scrubPosthogUrl(value: string): string {
  return scrubActivationToken(value)
    .replace(AUTH_FRAGMENT_TOKENS, `$1${MASK}`)
    .replace(BOOKING_QUERY_IDS, `$1${MASK}`)
    .replace(PAY_LINK_ID, `$1${MASK}`);
}

function scrubStringValues(properties: Properties | undefined): void {
  if (!properties) {
    return;
  }
  for (const [key, value] of Object.entries(properties)) {
    if (typeof value === 'string') {
      properties[key] = scrubPosthogUrl(value);
    }
  }
}

interface RecordingEvent {
  type?: number;
  data?: { href?: unknown };
}

function scrubRecordingMetaEvents(snapshotData: unknown): void {
  if (!Array.isArray(snapshotData)) {
    return;
  }
  for (const recordingEvent of snapshotData as RecordingEvent[]) {
    const href = recordingEvent?.data?.href;
    if (recordingEvent?.type === RRWEB_META_EVENT && typeof href === 'string') {
      recordingEvent.data!.href = scrubPosthogUrl(href);
    }
  }
}

/** `before_send`: scrubs every event, its person properties and replay URLs. */
export function scrubPosthogEvent(event: CaptureResult | null): CaptureResult | null {
  if (!event) {
    return event;
  }
  scrubStringValues(event.properties);
  scrubStringValues(event.$set);
  scrubStringValues(event.$set_once);
  scrubRecordingMetaEvents(event.properties?.$snapshot_data);
  return event;
}

/** Network requests a replay records keep their timing, not their secrets. */
export function scrubPosthogNetworkRequest(
  request: CapturedNetworkRequest,
): CapturedNetworkRequest {
  request.name = scrubPosthogUrl(request.name);
  return request;
}
