import { type NextRequest, NextResponse } from 'next/server';

import {
  COMPLETE_PROFILE_LINK_PARAM,
  COMPLETE_PROFILE_PATH,
  completeProfileCookieName,
  completeProfileHandle,
} from '@/lib/complete-profile/link-cookie';
import { isUuid } from '@/lib/utils/uuid';

const TOKEN_PARAM = 'token';
const PAGE_METHODS = new Set(['GET', 'HEAD']);
const PAGE_PATHS = new Set([COMPLETE_PROFILE_PATH, `${COMPLETE_PROFILE_PATH}/`]);

/** The token of a mailed link that still stands in the address of the page. */
function tokenInAddress(request: NextRequest): string | null {
  const { pathname, searchParams } = request.nextUrl;
  if (!PAGE_METHODS.has(request.method) || !PAGE_PATHS.has(pathname)) {
    return null;
  }
  const token = searchParams.get(TOKEN_PARAM);
  return isUuid(token) ? token : null;
}

// The Host header names the host the visitor is on (app, booking host or custom domain);
// nextUrl.hostname can be normalized by the platform.
function addressWithHandle(request: NextRequest, handle: string): URL {
  const { protocol, host, search } = request.nextUrl;
  const visitorHost = request.headers.get('host') ?? host;
  const url = new URL(`${COMPLETE_PROFILE_PATH}${search}`, `${protocol}//${visitorHost}`);
  url.searchParams.delete(TOKEN_PARAM);
  url.searchParams.set(COMPLETE_PROFILE_LINK_PARAM, handle);
  return url;
}

/**
 * The answer to a mailed link: the same page without the token in its address, and the token in a
 * session cookie that only this page receives. Null for every other request.
 */
export function completeProfileLinkRedirect(request: NextRequest): NextResponse | null {
  const token = tokenInAddress(request);
  if (!token) {
    return null;
  }
  const handle = completeProfileHandle(token);
  const response = NextResponse.redirect(addressWithHandle(request, handle));
  response.cookies.set(completeProfileCookieName(handle), token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
    path: COMPLETE_PROFILE_PATH,
  });
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
