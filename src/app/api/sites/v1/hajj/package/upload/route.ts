import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { readFormFields } from '@/lib/services/hajj-package/package-body';
import { sitePackageRoute } from '@/lib/services/hajj-package/package-site-route';
import { uploadHajjPackageDocument } from '@/lib/services/hajj-package/package-upload';
import { SITE_RATE_LIMITS } from '@/lib/services/sites/site-rate-limit';
import { checkSiteInput } from '@/lib/services/sites/site-request-body';
import { hajjPackageUploadSchema } from '@/lib/validations/hajj-package-requests.schema';
import { sitePackageUploadResponseSchema } from '@/lib/validations/sites-v1-hajj-package-response.schema';

// Card #768: POST /api/sites/v1/hajj/package/upload (multipart token, person_key, kind, file) — one
// file of the registration, answered with the reference to send along with "save".
export const POST = withFailedRequestLog(
  '/api/sites/v1/hajj/package/upload',
  sitePackageRoute({
    name: 'upload',
    rateLimit: SITE_RATE_LIMITS.hajjPackageUpload,
    parse: async (req, context) =>
      checkSiteInput(hajjPackageUploadSchema, await readFormFields(req), context.errors),
    run: (upload, scope) => uploadHajjPackageDocument(upload, scope),
    response: sitePackageUploadResponseSchema,
  }),
);
