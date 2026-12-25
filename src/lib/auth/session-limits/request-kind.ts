interface RequestFacts {
  method: string;
  pathname: string;
  headers: Pick<Headers, 'get' | 'has'>;
}

function isApiPathname(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/');
}

/** Next.js link prefetches and browser prefetches: they are not the user doing anything. */
export function isPrefetchRequest({ headers }: RequestFacts): boolean {
  return (
    headers.has('next-router-prefetch') ||
    headers.get('purpose') === 'prefetch' ||
    (headers.get('sec-purpose') ?? '').includes('prefetch')
  );
}

/** A caller that authenticates with a token, not a browser cookie session (the mobile app). */
export function usesBearerToken({ headers }: RequestFacts): boolean {
  return /^bearer\s/i.test(headers.get('authorization') ?? '');
}

/** The limits are for browser cookie sessions, and never for a prefetch. */
export function isLimitedRequest(request: RequestFacts): boolean {
  return !usesBearerToken(request) && !isPrefetchRequest(request);
}

/** A page the user opened or navigated to: counts as activity and refreshes the cookie. */
export function isPageNavigation(request: RequestFacts): boolean {
  return (
    request.method === 'GET' &&
    !isApiPathname(request.pathname) &&
    !request.headers.has('next-action') &&
    !isPrefetchRequest(request)
  );
}
