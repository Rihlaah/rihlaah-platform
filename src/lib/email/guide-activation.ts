'use server';

import { AccountActivationEmail, accountActivationSubject } from '@/emails/AccountActivationEmail';

import { accountFromHeader } from './account-sender';
import { brandingForApp } from './app-branding';
import { logEmailToDB } from './client';
import { resolveEmailLanguage } from './recipient-language';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';
import type { AppOfLogin } from '@/lib/types/app-of-login';

interface SendBrandedGuideActivationEmailParams {
  to: string;
  firstName: string;
  activationLink: string;
  branding: EmailBranding;
  organizationId?: string | null;
  /**
   * False writes the app activation in the company's style (mobile organizer,
   * card #817). Left out, the template infers its audience as before.
   */
  isOrganizer?: boolean;
  /** Card #819: only for a login of another app than Rihlaah. */
  app?: AppOfLogin;
}

export const sendBrandedGuideActivationEmail = async ({
  to,
  firstName,
  activationLink,
  branding: companyBranding,
  organizationId,
  isOrganizer,
  app,
}: SendBrandedGuideActivationEmailParams) => {
  const branding = brandingForApp(companyBranding, app);
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = accountActivationSubject(undefined, language, app?.appName);

    const data = await sendEmail(organizationId, {
      from: accountFromHeader(branding.companyName),
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: AccountActivationEmail({
        firstName,
        tripName: undefined,
        activationLink,
        branding,
        language,
        isOrganizer,
        app,
      }),
    });

    if (data?.error) {
      return { success: false, error: data.error };
    }

    await logEmailToDB({
      email: to,
      subject,
      category: 'guide_activation',
      organizationId: organizationId || null,
      locale: language.locale,
    });

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
