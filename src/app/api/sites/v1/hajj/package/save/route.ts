import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { packageSaveSchema } from '@/lib/services/hajj-package/package-body';
import { saveHajjPackage } from '@/lib/services/hajj-package/package-service';
import { sitePackageRoute } from '@/lib/services/hajj-package/package-site-route';
import { siteHajjLanguage } from '@/lib/services/sites/site-hajj-language';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { sitePackageResponseSchema } from '@/lib/validations/sites-v1-hajj-package-response.schema';

// Card #768, #830: POST /api/sites/v1/hajj/package/save — step 2: the documents and the travellers.
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/package/save',
  sitePackageRoute({
    name: 'save',
    rateLimit: SITE_RATE_LIMITS.hajjPackageSave,
    parse: async (req, context) => {
      const translate = await siteHajjLanguage(context.errors.locale).translator();
      return parseSiteBody(req, packageSaveSchema(translate), context.errors);
    },
    run: (save, scope) => saveHajjPackage(save, scope),
    response: sitePackageResponseSchema,
  }),
);
