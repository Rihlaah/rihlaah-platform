import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { findOrganizationProfile } from '@/lib/repositories/sites/site-organization-repository';
import { passportRoute } from '@/lib/services/sites/passport-update/site-passport-route';
import { siteJson } from '@/lib/services/sites/site-json';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { sitePassportOpenSchema } from '@/lib/validations/sites-v1-passport-update.schema';
import { sitePassportOpenResponseSchema } from '@/lib/validations/sites-v1-passport-update-response.schema';

function textOrNull(value: string | null | undefined): string | null {
  return value?.trim() || null;
}

// POST /api/sites/v1/passport-update/open — whether the link of a mail still works, and for whom.
// A POST although it only reads: the token is a secret and stays out of the address.
export const POST = withFailedRequestLog(
  '/api/sites/v1/passport-update/open',
  passportRoute({
    name: 'open',
    rateLimit: SITE_RATE_LIMITS.passportOpen,
    parse: (req, { errors }) => parseSiteBody(req, sitePassportOpenSchema, errors),
    handle: async ({ record, context }) => {
      const organization = await findOrganizationProfile(context.site.organizationId);
      return siteJson(sitePassportOpenResponseSchema, {
        status: 'valid',
        first_name: textOrNull(record.pilgrim.first_name),
        company_name: textOrNull(organization?.company_name),
      });
    },
  }),
);
