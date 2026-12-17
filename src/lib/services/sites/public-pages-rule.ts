import 'server-only';

import {
  listSiteModesOfOrganization,
  type SiteModeRow,
} from '@/lib/repositories/sites/site-mode-repository';

// Card #756: the one place that decides whether Rihlaah hosts the public booking and Hajj pages
// of an organization. They are off when the organization has an active website in API mode (that
// website builds its own pages from /api/sites/v1) and no active reverse-proxy website (which
// still shows our pages through its domain). No websites at all: nothing changes.
//
// The answer is read on every request (nothing is cached), so a mode changed in the admin app
// holds from the next request on. When the sites cannot be read the pages stay on: a fault in
// this lookup must never take bookings offline for an organization that has no API website.

const ACTIVE = 'active';
const API_MODE = 'api';
const REVERSE_PROXY_MODE = 'reverse_proxy';

function hasActiveSiteInMode(sites: SiteModeRow[], integrationMode: string): boolean {
  return sites.some((site) => site.status === ACTIVE && site.integration_mode === integrationMode);
}

export function publicPagesAreOffFor(sites: SiteModeRow[]): boolean {
  return hasActiveSiteInMode(sites, API_MODE) && !hasActiveSiteInMode(sites, REVERSE_PROXY_MODE);
}

export async function arePublicPagesOff(organizationId: string): Promise<boolean> {
  try {
    return publicPagesAreOffFor(await listSiteModesOfOrganization(organizationId));
  } catch (error) {
    console.error('[public-pages-rule] sites unreadable, keeping the public pages on', {
      reason: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}
