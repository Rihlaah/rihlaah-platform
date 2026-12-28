import 'server-only';

import { sendAlert } from '@/lib/monitoring/alert';
import { findSiteCompleteProfileUrl } from '@/lib/repositories/sites/site-complete-profile-repository';

// The one place that decides which complete-profile page a mail links to. An organization whose
// website runs on the site API and has its own page gets that page; everyone else gets ours:
// reverse-proxy websites, no website, and an API website without a page. The address is read for
// every mail, never stored. The token opens the booking on both pages, so ours is always a safe
// answer, also when the website cannot be read.

const DEFAULT_PLATFORM_URL = 'https://app.rihlaah.com';
const PLATFORM_PAGE_PATH = '/booking/complete-profile';

function platformPageUrl(): string {
  return `${process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_PLATFORM_URL}${PLATFORM_PAGE_PATH}`;
}

async function sitePageUrl(organizationId: string): Promise<string | null> {
  try {
    return await findSiteCompleteProfileUrl(organizationId);
  } catch (error) {
    await sendAlert({
      severity: 'P3',
      eventKey: 'booking.complete-profile-link.site-unreadable',
      title: 'Complete-profile page of a client website unreadable, mail links to the platform',
      message: error instanceof Error ? error.message : undefined,
      organizationId,
    });
    return null;
  }
}

export async function completeProfileLink(input: {
  organizationId: string;
  token: string;
}): Promise<string> {
  const pageUrl = (await sitePageUrl(input.organizationId)) ?? platformPageUrl();
  return `${pageUrl}?token=${encodeURIComponent(input.token)}`;
}
