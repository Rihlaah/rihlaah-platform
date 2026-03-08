import { type NextRequest, NextResponse } from 'next/server';

import { createServerClient } from '@supabase/ssr';

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // 1. Skip auth voor interne routes, webhooks en cron jobs (gebruiken eigen authenticatie)
  if (
    pathname.startsWith('/api/internal') ||
    pathname.startsWith('/api/webhooks') ||
    pathname.startsWith('/api/cron')
  ) {
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value); // nosemgrep: cookies-default-koa — Supabase SSR pattern: sets request cookie for same-request reads, SameSite is applied on response.cookies below
          });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  // Publieke routes overslaan
  const publicPaths = [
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
  if (publicPaths.some((path) => pathname.startsWith(path))) {
    return response;
  }

  // 1. Check Sessie
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  // Als er geen user is -> redirect naar login
  if (!user) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  // 2. CHECK: Is de gebruiker actief?
  const { data: isActive, error } = await supabase.rpc('is_user_active', {
    p_user_id: user.id,
  });

  if (error || isActive !== true) {
    await supabase.auth.signOut();

    response.cookies.delete('sb-access-token');
    response.cookies.delete('sb-refresh-token');

    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('error', 'account_deactivated');
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
