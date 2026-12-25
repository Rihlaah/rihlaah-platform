import 'server-only';

import { AccountActivationEmail, accountActivationSubject } from '@/emails/AccountActivationEmail';

import { logEmailToDB } from './client';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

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
}

export const sendBrandedGuideActivationEmail = async ({
  to,
  firstName,
  activationLink,
  branding,
  organizationId,
  isOrganizer,
}: SendBrandedGuideActivationEmailParams) => {
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const subject = accountActivationSubject(undefined, language);

    const data = await sendEmail(organizationId, {
      from: rihlaahFrom(branding.companyName),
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
