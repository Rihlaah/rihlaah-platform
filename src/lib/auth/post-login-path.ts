// Where to send the user after logging in when the middleware redirected them
// to `/login?next=<path>`. Only same-origin absolute paths are honoured, so
// the parameter can never become an open redirect.

export const DEFAULT_POST_LOGIN_PATH = '/dashboard';
export const POST_LOGIN_QUERY_PARAM = 'next';

export function resolvePostLoginPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
    return DEFAULT_POST_LOGIN_PATH;
  }
  return next;
}

// Callbacks that third parties send the browser to with a one-shot query
// string. Without a session they continue after login instead of answering
// raw JSON.
const BROWSER_CALLBACK_PATHS = [
  '/api/organizer/mollie-connect/callback',
  '/api/organizer/stripe-connect/authorize',
];

export function isBrowserCallbackPath(pathname: string, method: string): boolean {
  return method === 'GET' && BROWSER_CALLBACK_PATHS.includes(pathname);
}
