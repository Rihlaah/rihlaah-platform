// Card #667: PostHog traffic goes through this app's own origin, so the CSP
// needs no PostHog host and ad blockers leave it alone.
//
// Next.js answers any path ending in `/` with a 308 to the path without it,
// before rewrites run, and PostHog's API paths all end in `/` (`/e/`, `/s/`,
// `/flags/`). Rather than switching that redirect off for the whole app, the
// SDK drops the slash and the rewrite puts it back.

export const POSTHOG_PROXY_PATH = '/ingest';
const POSTHOG_API_ORIGIN = 'https://eu.i.posthog.com';
const POSTHOG_ASSETS_ORIGIN = 'https://eu-assets.i.posthog.com';

export interface ProxyRewrite {
  source: string;
  destination: string;
}

/**
 * The `next.config.ts` rewrites: assets as they are, API paths with `/`.
 * None without a project key: that build has no route to PostHog.
 */
export function posthogProxyRewrites(projectKey: string | undefined): ProxyRewrite[] {
  if (!projectKey) {
    return [];
  }
  return [
    {
      source: `${POSTHOG_PROXY_PATH}/static/:path*`,
      destination: `${POSTHOG_ASSETS_ORIGIN}/static/:path*`,
    },
    {
      source: `${POSTHOG_PROXY_PATH}/array/:path*`,
      destination: `${POSTHOG_ASSETS_ORIGIN}/array/:path*`,
    },
    {
      source: `${POSTHOG_PROXY_PATH}/:path*`,
      destination: `${POSTHOG_API_ORIGIN}/:path*/`,
    },
  ];
}

export function isPosthogProxyPath(pathname: string): boolean {
  return pathname === POSTHOG_PROXY_PATH || pathname.startsWith(`${POSTHOG_PROXY_PATH}/`);
}

/**
 * The browser sends this origin's cookies with every /ingest request, and a
 * rewrite forwards them. The Supabase session cookies must not reach PostHog.
 */
export function posthogProxyRequestHeaders(headers: Headers): Headers {
  const forwarded = new Headers(headers);
  forwarded.delete('cookie');
  return forwarded;
}

/** `rewriteRequestPath`: `/ingest/e/` is requested as `/ingest/e`. */
export function withoutTrailingSlash(url: URL): URL {
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1);
  }
  return url;
}
