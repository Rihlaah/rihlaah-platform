// Card #667: which part of the product a recording belongs to. Visitors of the
// public pages are anonymous, so this super property is how a replay is found.

export type PosthogSurface = 'app' | 'booking' | 'hajj';

const APP_APEX_HOST = 'app.rihlaah.com';
const SHARED_BOOKING_APEX_HOST = 'book.rihlaah.com';
const HAJJ_PATH_PREFIX = '/hadj';
const HAJJ_ORGANIZATION_PATH = /^\/hadj\/([^/]+)\/[^/]+/;

function isAppHost(hostname: string): boolean {
  return hostname === APP_APEX_HOST || hostname.endsWith(`.${APP_APEX_HOST}`);
}

function isHajjPath(pathname: string): boolean {
  return pathname === HAJJ_PATH_PREFIX || pathname.startsWith(`${HAJJ_PATH_PREFIX}/`);
}

/** The app host is the signed-in app; every other host is a public page. */
export function posthogSurface(hostname: string, pathname: string): PosthogSurface {
  if (isAppHost(hostname.toLowerCase())) {
    return 'app';
  }
  return isHajjPath(pathname) ? 'hajj' : 'booking';
}

/** Public pages are anonymous: they record from the first page view. */
export function recordsAnonymously(surface: PosthogSurface): boolean {
  return surface !== 'app';
}

/**
 * The organization slug, only where the URL shows it without a request:
 * /hadj/<org>/<season> on a shared booking host. A custom domain hides it.
 */
export function organizationSlugFromUrl(hostname: string, pathname: string): string | null {
  if (!hostname.toLowerCase().endsWith(SHARED_BOOKING_APEX_HOST)) {
    return null;
  }
  const slug = HAJJ_ORGANIZATION_PATH.exec(pathname)?.[1];
  return slug ? decodeURIComponent(slug) : null;
}
