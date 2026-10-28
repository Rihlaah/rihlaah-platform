/**
 * Old bookmarks of the retired platform admin area (card #279) land on the
 * admin app's dashboard. Without NEXT_PUBLIC_ADMIN_URL at build time they fall
 * back to this app's /dashboard dispatcher.
 *
 * Non-permanent (307) on purpose: browsers cache a 308, so a permanent
 * redirect could not be retargeted later.
 */

const ADMIN_AREA_SOURCE = '/dashboard/admin/:path*';
const FALLBACK_DESTINATION = '/dashboard';

interface AdminAreaRedirect {
  source: string;
  destination: string;
  permanent: false;
}

function resolveAdminDashboardUrl(adminAppUrl: string | undefined): string {
  const trimmedUrl = adminAppUrl?.trim().replace(/\/+$/, '');
  return trimmedUrl ? `${trimmedUrl}/dashboard` : FALLBACK_DESTINATION;
}

export function adminAreaRedirects(adminAppUrl: string | undefined): AdminAreaRedirect[] {
  return [
    {
      source: ADMIN_AREA_SOURCE,
      destination: resolveAdminDashboardUrl(adminAppUrl),
      permanent: false,
    },
  ];
}
