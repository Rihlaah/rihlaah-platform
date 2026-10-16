import type { Metadata } from 'next';

// Mirrors the organization_booking_settings_favicon_url_format CHECK in
// rihlaah-backend: a site-relative path on this platform's own origin (a
// leading "//" would be protocol-relative, i.e. another host) or an absolute
// https URL. Validated again here because the value lands in an href.
//
// CSP: a site-relative /favicons/... path is same-origin and always allowed.
// An https URL on another host may be blocked by the img-src directive in
// some browsers; the CSP is deliberately NOT widened for it, so prefer a
// /favicons/... path or a URL on the project's own Supabase storage.
const SITE_RELATIVE_PATH = /^\/[A-Za-z0-9._-][A-Za-z0-9._/-]*$/;
const HTTPS_URL = /^https:\/\/\S+$/;
const MAX_FAVICON_URL_LENGTH = 500;

const ICON_MIME_TYPES: Record<string, string> = {
  png: 'image/png',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
};

function isAllowedFaviconUrl(faviconUrl: string): boolean {
  if (faviconUrl.length > MAX_FAVICON_URL_LENGTH) {
    return false;
  }
  return SITE_RELATIVE_PATH.test(faviconUrl) || HTTPS_URL.test(faviconUrl);
}

function pathnameOf(faviconUrl: string): string | null {
  if (faviconUrl.startsWith('/')) {
    return faviconUrl;
  }
  try {
    return new URL(faviconUrl).pathname;
  } catch {
    return null;
  }
}

function resolveIconMimeType(faviconUrl: string): string | null {
  const pathname = pathnameOf(faviconUrl);
  const extension = pathname?.split('.').pop()?.toLowerCase() ?? '';
  return ICON_MIME_TYPES[extension] ?? null;
}

// Next.js metadata `icons` for an organization's own favicon, or undefined
// when it has none (or an invalid one), so the root layout's default icon
// stays. A page's `icons` replaces the layout's whole `icons` object.
export function buildOrgFaviconIcons(faviconUrl: string | null | undefined): Metadata['icons'] {
  if (!faviconUrl || !isAllowedFaviconUrl(faviconUrl)) {
    return undefined;
  }
  const type = resolveIconMimeType(faviconUrl);
  if (!type) {
    return undefined;
  }
  const icon = [{ url: faviconUrl, type }];
  // iOS home-screen icons do not support SVG/ICO, so only a PNG doubles as one.
  return type === 'image/png' ? { icon, apple: [{ url: faviconUrl }] } : { icon };
}

// Spreads into a generateMetadata result: `{ icons }` or nothing at all.
export function orgFaviconMetadata(faviconUrl: string | null | undefined): Pick<Metadata, 'icons'> {
  const icons = buildOrgFaviconIcons(faviconUrl);
  return icons ? { icons } : {};
}
