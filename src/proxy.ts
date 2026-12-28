import { type NextFetchEvent, type NextRequest, NextResponse } from 'next/server';

import { createServerClient } from '@supabase/ssr';

import { fetchActingOrgId } from '@/lib/auth/acting-org';
import { isBearerOfOtherLogin } from '@/lib/auth/bearer-login';
import { isPlatformLoginRow, type LoginAppRow } from '@/lib/auth/login-app';
import {
  ADMIN_ORG_PICKER_PATH,
  holdsWebRole,
  isAnalyticsOnlyAccount,
  isAnalyticsOnlyPath,
  MARKETER_HOME_PATH,
  type PlatformAccessDenialReason,
  resolvePlatformAccess,
} from '@/lib/auth/platform-access';
import { isBrowserCallbackPath, POST_LOGIN_QUERY_PARAM } from '@/lib/auth/post-login-path';
import { isUnreachableError, WEB_ACCESS_DENIED_NOTICE } from '@/lib/auth/session-guard';
import { LAST_ACTIVITY_COOKIE } from '@/lib/auth/session-limits/activity-cookie';
import { SESSION_IDLE_NOTICE, SESSION_MAX_AGE_NOTICE } from '@/lib/auth/session-limits/limits';
import { isLimitedRequest, isPageNavigation } from '@/lib/auth/session-limits/request-kind';
import { verdictOfRequest } from '@/lib/auth/session-limits/request-verdict';
import {
  deleteLastActivityCookie,
  writeLastActivityCookie,
} from '@/lib/auth/session-limits/response-cookies';
import { htmlLanguageAttributes, proxyLocaleOf, proxyTranslator } from '@/lib/i18n/proxy-messages';
import {
  PUBLIC_PAGE_CONTEXT_HEADER,
  type PublicPageContext,
  publicPageContextOf,
  publicPageContextOfReferer,
  serializePublicPageContext,
} from '@/lib/i18n/public-page-context';
import {
  isPosthogProxyPath,
  posthogProxyRequestHeaders,
} from '@/lib/observability/posthog/posthog-proxy';
import { privateLinkRedirect } from '@/lib/private-link/link-redirect';
import { buildContentSecurityPolicy, createCspNonce } from '@/lib/security/content-security-policy';
import {
  type CrossSiteRequestFacts,
  decideCrossSiteRequest,
  hasSessionCookie,
  requestHostOf,
} from '@/lib/security/cross-site-request';
import {
  ensureBookingDomainsLoaded,
  hasBookingDomainList,
  type KeepAlive,
} from '@/lib/services/booking/booking-domain-loader';
import {
  BOOKING_ORG_SLUG_HEADER,
  bookingOrgSlugFromPath,
} from '@/lib/services/booking/booking-org-slug-header';
import { bookingHostAction, isBookingHost, isOwnHost } from '@/lib/utils/booking-domain-utils';

import type { SupabaseClient } from '@supabase/supabase-js';

const INTERNAL_PREFIXES = ['/api/internal', '/api/webhooks', '/api/cron'];

const PUBLIC_PATHS = [
  '/login',
  '/register',
  '/api/public',
  '/api/auth',
  '/api/health',
  '/auth',
  '/booking',
  '/book',
  // Card #683: the public Hajj information pages.
  '/hadj',
  '/pelgrim/update-passport',
  '/pay',
  '/api/booking',
  // Card #756: the server-to-server site API. Its routes check the secret
  // site key themselves and never read a session. The trailing slash keeps a
  // look-alike path such as /api/sitesettings behind the session check.
  '/api/sites/',
  '/_next',
  '/favicon.ico',
  '/forgot-password',
  '/reset-password',
  '/reset-app',
  // Card #822: the button of the app mails.
  '/open-app',
  // Card #618: the activation page and the app-link files (iOS/Android fetch
  // them without a session; a redirect to /login breaks the association).
  '/activeren',
  // Card #587: the mailed e-mail change links (confirm, and undo).
  '/e-mail-bevestigen',
  '/e-mail-herstellen',
  '/.well-known',
];

// Card #281: where an admin starts/ends its org grant (picker + its API).
const ADMIN_ORG_SESSION_API = '/api/admin-org-session';
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const READ_ONLY_METHODS = new Set(['GET', 'HEAD']);

// Where an unknown booking-host path is served from: the /book index, which
// renders the branded "page not found" screen with a link to rihlaah.com.
const BOOKING_NOT_FOUND_PATH = '/book';

function isInternalRoute(pathname: string): boolean {
  return INTERNAL_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname.startsWith(path));
}

// Booking hosts (book.rihlaah.com and friends) serve the public booking flow
// with the branded URL left in the address bar. The host header is the source
// of truth — nextUrl.hostname can be normalized by the platform.
function urlOnHost(request: NextRequest, host: string, pathname: string) {
  const url = request.nextUrl.clone();
  url.host = host;
  url.pathname = pathname;
  return url;
}

// not-found.tsx gets no route params, so the organization slug of the booking
// path travels as a request header (card #431).
function forwardBookingOrgSlug(request: NextRequest, pathname: string) {
  const organizationSlug = bookingOrgSlugFromPath(pathname);
  if (organizationSlug) {
    request.headers.set(BOOKING_ORG_SLUG_HEADER, organizationSlug);
  } else {
    request.headers.delete(BOOKING_ORG_SLUG_HEADER);
  }
}

// Card #703: the organisation context of a public page, for the request
// locale (custom templates stay Dutch). Always set or removed here, so a
// browser cannot send its own.
function publicPageContextOfRequest(request: NextRequest, url: URL): PublicPageContext | null {
  const readCookie = (name: string) => request.cookies.get(name)?.value;
  const pageContext = publicPageContextOf(url.pathname, url.searchParams, readCookie);
  if (pageContext || !isApiRoute(url.pathname)) {
    return pageContext;
  }
  // An API call carries no page: the page that made it names the organisation.
  return publicPageContextOfReferer(request.headers.get('referer'), request.headers.get('host'));
}

function forwardPublicPageContext(request: NextRequest, url: URL) {
  const context = publicPageContextOfRequest(request, url);
  if (context) {
    request.headers.set(PUBLIC_PAGE_CONTEXT_HEADER, serializePublicPageContext(context));
  } else {
    request.headers.delete(PUBLIC_PAGE_CONTEXT_HEADER);
  }
}

function bookingRewrite(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  forwardBookingOrgSlug(request, pathname);
  forwardPublicPageContext(request, url);
  return NextResponse.rewrite(url, { request: { headers: request.headers } });
}

function isApiRoute(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/');
}

function emptyNotFound() {
  return new NextResponse(null, { status: 404 });
}

// An unknown path never leaves the booking host: leaking the app hostname is
// the one thing the branded domain exists to avoid. Visitors get the branded
// 404 page; API callers get a bodiless 404 rather than a page of HTML.
function bookingNotFoundPage(request: NextRequest) {
  if (isApiRoute(request.nextUrl.pathname)) {
    return emptyNotFound();
  }

  const url = request.nextUrl.clone();
  url.pathname = BOOKING_NOT_FOUND_PATH;
  url.search = '';
  return NextResponse.rewrite(url, { status: 404 });
}

function handleBookingHost(request: NextRequest, host: string) {
  const action = bookingHostAction(request.nextUrl.pathname, host);

  if (action.kind === 'rewrite') {
    return bookingRewrite(request, action.path);
  }
  if (action.kind === 'redirect') {
    return NextResponse.redirect(urlOnHost(request, host, action.path), 308);
  }
  if (action.kind === 'not-found-page') {
    return bookingNotFoundPage(request);
  }
  if (action.kind === 'not-found') {
    return emptyNotFound();
  }
  return NextResponse.next({ request: { headers: request.headers } });
}

function crossSiteFactsOf(request: NextRequest): CrossSiteRequestFacts {
  const { headers } = request;
  return {
    method: request.method,
    pathname: request.nextUrl.pathname,
    origin: headers.get('origin'),
    secFetchSite: headers.get('sec-fetch-site'),
    requestHost: requestHostOf(headers.get('x-forwarded-host'), headers.get('host')),
    hasSessionCookie: hasSessionCookie(request.cookies.getAll().map((cookie) => cookie.name)),
  };
}

// Card #587 (M3): a state-changing API call that rides on the session cookie
// must come from this host. Answered before the session is even read.
function refuseCrossSiteRequest(request: NextRequest): NextResponse | null {
  const decision = decideCrossSiteRequest(crossSiteFactsOf(request));
  if (decision.allowed) {
    return null;
  }
  const translate = proxyTranslator(proxyLocaleOf(request), 'common.server.proxy');
  const body = { code: decision.code, error: translate('refused') };
  return NextResponse.json(body, { status: 403 });
}

function createLoginRedirect(request: NextRequest, params?: Record<string, string>) {
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  if (params) {
    Object.entries(params).forEach(([key, val]) => url.searchParams.set(key, val));
  }
  return NextResponse.redirect(url);
}

function handleAuthServerUnreachable(request: NextRequest) {
  const headers = { 'Retry-After': '5' };
  const locale = proxyLocaleOf(request);
  const message = proxyTranslator(locale, 'auth.session')('serverUnreachable');
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json(
      { code: 'SERVER_UNREACHABLE', error: message },
      { status: 503, headers },
    );
  }
  const translate = proxyTranslator(locale, 'common.server.proxy');
  const page = `<!doctype html><html ${htmlLanguageAttributes(locale)}><head><meta charset="utf-8"><title>${translate('unreachableTitle')}</title></head><body><p>${message}</p><p><a href="${request.nextUrl.pathname}">${translate('retry')}</a></p></body></html>`;
  return new NextResponse(page, {
    status: 503,
    headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
  });
}

// A Mollie/Stripe redirect that arrives without a session: go to the login
// and land on Mijn organisatie afterwards, with the reason the connect failed.
// The one-shot `code`/`state` of the provider are dropped, not forwarded.
function createCallbackLoginRedirect(request: NextRequest) {
  const isMollie = request.nextUrl.pathname.includes('/mollie-connect/');
  const failure = isMollie ? 'mollie=error&reason=user' : 'stripe_error=session';
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  url.searchParams.set(
    POST_LOGIN_QUERY_PARAM,
    `/dashboard/organisator/mijn-organisatie?${failure}`,
  );
  return NextResponse.redirect(url);
}

function handleUnauthenticated(request: NextRequest) {
  if (isBrowserCallbackPath(request.nextUrl.pathname, request.method)) {
    return createCallbackLoginRedirect(request);
  }
  if (request.nextUrl.pathname.startsWith('/api/')) {
    const error = proxyTranslator(proxyLocaleOf(request), 'auth.session')('expired');
    return NextResponse.json({ code: 'SESSION_EXPIRED', error }, { status: 401 });
  }
  return createLoginRedirect(request, { next: request.nextUrl.pathname });
}

function normalizeRoleField(role: string | string[] | null): string[] {
  if (Array.isArray(role)) {
    return role;
  }
  if (role) {
    return [role];
  }
  return [];
}

interface AccountRoleRow extends LoginAppRow {
  role: string | string[] | null;
  status: string | null;
}

/** Roles over all of the login's rows, and over its active rows only. */
interface AccountRoles {
  all: string[];
  active: string[];
}

function rolesOf(rows: AccountRoleRow[]): string[] {
  return rows.flatMap((row) => normalizeRoleField(row.role)).filter(Boolean);
}

// Card #587 (F14): null when the query fails, so the caller fails closed
// instead of reading "no roles" as "nothing to check".
async function fetchAccountRoles(
  supabase: SupabaseClient,
  authUserId: string,
): Promise<AccountRoles | null> {
  const { data, error } = await supabase
    .from('users')
    .select('role, status, login_app_id')
    .eq('auth_user_id', authUserId);
  if (error || !data) {
    console.error('[proxy] account roles query failed:', error?.code ?? 'no data');
    return null;
  }
  // Card #817: the login of a company's own app has no role on the platform.
  const rows = (data as AccountRoleRow[]).filter(isPlatformLoginRow);
  return { all: rolesOf(rows), active: rolesOf(rows.filter((row) => row.status === 'active')) };
}

// The Supabase client writes refreshed (or, after signOut, cleared) auth
// cookies onto responseRef.current. A freshly built redirect/JSON response
// would drop them, so carry them over.
function withSessionCookies(response: NextResponse, sessionResponse: NextResponse) {
  sessionResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  return response;
}

interface PlatformAccessDenial {
  request: NextRequest;
  supabase: SupabaseClient;
  responseRef: { current: NextResponse };
  reason: PlatformAccessDenialReason;
}

// API callers get a plain 403. Page visitors are signed out and sent to
// /login, which explains the reason (no denial reason exists since #281).
async function handlePlatformAccessDenied({
  request,
  supabase,
  responseRef,
  reason,
}: PlatformAccessDenial) {
  if (isApiRoute(request.nextUrl.pathname)) {
    return withSessionCookies(
      NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
      responseRef.current,
    );
  }
  await supabase.auth.signOut();
  return withSessionCookies(createLoginRedirect(request, { error: reason }), responseRef.current);
}

function isPathOrSubPath(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

function isAdminOrgSessionApi(pathname: string): boolean {
  return isPathOrSubPath(pathname, ADMIN_ORG_SESSION_API);
}

function createPathRedirect(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = '';
  return NextResponse.redirect(url);
}

interface AuthenticatedRequest {
  request: NextRequest;
  supabase: SupabaseClient;
  responseRef: { current: NextResponse };
}

// An admin without an org grant may only reach the picker and its API; other
// pages go to the picker, other API calls get a 403 naming the reason.
function handleAdminWithoutGrant({ request, responseRef }: AuthenticatedRequest) {
  const { pathname } = request.nextUrl;
  if (isPathOrSubPath(pathname, ADMIN_ORG_PICKER_PATH) || isAdminOrgSessionApi(pathname)) {
    return responseRef.current;
  }
  if (isApiRoute(pathname)) {
    const forbidden = { error: 'Forbidden', reason: 'org-grant-required' };
    return withSessionCookies(NextResponse.json(forbidden, { status: 403 }), responseRef.current);
  }
  return withSessionCookies(
    createPathRedirect(request, ADMIN_ORG_PICKER_PATH),
    responseRef.current,
  );
}

function isAuditedMutation(request: NextRequest): boolean {
  return MUTATING_METHODS.has(request.method) && !isAdminOrgSessionApi(request.nextUrl.pathname);
}

// Audit trail of what an admin changes while acting for an org. A failed
// audit write is logged but never blocks the request.
async function logAdminMutation({ request, supabase }: AuthenticatedRequest): Promise<void> {
  if (!isAuditedMutation(request)) {
    return;
  }
  const event = { p_method: request.method, p_path: request.nextUrl.pathname, p_status: null };
  try {
    const { error } = await supabase.rpc('log_admin_org_session_event', event);
    if (error) {
      console.error('[middleware] admin org session audit failed:', error.code);
    }
  } catch (auditError) {
    console.error('[middleware] admin org session audit threw:', auditError);
  }
}

async function handleAdminRequest(context: AuthenticatedRequest): Promise<NextResponse> {
  const actingOrgId = await fetchActingOrgId(context.supabase);
  if (!actingOrgId) {
    return handleAdminWithoutGrant(context);
  }
  await logAdminMutation(context);
  return context.responseRef.current;
}

// Card #186: a marketer only reads the analytics page. Its data comes straight
// from Supabase (RLS + get_booking_analytics_* RPCs), so every API route, page
// POST and server action is refused and every other page goes to analytics.
function isReadOnlyPageRequest(request: NextRequest): boolean {
  return READ_ONLY_METHODS.has(request.method) && !request.headers.has('next-action');
}

function handleAnalyticsOnlyRequest({ request, responseRef }: AuthenticatedRequest) {
  const { pathname } = request.nextUrl;
  if (isApiRoute(pathname) || !isReadOnlyPageRequest(request)) {
    const forbidden = { error: 'Forbidden', reason: 'analytics-only' };
    return withSessionCookies(NextResponse.json(forbidden, { status: 403 }), responseRef.current);
  }
  if (isAnalyticsOnlyPath(pathname)) {
    return responseRef.current;
  }
  return withSessionCookies(createPathRedirect(request, MARKETER_HOME_PATH), responseRef.current);
}

// Fail closed (card #587): when the account checks cannot be answered, the
// request stops with the same 503 as an unreachable auth server. Refreshed
// session cookies still go back, so a rotated refresh token is not lost.
function handleAccountCheckFailed({ request, responseRef }: AuthenticatedRequest) {
  return withSessionCookies(handleAuthServerUnreachable(request), responseRef.current);
}

// Card #587 (F14): a guide-only or pilgrim-only login. API callers get a 403;
// page visitors are signed out on this device only (their app session stays)
// and see the login form's own "use the mobile app" message.
async function handleNoWebRole({ request, supabase, responseRef }: AuthenticatedRequest) {
  if (isApiRoute(request.nextUrl.pathname)) {
    const translate = proxyTranslator(proxyLocaleOf(request), 'common.server.proxy');
    const body = { code: 'WEB_ACCESS_DENIED', error: translate('noAccess') };
    return withSessionCookies(NextResponse.json(body, { status: 403 }), responseRef.current);
  }
  await supabase.auth.signOut({ scope: 'local' });
  const redirect = createLoginRedirect(request, { error: WEB_ACCESS_DENIED_NOTICE });
  return withSessionCookies(redirect, responseRef.current);
}

async function routeAuthenticatedAccount(
  context: AuthenticatedRequest,
  authUserId: string,
): Promise<NextResponse> {
  const roles = await fetchAccountRoles(context.supabase, authUserId);
  if (!roles) {
    return handleAccountCheckFailed(context);
  }
  if (!holdsWebRole(roles.active)) {
    return handleNoWebRole(context);
  }
  return routeByPlatformAccess(context, roles.all);
}

async function routeByPlatformAccess(
  context: AuthenticatedRequest,
  roles: string[],
): Promise<NextResponse> {
  const { request, supabase, responseRef } = context;
  const access = resolvePlatformAccess(roles);
  if (!access.allowed) {
    return handlePlatformAccessDenied({ request, supabase, responseRef, reason: access.reason });
  }
  if (access.requiresOrgGrant) {
    return handleAdminRequest(context);
  }
  if (isAnalyticsOnlyAccount(roles)) {
    return handleAnalyticsOnlyRequest(context);
  }
  if (isPathOrSubPath(request.nextUrl.pathname, ADMIN_ORG_PICKER_PATH)) {
    return withSessionCookies(createPathRedirect(request, '/dashboard'), responseRef.current);
  }
  return responseRef.current;
}

function createSupabaseMiddlewareClient(
  request: NextRequest,
  responseRef: { current: NextResponse },
) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value); // nosemgrep: cookies-default-koa — Supabase SSR pattern
          });
          responseRef.current = NextResponse.next({ request: { headers: request.headers } });
          cookiesToSet.forEach(({ name, value, options }) => {
            responseRef.current.cookies.set(name, value, options);
          });
        },
      },
    },
  );
}

// Browser cookie sessions end after the idle limit or the absolute limit
// (session-limits/limits.ts). A prefetch or a Bearer-token call is never
// signed out; an API call gets the same 401 as a missing session.
async function accessTokenOf(supabase: SupabaseClient): Promise<string | undefined> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token;
}

async function handleSessionLimitExceeded(
  { request, supabase, responseRef }: AuthenticatedRequest,
  verdict: 'idle' | 'expired',
): Promise<NextResponse> {
  await supabase.auth.signOut({ scope: 'local' });
  const { pathname } = request.nextUrl;
  const redirect = () =>
    createLoginRedirect(request, {
      error: verdict === 'idle' ? SESSION_IDLE_NOTICE : SESSION_MAX_AGE_NOTICE,
      next: pathname,
    });
  const response = isApiRoute(pathname) ? handleUnauthenticated(request) : redirect();
  deleteLastActivityCookie(withSessionCookies(response, responseRef.current));
  return response;
}

async function enforceSessionLimits(context: AuthenticatedRequest): Promise<NextResponse | null> {
  const { request, supabase, responseRef } = context;
  const facts = {
    method: request.method,
    pathname: request.nextUrl.pathname,
    headers: request.headers,
  };
  if (!isLimitedRequest(facts)) {
    return null;
  }
  const now = Date.now();
  const verdict = verdictOfRequest({
    accessToken: await accessTokenOf(supabase),
    lastActivityCookie: request.cookies.get(LAST_ACTIVITY_COOKIE)?.value,
    now,
  });
  if (verdict !== 'ok') {
    return handleSessionLimitExceeded(context, verdict);
  }
  if (isPageNavigation(facts)) {
    writeLastActivityCookie(responseRef.current, {
      now,
      secure: request.nextUrl.protocol === 'https:',
    });
  }
  return null;
}

// Whoever reaches the login page starts a new session: the activity cookie of
// an earlier one must not sign them out again right after signing in.
function startFreshActivityOnLogin(request: NextRequest, response: NextResponse): NextResponse {
  if (isPathOrSubPath(request.nextUrl.pathname, '/login')) {
    deleteLastActivityCookie(response);
  }
  return response;
}

async function routeRequest(request: NextRequest): Promise<NextResponse> {
  const host = request.headers.get('host') ?? '';
  if (isBookingHost(host)) {
    return handleBookingHost(request, host);
  }

  if (isInternalRoute(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const crossSiteRefusal = refuseCrossSiteRequest(request);
  if (crossSiteRefusal) {
    return crossSiteRefusal;
  }

  const responseRef = { current: NextResponse.next({ request: { headers: request.headers } }) };
  const supabase = createSupabaseMiddlewareClient(request, responseRef);

  if (isPublicRoute(request.nextUrl.pathname)) {
    return startFreshActivityOnLogin(request, responseRef.current);
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (!user && isUnreachableError(authError)) {
    return handleAuthServerUnreachable(request);
  }
  if (!user) {
    return handleUnauthenticated(request);
  }

  return routeSession({ request, supabase, responseRef }, user.id);
}

async function routeSession(context: AuthenticatedRequest, userId: string): Promise<NextResponse> {
  const { request, responseRef } = context;
  if (isBearerOfOtherLogin(request.headers.get('authorization'), userId)) {
    return withSessionCookies(handleUnauthenticated(request), responseRef.current);
  }
  const limitResponse = await enforceSessionLimits(context);
  return limitResponse ?? routeSignedInUser(context, userId);
}

type ActiveCheck = 'active' | 'inactive' | 'unknown';

// Only an explicit boolean counts; an RPC error or an odd answer is unknown.
async function checkAccountActive(supabase: SupabaseClient, userId: string): Promise<ActiveCheck> {
  const { data, error } = await supabase.rpc('is_user_active', { p_user_id: userId });
  if (error || typeof data !== 'boolean') {
    console.error('[proxy] is_user_active failed:', error?.code ?? typeof data);
    return 'unknown';
  }
  return data ? 'active' : 'inactive';
}

async function handleDeactivatedAccount({ request, supabase, responseRef }: AuthenticatedRequest) {
  await supabase.auth.signOut();
  responseRef.current.cookies.delete('sb-access-token');
  responseRef.current.cookies.delete('sb-refresh-token');
  return createLoginRedirect(request, { error: 'account_deactivated' });
}

async function routeSignedInUser(
  context: AuthenticatedRequest,
  userId: string,
): Promise<NextResponse> {
  const activeCheck = await checkAccountActive(context.supabase, userId);
  if (activeCheck === 'unknown') {
    return handleAccountCheckFailed(context);
  }
  if (activeCheck === 'inactive') {
    return handleDeactivatedAccount(context);
  }
  return routeAuthenticatedAccount(context, userId);
}

// Card #667: /ingest/* is the same-origin PostHog proxy on every host (app,
// booking hosts, custom domains); the rewrite in next.config.ts forwards it.
// No session, no CSP, no redirect, and without the cookies.
function isPosthogProxyRequest(request: NextRequest): boolean {
  return isPosthogProxyPath(request.nextUrl.pathname);
}

function passPosthogProxyRequest(request: NextRequest): NextResponse {
  return NextResponse.next({ request: { headers: posthogProxyRequestHeaders(request.headers) } });
}

// Card #807: an instance that never read the booking domains cannot tell a client's domain
// from any other, and must not show the app (login, dashboard) on it.
function isHostUndecidable(request: NextRequest): boolean {
  const host = request.headers.get('host');
  return !hasBookingDomainList() && !isOwnHost(host) && !isBookingHost(host);
}

function temporarilyUnavailable(): NextResponse {
  return new NextResponse('Service temporarily unavailable', {
    status: 503,
    headers: { 'Retry-After': '5', 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

function keepAliveOf(event: NextFetchEvent | undefined): KeepAlive | undefined {
  return event && ((task) => event.waitUntil(task));
}

export async function proxy(request: NextRequest, event?: NextFetchEvent) {
  if (isPosthogProxyRequest(request)) {
    return passPosthogProxyRequest(request);
  }

  const linkRedirect = privateLinkRedirect(request);
  if (linkRedirect) {
    return linkRedirect;
  }

  // Card #807: the booking host checks below are synchronous.
  await ensureBookingDomainsLoaded(keepAliveOf(event));
  if (isHostUndecidable(request)) {
    return temporarilyUnavailable();
  }

  const nonce = createCspNonce();
  const contentSecurityPolicy = buildContentSecurityPolicy(nonce);

  // Set before routing: every NextResponse.next({ request }) below forwards
  // these headers, and Next.js reads the nonce off the request while server
  // rendering to stamp it onto the inline scripts it emits.
  forwardBookingOrgSlug(request, request.nextUrl.pathname);
  forwardPublicPageContext(request, request.nextUrl);
  request.headers.set('x-nonce', nonce);
  request.headers.set('Content-Security-Policy', contentSecurityPolicy);

  const response = await routeRequest(request);
  response.headers.set('Content-Security-Policy', contentSecurityPolicy);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
