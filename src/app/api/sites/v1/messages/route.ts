import { NextResponse } from 'next/server';

import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { siteCodeResponse } from '@/lib/services/sites/site-api-errors';
import { sendSiteMessage, type SiteMessageOutcome } from '@/lib/services/sites/site-message';
import { refuseWhenSiteRateLimited, SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { withSiteAuth } from '@/lib/services/sites/with-site-auth';
import { siteMessageSchema } from '@/lib/validations/sites-v1.schema';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { ZodError } from 'zod';

const HTTP_ACCEPTED = 202;

function isAttachmentTooLarge(error: ZodError | undefined): boolean {
  return (
    error?.issues.some(
      (issue) =>
        issue.code === 'too_big' &&
        issue.path[0] === 'attachments' &&
        issue.path[2] === 'content_base64',
    ) ?? false
  );
}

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
export const POST = withFailedRequestLog(
  '/api/sites/v1/messages',
  withSiteAuth(async (req, context) => {
    const limited = await refuseWhenSiteRateLimited(req, context, SITE_RATE_LIMITS.messages);
    if (limited) {
      return limited;
    }
    const body = await parseSiteBody(req, siteMessageSchema, context.errors);
    if (!body.ok) {
      return isAttachmentTooLarge(body.error)
        ? siteCodeResponse('ATTACHMENT_TOO_LARGE')
        : body.response;
    }
    const outcome = await sendSiteMessage({
      organizationId: context.site.organizationId,
      request: body.data,
    });
    return answerFor(outcome, context);
  }),
);
