import { isBookingHost } from '@/lib/utils/booking-domain-utils';

import type { DeployEnvironment } from '@/lib/observability/deploy-environment';

// Card #667: PostHog only runs for the logged-in web app on staging and
// production. Everything else stays silent: no script, no request.

const APP_APEX_HOST = 'app.rihlaah.com';
const RECORDED_ENVIRONMENTS: ReadonlySet<DeployEnvironment> = new Set(['prod', 'staging']);

export interface PosthogGateFacts {
  /** NEXT_PUBLIC_POSTHOG_KEY; only set on Production and the staging Preview. */
  projectKey: string | undefined;
  hostname: string;
  environment: DeployEnvironment;
  /** `navigator.webdriver`: rihlaah-qa Playwright runs would eat the free quota. */
  isWebdriver: boolean;
}

// A positive check: the browser cannot see BOOKING_CUSTOM_DOMAINS, so an
// organization's own domain is only excluded by not being an app host.
function isAppHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === APP_APEX_HOST || host.endsWith(`.${APP_APEX_HOST}`);
}

// Booking hosts (book.rihlaah.com and custom domains) wait for the consent
// banner of card #670.
export function shouldEnablePosthog(facts: PosthogGateFacts): boolean {
  if (!facts.projectKey || facts.isWebdriver) {
    return false;
  }
  if (isBookingHost(facts.hostname) || !isAppHost(facts.hostname)) {
    return false;
  }
  return RECORDED_ENVIRONMENTS.has(facts.environment);
}
