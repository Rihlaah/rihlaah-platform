import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  parsePackageForm,
  publicPackageRoute,
} from '@/lib/services/hajj-package/package-public-route';
import { uploadHajjPackageDocument } from '@/lib/services/hajj-package/package-upload';
import { hajjPackageUploadSchema } from '@/lib/validations/hajj-package-requests.schema';

// Card #768: POST /api/public/hajj/package/upload (multipart token, person_key, kind, file) — one
// file of the registration, answered with the reference to send along with "save".
export const POST = withFailedRequestLog('/api/public/hajj/package/upload', publicPackageRoute({
  name: 'upload',
  limit: 60,
  parse: (req, language) => parsePackageForm(req, hajjPackageUploadSchema, language),
  run: (upload) => uploadHajjPackageDocument(upload),
}));
