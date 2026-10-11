import { type NextRequest, NextResponse } from 'next/server';

import { createServerClient } from '@supabase/ssr';

import { type PlatformAccessDenialReason, resolvePlatformAccess } from '@/lib/auth/platform-access';
import { buildContentSecurityPolicy, createCspNonce } from '@/lib/security/content-security-policy';
import { bookingHostAction, isBookingHost } from '@/lib/utils/booking-domain-utils';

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
  '/pelgrim/update-passport',
  '/pay',
  '/api/booking',
  '/_next',
  '/favicon.ico',
  '/forgot-password',
  '/reset-password',
  '/reset-app',
];

// Where an unknown booking-host path is served from: the /book index, which
// renders the branded "page not found" screen with a link to rihlaah.com.
const BOOKING_NOT_FOUND_PATH = '/book';

// The admin area moved to the admin app (card #279). Admin accounts are turned
// away before reaching it, and every other account never had access, so it is
// closed to everyone until the code is deleted.
const ADMIN_AREA_PREFIXES = ['/dashboard/admin', '/api/admin'];

function isInternalRoute(pathname: string): boolean {
  return INTERNAL_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname.startsWith(path));
}

function isAdminAreaRoute(pathname: string): boolean {
  return ADMIN_AREA_PREFIXES.some((prefix) => pathname.startsWith(prefix));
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

function bookingRewrite(request: NextRequest, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  return NextResponse.rewrite(url);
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
  return NextResponse.next();
}

function createLoginRedirect(request: NextRequest, params?: Record<string, string>) {
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  if (params) {
    Object.entries(params).forEach(([key, val]) => url.searchParams.set(key, val));
  }
  return NextResponse.redirect(url);
}

function handleUnauthenticated(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return createLoginRedirect(request);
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

async function fetchUserRoles(supabase: SupabaseClient, authUserId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('users')
    .select('role')
    .eq('auth_user_id', authUserId);

  if (error || !data) {
    return [];
  }

  return data
    .flatMap((row: { role: string | string[] | null }) => normalizeRoleField(row.role))
    .filter(Boolean);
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

function closedAdminAreaResponse(request: NextRequest, responseRef: { current: NextResponse }) {
  if (isApiRoute(request.nextUrl.pathname)) {
    return withSessionCookies(
      NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
      responseRef.current,
    );
  }
  const url = request.nextUrl.clone();
  url.pathname = '/dashboard';
  url.search = '';
  return withSessionCookies(NextResponse.redirect(url), responseRef.current);
}

// API callers get a plain 403. Page visitors are signed out and sent to
// /login, which explains the reason (e.g. "use the admin app").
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

async function routeRequest(request: NextRequest): Promise<NextResponse> {
  const host = request.headers.get('host') ?? '';
  if (isBookingHost(host)) {
    return handleBookingHost(request, host);
  }

  if (isInternalRoute(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const responseRef = { current: NextResponse.next({ request: { headers: request.headers } }) };
  const supabase = createSupabaseMiddlewareClient(request, responseRef);

  if (isPublicRoute(request.nextUrl.pathname)) {
    return responseRef.current;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return handleUnauthenticated(request);
  }

  const { data: isActive } = await supabase.rpc('is_user_active', { p_user_id: user.id });
  if (isActive === false) {
    await supabase.auth.signOut();
    responseRef.current.cookies.delete('sb-access-token');
    responseRef.current.cookies.delete('sb-refresh-token');
    return createLoginRedirect(request, { error: 'account_deactivated' });
  }

  const access = resolvePlatformAccess(await fetchUserRoles(supabase, user.id));
  if (!access.allowed) {
    return handlePlatformAccessDenied({ request, supabase, responseRef, reason: access.reason });
  }

  if (isAdminAreaRoute(request.nextUrl.pathname)) {
    return closedAdminAreaResponse(request, responseRef);
  }

  return responseRef.current;
}

export async function middleware(request: NextRequest) {
  const nonce = createCspNonce();
  const contentSecurityPolicy = buildContentSecurityPolicy(nonce);

  // Set before routing: every NextResponse.next({ request }) below forwards
  // these headers, and Next.js reads the nonce off the request while server
  // rendering to stamp it onto the inline scripts it emits.
  request.headers.set('x-nonce', nonce);
  request.headers.set('Content-Security-Policy', contentSecurityPolicy);

  const response = await routeRequest(request);
  response.headers.set('Content-Security-Policy', contentSecurityPolicy);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
