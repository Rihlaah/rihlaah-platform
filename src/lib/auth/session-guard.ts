import { SESSION_IDLE_NOTICE, SESSION_MAX_AGE_NOTICE } from '@/lib/auth/session-limits/limits';
import { dutchText } from '@/lib/i18n/dutch-text';

/**
 * Client helpers that keep organizer forms from silently losing work when the
 * session ends (cards #508 / #462): classify a failed session check, keep a
 * draft of the form in sessionStorage and build the login URL that brings the
 * user back to the same page.
 */

// Card #703: these constants are the Dutch text (the proxy and error objects
// without a language use them). Screens show the same lines in the active
// language through the catalog keys (namespace `auth`).
const dutchSessionText = dutchText('auth.session');

export const SESSION_EXPIRED_KEY = 'session.expired';
export const SERVER_UNREACHABLE_KEY = 'session.serverUnreachable';
export const SIGNED_OUT_OTHER_TAB_KEY = 'session.signedOutOtherTab';
export const DRAFT_RESTORED_KEY = 'session.draftRestored';

export const SESSION_EXPIRED_MESSAGE = dutchSessionText('expired');
export const SERVER_UNREACHABLE_MESSAGE = dutchSessionText('serverUnreachable');
export const SIGNED_OUT_OTHER_TAB_MESSAGE = dutchSessionText('signedOutOtherTab');
export const DRAFT_RESTORED_MESSAGE = dutchSessionText('draftRestored');

export type SessionCheckResult = 'authenticated' | 'unauthenticated' | 'unreachable';

export interface SessionLookup {
  user: unknown;
  error: unknown;
}

const SERVER_ERROR_STATUS_FLOOR = 500;
const UNAUTHORIZED_STATUS = 401;
const NETWORK_FAILURE_PATTERN = /failed to fetch|networkerror|load failed|network request failed/i;

interface ErrorLike {
  name?: string;
  status?: number;
  message?: string;
}

/** True for "could not reach the auth server" errors, false for "no session". */
export function isUnreachableError(error: unknown): boolean {
  if (!error) {
    return false;
  }
  if (error instanceof TypeError) {
    return true;
  }
  const { name, status, message } = error as ErrorLike;
  if (name === 'AuthRetryableFetchError' || status === 0) {
    return true;
  }
  if (typeof status === 'number' && status >= SERVER_ERROR_STATUS_FLOOR) {
    return true;
  }
  return typeof message === 'string' && NETWORK_FAILURE_PATTERN.test(message);
}

export function classifySessionLookup({ user, error }: SessionLookup): SessionCheckResult {
  if (isUnreachableError(error)) {
    return 'unreachable';
  }
  return user && !error ? 'authenticated' : 'unauthenticated';
}

/** Thrown by fetch wrappers when an API answered 401. */
export class UnauthorizedError extends Error {
  readonly status = UNAUTHORIZED_STATUS;
  constructor() {
    super('Unauthorized');
    this.name = 'UnauthorizedError';
  }
}

/** A fetch Response or thrown error that says "your session is gone". */
export function isUnauthorizedFailure(failure: unknown): boolean {
  if (!failure || typeof failure !== 'object') {
    return false;
  }
  const { status, message } = failure as ErrorLike;
  return (
    status === UNAUTHORIZED_STATUS ||
    (typeof message === 'string' && /^unauthori[sz]ed$/i.test(message))
  );
}

const DRAFT_KEY_PREFIX = 'draft:';
const DEFAULT_LANDING_PATH = '/dashboard';

export function draftStorageKey(pathname: string): string {
  return `${DRAFT_KEY_PREFIX}${pathname}`;
}

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function browserStorage(): DraftStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function saveDraft(
  pathname: string,
  values: unknown,
  storage: DraftStorage | null = browserStorage(),
): boolean {
  try {
    storage?.setItem(draftStorageKey(pathname), JSON.stringify(values));
    return Boolean(storage);
  } catch {
    return false;
  }
}

/** Returns the saved draft and removes it, so a draft is restored exactly once. */
export function takeDraft<T>(
  pathname: string,
  storage: DraftStorage | null = browserStorage(),
): T | null {
  try {
    const raw = storage?.getItem(draftStorageKey(pathname));
    storage?.removeItem(draftStorageKey(pathname));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function buildLoginUrl(pathname: string, reasonCode?: string): string {
  const reason = reasonCode ? `error=${encodeURIComponent(reasonCode)}&` : '';
  return `/login?${reason}next=${encodeURIComponent(pathname)}`;
}

/** Only same-site absolute paths may be used as a post-login destination. */
export function resolveSafeNextPath(candidate: string | null): string {
  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) {
    return DEFAULT_LANDING_PATH;
  }
  return candidate.includes('\\') ? DEFAULT_LANDING_PATH : candidate;
}

export const ACCOUNT_DEACTIVATED_MESSAGE = dutchSessionText('accountDeactivated');
export const WEB_ACCESS_DENIED_KEY = 'flowErrors.roleNotAllowed';
export const WEB_ACCESS_DENIED_MESSAGE = dutchText('auth')(WEB_ACCESS_DENIED_KEY);
/** `?error=` code the proxy sets when a login holds no web role (card #587). */
export const WEB_ACCESS_DENIED_NOTICE = 'web_access_denied';

const LOGIN_NOTICE_KEYS: Record<string, string> = {
  account_deactivated: 'session.accountDeactivated',
  [WEB_ACCESS_DENIED_NOTICE]: WEB_ACCESS_DENIED_KEY,
  session_expired: SESSION_EXPIRED_KEY,
  [SESSION_IDLE_NOTICE]: 'session.idleTimeout',
  [SESSION_MAX_AGE_NOTICE]: 'session.maxAge',
};

/** Catalog key (namespace `auth`) of the notice for the `?error=` code on the login URL. */
export function loginNoticeKey(code: string | null): string | null {
  return (code && LOGIN_NOTICE_KEYS[code]) || null;
}

/** Dutch notice for the `?error=` code that middleware puts on the login URL. */
export function resolveLoginNotice(code: string | null): string {
  const key = loginNoticeKey(code);
  return key ? dutchText('auth')(key) : '';
}
