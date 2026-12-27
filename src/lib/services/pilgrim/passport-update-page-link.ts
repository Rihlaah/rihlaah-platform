import 'server-only';

import { sendAlert } from '@/lib/monitoring/alert';
import {
  findActiveAppIdOfOrganization,
  findSitePassportUpdateUrl,
} from '@/lib/repositories/sites/site-passport-update-repository';

// Card #838: the one place that decides which passport-update page a mail links to. A company with
// an active app of its own, whose website runs on the site API and has the page, gets that page;
// everyone else gets ours. It is read for every mail, never stored. The token opens the same
// passport on both pages, so ours is always a safe answer, also when something cannot be read.

const DEFAULT_PLATFORM_URL = 'https://app.rihlaah.com';
const PLATFORM_PAGE_PATH = '/pelgrim/update-passport';

async function findOwnPageUrl(organizationId: string): Promise<string | null> {
  const appId = await findActiveAppIdOfOrganization(organizationId);
  return appId ? findSitePassportUpdateUrl(organizationId) : null;
}

async function ownPageUrl(organizationId: string): Promise<string | null> {
  try {
    return await findOwnPageUrl(organizationId);
  } catch (error) {
    await sendAlert({
      severity: 'P3',
      eventKey: 'pilgrim.passport-update-link.site-unreadable',
      title: 'Passport-update page of a client website unreadable, mail links to the platform',
      message: error instanceof Error ? error.message : undefined,
      organizationId,
    });
    return null;
  }
}

/** Never throws. On the company's own page the token is a fragment, so it reaches no server log. */
export async function passportUpdateLink(input: {
  organizationId: string;
  token: string;
}): Promise<string> {
  const token = encodeURIComponent(input.token);
  const pageUrl = await ownPageUrl(input.organizationId);
  if (pageUrl) {
    return `${pageUrl}#token=${token}`;
  }
  const platformUrl = process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_PLATFORM_URL;
  return `${platformUrl}${PLATFORM_PAGE_PATH}?token=${token}`;
}
