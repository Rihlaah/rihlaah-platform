import { NextResponse } from 'next/server';

import { createServerClient } from '@supabase/ssr';

import type { NextRequest} from 'next/server';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/dashboard';

  // 1. Debug Logging - Log alle params
  console.log('[Auth Callback] Hit with params:', Object.fromEntries(searchParams.entries()));

  // 2. Check op errors van Supabase zelf (bijv. link expired)
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');
  if (error) {
    console.error('[Auth Callback] Supabase returned error:', error, errorDescription);
    return NextResponse.redirect(
      `${origin}/login?error=${error}&error_description=${errorDescription || ''}`,
    );
  }

  if (code) {
    // Create response first which we will attach cookies to
    // Let op: we redirect naar de 'next' URL
    const response = NextResponse.redirect(`${origin}${next}`);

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
              response.cookies.set(name, value, options); // Update response for browser
            });
          },
        },
      },
    );

    // FIX: Forceer uitloggen van eventuele oude sessies (bijv. admin) voordat we de nieuwe code inwisselen
    // Dit voorkomt 'auth_code_error' door sessie-conflicten.
    await supabase.auth.signOut();

    const { error: sessionError } = await supabase.auth.exchangeCodeForSession(code);

    if (!sessionError) {
      console.log('[Auth Callback] Success! Redirecting to:', next);
      return response;
    } else {
      console.error('[Auth Callback] Session exchange failed:', sessionError);
    }
  } else {
    console.warn('[Auth Callback] No code found in URL');
  }

  // Fallback redirect
  return NextResponse.redirect(`${origin}/login?error=auth_code_error`);
}
