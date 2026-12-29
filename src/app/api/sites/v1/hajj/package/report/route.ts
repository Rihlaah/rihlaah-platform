import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { packageReportSchema } from '@/lib/services/hajj-package/package-body';
import { reportHajjPackage } from '@/lib/services/hajj-package/package-service';
import { sitePackageRoute } from '@/lib/services/hajj-package/package-site-route';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { sitePackageResponseSchema } from '@/lib/validations/sites-v1-hajj-package-response.schema';

// Card #830: POST /api/sites/v1/hajj/package/report {token, package_id, person_count} — step 1: yes.
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/package/report',
  sitePackageRoute({
    name: 'report',
    rateLimit: SITE_RATE_LIMITS.hajjPackageReport,
    parse: async (req, context) => {
      const translate = await siteHajjLanguage(context.errors.locale).translator();
      return parseSiteBody(req, packageReportSchema(translate), context.errors);
    },
    run: (report, scope) => reportHajjPackage(report, scope),
    response: sitePackageResponseSchema,
  }),
);
