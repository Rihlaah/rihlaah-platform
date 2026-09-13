const ALLOWED_APP_SCHEMES = new Set([
  'com.rihlaah.app',
  'com.rihlaah.app.dev',
  'com.rihlaah.app.staging',
]);
const DEFAULT_APP_SCHEME = 'com.rihlaah.app';

/**
 * Resolves the mobile-app URL scheme from the bridge page's `?scheme=` query
 * parameter. Only the known flavor schemes are accepted; anything else falls
 * back to the production scheme so a tampered query cannot make the page
 * hand tokens to an arbitrary app.
 */
export function resolveAppScheme(rawScheme: string | null): string {
  return rawScheme && ALLOWED_APP_SCHEMES.has(rawScheme) ? rawScheme : DEFAULT_APP_SCHEME;
}

/**
 * Extracts the GoTrue error code from a redirect hash fragment such as
 * "#error=access_denied&error_code=otp_expired&error_description=...".
 * Returns null when the fragment carries no error.
 */
export function parseRecoveryErrorCode(hash: string): string | null {
  if (!hash) {
    return null;
  }

  const normalizedHash = hash.startsWith('#') ? hash.substring(1) : hash;
  const params = new URLSearchParams(normalizedHash);

  return params.get('error_code') ?? params.get('error');
}

/**
 * Builds the deep link that opens the mobile app's reset screen, forwarding
 * the recovery-token fragment untouched. The app listens on
 * `<scheme>://reset-callback/` (see DeepLinkHandler in rihlaah-mobile).
 */
export function buildAppResetUrl(scheme: string, hash: string): string {
  const normalizedHash = hash.startsWith('#') ? hash : `#${hash}`;
  return `${scheme}://reset-callback/${normalizedHash}`;
}
