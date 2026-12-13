import type { DeployEnvironment } from '@/lib/observability/deploy-environment';

// Card #667: PostHog runs on staging and production builds only: the app, the
// public booking hosts and organization custom domains, without a consent
// banner (card #670 adds the banner). Everything else stays silent: no script,
// no request.

const RECORDED_ENVIRONMENTS: ReadonlySet<DeployEnvironment> = new Set(['prod', 'staging']);

export interface PosthogGateFacts {
  /** NEXT_PUBLIC_POSTHOG_KEY; only set on Production and the staging Preview. */
  projectKey: string | undefined;
  hostname: string;
  environment: DeployEnvironment;
  /** `navigator.webdriver`: rihlaah-qa Playwright runs would eat the free quota. */
  isWebdriver: boolean;
}

// The host is not part of the rule. The browser cannot see
// BOOKING_CUSTOM_DOMAINS, and a custom domain resolves its environment from
// the Vercel build, so "environment is prod or staging" is the positive check:
// develop and preview builds, localhost and unknown builds stay off.
export function shouldEnablePosthog(facts: PosthogGateFacts): boolean {
  if (!facts.projectKey || facts.isWebdriver) {
    return false;
  }
  return RECORDED_ENVIRONMENTS.has(facts.environment);
}
