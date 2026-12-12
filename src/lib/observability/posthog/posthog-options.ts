import {
  POSTHOG_PROXY_PATH,
  withoutTrailingSlash,
} from '@/lib/observability/posthog/posthog-proxy';
import {
  scrubPosthogEvent,
  scrubPosthogNetworkRequest,
} from '@/lib/observability/posthog/posthog-url-scrub';

import type { DeployEnvironment } from '@/lib/observability/deploy-environment';
import type { PostHogConfig } from 'posthog-js';

// Card #667: every request goes through the same-origin proxy, which
// next.config.ts rewrites to PostHog Cloud EU. No CSP host is needed.
const POSTHOG_UI_HOST = 'https://eu.posthog.com';

/** Text inside an element with this attribute is masked in a replay. */
export const POSTHOG_MASK_ATTRIBUTE = 'data-ph-mask';
/** An element with this class is left out of a replay entirely. */
export const POSTHOG_BLOCK_CLASS = 'ph-no-capture';

function sessionRecordingOptions(): PostHogConfig['session_recording'] {
  return {
    maskAllInputs: true,
    maskTextSelector: `[${POSTHOG_MASK_ATTRIBUTE}]`,
    blockClass: POSTHOG_BLOCK_CLASS,
    maskCapturedNetworkRequestFn: scrubPosthogNetworkRequest,
  };
}

/**
 * Replay and error capture only. Recording waits for a signed-in user (see
 * posthog-identity.ts), the cookie stays on this host so the booking hosts
 * share nothing, and autocapture is off: it would send clicked element text,
 * which on these pages is pilgrim names.
 *
 * Staging and production share one PostHog project (the free plan has one),
 * so `environment` is a super property on every event and recording. It is
 * registered in `loaded`, before the first pageview goes out.
 */
export function buildPosthogOptions(environment: DeployEnvironment): Partial<PostHogConfig> {
  return {
    loaded: (instance) => instance.register({ environment }),
    api_host: POSTHOG_PROXY_PATH,
    rewriteRequestPath: withoutTrailingSlash,
    ui_host: POSTHOG_UI_HOST,
    defaults: '2026-08-30',
    person_profiles: 'identified_only',
    cross_subdomain_cookie: false,
    autocapture: false,
    disable_surveys: true,
    disable_session_recording: true,
    capture_exceptions: true,
    session_recording: sessionRecordingOptions(),
    before_send: scrubPosthogEvent,
  };
}
