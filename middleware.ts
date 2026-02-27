import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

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
            request.cookies.set(name, value);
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

  // === DEBUG LOGGING ===
  // Dit laat zien of de middleware de sessie ziet
  if (!user) {
    console.log(
      `[Middleware] ⚠️ NO USER found for path: ${pathname}. AuthError:`,
      authError?.message,
    );
    // Log ook even de cookies om te zien of ze überhaupt bestaan
    const cookies = request.cookies
      .getAll()
      .map((c) => c.name)
      .join(', ');
    console.log(`[Middleware] Cookies present: ${cookies}`);
  } else {
    console.log(`[Middleware] ✅ User found: ${user.email} (${user.id})`);
  }
  // =====================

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

  // === DEBUG LOGGING ===
  if (error) {
    console.error(`[Middleware ERROR] RPC Failed for user ${user.email}:`, error);
  }
  if (isActive === false) {
    console.warn(
      `[Middleware BLOCK] User ${user.email} is NOT active in DB. isActive returned: ${isActive}`,
    );
  }
  // =====================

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
