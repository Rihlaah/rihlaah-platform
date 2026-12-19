import 'server-only';

import { findCompletionLinkOfOrganization } from '@/lib/repositories/sites/site-completion-repository';
import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';

import type { SiteContext } from '@/lib/services/sites/site-auth';
import type { NextResponse } from 'next/server';

// The gate of every complete-profile endpoint. The token opens the booking, the site key says whose
// booking it may be: an unknown token and a token of another organization get the same answer.

/** The refusal of a link that cannot be used, or null when the form may be read and sent. */
export async function refuseUnusableCompletionLink(
  site: SiteContext,
  token: string,
): Promise<NextResponse | null> {
  const link = await findCompletionLinkOfOrganization({
    token,
    organizationId: site.organizationId,
  });
  if (!link) {
    return siteCodeResponse('NOT_FOUND');
  }
  if (link.used_at) {
    return siteCodeResponse('LINK_USED');
  }
  const isExpired = link.expires_at !== null && new Date(link.expires_at) < new Date();
  return isExpired ? siteCodeResponse('LINK_EXPIRED') : null;
}
