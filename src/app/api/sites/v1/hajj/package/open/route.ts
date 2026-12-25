import { openHajjPackage } from '@/lib/services/hajj-package/package-service';
import { sitePackageRoute } from '@/lib/services/hajj-package/package-site-route';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { parseSiteBody } from '@/lib/services/sites/site-request-body';
import { hajjPackageTokenBodySchema } from '@/lib/validations/hajj-package-requests.schema';
import { sitePackageResponseSchema } from '@/lib/validations/sites-v1-hajj-package-response.schema';

// Card #768: POST /api/sites/v1/hajj/package/open {token} — the registration behind a personal link.
export const POST = sitePackageRoute({
  name: 'open',
  rateLimit: SITE_RATE_LIMITS.hajjPackageOpen,
  parse: (req, context) => parseSiteBody(req, hajjPackageTokenBodySchema, context.errors),
  run: ({ token }, scope) => openHajjPackage(token, scope),
  response: sitePackageResponseSchema,
});
