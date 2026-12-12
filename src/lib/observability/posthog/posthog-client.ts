import posthog from 'posthog-js';

import {
  type DeployEnvironment,
  resolveDeployEnvironment,
} from '@/lib/observability/deploy-environment';
import { shouldEnablePosthog } from '@/lib/observability/posthog/posthog-enable-gate';
import { buildPosthogOptions } from '@/lib/observability/posthog/posthog-options';

// Card #667: the browser bootstrap, called once from instrumentation-client.ts.
// Without the key, on a booking host, outside staging/prod or under webdriver
// nothing is initialised, so posthog-js loads no script and sends nothing.

// A Sentry link opens the replay a little before the error, to show the cause.
const REPLAY_LOOK_BACK_SECONDS = 30;

let active = false;

export interface BrowserFacts {
  hostname: string;
  isWebdriver: boolean;
}

function currentBrowserFacts(): BrowserFacts {
  return { hostname: window.location.hostname, isWebdriver: navigator.webdriver === true };
}

/** The deployment of this page: its host first, then the Vercel build. */
export function browserDeployEnvironment(
  hostname: string = window.location.hostname,
): DeployEnvironment {
  return resolveDeployEnvironment({
    hostname,
    vercelEnv: process.env.NEXT_PUBLIC_VERCEL_ENV,
    gitBranch: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_REF,
  });
}

export function initPosthog(browser: BrowserFacts = currentBrowserFacts()): boolean {
  const projectKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const environment = browserDeployEnvironment(browser.hostname);
  const enabled = shouldEnablePosthog({ projectKey, environment, ...browser });
  if (!enabled || !projectKey) {
    return false;
  }
  posthog.init(projectKey, buildPosthogOptions(environment));
  active = true;
  return true;
}

export function isPosthogActive(): boolean {
  return active;
}

/** The replay of this session at this moment, or null when none runs. */
export function currentPosthogReplayUrl(): string | null {
  if (!active) {
    return null;
  }
  const replayUrl = posthog.get_session_replay_url({
    withTimestamp: true,
    timestampLookBack: REPLAY_LOOK_BACK_SECONDS,
  });
  return replayUrl || null;
}
