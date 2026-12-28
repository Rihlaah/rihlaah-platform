import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { reportHajjNoPackage } from '@/lib/services/hajj-package/package-service';
import { sitePackageRoute } from '@/lib/services/hajj-package/package-site-route';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { hajjPackageTokenBodySchema } from '@/lib/validations/hajj-package-requests.schema';
import { sitePackageResponseSchema } from '@/lib/validations/sites-v1-hajj-package-response.schema';

// Card #768: POST /api/sites/v1/hajj/package/no-package {token} — "I bought no package".
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/package/no-package',
  sitePackageRoute({
    name: 'no-package',
    rateLimit: SITE_RATE_LIMITS.hajjPackageNoPackage,
    parse: (req, context) => parseSiteBody(req, hajjPackageTokenBodySchema, context.errors),
    run: ({ token }, scope) => reportHajjNoPackage(token, scope),
    response: sitePackageResponseSchema,
  }),
);
