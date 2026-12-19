// Demo Travel checkout template: where the header and footer links point.
// The page is served from the platform's own booking host (/book/... and /booking/...) and, through a
// reverse proxy, from the organization's own site (any other path). On the proxied host a root-relative
// link lands on the site itself; on the platform host it must go to the organization's website.

const PLATFORM_OWN_PATH = /^\/(book|booking)(\/|$)/;

export function websiteOrigin(website: string | null): string | null {
  if (!website) {
    return null;
  }
  try {
    return new URL(website.includes('://') ? website : `https://${website}`).origin;
  } catch {
    return null;
  }
}

// '' keeps links root-relative; otherwise the returned origin is put in front of them.
export function resolveSiteLinkBase(pathname: string, website: string | null): string {
  if (!PLATFORM_OWN_PATH.test(pathname)) {
    return '';
  }
  return websiteOrigin(website) ?? '';
}

export const SITE_NAV_LINKS = [
  { path: '/', label: 'Home' },
  { path: '/umrah-reizen', label: 'Umrah-reizen' },
  { path: '/over-ons', label: 'Over ons' },
  { path: '/contact', label: 'Contact' },
] as const;
