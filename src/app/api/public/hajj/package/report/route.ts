import { packageReportSchema } from '@/lib/services/hajj-package/package-body';
import {
  parsePackageJson,
  publicPackageRoute,
} from '@/lib/services/hajj-package/package-public-route';
import { reportHajjPackage } from '@/lib/services/hajj-package/package-service';

// Card #830: POST /api/public/hajj/package/report {token, package_id, person_count} — step 1: yes.
export const POST = publicPackageRoute({
  name: 'report',
  limit: 20,
  parse: async (req, language) =>
    parsePackageJson(req, packageReportSchema(await language.translator()), language),
  run: (report) => reportHajjPackage(report),
});
