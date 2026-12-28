import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  parsePackageJson,
  publicPackageRoute,
} from '@/lib/services/hajj-package/package-public-route';
import { openHajjPackage } from '@/lib/services/hajj-package/package-service';
import { hajjPackageTokenBodySchema } from '@/lib/validations/hajj-package-requests.schema';

// Card #768: POST /api/public/hajj/package/open {token} — the registration behind a personal link.
export const POST = withFailedRequestLog('/api/public/hajj/package/open', publicPackageRoute({
  name: 'open',
  limit: 60,
  parse: (req, language) => parsePackageJson(req, hajjPackageTokenBodySchema, language),
  run: ({ token }) => openHajjPackage(token),
}));
