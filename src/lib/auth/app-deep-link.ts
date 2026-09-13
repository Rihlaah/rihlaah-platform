import { isDevEnv, isDevOrStagingEnv } from '@/lib/helpers/env';

// Mirrors the flavor schemes registered in rihlaah-mobile (see
// AppConfig.redirectSchemeFor in lib/core/config/app_config.dart, and the
// ALLOWED_APP_SCHEMES allow-list in ./reset-app.ts for the reset-password
// bridge page).
const APP_SCHEME_DEV = 'com.rihlaah.app.dev';
const APP_SCHEME_STAGING = 'com.rihlaah.app.staging';
const APP_SCHEME_PROD = 'com.rihlaah.app';

/**
 * Resolves the mobile app's custom URL scheme for the environment this
 * server is currently running in, reusing the same NEXT_PUBLIC_SITE_URL /
 * NODE_ENV based detection as `isDevEnv` / `isDevOrStagingEnv`.
 */
export function resolveCurrentAppScheme(): string {
  if (isDevEnv()) {
    return APP_SCHEME_DEV;
  }
  if (isDevOrStagingEnv()) {
    return APP_SCHEME_STAGING;
  }
  return APP_SCHEME_PROD;
}

/**
 * Builds the deep link that opens the mobile app for the environment this
 * server is running in. The app only handles the `reset-callback` host
 * today (see DeepLinkHandler in rihlaah-mobile) -- it always routes to the
 * update-password screen, and on Android no other host resolves to the app
 * at all. There is currently no dedicated "open app to log in" deep-link
 * path; this reuses `reset-callback` per the card's instruction to default
 * to it, flagged for the team to confirm a purpose-built path isn't needed.
 */
export function buildAppLoginDeepLink(): string {
  return `${resolveCurrentAppScheme()}://reset-callback/`;
}
