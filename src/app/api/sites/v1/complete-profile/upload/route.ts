import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { completionRoute } from '@/lib/services/sites/complete-profile/site-completion-route';
import { storeSiteCompletionUpload } from '@/lib/services/sites/complete-profile/site-completion-save';
import { siteValidationFailedWith } from '@/lib/services/sites/site-api-errors';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { checkSiteInput, type ParsedBody } from '@/lib/services/sites/site-request-body';
import {
  type SiteCompletionUpload,
  siteCompletionUploadSchema,
} from '@/lib/validations/sites-v1-complete-profile.schema';
import { siteCompletionUploadResponseSchema } from '@/lib/validations/sites-v1-complete-profile-response.schema';

import type { SiteRequestContext } from '@/lib/services/sites/site-request-context';
import type { NextRequest } from 'next/server';

async function parseUpload(
  req: NextRequest,
  { errors }: SiteRequestContext,
): Promise<ParsedBody<SiteCompletionUpload>> {
  const form = await req.formData().catch(() => null);
  if (!form) {
    const details = [{ path: '', message: 'The body must be multipart/form-data' }];
    return { ok: false, response: siteValidationFailedWith(errors, details) };
  }
  return checkSiteInput(siteCompletionUploadSchema, Object.fromEntries(form), errors);
}

// POST /api/sites/v1/complete-profile/upload — one passport copy or passport photo of one person,
// with the checks and the encrypted storage of our own page. The answer holds no address of it.
export const POST = withFailedRequestLog(
  '/api/sites/v1/complete-profile/upload',
  completionRoute({
    name: 'upload',
    rateLimit: SITE_RATE_LIMITS.completionUpload,
    parse: parseUpload,
    handle: async (upload) => {
      await storeSiteCompletionUpload(upload);
      return siteJson(siteCompletionUploadResponseSchema, { status: 'stored' });
    },
  }),
);
