import {
  POSTHOG_PROXY_PATH,
  withoutTrailingSlash,
} from '@/lib/observability/posthog/posthog-proxy';
import {
  type PosthogSurface,
  recordsAnonymously,
} from '@/lib/observability/posthog/posthog-surface';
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

export interface PosthogPageContext {
  surface: PosthogSurface;
  organizationSlug?: string | null;
}

const APP_CONTEXT: PosthogPageContext = { surface: 'app' };

function superProperties(environment: DeployEnvironment, context: PosthogPageContext) {
  const properties: Record<string, string> = { environment, surface: context.surface };
  if (context.organizationSlug) {
    properties.organization_slug = context.organizationSlug;
  }
  return properties;
}

/**
 * Replay and error capture only. On the app host recording waits for a
 * signed-in user (see posthog-identity.ts). The public pages (booking, Hajj)
 * record anonymous visitors from the first page view, without a consent
 * banner (card #670 adds it) and without ever identifying them. The cookie
 * stays on this host so the hosts share nothing, and autocapture is off: it would send clicked element text,
 * which on these pages is pilgrim names.
 *
 * Staging and production share one PostHog project (the free plan has one),
 * so `environment` is a super property on every event and recording. It is
 * registered in `loaded`, before the first pageview goes out.
 */
export function buildPosthogOptions(
  environment: DeployEnvironment,
  context: PosthogPageContext = APP_CONTEXT,
): Partial<PostHogConfig> {
  return {
    loaded: (instance) => instance.register(superProperties(environment, context)),
    api_host: POSTHOG_PROXY_PATH,
    rewriteRequestPath: withoutTrailingSlash,
    ui_host: POSTHOG_UI_HOST,
    defaults: '2026-08-30',
    person_profiles: 'identified_only',
    cross_subdomain_cookie: false,
    autocapture: false,
    disable_surveys: true,
    disable_session_recording: !recordsAnonymously(context.surface),
    capture_exceptions: true,
    session_recording: sessionRecordingOptions(),
    before_send: scrubPosthogEvent,
  };
}
