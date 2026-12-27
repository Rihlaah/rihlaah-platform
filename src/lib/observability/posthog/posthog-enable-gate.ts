import { privateLinkPageAt } from '@/lib/private-link/private-link-pages';

import type { DeployEnvironment } from '@/lib/observability/deploy-environment';

// Card #667: PostHog runs on staging and production builds only: the app, the
// public booking hosts and organization custom domains. On the public pages the
// visitor's consent decides what is kept (card #670). Everything else stays
// silent: no script, no request.

const RECORDED_ENVIRONMENTS: ReadonlySet<DeployEnvironment> = new Set(['prod', 'staging']);

// Card #768: the personal Hajj page behind a mailed link (`/hadj/<org>/<season>/pakket`, without the
// organization on its own domain) shows passport details and carries a token: no analytics there.
const PERSONAL_PAGE_PATH = /^\/hadj\/(?:[^/]+\/){1,2}pakket\/?$/;

// Card #819: the account pages take a password or a token from a mail.
const ACCOUNT_PAGE_PATH =
  /^\/(?:forgot-password|reset-password|activeren|e-mail-bevestigen|e-mail-herstellen|reset-app)\/?$/;

export function isPersonalHajjPage(pathname: string): boolean {
  return PERSONAL_PAGE_PATH.test(pathname);
}

// The other pages behind a mailed link show the same kind of details.
function isPersonalPage(pathname: string): boolean {
  return (
    isPersonalHajjPage(pathname) ||
    ACCOUNT_PAGE_PATH.test(pathname) ||
    privateLinkPageAt(pathname) !== null
  );
}

export interface PosthogGateFacts {
  /** NEXT_PUBLIC_POSTHOG_KEY; only set on Production and the staging Preview. */
  projectKey: string | undefined;
  hostname: string;
  environment: DeployEnvironment;
  /** `navigator.webdriver`: rihlaah-qa Playwright runs would eat the free quota. */
  isWebdriver: boolean;
  /** `location.pathname` of the page that loads. */
  pathname?: string;
}

// The host is not part of the rule. The browser cannot see
// the list of custom booking domains, and a custom domain resolves its environment from
// the Vercel build, so "environment is prod or staging" is the positive check:
// develop and preview builds, localhost and unknown builds stay off.
export function shouldEnablePosthog(facts: PosthogGateFacts): boolean {
  if (!facts.projectKey || facts.isWebdriver) {
    return false;
  }
  if (isPersonalPage(facts.pathname ?? '')) {
    return false;
  }
  return RECORDED_ENVIRONMENTS.has(facts.environment);
}
