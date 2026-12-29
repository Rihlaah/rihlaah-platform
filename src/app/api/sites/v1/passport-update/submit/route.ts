import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { passportRoute } from '@/lib/services/sites/passport-update/site-passport-route';
import { submitSitePassport } from '@/lib/services/sites/passport-update/site-passport-submit';
import { siteValidationFailedWith } from '@/lib/services/sites/site-api-errors';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { checkSiteInput, type ParsedBody } from '@/lib/services/sites/site-request-body';
import {
  type SitePassportSubmission,
  sitePassportSubmitSchema,
} from '@/lib/validations/sites-v1-passport-update.schema';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { NextRequest } from 'next/server';

function repeatedFieldOf(form: FormData): string | undefined {
  const names = [...form.keys()];
  return names.find((name, index) => names.indexOf(name) !== index);
}

async function parseSubmission(
  req: NextRequest,
  { errors }: SiteRequestContext,
): Promise<ParsedBody<SitePassportSubmission>> {
  const refuse = (path: string, message: string) => ({
    ok: false as const,
    response: siteValidationFailedWith(errors, [{ path, message }]),
  });
  const form = await req.formData().catch(() => null);
  if (!form) {
    return refuse('', 'The body must be multipart/form-data');
  }
  const repeated = repeatedFieldOf(form);
  return repeated === undefined
    ? checkSiteInput(sitePassportSubmitSchema, Object.fromEntries(form), errors)
    : refuse(repeated, 'The field may be sent once');
}

// POST /api/sites/v1/passport-update/submit — the new passport of one traveller with a copy, with
// the checks and the encrypted storage of our own page. After this the link is used.
export const POST = withFailedRequestLog(
  '/api/sites/v1/passport-update/submit',
  passportRoute({
    name: 'submit',
    rateLimit: SITE_RATE_LIMITS.passportSubmit,
    parse: parseSubmission,
    handle: ({ data, context }) => submitSitePassport(data, context.errors),
  }),
);
