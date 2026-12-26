import { isUuid } from '@/lib/utils/uuid';

// The pages behind a mailed link with a secret token that show or take passport details. The proxy
// keeps the token out of their address (link-redirect.ts); they load no analytics, send no referrer
// and are never indexed. The browser reads this list too: no server-only imports here.

export interface PrivateLinkPage {
  path: string;
  /** Holds "token", so that Sentry filters the value of the cookie out of its events. */
  cookiePrefix: string;
  isToken: (value: string | null | undefined) => value is string;
}

// The database makes these tokens: encode(gen_random_bytes(24), 'hex').
const DATABASE_TOKEN = /^[0-9a-f]{48}$/;

function isDatabaseToken(value: string | null | undefined): value is string {
  return typeof value === 'string' && DATABASE_TOKEN.test(value);
}

function isCompletionToken(value: string | null | undefined): value is string {
  return isDatabaseToken(value) || isUuid(value);
}

export const COMPLETE_PROFILE_LINK: PrivateLinkPage = {
  path: '/booking/complete-profile',
  cookiePrefix: 'complete_profile_token_',
  isToken: isCompletionToken,
};

export const PASSPORT_UPDATE_LINK: PrivateLinkPage = {
  path: '/pelgrim/update-passport',
  cookiePrefix: 'passport_update_token_',
  isToken: isDatabaseToken,
};

export const PRIVATE_LINK_PAGES: readonly PrivateLinkPage[] = [
  COMPLETE_PROFILE_LINK,
  PASSPORT_UPDATE_LINK,
];

/** The private page an address opens, also when it is written with a trailing slash. */
export function privateLinkPageAt(pathname: string): PrivateLinkPage | null {
  const page = PRIVATE_LINK_PAGES.find(({ path }) => pathname === path || pathname === `${path}/`);
  return page ?? null;
}
