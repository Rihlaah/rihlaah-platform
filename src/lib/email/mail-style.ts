import { DEFAULT_BRANDING } from '@/lib/constants/branding';

import { companyAccountFromHeader, RIHLAAH_ACCOUNT_FROM } from './account-sender';
import { brandingForApp } from './app-branding';

import type { EmailBranding } from '@/emails/EmailLayout';
import type { AppOfLogin } from '@/lib/types/app-of-login';

interface MailStyleInput {
  platformLogin?: boolean;
  organizationId?: string | null;
  branding: EmailBranding;
  app?: AppOfLogin;
}

/**
 * Card #819: whose sender and style an account mail takes. A platform login (organizer, marketer)
 * always gets Rihlaah's; everyone else the company's, in the company's own app when they have one.
 */
export function accountMailStyle({ platformLogin, organizationId, branding, app }: MailStyleInput) {
  if (platformLogin) {
    return { senderOrganizationId: null, branding: DEFAULT_BRANDING, from: RIHLAAH_ACCOUNT_FROM };
  }
  const companyBranding = brandingForApp(branding, app);
  return {
    senderOrganizationId: organizationId,
    branding: companyBranding,
    from: companyAccountFromHeader(companyBranding.companyName),
  };
}
