import 'server-only';

import { GuideAddedEmail, guideAddedSubject } from '@/emails/GuideAddedEmail';

import { logEmailToDB } from './client';
import { resolveEmailLanguage } from './recipient-language';
import { rihlaahFrom } from './rihlaah-sender';
import { sendEmail } from './send-email';

import type { EmailBranding } from '@/emails/EmailLayout';

interface SendBrandedGuideAddedEmailParams {
  to: string;
  firstName: string;
  // `null` = unknown: the language of the mail writes the stand-in.
  organizationName: string | null;
  branding: EmailBranding;
  organizationId?: string | null;
}

export const sendBrandedGuideAddedEmail = async ({
  to,
  firstName,
  organizationName,
  branding,
  organizationId,
}: SendBrandedGuideAddedEmailParams) => {
  try {
    const language = await resolveEmailLanguage({
      organizationId: organizationId ?? null,
      email: to,
    });
    const resolvedName = organizationName || language.translate('common.fallbackOrganizationName');
    const subject = guideAddedSubject(resolvedName, language);

    const data = await sendEmail(organizationId, {
      from: rihlaahFrom(branding.companyName),
      to: [to],
      replyTo: branding.companyEmail,
      subject,
      react: GuideAddedEmail({
        firstName,
        organizationName: resolvedName,
        branding,
        language,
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
