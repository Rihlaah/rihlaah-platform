import { DEFAULT_BRANDING } from '@/lib/constants/branding';

import { withApiHost } from './image-host';

import type { EmailBranding } from '@/emails/EmailLayout';
import type { AppOfLogin } from '@/lib/types/app-of-login';

/** The name the mails of a Rihlaah login use. */
export const RIHLAAH_APP_NAME = 'Rihlaah';

/**
 * Card #819: the style of a mail to an app login. The company's own, with its logo on the app's
 * API host; never the Rihlaah name, which stands in when the company could not be read.
 * A Rihlaah login (no app) keeps its branding as it is.
 */
export function brandingForApp(branding: EmailBranding, app?: AppOfLogin): EmailBranding {
  if (!app) {
    return branding;
  }
  if (branding.companyName === DEFAULT_BRANDING.companyName) {
    return { ...branding, companyName: app.appName, logoUrl: '' };
  }
  return { ...branding, logoUrl: withApiHost(branding.logoUrl, app.apiHost) };
}
