import 'server-only';

import { findClientAppOfOrganization } from '@/lib/repositories/sites/site-account-app-repository';

// Card #838: a season without a privacy address of its own uses the one of the company's own app
// ("Privacyverklaring" in the admin app), while that app is active. Null: the page falls back to
// the Rihlaah statement, also when the app cannot be read.

const ACTIVE = 'active';

export async function seasonPrivacyUrl(
  organizationId: string,
  ownUrl: string | null,
): Promise<string | null> {
  if (ownUrl?.trim()) {
    return ownUrl;
  }
  const app = await findClientAppOfOrganization(organizationId);
  return app.status === 'found' && app.row.status === ACTIVE ? app.row.privacy_url : null;
}
