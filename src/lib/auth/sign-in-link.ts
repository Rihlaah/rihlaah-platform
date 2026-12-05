/**
 * Where "Naar inloggen" on the reset page goes. The reset page is shared by
 * every app, so the backend names the app the login signs in to
 * (`sign_in_client`, reset-password function). An admin cannot sign in on this
 * platform, so an admin goes to the admin app's login; every other answer,
 * including a missing one from an older backend, keeps this app's /login.
 */

export type SignInClient = 'admin' | 'platform' | 'app';

const PLATFORM_LOGIN_PATH = '/login';
const SIGN_IN_CLIENTS: readonly string[] = ['admin', 'platform', 'app'];

export function toSignInClient(value: unknown): SignInClient | null {
  return typeof value === 'string' && SIGN_IN_CLIENTS.includes(value)
    ? (value as SignInClient)
    : null;
}

function adminLoginUrl(adminAppUrl: string | undefined): string {
  const trimmedUrl = adminAppUrl?.trim().replace(/\/+$/, '');
  return trimmedUrl ? `${trimmedUrl}/login` : PLATFORM_LOGIN_PATH;
}

export function signInLinkFor(
  signInClient: SignInClient | null | undefined,
  adminAppUrl: string | undefined,
): string {
  return signInClient === 'admin' ? adminLoginUrl(adminAppUrl) : PLATFORM_LOGIN_PATH;
}
