import {
  type AppLinkEnvironment,
  appLinkEnvironmentForHost,
} from '@/lib/app-links/app-link-associations';

// Custom-scheme link that opens the Rihlaah app on its activation screen
// (card #656): <scheme>://activate?token=<raw token>. Universal/App Links do
// not verify on develop/staging and fail in many mail in-app browsers, so the
// /activeren page offers this as a TAPPED link (never a redirect: iOS refuses
// a custom scheme without a user gesture).

const APP_SCHEME_BY_ENVIRONMENT: Record<AppLinkEnvironment, string> = {
  production: 'com.rihlaah.app',
  staging: 'com.rihlaah.app.staging',
  development: 'com.rihlaah.app.dev',
};

const MOBILE_USER_AGENT_PATTERN = /iPhone|iPad|iPod|Android/i;

export function buildActivationAppLink(host: string, rawToken: string): string {
  const scheme = APP_SCHEME_BY_ENVIRONMENT[appLinkEnvironmentForHost(host)];
  return `${scheme}://activate?token=${encodeURIComponent(rawToken)}`;
}

/** Opens the app on its login screen (after activation, app-only users). */
export function buildAppLoginLink(host: string): string {
  return `${APP_SCHEME_BY_ENVIRONMENT[appLinkEnvironmentForHost(host)]}://login`;
}

export function isMobileUserAgent(userAgent: string): boolean {
  return MOBILE_USER_AGENT_PATTERN.test(userAgent);
}
