import { type NextRequest, NextResponse } from 'next/server';

import { PRIVATE_LINK_PARAM, privateLinkCookieName, privateLinkHandle } from './link-cookie';
import { type PrivateLinkPage, privateLinkPageAt } from './private-link-pages';

const TOKEN_PARAM = 'token';
const PAGE_METHODS = new Set(['GET', 'HEAD']);

interface MailedLink {
  page: PrivateLinkPage;
  token: string;
  handle: string;
}

/** The mailed link of a request whose address still holds the token. */
function mailedLinkOf(request: NextRequest): MailedLink | null {
  const { pathname, searchParams } = request.nextUrl;
  const page = PAGE_METHODS.has(request.method) ? privateLinkPageAt(pathname) : null;
  const token = searchParams.get(TOKEN_PARAM);
  return page?.isToken(token) ? { page, token, handle: privateLinkHandle(token) } : null;
}

// The Host header names the host the visitor is on (app, booking host or custom domain);
// nextUrl.hostname can be normalized by the platform.
function addressWithHandle(request: NextRequest, { page, handle }: MailedLink): URL {
  const { protocol, host, search } = request.nextUrl;
  const visitorHost = request.headers.get('host') ?? host;
  const url = new URL(`${page.path}${search}`, `${protocol}//${visitorHost}`);
  url.searchParams.delete(TOKEN_PARAM);
  url.searchParams.set(PRIVATE_LINK_PARAM, handle);
  return url;
}

/**
 * The answer to a mailed link: the same page without the token in its address, and the token in a
 * session cookie that only this page receives. Null for every other request.
 */
export function privateLinkRedirect(request: NextRequest): NextResponse | null {
  const link = mailedLinkOf(request);
  if (!link) {
    return null;
  }
  const response = NextResponse.redirect(addressWithHandle(request, link));
  response.cookies.set(privateLinkCookieName(link.page, link.handle), link.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
    path: link.page.path,
  });
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
