import { NextResponse } from 'next/server';

import { createServerClient } from '@supabase/ssr';

import type { NextRequest } from 'next/server';

function extractAuthError(searchParams: URLSearchParams, origin: string): NextResponse | null {
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');

  if (!error) {
    return null;
  }

  const encodedError = encodeURIComponent(error);
  const encodedDescription = encodeURIComponent(errorDescription || '');

  return NextResponse.redirect(
    `${origin}/login?error=${encodedError}&error_description=${encodedDescription}`,
  );
}

function createSupabaseClient(request: NextRequest, response: NextResponse) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value); // nosemgrep: cookies-default-koa — Supabase SSR pattern
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );
}

async function exchangeAuthCode(request: NextRequest, code: string, redirectUrl: string) {
  const response = NextResponse.redirect(redirectUrl);
  const supabase = createSupabaseClient(request, response);

  await supabase.auth.signOut();

  const { error: sessionError } = await supabase.auth.exchangeCodeForSession(code);

  if (!sessionError) {
    return response;
  }

  return null;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const rawNext = searchParams.get('next') ?? '/dashboard';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard';

  const errorRedirect = extractAuthError(searchParams, origin);
  if (errorRedirect) {
    return errorRedirect;
  }

  if (code) {
    const response = await exchangeAuthCode(request, code, `${origin}${next}`);
    if (response) {
      return response;
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_code_error`);
}
