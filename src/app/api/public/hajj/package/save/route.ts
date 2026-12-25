import { packageSaveSchema } from '@/lib/services/hajj-package/package-body';
import {
  parsePackageJson,
  publicPackageRoute,
} from '@/lib/services/hajj-package/package-public-route';
import { saveHajjPackage } from '@/lib/services/hajj-package/package-service';

// Card #768, #830: POST /api/public/hajj/package/save — step 2: the documents and the travellers.
export const POST = publicPackageRoute({
  name: 'save',
  limit: 20,
  parse: async (req, language) =>
    parsePackageJson(req, packageSaveSchema(await language.translator()), language),
  run: (save) => saveHajjPackage(save),
});
