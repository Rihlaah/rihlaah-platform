'use server';

import { GuideAddedEmail, guideAddedSubject } from '@/emails/GuideAddedEmail';

import { accountFromHeader } from './account-sender';
import { logEmailToDB } from './client';
import { accountMailStyle } from './mail-style';
import { resolveEmailLanguage } from './recipient-language';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';
import type { AppOfLogin } from '@/lib/types/app-of-login';

interface SendBrandedGuideAddedEmailParams {
  to: string;
  firstName: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  organizationName: string | null;
  branding: EmailBranding;
  organizationId?: string | null;
  /** Card #819: only for a login of another app than Rihlaah. */
  app?: AppOfLogin;
  /** Card #819: an organizer or marketer: Rihlaah's sender and style. */
  platformLogin?: boolean;
}

export const sendBrandedGuideAddedEmail = async (params: SendBrandedGuideAddedEmailParams) => {
  const { to, firstName, organizationName, organizationId, app } = params;
  const { branding, senderOrganizationId } = accountMailStyle(params);
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const resolvedName = organizationName || language.translate('common.fallbackOrganizationName');
    const subject = guideAddedSubject(resolvedName, language);

    const data = await sendEmail(senderOrganizationId, {
      from: accountFromHeader(branding.companyName),
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: GuideAddedEmail({
        firstName,
        organizationName: resolvedName,
        branding,
        language,
        app,
      }),
    });

    if (data?.error) {
      return { success: false, error: data.error };
    }

    await logEmailToDB({
      email: to,
      subject,
      category: 'guide_added',
      organizationId: organizationId || null,
      locale: language.locale,
    });

    return { success: true, data };
  } catch (error) {
    return { success: false, error };
  }
};
