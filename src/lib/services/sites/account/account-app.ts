import 'server-only';

import {
  findClientAppOfOrganization,
  type SiteAccountAppRow,
} from '@/lib/repositories/sites/site-account-app-repository';

// Card #819: whose account pages a site may serve. Only a company with an app of its own that is
// active (white label is on): else its people use Rihlaah logins, which have their pages on the
// platform, and a website must never act for them.

const RIHLAAH_APP_ID = 'rihlaah';
const ACTIVE = 'active';

export type AccountApp = SiteAccountAppRow;

/** The app the account endpoints of this company act for, or null. Throws when it cannot be read. */
export async function findAccountApp(organizationId: string): Promise<AccountApp | null> {
  const app = await findClientAppOfOrganization(organizationId);
  if (app.status === 'error') {
    throw new Error('the app of the organization could not be read');
  }
  if (app.status === 'missing') {
    return null;
  }
  const { id, status } = app.row;
  return id !== RIHLAAH_APP_ID && status === ACTIVE ? app.row : null;
}

/** What a page needs for its "open the app" step. */
export function appLinksOf(app: AccountApp) {
  return {
    android_store_url: app.android_store_url,
    ios_store_url: app.ios_store_url,
    link_scheme: app.link_scheme,
  };
}
