import { NextResponse } from 'next/server';

import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';
import { sendSiteMessage, type SiteMessageOutcome } from '@/lib/services/sites/site-message';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteMessageSchema } from '@/lib/validations/sites-v1.schema';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';

const HTTP_ACCEPTED = 202;

function answerFor(outcome: SiteMessageOutcome, context: SiteRequestContext): NextResponse {
  if (outcome === 'sent') {
    return NextResponse.json({ status: 'sent' }, { status: HTTP_ACCEPTED });
  }
  return outcome === 'not_configured'
    ? siteCodeResponse('MESSAGES_NOT_CONFIGURED')
    : context.errors.codeResponse('PROVIDER_UNAVAILABLE');
}

// Card #757: POST /api/sites/v1/messages — a form of the client site (contact, visit,
// vacancy) emailed to the key's organization. Nothing a visitor typed is logged.
export const POST = withSiteAuth(async (req, context) => {
  const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.messages);
  if (limited) {
    return limited;
  }
  const body = await parseSiteBody(req, siteMessageSchema, context.errors);
  if (!body.ok) {
    return body.response;
  }
  const outcome = await sendSiteMessage({
    organizationId: context.site.organizationId,
    request: body.data,
  });
  return answerFor(outcome, context);
});
