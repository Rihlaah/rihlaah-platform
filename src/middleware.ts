import { type NextRequest, NextResponse } from 'next/server';

import { createServerClient } from '@supabase/ssr';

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
  '/pay',
  '/api/booking',
  '/_next',
  '/favicon.ico',
  '/forgot-password',
  '/reset-password',
];

const ADMIN_PATH_PREFIX = '/dashboard/admin';
const ADMIN_API_PREFIX = '/api/admin';

const ROLE_DASHBOARD_PATHS: Record<string, string> = {
  organizer: '/dashboard/organisator',
  pilgrim: '/dashboard/pilgrim',
};

function isInternalRoute(pathname: string): boolean {
  return INTERNAL_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname.startsWith(path));
}

function isAdminRoute(pathname: string): boolean {
  return pathname.startsWith(ADMIN_PATH_PREFIX) || pathname.startsWith(ADMIN_API_PREFIX);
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

function pickFallbackDashboard(roles: string[]): string {
  const firstNonAdminRole = roles.find((role) => role !== 'admin' && ROLE_DASHBOARD_PATHS[role]);
  if (!firstNonAdminRole) {
    return '/login';
  }
  return ROLE_DASHBOARD_PATHS[firstNonAdminRole];
}

function handleForbiddenAdmin(request: NextRequest, roles: string[]) {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const url = request.nextUrl.clone();
  url.pathname = pickFallbackDashboard(roles);
  url.search = '';
  return NextResponse.redirect(url);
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

export async function middleware(request: NextRequest) {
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

  const { data: isActive, error } = await supabase.rpc('is_user_active', { p_user_id: user.id });
  if (isActive === false) {
    await supabase.auth.signOut();
    responseRef.current.cookies.delete('sb-access-token');
    responseRef.current.cookies.delete('sb-refresh-token');
    return createLoginRedirect(request, { error: 'account_deactivated' });
  }
  if (error) {
    console.error('[middleware] is_user_active RPC failed; allowing request', error);
  }

  if (isAdminRoute(request.nextUrl.pathname)) {
    const roles = await fetchUserRoles(supabase, user.id);
    if (!roles.includes('admin')) {
      return handleForbiddenAdmin(request, roles);
    }
  }

  return responseRef.current;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
