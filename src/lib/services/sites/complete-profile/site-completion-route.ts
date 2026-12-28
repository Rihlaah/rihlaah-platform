import 'server-only';

import { alertWhenSiteRouteFailed } from '@/lib/services/sites/site-alert';
import {
  refuseWhenSiteRateLimited,
  type SiteRateLimitRule,
} from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';

import { refuseUnusableCompletionLink } from './site-completion-link';

import type { ParsedBody } from '@/lib/services/sites/site-request-body';
import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { NextRequest, NextResponse } from 'next/server';

// Every complete-profile endpoint runs the same steps in the same order: site key, rate limit,
// body, link. The handler only runs for a usable link of the key's own organization. The token is
// in the body on purpose: never in an address, so never in a log.

interface CompletionRoute<Data extends { token: string }> {
  name: string;
  rateLimit: SiteRateLimitRule;
  parse: (req: NextRequest, context: SiteRequestContext) => Promise<ParsedBody<Data>>;
  handle: (data: Data, context: SiteRequestContext) => Promise<NextResponse>;
}

async function answer<Data extends { token: string }>(
  route: CompletionRoute<Data>,
  data: Data,
  context: SiteRequestContext,
): Promise<NextResponse> {
  try {
    const refusal = await refuseUnusableCompletionLink(context.site, data.token);
    return refusal ?? (await route.handle(data, context));
  } catch (error) {
    return context.errors.mapError(error, `sites/complete-profile/${route.name}`);
  }
}

export function completionRoute<Data extends { token: string }>(route: CompletionRoute<Data>) {
  return withSiteAuth(async (req, context) => {
    const limited = await refuseWhenSiteRateLimited(req, context, route.rateLimit);
    if (limited) {
      return limited;
    }
    const body = await route.parse(req, context);
    if (!body.ok) {
      return body.response;
    }
    return alertWhenSiteRouteFailed(await answer(route, body.data, context), {
      eventKey: `api.sites.complete-profile.${route.name}.unhandled`,
      title: `Unhandled error in complete-profile/${route.name} of the site API`,
      siteId: context.site.siteId,
    });
  });
}
