import {
  parsePackageJson,
  publicPackageRoute,
} from '@/lib/services/hajj-package/package-public-route';
import { reportHajjNoPackage } from '@/lib/services/hajj-package/package-service';
import { hajjPackageTokenBodySchema } from '@/lib/validations/hajj-package-requests.schema';

// Card #768: POST /api/public/hajj/package/no-package {token} — "I bought no package".
export const POST = publicPackageRoute({
  name: 'no-package',
  limit: 20,
  parse: (req, language) => parsePackageJson(req, hajjPackageTokenBodySchema, language),
  run: ({ token }) => reportHajjNoPackage(token),
});
