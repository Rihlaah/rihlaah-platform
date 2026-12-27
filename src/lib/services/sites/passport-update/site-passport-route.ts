import 'server-only';

import { alertWhenSiteRouteFailed } from '@/lib/services/sites/site-alert';
import {
  refuseWhenSiteRateLimited,
  type SiteRateLimitRule,
} from '@/lib/services/sites/site-rate-limit';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';

import { openPassportLink } from './site-passport-link';

import type { PassportUpdateTokenWithPilgrim } from '@/lib/repositories/passport/passport-update-token-repository';
import type { ParsedBody } from '@/lib/services/sites/site-request-body';
import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { NextRequest, NextResponse } from 'next/server';

// Card #838: both passport-update endpoints run the same steps in the same order: site key, rate
// limit, body, link. The handler only runs for a usable link of the key's own company. Whether the
// company's app is on is not asked: a link that was mailed before a switch has to keep working.

interface PassportRoute<Data extends { token: string }> {
  name: string;
  rateLimit: SiteRateLimitRule;
  parse: (req: NextRequest, context: SiteRequestContext) => Promise<ParsedBody<Data>>;
  handle: (input: {
    data: Data;
    record: PassportUpdateTokenWithPilgrim;
    context: SiteRequestContext;
  }) => Promise<NextResponse>;
}

/** Only the kind of error is logged: a message can quote a file name or a value of the form. */
function kindOf(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

async function answer<Data extends { token: string }>(
  route: PassportRoute<Data>,
  data: Data,
  context: SiteRequestContext,
): Promise<NextResponse> {
  try {
    const link = await openPassportLink(context.site, data.token);
    return link.ok ? await route.handle({ data, record: link.record, context }) : link.response;
  } catch (error) {
    return context.errors.codeResponse('INTERNAL', {
      error: kindOf(error),
      context: `sites/passport-update/${route.name}`,
    });
  }
}

export function passportRoute<Data extends { token: string }>(route: PassportRoute<Data>) {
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
      eventKey: `api.sites.passport-update.${route.name}.unhandled`,
      title: `Unhandled error in passport-update/${route.name} of the site API`,
      siteId: context.site.siteId,
    });
  });
}
